from django.utils.text import slugify
from rest_framework import permissions, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import User, Organization
from .permissions import IsOrganizerOrAdmin, IsPlatformAdmin
from .serializers import (
    UserSerializer,
    UserCreateSerializer,
    LoginSerializer,
    OrganizationSerializer,
)


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        data = request.data.copy()
        org_name = (data.get("organization_name") or "").strip()
        if not org_name:
            return Response(
                {"detail": "Organization name is required.", "organization_name": ["Organization name is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Public signups always register as ORGANIZER in PENDING approval state.
        # Platform ADMIN accounts are never created via public registration.
        data["role"] = User.Role.ORGANIZER
        data["approval_status"] = User.ApprovalStatus.PENDING
        data["organization_name"] = org_name
        serializer = UserCreateSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Create corresponding Organization record linked to this organizer
        base_slug = slugify(org_name) or f"org-{user.id}"
        slug = base_slug
        counter = 1
        while Organization.objects.filter(slug=slug).exists():
            slug = f"{base_slug}-{counter}"
            counter += 1
        Organization.objects.create(
            name=org_name,
            slug=slug,
            contact_email=user.email,
            contact_phone=user.phone,
            owner=user,
        )

        return Response(
            {
                "pending_approval": True,
                "detail": "Your organization is awaiting platform administrator approval.",
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Dedicated Organizer login endpoint (strictly ORGANIZER accounts only)."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        if user.is_superuser or user.role != User.Role.ORGANIZER:
            detail = (
                "Administrator accounts must sign in using the Admin Login page (/admin-login)."
                if (user.is_superuser or user.role == User.Role.ADMIN)
                else "Only approved Organizer accounts can sign in here."
            )
            return Response({"detail": detail}, status=status.HTTP_403_FORBIDDEN)
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {"token": token.key, "user": UserSerializer(user, context={"request": request}).data}
        )


class AdminLoginView(APIView):
    """Dedicated Platform Administrator login endpoint (strictly ADMIN / superuser only)."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        if not (user.is_superuser or user.role == User.Role.ADMIN):
            return Response(
                {"detail": "Only administrator accounts can sign in here."},
                status=status.HTTP_403_FORBIDDEN,
            )
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {"token": token.key, "user": UserSerializer(user, context={"request": request}).data}
        )


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response({"detail": "Logged out successfully."})


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user, context={"request": request}).data)

    def patch(self, request):
        # Ordinary profile updates never require re-approval and never alter role/approval_status
        serializer = UserSerializer(
            request.user, data=request.data, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by("-created_at")
    permission_classes = [IsOrganizerOrAdmin]

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        return UserSerializer

    @action(
        detail=True,
        methods=["post"],
        url_path="approve-organizer",
        permission_classes=[IsPlatformAdmin],
    )
    def approve_organizer(self, request, pk=None):
        user = self.get_object()
        user.approval_status = User.ApprovalStatus.APPROVED
        user.is_active = True
        user.save(update_fields=["approval_status", "is_active"])
        return Response(
            {
                "detail": f"Organization '{user.organization_name or user.username}' approved.",
                "user": UserSerializer(user, context={"request": request}).data,
            }
        )

    @action(
        detail=True,
        methods=["post"],
        url_path="reject-organizer",
        permission_classes=[IsPlatformAdmin],
    )
    def reject_organizer(self, request, pk=None):
        user = self.get_object()
        user.approval_status = User.ApprovalStatus.REJECTED
        user.save(update_fields=["approval_status"])
        Token.objects.filter(user=user).delete()
        return Response(
            {
                "detail": f"Organization '{user.organization_name or user.username}' rejected.",
                "user": UserSerializer(user, context={"request": request}).data,
            }
        )


class OrganizationViewSet(viewsets.ModelViewSet):
    queryset = Organization.objects.all().order_by("-created_at")
    serializer_class = OrganizationSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [IsOrganizerOrAdmin()]

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)
