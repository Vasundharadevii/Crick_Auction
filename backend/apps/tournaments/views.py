from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.users.models import User
from apps.users.permissions import (
    IsOrganizerOrAdmin,
    is_platform_admin,
    organizer_owned_tournaments_q,
    organizer_visible_tournaments_q,
    user_can_access_tournament,
)
from apps.users.serializers import UserSerializer
from apps.teams.models import Team
from apps.players.models import Player
from apps.payments.models import Payment
from .models import Tournament, TournamentSettings, PlayerCategory, OperatorPermission
from .serializers import (
    TournamentSerializer,
    TournamentSettingsSerializer,
    PlayerCategorySerializer,
    OperatorPermissionSerializer,
)
from .reports import (
    build_auction_report_data,
    export_report_csv,
    export_report_excel,
    export_report_pdf,
    export_registered_players_pdf,
    export_all_teams_pdf,
    export_tournament_zip,
)


class DashboardOverviewView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        admin_user = is_platform_admin(request.user)
        if admin_user:
            tournaments = Tournament.objects.all()
            demo_tournaments = Tournament.objects.filter(is_demo=True)
        else:
            # Show strictly the organizer's own/assigned real tournaments (never mix demo or other organizers' data)
            tournaments = (
                Tournament.objects.filter(organizer_owned_tournaments_q(request.user))
                .filter(is_demo=False)
                .distinct()
            )
            demo_tournaments = Tournament.objects.filter(
                is_demo=True,
                approval_status=Tournament.ApprovalStatus.APPROVED,
            )

        teams = Team.objects.filter(tournament__in=tournaments)
        players = Player.objects.filter(tournament__in=tournaments)
        payments = Payment.objects.filter(tournament__in=tournaments)
        pending_approvals = (
            Tournament.objects.filter(approval_status=Tournament.ApprovalStatus.PENDING_APPROVAL)
            if admin_user
            else Tournament.objects.none()
        )
        pending_organizers = (
            User.objects.filter(
                role=User.Role.ORGANIZER,
                approval_status=User.ApprovalStatus.PENDING,
            ).order_by("-created_at")
            if admin_user
            else User.objects.none()
        )

        return Response(
            {
                "is_platform_admin": admin_user,
                "active_tournaments": tournaments.filter(
                    approval_status=Tournament.ApprovalStatus.APPROVED,
                    status__in=["REGISTRATION_OPEN", "AUCTION_READY", "LIVE"],
                ).count(),
                "live_tournaments": tournaments.filter(
                    approval_status=Tournament.ApprovalStatus.APPROVED, status="LIVE"
                ).count(),
                "pending_approval_count": pending_approvals.count(),
                "pending_organizer_count": pending_organizers.count(),
                "total_tournaments": tournaments.count(),
                "total_teams": teams.count(),
                "approved_teams": teams.filter(registration_status="APPROVED").count(),
                "pending_teams": teams.filter(registration_status="PENDING").count(),
                "total_players": players.count(),
                "approved_players": players.filter(registration_status="APPROVED").count(),
                "pending_players": players.filter(registration_status="PENDING").count(),
                "paid_registrations": payments.filter(
                    status__in=["PAID", "MANUALLY_VERIFIED"]
                ).count(),
                "pending_payments": payments.filter(status="PENDING").count(),
                "pending_organizers": UserSerializer(
                    pending_organizers, many=True, context={"request": request}
                ).data,
                "pending_approval_tournaments": TournamentSerializer(
                    pending_approvals, many=True, context={"request": request}
                ).data,
                "recent_tournaments": TournamentSerializer(
                    tournaments[:50], many=True, context={"request": request}
                ).data,
                "demo_tournaments": TournamentSerializer(
                    demo_tournaments[:5], many=True, context={"request": request}
                ).data,
            }
        )


class TournamentViewSet(viewsets.ModelViewSet):
    queryset = Tournament.objects.select_related("settings", "organization").prefetch_related(
        "categories"
    )
    serializer_class = TournamentSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if is_platform_admin(user):
            return qs
        if user and user.is_authenticated:
            if self.action == "list":
                # Logged-in organizers see ONLY tournaments created by / assigned to them
                return qs.filter(organizer_owned_tournaments_q(user), is_demo=False).distinct()
            # Detail/export actions allow own tournaments + Demo sandbox (strictly blocking other organizers)
            return qs.filter(organizer_visible_tournaments_q(user)).distinct()
        if self.action == "list":
            # Anonymous visitors see ONLY the Demo Tournament in the public listing
            return qs.filter(is_demo=True, approval_status=Tournament.ApprovalStatus.APPROVED)
        return qs.filter(approval_status=Tournament.ApprovalStatus.APPROVED)

    def get_permissions(self):
        if self.action in (
            "list",
            "retrieve",
            "report",
            "export_csv",
            "export_excel",
            "export_pdf",
            "export_players_pdf",
            "export_teams_pdf",
            "export_zip",
        ):
            return [permissions.AllowAny()]
        return [IsOrganizerOrAdmin()]

    def perform_create(self, serializer):
        is_admin = bool(self.request.user.is_superuser or self.request.user.role == "ADMIN")
        approval = (
            Tournament.ApprovalStatus.APPROVED
            if is_admin
            else Tournament.ApprovalStatus.PENDING_APPROVAL
        )
        serializer.save(created_by=self.request.user, approval_status=approval)

    @action(detail=True, methods=["post"], url_path="approve-tournament")
    def approve_tournament(self, request, pk=None):
        if not (request.user.is_superuser or request.user.role == "ADMIN"):
            return Response(
                {"detail": "Only the Website Admin can approve tournaments."},
                status=status.HTTP_403_FORBIDDEN,
            )
        tournament = self.get_object()
        tournament.approval_status = Tournament.ApprovalStatus.APPROVED
        tournament.save(update_fields=["approval_status"])
        return Response(TournamentSerializer(tournament, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="reject-tournament")
    def reject_tournament(self, request, pk=None):
        if not (request.user.is_superuser or request.user.role == "ADMIN"):
            return Response(
                {"detail": "Only the Website Admin can reject tournaments."},
                status=status.HTTP_403_FORBIDDEN,
            )
        tournament = self.get_object()
        tournament.approval_status = Tournament.ApprovalStatus.REJECTED
        tournament.save(update_fields=["approval_status"])
        return Response(TournamentSerializer(tournament, context={"request": request}).data)

    @action(detail=True, methods=["get", "patch", "put"], url_path="settings")
    def tournament_settings(self, request, pk=None):
        tournament = self.get_object()
        settings_obj, _ = TournamentSettings.objects.get_or_create(tournament=tournament)
        if request.method == "GET":
            return Response(TournamentSettingsSerializer(settings_obj).data)

        if not (request.user.is_authenticated and (request.user.is_superuser or request.user.role in ("ADMIN", "ORGANIZER"))):
            return Response({"detail": "Organizer access required."}, status=status.HTTP_403_FORBIDDEN)

        old_purse = settings_obj.team_purse
        old_base_price = settings_obj.default_base_price
        old_star = settings_obj.star_base_price
        old_gold = settings_obj.gold_base_price
        old_silver = settings_obj.silver_base_price
        old_bid_increment = settings_obj.min_bid_increment
        serializer = TournamentSettingsSerializer(settings_obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()

        updated_players_count = 0
        pricing_changed = False

        # Sync Star / Gold / Silver category prices safely to non-SOLD players only
        tier_updates = [
            (Player.CategoryTier.STAR, "Star Player", old_star, updated.star_base_price),
            (Player.CategoryTier.GOLD, "Gold Player", old_gold, updated.gold_base_price),
            (Player.CategoryTier.SILVER, "Silver Player", old_silver, updated.silver_base_price),
        ]
        for tier_code, cat_name, old_val, new_val in tier_updates:
            if new_val != old_val:
                pricing_changed = True
                updated_players_count += (
                    Player.objects.filter(tournament=tournament, category_tier=tier_code)
                    .exclude(auction_status=Player.AuctionStatus.SOLD)
                    .update(base_price=new_val)
                )
                PlayerCategory.objects.filter(tournament=tournament, name__iexact=cat_name).update(
                    base_price=new_val
                )

        # If default_base_price changed independently without tier changes, sync Silver/default pool safely
        if updated.default_base_price != old_base_price:
            pricing_changed = True
            if updated.silver_base_price == old_silver:
                updated_players_count += (
                    Player.objects.filter(tournament=tournament)
                    .exclude(auction_status=Player.AuctionStatus.SOLD)
                    .update(base_price=updated.default_base_price)
                )

        # Optionally sync team purses for teams that haven't spent anything yet if sync_purses=True
        if request.data.get("sync_team_purses") and updated.team_purse != old_purse:
            for team in tournament.teams.all():
                if team.amount_spent == 0:
                    team.total_purse = updated.team_purse
                    team.remaining_purse = updated.team_purse
                    team.save(update_fields=["total_purse", "remaining_purse"])

        # Broadcast refreshed auction state so live screens immediately show updated prices / bid increment
        if pricing_changed or updated.min_bid_increment != old_bid_increment:
            try:
                from apps.auction.services.engine import broadcast_auction_state

                broadcast_auction_state(tournament.id)
            except Exception:
                pass

        data = dict(serializer.data)
        data["updated_players_count"] = updated_players_count
        return Response(data)

    @action(detail=True, methods=["get"], url_path="report")
    def report(self, request, pk=None):
        tournament = self.get_object()
        return Response(build_auction_report_data(tournament))

    @action(detail=True, methods=["get"], url_path="report/csv")
    def export_csv(self, request, pk=None):
        tournament = self.get_object()
        return export_report_csv(tournament)

    @action(detail=True, methods=["get"], url_path="report/excel")
    def export_excel(self, request, pk=None):
        tournament = self.get_object()
        return export_report_excel(tournament)

    @action(detail=True, methods=["get"], url_path="report/pdf")
    def export_pdf(self, request, pk=None):
        tournament = self.get_object()
        return export_report_pdf(tournament)

    @action(detail=True, methods=["get"], url_path="players/pdf")
    def export_players_pdf(self, request, pk=None):
        tournament = self.get_object()
        include_contact = bool(
            request.user.is_authenticated
            and (request.user.is_superuser or request.user.role in ("ADMIN", "ORGANIZER", "OPERATOR"))
        )
        return export_registered_players_pdf(tournament, include_contact=include_contact)

    @action(detail=True, methods=["get"], url_path="teams/pdf")
    def export_teams_pdf(self, request, pk=None):
        tournament = self.get_object()
        return export_all_teams_pdf(tournament)

    @action(detail=True, methods=["get"], url_path="export/zip")
    def export_zip(self, request, pk=None):
        tournament = self.get_object()
        include_contact = bool(
            request.user.is_authenticated
            and (request.user.is_superuser or request.user.role in ("ADMIN", "ORGANIZER", "OPERATOR"))
        )
        return export_tournament_zip(tournament, include_contact=include_contact)


class PlayerCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = PlayerCategorySerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [IsOrganizerOrAdmin()]

    def get_queryset(self):
        qs = PlayerCategory.objects.all()
        tournament_id = self.request.query_params.get("tournament")
        if tournament_id:
            qs = qs.filter(tournament_id=tournament_id)
        return qs


class OperatorPermissionViewSet(viewsets.ModelViewSet):
    serializer_class = OperatorPermissionSerializer
    permission_classes = [IsOrganizerOrAdmin]

    def get_queryset(self):
        qs = OperatorPermission.objects.select_related("user", "tournament")
        user = self.request.user
        if not is_platform_admin(user):
            qs = qs.filter(organizer_owned_tournaments_q(user, prefix="tournament")).distinct()
        tournament_id = self.request.query_params.get("tournament")
        if tournament_id:
            qs = qs.filter(tournament_id=tournament_id)
        return qs


class PublicTournamentTokenView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, reg_type, token):
        if reg_type == "team":
            tournament = get_object_or_404(Tournament, team_registration_token=token)
        elif reg_type == "player":
            tournament = get_object_or_404(Tournament, player_registration_token=token)
        else:
            return Response({"detail": "Invalid registration type."}, status=status.HTTP_400_BAD_REQUEST)
        if tournament.approval_status != Tournament.ApprovalStatus.APPROVED:
            return Response(
                {
                    "detail": "This tournament is awaiting administrator approval. Registration will open once approved."
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(TournamentSerializer(tournament, context={"request": request}).data)
