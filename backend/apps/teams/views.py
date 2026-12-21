from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, serializers as drf_serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.auction.models import TeamSquadEntry
from apps.players.models import Player
from apps.tournaments.models import Tournament
from apps.users.permissions import (
    IsOrganizerOrAdmin,
    is_platform_admin,
    organizer_visible_tournaments_q,
    user_can_access_tournament,
)
from .models import Team
from .serializers import TeamSerializer, TeamDetailSerializer, PublicTeamRegistrationSerializer


class TeamViewSet(viewsets.ModelViewSet):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "export_pdf"):
            return [permissions.AllowAny()]
        return [IsOrganizerOrAdmin()]

    def get_serializer_class(self):
        if self.action == "retrieve":
            return TeamDetailSerializer
        return TeamSerializer

    def get_queryset(self):
        qs = Team.objects.select_related("tournament", "tournament__settings")
        user = self.request.user
        if user and user.is_authenticated and not is_platform_admin(user):
            qs = qs.filter(organizer_visible_tournaments_q(user, prefix="tournament")).distinct()
        elif not (user and user.is_authenticated):
            qs = qs.filter(tournament__approval_status=Tournament.ApprovalStatus.APPROVED)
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
                | Q(purchased_players__full_name__icontains=search)
                | Q(purchased_players__player_code__icontains=search)
            ).distinct()
        return qs

    def perform_create(self, serializer):
        tournament = serializer.validated_data["tournament"]
        if not user_can_access_tournament(self.request.user, tournament):
            raise drf_serializers.ValidationError(
                {"detail": "You do not have permission to manage teams for this tournament."}
            )
        if tournament.approval_status != Tournament.ApprovalStatus.APPROVED:
            raise drf_serializers.ValidationError(
                {
                    "detail": "Your tournament is awaiting administrator approval. Team registration and auction features will become available after approval."
                }
            )
        if not self.request.FILES.get("logo") and not serializer.validated_data.get("logo"):
            raise drf_serializers.ValidationError({"logo": ["Team logo/photo is mandatory."]})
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
        # Keep remaining purse consistent when organizer edits total_purse (without resetting squads)
        team.recalculate_financials()
        try:
            from apps.auction.services.engine import broadcast_auction_state

            broadcast_auction_state(team.tournament_id)
        except Exception:
            pass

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

    @action(detail=True, methods=["get"], url_path="pdf")
    def export_pdf(self, request, pk=None):
        from apps.tournaments.reports import export_single_team_pdf

        team = self.get_object()
        return export_single_team_pdf(team)

    @action(detail=True, methods=["post"], url_path="pre-purchase")
    def pre_purchase(self, request, pk=None):
        """Pre-purchase / assign a registered player to a team before the live auction."""
        player_id = request.data.get("player_id")
        raw_amount = request.data.get("amount")
        if not player_id:
            return Response({"detail": "Please select a player to pre-purchase."}, status=status.HTTP_400_BAD_REQUEST)
        if raw_amount in (None, ""):
            return Response({"detail": "Please enter a purchase amount."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            amount = Decimal(str(raw_amount))
        except Exception:
            return Response({"detail": "Purchase amount must be a valid number."}, status=status.HTTP_400_BAD_REQUEST)
        if amount < 0:
            return Response({"detail": "Purchase amount cannot be negative."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            team = Team.objects.select_for_update().select_related("tournament", "tournament__settings").get(pk=pk)
            if not user_can_access_tournament(request.user, team.tournament):
                return Response(
                    {"detail": "You do not have permission to manage teams for this tournament."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if team.registration_status != Team.RegistrationStatus.APPROVED:
                return Response(
                    {"detail": "Approve this team first before pre-purchasing players."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            player = (
                Player.objects.select_for_update()
                .filter(pk=player_id, tournament=team.tournament)
                .first()
            )
            if not player:
                return Response(
                    {"detail": "Player not found in this tournament."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            if player.registration_status != Player.RegistrationStatus.APPROVED:
                return Response(
                    {"detail": "Only approved players can be pre-purchased."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if player.auction_status == Player.AuctionStatus.SOLD or player.sold_to_team_id is not None:
                owner = player.sold_to_team.name if player.sold_to_team else "another team"
                return Response(
                    {"detail": f"{player.full_name} is already owned by {owner} and cannot be purchased again."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if player.auction_status == Player.AuctionStatus.ON_BLOCK:
                return Response(
                    {"detail": f"{player.full_name} is currently on the live auction block."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            settings_obj = getattr(team.tournament, "settings", None)
            max_squad = settings_obj.max_squad_size if settings_obj else 25
            team.recalculate_financials()
            if team.players_purchased >= max_squad:
                return Response(
                    {"detail": f"{team.name} has already reached maximum squad size ({max_squad})."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if amount > team.remaining_purse:
                sym = team.tournament.currency_symbol
                return Response(
                    {
                        "detail": (
                            f"Insufficient remaining budget. {team.name} has {sym}{team.remaining_purse:,.0f} "
                            f"remaining, cannot deduct {sym}{amount:,.0f}."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            player.auction_status = Player.AuctionStatus.SOLD
            player.sold_to_team = team
            player.sold_price = amount
            player.sold_at = timezone.now()
            player.is_pre_purchased = True
            player.save(
                update_fields=[
                    "auction_status",
                    "sold_to_team",
                    "sold_price",
                    "sold_at",
                    "is_pre_purchased",
                ]
            )

            TeamSquadEntry.objects.update_or_create(
                player=player,
                defaults={
                    "tournament": team.tournament,
                    "team": team,
                    "purchase_price": amount,
                    "round_number": 0,
                },
            )
            team.recalculate_financials()

        try:
            from apps.auction.services.engine import broadcast_auction_state

            broadcast_auction_state(team.tournament_id)
        except Exception:
            pass

        return Response(
            {
                "detail": f"{player.full_name} pre-purchased by {team.name} for {team.tournament.currency_symbol}{amount:,.0f}.",
                "team": TeamDetailSerializer(team, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="remove-pre-purchase")
    def remove_pre_purchase(self, request, pk=None):
        """Releases a pre-purchased player back to the available pool and refunds the team's purse."""
        player_id = request.data.get("player_id")
        if not player_id:
            return Response({"detail": "player_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            team = Team.objects.select_for_update().select_related("tournament").get(pk=pk)
            if not user_can_access_tournament(request.user, team.tournament):
                return Response(
                    {"detail": "You do not have permission to manage teams for this tournament."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            player = (
                Player.objects.select_for_update()
                .filter(pk=player_id, tournament=team.tournament, sold_to_team=team)
                .first()
            )
            if not player:
                return Response(
                    {"detail": "Player is not assigned to this team."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            if not player.is_pre_purchased:
                return Response(
                    {"detail": "Only pre-purchased players can be removed here. Use Undo for live auction sales."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            TeamSquadEntry.objects.filter(player=player).delete()
            player.auction_status = Player.AuctionStatus.UPCOMING
            player.sold_to_team = None
            player.sold_price = None
            player.sold_at = None
            player.is_pre_purchased = False
            player.save(
                update_fields=[
                    "auction_status",
                    "sold_to_team",
                    "sold_price",
                    "sold_at",
                    "is_pre_purchased",
                ]
            )
            team.recalculate_financials()

        try:
            from apps.auction.services.engine import broadcast_auction_state

            broadcast_auction_state(team.tournament_id)
        except Exception:
            pass

        return Response(
            {
                "detail": f"{player.full_name} removed from {team.name} and budget restored.",
                "team": TeamDetailSerializer(team, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


class PublicTeamRegistrationView(APIView):
    permission_classes = [permissions.AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, token):
        tournament = get_object_or_404(Tournament, team_registration_token=token)
        if tournament.approval_status != Tournament.ApprovalStatus.APPROVED:
            return Response(
                {
                    "detail": "This tournament is awaiting administrator approval. Team registration will become available after approval."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        errors = {}
        name = (request.data.get("name") or "").strip()
        short_name = (request.data.get("short_name") or "").strip()
        owner_name = (request.data.get("owner_name") or "").strip()
        phone = (request.data.get("phone") or "").strip()
        email = (request.data.get("email") or "").strip()
        city = (request.data.get("city") or "").strip()
        logo = request.FILES.get("logo")

        if not name:
            errors["name"] = ["Team name is required."]
        if not short_name:
            errors["short_name"] = ["Team short name (e.g. CSK, RCB, MI) is required."]
        if not owner_name:
            errors["owner_name"] = ["Owner name is required."]
        if not phone or not phone.isdigit() or len(phone) != 10:
            errors["phone"] = ["Contact phone number must be exactly 10 digits (numbers only)."]
        if not email:
            errors["email"] = ["Email address is required."]
        if not city:
            errors["city"] = ["City is required."]
        if not logo:
            errors["logo"] = ["Team logo is required."]

        if errors:
            first_msg = next(iter(errors.values()))[0]
            return Response({"detail": first_msg, **errors}, status=status.HTTP_400_BAD_REQUEST)

        serializer = PublicTeamRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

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
                "detail": "Team registration successful! Thank you for registering for the tournament.",
                "team": TeamSerializer(team, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )
