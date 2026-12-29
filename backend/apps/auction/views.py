from decimal import Decimal
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.auction.models import AuctionEvent, AuctionSession
from apps.auction.services import engine
from apps.auction.services.demo import (
    get_or_create_public_demo_tournament,
    get_or_create_user_demo_tournament,
    reset_demo_tournament,
)
from apps.tournaments.models import Tournament
from apps.tournaments.serializers import TournamentSerializer
from apps.users.permissions import IsOperatorOrAbove, IsOrganizerOrAdmin, user_can_access_tournament


class AuctionStateView(APIView):
    """Public read-only live auction state (for LED Display & initial load)."""

    permission_classes = [permissions.AllowAny]

    def get(self, request, tournament_id):
        try:
            tournament = Tournament.objects.select_related("organization").get(pk=tournament_id)
            if request.user and request.user.is_authenticated:
                if not user_can_access_tournament(request.user, tournament):
                    return Response(
                        {"detail": "You do not have permission to access this tournament's auction."},
                        status=status.HTTP_403_FORBIDDEN,
                    )
            elif tournament.approval_status != Tournament.ApprovalStatus.APPROVED:
                return Response(
                    {"detail": "Tournament not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            state = engine.get_full_auction_state(tournament_id)
            return Response(state)
        except Tournament.DoesNotExist:
            return Response({"detail": "Tournament not found."}, status=status.HTTP_404_NOT_FOUND)


class AuctionActionBaseView(APIView):
    permission_classes = [IsOperatorOrAbove]

    def _check_tournament_access(self, request, tournament_id):
        tournament = Tournament.objects.select_related("organization").filter(pk=tournament_id).first()
        if tournament is None:
            return Response({"detail": "Tournament not found."}, status=status.HTTP_404_NOT_FOUND)
        if not user_can_access_tournament(request.user, tournament):
            return Response(
                {"detail": "You do not have permission to control this tournament's auction."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return None

    def handle_action(self, fn, *args, **kwargs):
        request = getattr(self, "request", None)
        if request is not None and args:
            denied = self._check_tournament_access(request, args[0])
            if denied is not None:
                return denied
        try:
            state = fn(*args, **kwargs)
            return Response(state)
        except Tournament.DoesNotExist:
            return Response({"detail": "Tournament not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


class StartAuctionView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.start_auction, tournament_id, operator=request.user)


class PauseAuctionView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.pause_auction, tournament_id, operator=request.user)


class EndAuctionView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.end_auction, tournament_id, operator=request.user)


class SelectPlayerView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        player_id = request.data.get("player_id")
        if not player_id:
            return Response({"detail": "player_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        return self.handle_action(
            engine.select_player, tournament_id, int(player_id), operator=request.user
        )


class NextPlayerView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        mode = request.data.get("mode")
        category_id = request.data.get("category_id")
        return self.handle_action(
            engine.next_player,
            tournament_id,
            mode=mode,
            category_id=int(category_id) if category_id else None,
            operator=request.user,
        )


class PlaceBidView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        team_id = request.data.get("team_id")
        if not team_id:
            return Response({"detail": "team_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        amount = request.data.get("amount")
        custom_amount = Decimal(str(amount)) if amount not in (None, "") else None
        return self.handle_action(
            engine.place_bid,
            tournament_id,
            int(team_id),
            custom_amount=custom_amount,
            operator=request.user,
        )


class AdjustBidView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        direction = (request.data.get("direction") or "UP").upper()
        step = request.data.get("step")
        custom_step = Decimal(str(step)) if step not in (None, "") else None
        return self.handle_action(
            engine.adjust_bid,
            tournament_id,
            direction,
            custom_step=custom_step,
            operator=request.user,
        )


class MarkSoldView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.mark_sold, tournament_id, operator=request.user)


class MarkUnsoldView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.mark_unsold, tournament_id, operator=request.user)


class SkipPlayerView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.skip_player, tournament_id, operator=request.user)


class ReauctionUnsoldView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        player_id = request.data.get("player_id")
        auto_load = bool(request.data.get("auto_load", False))
        return self.handle_action(
            engine.reauction_unsold,
            tournament_id,
            player_id=int(player_id) if player_id else None,
            operator=request.user,
            auto_load=auto_load,
        )


class ResetAuctionView(AuctionActionBaseView):
    """Restarts a real tournament's auction from the beginning (organizer or admin only)."""

    permission_classes = [IsOrganizerOrAdmin]

    def post(self, request, tournament_id):
        if request.data.get("confirm") != "RESET":
            return Response({"detail": "Type RESET to confirm."}, status=status.HTTP_400_BAD_REQUEST)
        return self.handle_action(engine.reset_auction, tournament_id)


class CorrectPlayerResultView(AuctionActionBaseView):
    """Changes a finished result (sold <-> unsold) from the Players tab (organizer or admin only)."""

    permission_classes = [IsOrganizerOrAdmin]

    def post(self, request, tournament_id):
        try:
            player_id = int(request.data.get("player_id"))
            team_id = request.data.get("team_id")
            team_id = int(team_id) if team_id not in (None, "") else None
            price = request.data.get("price")
            price = Decimal(str(price)) if price not in (None, "") else None
        except (TypeError, ValueError, ArithmeticError):
            return Response(
                {"detail": "Choose a player and team, and enter a valid price."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return self.handle_action(
            engine.correct_player_result,
            tournament_id,
            player_id,
            str(request.data.get("result") or "").upper(),
            team_id=team_id,
            price=price,
            operator=request.user,
        )


class UndoActionView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.undo_last_action, tournament_id, operator=request.user)


class RedoActionView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.redo_last_action, tournament_id, operator=request.user)


class ApplyRTMView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        team_id = request.data.get("team_id")
        if not team_id:
            return Response({"detail": "team_id is required for RTM."}, status=status.HTTP_400_BAD_REQUEST)
        return self.handle_action(
            engine.apply_rtm, tournament_id, int(team_id), operator=request.user
        )


class TimerControlView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        action = request.data.get("action", "start")
        seconds = request.data.get("seconds")
        return self.handle_action(
            engine.timer_control,
            tournament_id,
            action,
            seconds=int(seconds) if seconds is not None else None,
            operator=request.user,
        )


class ClearOverlayView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        return self.handle_action(engine.clear_overlay, tournament_id)


class UpdateDisplaySettingsView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        updates = request.data.get("display_settings")
        if not isinstance(updates, dict):
            updates = request.data if isinstance(request.data, dict) else {}
        return self.handle_action(
            engine.update_display_settings,
            tournament_id,
            updates,
            operator=request.user,
        )


class RandomOrderView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        enabled = request.data.get("enabled")
        if not isinstance(enabled, bool):
            return Response(
                {"detail": "enabled must be true or false."}, status=status.HTTP_400_BAD_REQUEST
            )
        return self.handle_action(
            engine.set_random_order, tournament_id, enabled, operator=request.user
        )


class UpdateBidIncrementView(AuctionActionBaseView):
    def post(self, request, tournament_id):
        raw_amount = request.data.get("min_bid_increment", request.data.get("amount"))
        if raw_amount in (None, ""):
            return Response(
                {"detail": "Bid increment amount is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            amount = Decimal(str(raw_amount))
        except Exception:
            return Response(
                {"detail": "Please enter a valid numeric bid increment."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return self.handle_action(
            engine.update_bid_increment,
            tournament_id,
            amount,
            operator=request.user,
        )


class MyDemoTournamentView(APIView):
    """Returns the authenticated operator's isolated personal Demo Tournament (or public demo if anonymous)."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        if request.user and request.user.is_authenticated:
            demo = get_or_create_user_demo_tournament(request.user)
        else:
            demo = get_or_create_public_demo_tournament()
        return Response(TournamentSerializer(demo, context={"request": request}).data)


class ResetDemoAuctionView(AuctionActionBaseView):
    """Resets ONLY the authenticated operator's Demo Tournament back to its fresh initial state."""

    def post(self, request, tournament_id):
        tournament = Tournament.objects.select_related("organization").filter(pk=tournament_id).first()
        if tournament is None:
            return Response({"detail": "Tournament not found."}, status=status.HTTP_404_NOT_FOUND)
        if not tournament.is_demo:
            return Response(
                {"detail": "Reset Demo is only allowed on Demo Tournaments. Real tournament data is protected."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not user_can_access_tournament(request.user, tournament):
            return Response(
                {"detail": "You do not have permission to reset this demo tournament."},
                status=status.HTTP_403_FORBIDDEN,
            )
        # Never allow a non-admin operator to mutate the shared public demo template directly
        if tournament.slug == "cricbid-premier-league-2026-demo" and not (
            request.user.is_superuser or getattr(request.user, "role", None) == "ADMIN"
        ):
            tournament = get_or_create_user_demo_tournament(request.user)
        reset_demo_tournament(tournament, owner_user=request.user)
        state = engine.broadcast_auction_state(tournament.id)
        return Response(state)


class UpdateTeamPurseView(AuctionActionBaseView):
    """Allows operators to edit a team's total purse during the live auction."""

    def post(self, request, tournament_id):
        team_id = request.data.get("team_id")
        raw_purse = request.data.get("total_purse")
        if not team_id:
            return Response({"detail": "team_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        if raw_purse in (None, ""):
            return Response({"detail": "total_purse is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            new_purse = Decimal(str(raw_purse))
        except Exception:
            return Response(
                {"detail": "Please enter a valid numeric purse amount."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return self.handle_action(
            engine.update_team_purse,
            tournament_id,
            int(team_id),
            new_purse,
            operator=request.user,
        )


class AuctionEventsView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, tournament_id):
        session = AuctionSession.objects.filter(tournament_id=tournament_id).first()
        if not session:
            return Response([])
        events = AuctionEvent.objects.filter(session=session).select_related(
            "player", "team", "operator"
        )[:100]
        return Response(
            [
                {
                    "id": ev.id,
                    "event_type": ev.event_type,
                    "note": ev.note,
                    "player_name": ev.player.full_name if ev.player else None,
                    "team_name": ev.team.name if ev.team else None,
                    "operator": ev.operator.username if ev.operator else "System",
                    "previous_value": ev.previous_value,
                    "new_value": ev.new_value,
                    "created_at": ev.created_at.isoformat(),
                }
                for ev in events
            ]
        )
