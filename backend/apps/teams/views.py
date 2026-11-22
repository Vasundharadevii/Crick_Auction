from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tournaments.models import Tournament
from apps.users.permissions import IsOrganizerOrAdmin
from .models import Team
from .serializers import TeamSerializer, TeamDetailSerializer, PublicTeamRegistrationSerializer


class TeamViewSet(viewsets.ModelViewSet):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [IsOrganizerOrAdmin()]

    def get_serializer_class(self):
        if self.action == "retrieve":
            return TeamDetailSerializer
        return TeamSerializer

    def get_queryset(self):
        qs = Team.objects.select_related("tournament", "tournament__settings")
        tournament_id = self.request.query_params.get("tournament")
        if tournament_id:
            qs = qs.filter(tournament_id=tournament_id)
        reg_status = self.request.query_params.get("status")
        if reg_status:
            qs = qs.filter(registration_status=reg_status)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(short_name__icontains=search)
                | Q(owner_name__icontains=search)
                | Q(city__icontains=search)
                | Q(registration_code__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        tournament = serializer.validated_data["tournament"]
        total_purse = serializer.validated_data.get("total_purse")
        if total_purse is None and hasattr(tournament, "settings"):
            total_purse = tournament.settings.team_purse
        serializer.save(
            total_purse=total_purse,
            remaining_purse=total_purse,
            registered_via=Team.RegistrationSource.MANUAL,
        )

    def perform_update(self, serializer):
        team = serializer.save()
        # Keep remaining purse consistent when organizer edits total_purse
        team.remaining_purse = max(0, team.total_purse - team.amount_spent)
        team.save(update_fields=["remaining_purse"])

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        team = self.get_object()
        team.registration_status = Team.RegistrationStatus.APPROVED
        team.save(update_fields=["registration_status"])
        return Response(TeamSerializer(team, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        team = self.get_object()
        team.registration_status = Team.RegistrationStatus.REJECTED
        team.save(update_fields=["registration_status"])
        return Response(TeamSerializer(team, context={"request": request}).data)


class PublicTeamRegistrationView(APIView):
    permission_classes = [permissions.AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, token):
        tournament = get_object_or_404(Tournament, team_registration_token=token)
        serializer = PublicTeamRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        name = serializer.validated_data["name"]
        if Team.objects.filter(tournament=tournament, name__iexact=name).exists():
            return Response(
                {"detail": f"A team named '{name}' is already registered in this tournament."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        purse = tournament.settings.team_purse if hasattr(tournament, "settings") else 1500000
        team = serializer.save(
            tournament=tournament,
            registration_status=Team.RegistrationStatus.PENDING,
            registered_via=Team.RegistrationSource.SELF_LINK,
            total_purse=purse,
            remaining_purse=purse,
        )
        return Response(
            {
                "detail": "Team registration submitted successfully! Pending organizer approval.",
                "team": TeamSerializer(team, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )
