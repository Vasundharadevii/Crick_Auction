from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db.models import Q
from django.utils.text import slugify
from rest_framework import permissions, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import User, Organization
from .permissions import IsOrganizerOrAdmin, IsPlatformAdmin, is_platform_admin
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
        if not is_platform_admin(request.user):
            # Login emails are changed only by the Platform Admin
            serializer.validated_data.pop("email", None)
            serializer.validated_data.pop("username", None)
        serializer.save()
        return Response(serializer.data)


class UpdateAdminCredentialsView(APIView):
    """Allows the authenticated Platform Admin to update their own Admin email and/or password."""

    permission_classes = [IsPlatformAdmin]

    def post(self, request):
        user = request.user
        current_password = request.data.get("current_password") or ""
        new_email_raw = (request.data.get("new_email") or "").strip().lower()
        new_password = request.data.get("new_password") or ""
        confirm_password = request.data.get("confirm_password") or ""

        if not current_password:
            return Response(
                {"detail": "Please enter your current password to verify this change."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not user.check_password(current_password):
            return Response(
                {"detail": "Current password is incorrect."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        email_changed = bool(new_email_raw and new_email_raw != (user.email or "").lower())
        password_changed = bool(new_password)

        if not email_changed and not password_changed:
            return Response(
                {"detail": "Please enter a new email address or a new password to update."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        update_fields = []

        if email_changed:
            try:
                validate_email(new_email_raw)
            except DjangoValidationError:
                return Response(
                    {"detail": "Please enter a valid email address."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if User.objects.filter(email__iexact=new_email_raw).exclude(pk=user.pk).exists():
                return Response(
                    {"detail": "This email address is already registered to another account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.email = new_email_raw
            update_fields.append("email")

        if password_changed:
            if len(new_password) < 6:
                return Response(
                    {"detail": "New password must be at least 6 characters long."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if confirm_password and new_password != confirm_password:
                return Response(
                    {"detail": "New password and confirmation password do not match."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.set_password(new_password)
            update_fields.append("password")

        user.save(update_fields=update_fields)

        # Rotate auth token so old sessions are invalidated while keeping this admin signed in
        Token.objects.filter(user=user).delete()
        new_token = Token.objects.create(user=user)

        return Response(
            {
                "detail": "Admin email and password updated successfully. Use your new credentials on future sign-ins.",
                "token": new_token.key,
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by("-created_at")
    permission_classes = [IsOrganizerOrAdmin]

    def get_permissions(self):
        # Editing/deleting arbitrary accounts is Platform Admin only (enforced server-side)
        if self.action in ("update", "partial_update", "destroy"):
            return [IsPlatformAdmin()]
        return super().get_permissions()

    def get_queryset(self):
        qs = super().get_queryset()
        if is_platform_admin(self.request.user):
            return qs
        # Organizers never see Platform Admin accounts
        return qs.filter(is_superuser=False).exclude(role=User.Role.ADMIN)

    def perform_create(self, serializer):
        if not is_platform_admin(self.request.user):
            if serializer.validated_data.get("role") == User.Role.ADMIN:
                raise PermissionDenied("Only the Platform Admin can create administrator accounts.")
        serializer.save()

    def perform_destroy(self, instance):
        if is_platform_admin(instance):
            raise PermissionDenied("Administrator accounts cannot be deleted here.")
        instance.delete()

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        return UserSerializer

    @action(
        detail=True,
        methods=["post"],
        url_path="set-credentials",
        permission_classes=[IsPlatformAdmin],
    )
    def set_credentials(self, request, pk=None):
        """Platform Admin sets a new login email and/or password for an organizer or operator."""
        user = self.get_object()
        if is_platform_admin(user):
            raise PermissionDenied("Administrators change their own login from the Admin Portal.")
        new_email = str(request.data.get("new_email") or "").strip().lower()
        new_password = str(request.data.get("new_password") or "")

        def bad(detail):
            return Response({"detail": detail}, status=status.HTTP_400_BAD_REQUEST)

        if not new_email and not new_password:
            return bad("Please enter a new email or a new password.")
        if new_email:
            try:
                validate_email(new_email)
            except DjangoValidationError:
                return bad("Please enter a valid email address.")
            taken = User.objects.filter(Q(email__iexact=new_email) | Q(username__iexact=new_email))
            if taken.exclude(pk=user.pk).exists():
                return bad("This email address is already registered to another account.")
            user.email = new_email
        if new_password:
            if len(new_password) < 6:
                return bad("New password must be at least 6 characters long.")
            user.set_password(new_password)
        user.save(update_fields=["email", "password"])
        # Sign the account out everywhere so only the new login works
        Token.objects.filter(user=user).delete()
        return Response(
            {
                "detail": f"Login updated for {user.email or user.username}.",
                "user": UserSerializer(user, context={"request": request}).data,
            }
        )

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
