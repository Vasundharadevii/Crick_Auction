import random
from decimal import Decimal
from typing import Any, Dict, Optional
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models import Count
from django.utils import timezone

from apps.auction.models import AuctionEvent, AuctionSession, Bid, TeamSquadEntry
from apps.auction.services.max_bid import (
    calculate_team_max_bid,
    get_remaining_eligible_pool,
)
from apps.players.models import Player, normalize_player_serial
from apps.teams.models import Team
from apps.tournaments.models import Tournament


def _abs_media(field_file) -> Optional[str]:
    if field_file:
        try:
            return field_file.url
        except Exception:
            return None
    return None


def _serialize_player(player: Optional[Player]) -> Optional[Dict[str, Any]]:
    if not player:
        return None
    formatted_code = normalize_player_serial(player.player_code) or f"{player.id:03d}"
    return {
        "id": player.id,
        "player_code": formatted_code,
        "full_name": player.full_name,
        "photo": _abs_media(player.photo),
        "age": player.age,
        "city": player.city,
        "role": player.role,
        "role_display": player.get_role_display(),
        "batting_style": player.batting_style,
        "batting_style_display": player.get_batting_style_display(),
        "bowling_style": player.bowling_style,
        "bowling_style_display": player.get_bowling_style_display(),
        "is_overseas": player.is_overseas,
        "is_pre_purchased": bool(player.is_pre_purchased),
        "category_id": player.category_id,
        "category_tier": player.category_tier,
        "category_tier_display": player.get_category_tier_display(),
        "category_name": player.get_category_tier_display() if player.category_tier else (player.category.name if player.category else "Silver Player"),
        "category_color": {"STAR": "#38bdf8", "GOLD": "#f59e0b", "SILVER": "#94a3b8"}.get(player.category_tier, "#38bdf8"),
        "base_price": float(player.base_price),
        "experience_years": player.experience_years,
        "matches": player.matches,
        "runs": player.runs,
        "wickets": player.wickets,
        "batting_avg": float(player.batting_avg),
        "strike_rate": float(player.strike_rate),
        "economy_rate": float(player.economy_rate),
        "highest_score": player.highest_score,
        "best_bowling": player.best_bowling,
        "additional_stats": player.additional_stats,
        "auction_status": player.auction_status,
        "sold_price": float(player.sold_price) if player.sold_price is not None else None,
        "sold_to_team_id": player.sold_to_team_id,
        "sold_to_team_name": player.sold_to_team.name if player.sold_to_team else None,
        "sold_to_team_short_name": player.sold_to_team.short_name if player.sold_to_team else None,
        "sold_to_team_logo": _abs_media(player.sold_to_team.logo) if player.sold_to_team else None,
        "auction_order": player.auction_order,
    }


def _compute_live_timer(session: AuctionSession) -> int:
    if not session.timer_running or not session.timer_started_at:
        return int(session.timer_seconds_remaining)
    elapsed = int((timezone.now() - session.timer_started_at).total_seconds())
    return max(0, int(session.timer_seconds_remaining) - elapsed)


def get_full_auction_state(tournament_id: int) -> Dict[str, Any]:
    """
    Returns the complete real-time auction snapshot used by:
    - Live LED Broadcast Display
    - Operator Console
    - WebSocket state broadcasts
    - Browser reload / reconnection recovery
    """
    tournament = Tournament.objects.select_related("settings").get(pk=tournament_id)
    settings_obj = tournament.settings
    session, _ = AuctionSession.objects.get_or_create(
        tournament=tournament,
        defaults={"timer_seconds_remaining": settings_obj.countdown_seconds},
    )

    current_player = (
        Player.objects.select_related("category", "sold_to_team")
        .filter(pk=session.current_player_id)
        .first()
        if session.current_player_id
        else None
    )

    approved_teams = list(
        Team.objects.filter(
            tournament=tournament,
            registration_status=Team.RegistrationStatus.APPROVED,
        ).order_by("name")
    )

    remaining_pool = get_remaining_eligible_pool(
        tournament, exclude_player_id=current_player.id if current_player else None
    )

    # Next increment for current player (consistently uses tournament-level bid increment)
    if current_player:
        if session.highest_bidder_id is None or session.current_bid <= 0:
            next_inc = Decimal("0.00")
            next_bid = Decimal(current_player.base_price)
        else:
            next_inc = settings_obj.get_increment_for_bid(session.current_bid)
            next_bid = session.current_bid + next_inc
    else:
        next_inc = settings_obj.min_bid_increment
        next_bid = settings_obj.default_base_price

    team_states = [
        calculate_team_max_bid(
            team=t,
            settings_obj=settings_obj,
            current_player=current_player,
            remaining_pool=remaining_pool,
            current_bid=session.current_bid,
            highest_bidder_id=session.highest_bidder_id,
            next_bid_amount=next_bid,
        )
        for t in approved_teams
    ]
    team_state_map = {ts["team_id"]: ts for ts in team_states}

    highest_bidder_state = (
        team_state_map.get(session.highest_bidder_id)
        if session.highest_bidder_id
        else None
    )

    approved_players = list(
        Player.objects.filter(
            tournament=tournament,
            registration_status=Player.RegistrationStatus.APPROVED,
        )
        .select_related("category", "sold_to_team")
        .order_by("auction_order", "id")
    )

    total_players = len(approved_players)
    sold_players = [p for p in approved_players if p.auction_status == Player.AuctionStatus.SOLD]
    unsold_players = [p for p in approved_players if p.auction_status == Player.AuctionStatus.UNSOLD]
    upcoming_players = [
        p
        for p in approved_players
        if p.auction_status in (Player.AuctionStatus.UPCOMING, Player.AuctionStatus.SKIPPED)
    ]

    # Current player index in total approved pool
    current_player_index = 0
    if current_player:
        for idx, p in enumerate(approved_players, start=1):
            if p.id == current_player.id:
                current_player_index = idx
                break

    recent_sales = [
        _serialize_player(p)
        for p in sorted(
            sold_players,
            key=lambda x: x.sold_at or x.updated_at,
            reverse=True,
        )[:8]
    ]

    sold_players_ticker = [
        {
            "id": p.id,
            "player_code": normalize_player_serial(p.player_code) or f"{p.id:03d}",
            "full_name": p.full_name,
            "photo": _abs_media(p.photo),
            "team_id": p.sold_to_team_id,
            "team_name": p.sold_to_team.name if p.sold_to_team else "",
            "team_short_name": p.sold_to_team.short_name if p.sold_to_team else "",
            "team_logo": _abs_media(p.sold_to_team.logo) if p.sold_to_team else None,
            "sold_price": float(p.sold_price or 0),
            "is_pre_purchased": bool(p.is_pre_purchased),
        }
        for p in sorted(
            sold_players,
            key=lambda x: x.sold_at or x.updated_at,
            reverse=True,
        )
    ]

    recent_bids = [
        {
            "id": b.id,
            "team_id": b.team_id,
            "team_name": b.team.name,
            "team_logo": _abs_media(b.team.logo),
            "amount": float(b.amount),
            "increment": float(b.increment),
            "created_at": b.created_at.isoformat(),
        }
        for b in Bid.objects.filter(
            session=session,
            player=current_player,
            is_undone=False,
        ).select_related("team")[:10]
    ] if current_player else []

    recent_events = [
        {
            "id": ev.id,
            "event_type": ev.event_type,
            "note": ev.note,
            "player_name": ev.player.full_name if ev.player else None,
            "team_name": ev.team.name if ev.team else None,
            "operator": ev.operator.username if ev.operator else "System",
            "created_at": ev.created_at.isoformat(),
        }
        for ev in AuctionEvent.objects.filter(session=session)
        .select_related("player", "team", "operator")[:20]
    ]

    # Compute Undo / Redo availability flags for live operator toolbar
    if current_player:
        can_undo = Bid.objects.filter(
            session=session, player=current_player, is_undone=False
        ).exists()
        payload = session.last_action_payload if isinstance(session.last_action_payload, dict) else {}
        can_redo = (
            Bid.objects.filter(
                session=session, player=current_player, is_undone=True
            ).exists()
            or (
                session.last_action_type == "UNDO"
                and payload.get("undone_type") in ("SOLD", "UNSOLD")
                and payload.get("player_id") == current_player.id
            )
        )
    else:
        can_undo = AuctionEvent.objects.filter(
            session=session,
            event_type__in=[
                AuctionEvent.EventType.PLAYER_SOLD,
                AuctionEvent.EventType.PLAYER_UNSOLD,
            ],
        ).exists()
        can_redo = False

    return {
        "server_time": timezone.now().isoformat(),
        "tournament": {
            "id": tournament.id,
            "slug": tournament.slug,
            "name": tournament.name,
            "season": tournament.season,
            "logo": _abs_media(tournament.logo),
            "venue": tournament.venue,
            "location": tournament.location,
            "currency": tournament.currency,
            "currency_symbol": tournament.currency_symbol,
            "status": tournament.status,
            "approval_status": tournament.approval_status,
            "is_demo": tournament.is_demo,
        },
        "settings": {
            "auction_mode": settings_obj.auction_mode,
            "team_purse": float(settings_obj.team_purse),
            "squad_size": settings_obj.squad_size,
            "min_squad_size": settings_obj.min_squad_size,
            "max_squad_size": settings_obj.max_squad_size,
            "default_base_price": float(settings_obj.default_base_price),
            "star_base_price": float(settings_obj.star_base_price),
            "gold_base_price": float(settings_obj.gold_base_price),
            "silver_base_price": float(settings_obj.silver_base_price),
            "min_bid_increment": float(settings_obj.min_bid_increment),
            "countdown_seconds": settings_obj.countdown_seconds,
            "reset_timer_on_bid": settings_obj.reset_timer_on_bid,
            "allow_reauction": settings_obj.allow_reauction,
            "unsold_rule": settings_obj.unsold_rule,
            "max_overseas_players": settings_obj.max_overseas_players,
            "role_requirements": settings_obj.role_requirements,
            "display_settings": settings_obj.get_display_settings(),
        },
        "session": {
            "id": session.id,
            "status": session.status,
            "current_round": session.current_round,
            "current_bid": float(session.current_bid),
            "current_bid_increment": float(session.current_bid_increment),
            "next_bid_amount": float(next_bid),
            "next_increment": float(next_inc),
            "timer_seconds_remaining": _compute_live_timer(session),
            "timer_running": session.timer_running,
            "timer_started_at": session.timer_started_at.isoformat() if session.timer_started_at else None,
            "last_action_type": session.last_action_type,
            "last_action_payload": session.last_action_payload,
            "can_undo": can_undo,
            "can_redo": can_redo,
            "updated_at": session.updated_at.isoformat(),
        },
        "current_player": _serialize_player(current_player),
        "highest_bidder": highest_bidder_state,
        "teams": team_states,
        "counts": {
            "total_players": total_players,
            "sold_count": len(sold_players),
            "unsold_count": len(unsold_players),
            "remaining_count": len(upcoming_players),
            "current_player_index": current_player_index,
        },
        "recent_sales": recent_sales,
        "sold_players_ticker": sold_players_ticker,
        "upcoming_preview": [_serialize_player(p) for p in upcoming_players[:6]],
        "current_player_bids": recent_bids,
        "recent_events": recent_events,
    }


def update_team_purse(
    tournament_id: int,
    team_id: int,
    new_total_purse: Decimal,
    operator=None,
) -> Dict[str, Any]:
    """Updates a team's total purse safely without resetting squads or auction history."""
    if new_total_purse is None or new_total_purse < Decimal("0.00"):
        raise ValueError("Team purse cannot be negative.")

    with transaction.atomic():
        session = _get_locked_session(tournament_id)
        team = (
            Team.objects.select_for_update()
            .filter(pk=team_id, tournament_id=tournament_id)
            .first()
        )
        if not team:
            raise ValueError("Team not found in this tournament.")

        team.recalculate_financials()
        if new_total_purse < team.amount_spent:
            sym = session.tournament.currency_symbol
            raise ValueError(
                f"Total purse ({sym}{new_total_purse:,.0f}) cannot be less than amount already spent ({sym}{team.amount_spent:,.0f})."
            )

        old_purse = team.total_purse
        team.total_purse = new_total_purse
        team.remaining_purse = new_total_purse - team.amount_spent
        team.save(update_fields=["total_purse", "remaining_purse", "updated_at"])

        AuctionEvent.objects.create(
            session=session,
            event_type=AuctionEvent.EventType.PURSE_ADJUSTED
            if hasattr(AuctionEvent.EventType, "PURSE_ADJUSTED")
            else AuctionEvent.EventType.BID_PLACED,
            operator=operator,
            team=team,
            old_value={"total_purse": float(old_purse)},
            new_value={"total_purse": float(new_total_purse), "remaining_purse": float(team.remaining_purse)},
            note=f"{team.name} total purse updated from {session.tournament.currency_symbol}{old_purse:,.0f} to {session.tournament.currency_symbol}{new_total_purse:,.0f}.",
        )

    return broadcast_auction_state(tournament_id)


def broadcast_auction_state(tournament_id: int) -> Dict[str, Any]:
    state = get_full_auction_state(tournament_id)
    channel_layer = get_channel_layer()
    if channel_layer is not None:
        async_to_sync(channel_layer.group_send)(
            f"auction_{tournament_id}",
            {"type": "auction_state_update", "state": state},
        )
    return state


def _get_locked_session(tournament_id: int) -> AuctionSession:
    tournament = Tournament.objects.select_related("settings").get(pk=tournament_id)
    session, _ = AuctionSession.objects.get_or_create(
        tournament=tournament,
        defaults={"timer_seconds_remaining": tournament.settings.countdown_seconds},
    )
    # Lock only the AuctionSession row (avoids PostgreSQL FOR UPDATE error on nullable outer joins)
    AuctionSession.objects.select_for_update().get(pk=session.pk)
    return AuctionSession.objects.select_related(
        "tournament", "tournament__settings", "current_player", "highest_bidder"
    ).get(pk=session.pk)


def _ensure_tournament_approved(session: AuctionSession):
    if session.tournament.approval_status != Tournament.ApprovalStatus.APPROVED:
        raise ValueError(
            "This tournament is waiting for Website Admin approval before it can run a live auction."
        )


@transaction.atomic
def start_auction(tournament_id: int, operator=None) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)
    prev = {"status": session.status}
    session.status = AuctionSession.Status.LIVE
    if not session.started_at:
        session.started_at = timezone.now()
    session.last_action_type = "AUCTION_STARTED"
    session.last_action_payload = {}
    session.save()

    session.tournament.status = Tournament.Status.LIVE
    session.tournament.save(update_fields=["status"])

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.AUCTION_STARTED,
        operator=operator,
        previous_value=prev,
        new_value={"status": session.status},
        note="Live auction started.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def pause_auction(tournament_id: int, operator=None) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    prev = {"status": session.status}
    session.status = AuctionSession.Status.PAUSED
    session.timer_running = False
    session.timer_started_at = None
    session.last_action_type = "AUCTION_PAUSED"
    session.last_action_payload = {}
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.AUCTION_PAUSED,
        operator=operator,
        previous_value=prev,
        new_value={"status": session.status},
        note="Live auction paused.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def end_auction(tournament_id: int, operator=None) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    prev = {"status": session.status}
    if session.current_player and session.current_player.auction_status == Player.AuctionStatus.ON_BLOCK:
        session.current_player.auction_status = Player.AuctionStatus.UPCOMING
        session.current_player.save(update_fields=["auction_status"])

    session.status = AuctionSession.Status.COMPLETED
    session.current_player = None
    session.highest_bidder = None
    session.current_bid = Decimal("0.00")
    session.current_bid_increment = Decimal("0.00")
    session.timer_running = False
    session.ended_at = timezone.now()
    session.last_action_type = "AUCTION_ENDED"
    session.last_action_payload = {}
    session.save()

    session.tournament.status = Tournament.Status.COMPLETED
    session.tournament.save(update_fields=["status"])

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.AUCTION_ENDED,
        operator=operator,
        previous_value=prev,
        new_value={"status": session.status},
        note="Auction ended and finalized.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def select_player(tournament_id: int, player_id: int, operator=None) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)
    if session.status == AuctionSession.Status.NOT_STARTED:
        session.status = AuctionSession.Status.LIVE
        session.started_at = timezone.now()
        session.tournament.status = Tournament.Status.LIVE
        session.tournament.save(update_fields=["status"])

    player = Player.objects.select_for_update().get(
        pk=player_id,
        tournament_id=tournament_id,
        registration_status=Player.RegistrationStatus.APPROVED,
    )
    if player.auction_status == Player.AuctionStatus.SOLD:
        raise ValueError(f"{player.full_name} is already SOLD.")

    # Return previously active ON_BLOCK player back to UPCOMING
    if session.current_player and session.current_player_id != player.id:
        if session.current_player.auction_status == Player.AuctionStatus.ON_BLOCK:
            session.current_player.auction_status = Player.AuctionStatus.UPCOMING
            session.current_player.save(update_fields=["auction_status"])

    prev_player_name = session.current_player.full_name if session.current_player else None
    player.auction_status = Player.AuctionStatus.ON_BLOCK
    player.save(update_fields=["auction_status"])

    session.current_player = player
    session.current_bid = Decimal("0.00")
    session.current_bid_increment = Decimal("0.00")
    session.highest_bidder = None
    session.timer_seconds_remaining = 0
    session.timer_running = False
    session.timer_started_at = None
    session.last_action_type = "PLAYER_SELECTED"
    session.last_action_payload = {"player_id": player.id, "player_name": player.full_name}
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.PLAYER_SELECTED,
        operator=operator,
        player=player,
        previous_value={"player": prev_player_name},
        new_value={"player_id": player.id, "base_price": float(player.base_price)},
        note=f"Selected {player.full_name} ({player.player_code}) onto auction block.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def next_player(
    tournament_id: int,
    mode: Optional[str] = None,
    category_id: Optional[int] = None,
    operator=None,
) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)
    settings_obj = session.tournament.settings
    effective_mode = mode or settings_obj.auction_mode

    qs = Player.objects.filter(
        tournament_id=tournament_id,
        registration_status=Player.RegistrationStatus.APPROVED,
        auction_status__in=[Player.AuctionStatus.UPCOMING, Player.AuctionStatus.SKIPPED],
    )
    if session.current_player_id:
        qs = qs.exclude(pk=session.current_player_id)
    if category_id:
        qs = qs.filter(category_id=category_id)

    candidates = list(qs.select_related("category"))
    if not candidates:
        raise ValueError("No remaining upcoming players in the queue. Try re-auctioning unsold players or ending the auction.")

    # Players already brought on stage without being sold return to the queue. Keep them behind
    # everyone shown fewer times, so repeated "New Player" clicks move through the whole queue
    # instead of bouncing between the first two players.
    times_shown = dict(
        AuctionEvent.objects.filter(
            session=session,
            event_type=AuctionEvent.EventType.PLAYER_SELECTED,
            player__in=qs,
        )
        .order_by()
        .values("player_id")
        .annotate(n=Count("id"))
        .values_list("player_id", "n")
    )
    fewest = min(times_shown.get(p.id, 0) for p in candidates)
    candidates = [p for p in candidates if times_shown.get(p.id, 0) == fewest]

    if effective_mode == "RANDOM":
        chosen = random.choice(candidates)
    elif effective_mode == "CATEGORY_WISE":
        candidates.sort(
            key=lambda p: (
                p.category.display_order if p.category else 999,
                p.auction_order,
                p.id,
            )
        )
        chosen = candidates[0]
    else:
        candidates.sort(key=lambda p: (p.auction_order, p.id))
        chosen = candidates[0]

    return select_player(tournament_id, chosen.id, operator=operator)


@transaction.atomic
def place_bid(
    tournament_id: int,
    team_id: int,
    custom_amount: Optional[Decimal] = None,
    operator=None,
) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)
    if session.status != AuctionSession.Status.LIVE:
        raise ValueError(
            f"Cannot place a bid while the auction is {session.status.replace('_', ' ').lower()}. Start or resume the auction first."
        )
    if not session.current_player:
        raise ValueError("No player is currently on the auction block.")

    player = session.current_player
    if player.auction_status != Player.AuctionStatus.ON_BLOCK:
        raise ValueError("Bidding is closed because this player is no longer on the block.")
    settings_obj = session.tournament.settings
    team = Team.objects.select_for_update().get(
        pk=team_id,
        tournament_id=tournament_id,
        registration_status=Team.RegistrationStatus.APPROVED,
    )

    if session.highest_bidder_id == team.id:
        raise ValueError(f"{team.name} is already the highest bidder.")

    if session.highest_bidder_id is None or session.current_bid <= 0:
        default_next_bid = Decimal(player.base_price)
        bid_amount = Decimal(str(custom_amount)) if custom_amount is not None else default_next_bid
        if bid_amount < Decimal(player.base_price):
            raise ValueError(
                f"Opening bid ({session.tournament.currency_symbol}{bid_amount:,.0f}) cannot be lower than "
                f"base price ({session.tournament.currency_symbol}{player.base_price:,.0f})."
            )
    else:
        default_inc = settings_obj.get_increment_for_bid(session.current_bid)
        default_next_bid = session.current_bid + default_inc
        bid_amount = Decimal(str(custom_amount)) if custom_amount is not None else default_next_bid
        # Flexible bid increase: allow ANY amount strictly greater than current bid (no rigid fixed-step lock!)
        if bid_amount <= session.current_bid:
            raise ValueError(
                f"New bid ({session.tournament.currency_symbol}{bid_amount:,.0f}) must be higher than "
                f"current bid ({session.tournament.currency_symbol}{session.current_bid:,.0f})."
            )

    # Backend-validated max bid check!
    remaining_pool = get_remaining_eligible_pool(session.tournament, exclude_player_id=player.id)
    calc = calculate_team_max_bid(
        team=team,
        settings_obj=settings_obj,
        current_player=player,
        remaining_pool=remaining_pool,
        current_bid=session.current_bid,
        highest_bidder_id=session.highest_bidder_id,
        next_bid_amount=bid_amount,
    )
    if not calc["can_bid"]:
        raise ValueError(calc["ineligible_reason"] or f"{team.name} cannot bid {bid_amount}.")

    prev = {
        "current_bid": float(session.current_bid),
        "highest_bidder_id": session.highest_bidder_id,
    }
    actual_increment = (
        bid_amount - session.current_bid if session.current_bid > 0 else Decimal("0.00")
    )

    # Clear any previously undone redo branch once a fresh bid is placed
    Bid.objects.filter(session=session, player=player, is_undone=True).delete()

    Bid.objects.create(
        session=session,
        player=player,
        team=team,
        amount=bid_amount,
        increment=actual_increment,
        round_number=session.current_round,
        placed_by=operator,
    )

    session.current_bid = bid_amount
    session.current_bid_increment = actual_increment
    session.highest_bidder = team
    session.timer_running = False
    session.timer_started_at = None
    session.last_action_type = "BID"
    session.last_action_payload = {
        "team_id": team.id,
        "team_name": team.name,
        "amount": float(bid_amount),
        "increment": float(actual_increment),
    }
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.BID_PLACED,
        operator=operator,
        player=player,
        team=team,
        previous_value=prev,
        new_value={"current_bid": float(bid_amount), "team_id": team.id},
        note=f"{team.name} bid {session.tournament.currency_symbol}{bid_amount:,.0f} for {player.full_name}.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def adjust_bid(
    tournament_id: int,
    direction: str,
    custom_step: Optional[Decimal] = None,
    operator=None,
) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)
    if session.status != AuctionSession.Status.LIVE:
        raise ValueError(
            f"Cannot adjust bids while the auction is {session.status.replace('_', ' ').lower()}. Start or resume the auction first."
        )
    if not session.current_player or not session.highest_bidder:
        raise ValueError("Select a bidding team first before adjusting the current bid.")
    if session.current_player.auction_status != Player.AuctionStatus.ON_BLOCK:
        raise ValueError("Bidding is closed because this player is no longer on the block.")

    settings_obj = session.tournament.settings
    player = session.current_player
    team = session.highest_bidder
    if custom_step is not None and Decimal(str(custom_step)) > 0:
        step = Decimal(str(custom_step))
    else:
        step = settings_obj.get_increment_for_bid(session.current_bid)

    if direction == "UP":
        new_amount = session.current_bid + step
        remaining_pool = get_remaining_eligible_pool(session.tournament, exclude_player_id=player.id)
        # Validate against max bid (passing highest_bidder_id=None to check affordability for current leader)
        calc = calculate_team_max_bid(
            team=team,
            settings_obj=settings_obj,
            current_player=player,
            remaining_pool=remaining_pool,
            current_bid=session.current_bid,
            highest_bidder_id=None,
            next_bid_amount=new_amount,
        )
        if not calc["can_bid"]:
            raise ValueError(calc["ineligible_reason"])
    elif direction == "DOWN":
        new_amount = max(Decimal(player.base_price), session.current_bid - step)
        if new_amount == session.current_bid:
            raise ValueError("Bid is already at player's base price.")
    else:
        raise ValueError("Direction must be UP or DOWN.")

    prev_bid = float(session.current_bid)
    delta = new_amount - session.current_bid

    # Clear any previously undone redo branch once bid is manually adjusted
    Bid.objects.filter(session=session, player=player, is_undone=True).delete()

    Bid.objects.create(
        session=session,
        player=player,
        team=team,
        amount=new_amount,
        increment=abs(delta),
        round_number=session.current_round,
        placed_by=operator,
    )

    session.current_bid = new_amount
    session.current_bid_increment = abs(delta)
    session.last_action_type = "BID"
    session.last_action_payload = {
        "team_id": team.id,
        "team_name": team.name,
        "amount": float(new_amount),
        "increment": float(abs(delta)),
    }
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.BID_ADJUSTED,
        operator=operator,
        player=player,
        team=team,
        previous_value={"current_bid": prev_bid},
        new_value={"current_bid": float(new_amount)},
        note=f"Bid adjusted {direction} to {session.tournament.currency_symbol}{new_amount:,.0f}.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def mark_sold(tournament_id: int, operator=None) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    if not session.current_player:
        raise ValueError("No player is currently on the block.")
    if not session.highest_bidder or session.current_bid <= 0:
        raise ValueError("Cannot mark SOLD without a valid bidding team.")

    player = Player.objects.select_for_update().get(pk=session.current_player_id)
    team = Team.objects.select_for_update().get(pk=session.highest_bidder_id)
    settings_obj = session.tournament.settings
    final_price = Decimal(session.current_bid)

    # Final backend validation before committing sale
    remaining_pool = get_remaining_eligible_pool(session.tournament, exclude_player_id=player.id)
    calc = calculate_team_max_bid(
        team=team,
        settings_obj=settings_obj,
        current_player=player,
        remaining_pool=remaining_pool,
        current_bid=final_price,
        highest_bidder_id=None,
        next_bid_amount=final_price,
    )
    if not calc["can_bid"]:
        raise ValueError(f"Sale blocked by budget/squad validation: {calc['ineligible_reason']}")

    player.auction_status = Player.AuctionStatus.SOLD
    player.sold_to_team = team
    player.sold_price = final_price
    player.sold_at = timezone.now()
    player.save(update_fields=["auction_status", "sold_to_team", "sold_price", "sold_at"])

    TeamSquadEntry.objects.update_or_create(
        player=player,
        defaults={
            "tournament": session.tournament,
            "team": team,
            "purchase_price": final_price,
            "round_number": session.current_round,
        },
    )

    team.recalculate_financials()

    sold_payload = {
        "player": _serialize_player(player),
        "team": {
            "id": team.id,
            "name": team.name,
            "short_name": team.short_name,
            "logo": _abs_media(team.logo),
            "primary_color": team.primary_color,
            "remaining_purse": float(team.remaining_purse),
            "players_purchased": team.players_purchased,
        },
        "final_price": float(final_price),
        "timestamp": timezone.now().isoformat(),
    }

    session.current_player = None
    session.highest_bidder = None
    session.current_bid = Decimal("0.00")
    session.current_bid_increment = Decimal("0.00")
    session.timer_running = False
    session.last_action_type = "SOLD"
    session.last_action_payload = sold_payload
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.PLAYER_SOLD,
        operator=operator,
        player=player,
        team=team,
        previous_value={"auction_status": "ON_BLOCK"},
        new_value={"sold_price": float(final_price), "team_id": team.id},
        note=f"SOLD! {player.full_name} sold to {team.name} for {session.tournament.currency_symbol}{final_price:,.0f}.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def mark_unsold(tournament_id: int, operator=None) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    if not session.current_player:
        raise ValueError("No player is currently on the block.")

    player = Player.objects.select_for_update().get(pk=session.current_player_id)
    player.auction_status = Player.AuctionStatus.UNSOLD
    player.save(update_fields=["auction_status"])

    unsold_payload = {
        "player": _serialize_player(player),
        "round": session.current_round,
        "timestamp": timezone.now().isoformat(),
    }

    session.current_player = None
    session.highest_bidder = None
    session.current_bid = Decimal("0.00")
    session.current_bid_increment = Decimal("0.00")
    session.timer_running = False
    session.last_action_type = "UNSOLD"
    session.last_action_payload = unsold_payload
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.PLAYER_UNSOLD,
        operator=operator,
        player=player,
        previous_value={"auction_status": "ON_BLOCK"},
        new_value={"auction_status": "UNSOLD"},
        note=f"UNSOLD: {player.full_name} ({player.player_code}).",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def skip_player(tournament_id: int, operator=None) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    if not session.current_player:
        raise ValueError("No player is currently on the block.")

    player = Player.objects.select_for_update().get(pk=session.current_player_id)
    player.auction_status = Player.AuctionStatus.SKIPPED
    player.save(update_fields=["auction_status"])

    session.current_player = None
    session.highest_bidder = None
    session.current_bid = Decimal("0.00")
    session.current_bid_increment = Decimal("0.00")
    session.timer_running = False
    session.last_action_type = "SKIPPED"
    session.last_action_payload = {"player_name": player.full_name}
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.PLAYER_SKIPPED,
        operator=operator,
        player=player,
        previous_value={"auction_status": "ON_BLOCK"},
        new_value={"auction_status": "SKIPPED"},
        note=f"Skipped {player.full_name} for later.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def reauction_unsold(
    tournament_id: int,
    player_id: Optional[int] = None,
    operator=None,
    auto_load: bool = False,
) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)
    settings_obj = session.tournament.settings
    if not settings_obj.allow_reauction or settings_obj.unsold_rule == "NO_REAUCTION":
        raise ValueError("Re-auction of unsold players is disabled in tournament settings.")

    qs = Player.objects.filter(
        tournament_id=tournament_id,
        registration_status=Player.RegistrationStatus.APPROVED,
        auction_status=Player.AuctionStatus.UNSOLD,
    ).order_by("id")
    if player_id:
        qs = qs.filter(pk=player_id)

    players = list(qs)
    if not players:
        raise ValueError("No unsold players available for re-auction.")

    for p in players:
        if settings_obj.unsold_rule == "REAUCTION_HALF_BASE":
            p.base_price = max(Decimal("1000.00"), (p.base_price / Decimal("2")).quantize(Decimal("1")))
        p.auction_status = Player.AuctionStatus.UPCOMING
        p.save(update_fields=["auction_status", "base_price"])

    if not player_id:
        session.current_round += 1

    # Re-open completed/not-started auction automatically when launching a re-auction round
    if session.status in (AuctionSession.Status.COMPLETED, AuctionSession.Status.NOT_STARTED):
        session.status = AuctionSession.Status.LIVE
        if session.tournament.status != Tournament.Status.LIVE:
            session.tournament.status = Tournament.Status.LIVE
            session.tournament.save(update_fields=["status"])

    loaded_player = None
    if auto_load and session.current_player is None and players:
        loaded_player = random.choice(players) if settings_obj.auction_mode == "RANDOM" else players[0]
        loaded_player.auction_status = Player.AuctionStatus.ON_BLOCK
        loaded_player.save(update_fields=["auction_status"])
        session.current_player = loaded_player
        session.highest_bidder = None
        session.current_bid = Decimal("0.00")
        session.current_bid_increment = Decimal("0.00")
        session.timer_seconds_remaining = settings_obj.countdown_seconds
        session.timer_running = False
        session.timer_started_at = None
        AuctionEvent.objects.create(
            session=session,
            event_type=AuctionEvent.EventType.PLAYER_SELECTED,
            operator=operator,
            player=loaded_player,
            new_value={"player_id": loaded_player.id, "base_price": float(loaded_player.base_price)},
            note=f"Selected {loaded_player.full_name} ({loaded_player.player_code}) onto auction block.",
        )

    session.last_action_type = "REAUCTION"
    session.last_action_payload = {
        "count": len(players),
        "round": session.current_round,
        "loaded_player": loaded_player.full_name if loaded_player else None,
    }
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.PLAYER_REAUCTIONED,
        operator=operator,
        player=loaded_player or (players[0] if len(players) == 1 else None),
        new_value={"reauctioned_count": len(players), "round": session.current_round},
        note=f"Moved {len(players)} unsold player(s) back to queue (Round {session.current_round}).",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def reset_auction(tournament_id: int) -> Dict[str, Any]:
    """
    Restarts a real tournament's auction from the beginning: clears every live sale, bid and event.
    Teams, players, payments and pre-purchased (retained) players are kept.
    """
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)
    tournament = session.tournament
    if tournament.is_demo:
        raise ValueError("Use Reset Demo for demo tournaments.")

    auctioned = Player.objects.filter(tournament=tournament, is_pre_purchased=False)
    TeamSquadEntry.objects.filter(tournament=tournament, player__in=auctioned).delete()
    Bid.objects.filter(session=session).delete()
    # Keep only the pre-purchase records
    AuctionEvent.objects.filter(session=session).exclude(player__is_pre_purchased=True).delete()
    auctioned.update(
        auction_status=Player.AuctionStatus.UPCOMING,
        sold_to_team=None,
        sold_price=None,
        sold_at=None,
    )
    for team in Team.objects.select_for_update().filter(tournament=tournament):
        team.recalculate_financials()

    session.status = AuctionSession.Status.NOT_STARTED
    session.current_round = 1
    session.current_player = None
    session.highest_bidder = None
    session.current_bid = Decimal("0.00")
    session.current_bid_increment = Decimal("0.00")
    session.timer_seconds_remaining = tournament.settings.countdown_seconds
    session.timer_running = False
    session.timer_started_at = None
    session.last_action_type = "NONE"
    session.last_action_payload = {}
    session.started_at = None
    session.ended_at = None
    session.save()

    if tournament.status in (Tournament.Status.LIVE, Tournament.Status.COMPLETED):
        tournament.status = Tournament.Status.AUCTION_READY
        tournament.save(update_fields=["status"])
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def correct_player_result(
    tournament_id: int,
    player_id: int,
    result: str,
    team_id: Optional[int] = None,
    price: Optional[Decimal] = None,
    operator=None,
) -> Dict[str, Any]:
    """
    Corrects one player's recorded result outside the live auction: SOLD -> UNSOLD, or UNSOLD -> SOLD.
    The squad and purse of the team involved are updated with it; nothing else is touched.
    """
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)
    tournament = session.tournament
    sym = tournament.currency_symbol

    player = Player.objects.select_for_update().filter(pk=player_id, tournament=tournament).first()
    if not player:
        raise ValueError("Player not found in this tournament.")
    if player.id == session.current_player_id or player.auction_status == Player.AuctionStatus.ON_BLOCK:
        raise ValueError(f"{player.full_name} is on the live auction block. Finish or skip them there first.")

    if result == Player.AuctionStatus.UNSOLD:
        if player.auction_status != Player.AuctionStatus.SOLD:
            raise ValueError(f"{player.full_name} is not sold. Refresh the page to see the latest status.")
        if player.is_pre_purchased:
            raise ValueError(f"{player.full_name} was pre-purchased. Release them from the Teams tab instead.")
        team = Team.objects.select_for_update().filter(pk=player.sold_to_team_id).first()
        old_price = player.sold_price or Decimal("0.00")
        TeamSquadEntry.objects.filter(player=player).delete()
        player.auction_status = Player.AuctionStatus.UNSOLD
        player.sold_to_team = None
        player.sold_price = None
        player.sold_at = None
        event_type = AuctionEvent.EventType.PLAYER_UNSOLD
        previous = {"auction_status": "SOLD", "team_id": team.id if team else None, "sold_price": float(old_price)}
        new_value = {"auction_status": "UNSOLD", "correction": True}
        note = f"CORRECTION: {player.full_name} changed to UNSOLD" + (
            f"; {sym}{old_price:,.0f} returned to {team.name}." if team else "."
        )
    elif result == Player.AuctionStatus.SOLD:
        if player.auction_status != Player.AuctionStatus.UNSOLD:
            raise ValueError(f"{player.full_name} is not unsold. Refresh the page to see the latest status.")
        if player.registration_status != Player.RegistrationStatus.APPROVED:
            raise ValueError("Only approved players can be marked sold.")
        if price is None or not price.is_finite() or price <= 0:
            raise ValueError("Enter a sold price greater than zero.")
        team = Team.objects.select_for_update().filter(
            pk=team_id, tournament=tournament, registration_status=Team.RegistrationStatus.APPROVED
        ).first()
        if not team:
            raise ValueError("Select an approved team from this tournament.")
        squad = team.purchased_players.filter(auction_status=Player.AuctionStatus.SOLD)
        max_squad = tournament.settings.max_squad_size
        if squad.count() >= max_squad:
            raise ValueError(f"{team.name} already has the maximum squad size ({max_squad}).")
        available = team.total_purse - sum((p.sold_price or Decimal("0.00") for p in squad), Decimal("0.00"))
        if price > available:
            raise ValueError(f"{team.name} has only {sym}{max(available, Decimal(0)):,.0f} left.")
        player.auction_status = Player.AuctionStatus.SOLD
        player.sold_to_team = team
        player.sold_price = price
        player.sold_at = timezone.now()
        TeamSquadEntry.objects.update_or_create(
            player=player,
            defaults={
                "tournament": tournament,
                "team": team,
                "purchase_price": price,
                "round_number": session.current_round,
            },
        )
        event_type = AuctionEvent.EventType.PLAYER_SOLD
        previous = {"auction_status": "UNSOLD"}
        new_value = {"sold_price": float(price), "team_id": team.id, "correction": True}
        note = f"CORRECTION: {player.full_name} changed to SOLD to {team.name} for {sym}{price:,.0f}."
    else:
        raise ValueError("Result must be SOLD or UNSOLD.")

    player.save(update_fields=["auction_status", "sold_to_team", "sold_price", "sold_at"])
    if team:
        team.recalculate_financials()

    # Drop the big-screen SOLD/UNSOLD banner if it still announces this player's old result
    payload = session.last_action_payload if isinstance(session.last_action_payload, dict) else {}
    if session.last_action_type in ("SOLD", "UNSOLD") and (payload.get("player") or {}).get("id") == player.id:
        session.last_action_type = "NONE"
        session.last_action_payload = {}
        session.save(update_fields=["last_action_type", "last_action_payload"])

    # Same event types as a live result, so the live Undo button sees the latest state
    AuctionEvent.objects.create(
        session=session,
        event_type=event_type,
        operator=operator,
        player=player,
        team=team,
        previous_value=previous,
        new_value=new_value,
        note=note[:255],
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def undo_last_action(tournament_id: int, operator=None) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)

    # Case 1: Undo active bid on the current player
    if session.current_player:
        last_bid = (
            Bid.objects.filter(
                session=session, player=session.current_player, is_undone=False
            )
            .order_by("-created_at", "-id")
            .first()
        )
        if not last_bid:
            raise ValueError("No active bids to undo for the current player.")

        last_bid.is_undone = True
        last_bid.save(update_fields=["is_undone"])

        prev_bid = (
            Bid.objects.filter(
                session=session, player=session.current_player, is_undone=False
            )
            .order_by("-created_at", "-id")
            .first()
        )
        if prev_bid:
            session.current_bid = prev_bid.amount
            session.current_bid_increment = prev_bid.increment
            session.highest_bidder = prev_bid.team
        else:
            session.current_bid = Decimal("0.00")
            session.current_bid_increment = Decimal("0.00")
            session.highest_bidder = None

        session.last_action_type = "UNDO"
        session.last_action_payload = {"undone_bid": float(last_bid.amount)}
        session.save()

        AuctionEvent.objects.create(
            session=session,
            event_type=AuctionEvent.EventType.UNDO,
            operator=operator,
            player=session.current_player,
            team=last_bid.team,
            previous_value={"bid": float(last_bid.amount)},
            new_value={"bid": float(session.current_bid)},
            note=f"Undid bid of {session.tournament.currency_symbol}{last_bid.amount:,.0f} by {last_bid.team.name}.",
        )
        return broadcast_auction_state(tournament_id)

    # Case 2: Undo last SOLD or UNSOLD when no player is currently on block
    last_event = (
        AuctionEvent.objects.filter(
            session=session,
            event_type__in=[
                AuctionEvent.EventType.PLAYER_SOLD,
                AuctionEvent.EventType.PLAYER_UNSOLD,
            ],
        )
        .select_related("player", "team")
        .first()
    )
    if not last_event or not last_event.player:
        raise ValueError("Nothing recent to undo.")

    player = Player.objects.select_for_update().get(pk=last_event.player_id)
    if last_event.event_type == AuctionEvent.EventType.PLAYER_SOLD:
        if player.auction_status != Player.AuctionStatus.SOLD:
            raise ValueError("The most recent sale has already been reversed.")
        team = player.sold_to_team
        prev_price = player.sold_price or Decimal("0.00")
        was_rtm = bool(last_event.note.startswith("RTM SOLD!"))
        TeamSquadEntry.objects.filter(player=player).delete()
        player.auction_status = Player.AuctionStatus.ON_BLOCK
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
        if team:
            team.recalculate_financials()

        # Restore exact highest bidder before sale (handles RTM where winning team != highest bidder)
        last_active_bid = (
            Bid.objects.filter(session=session, player=player, is_undone=False)
            .select_related("team")
            .order_by("-created_at", "-id")
            .first()
        )
        session.current_player = player
        if last_active_bid:
            session.highest_bidder = last_active_bid.team
            session.current_bid = last_active_bid.amount
        else:
            session.highest_bidder = team if not was_rtm else None
            session.current_bid = prev_price if not was_rtm else Decimal("0.00")

        session.last_action_type = "UNDO"
        session.last_action_payload = {
            "reversed_sale": player.full_name,
            "undone_type": "SOLD",
            "player_id": player.id,
            "team_id": team.id if team else None,
            "price": float(prev_price),
            "is_rtm": was_rtm,
        }
        session.save()

        AuctionEvent.objects.create(
            session=session,
            event_type=AuctionEvent.EventType.UNDO,
            operator=operator,
            player=player,
            team=team,
            note=f"Reversed SOLD transaction for {player.full_name}. Restored purse and player to block.",
        )
        return broadcast_auction_state(tournament_id)

    # Reverse UNSOLD
    player.auction_status = Player.AuctionStatus.ON_BLOCK
    player.save(update_fields=["auction_status"])
    session.current_player = player
    session.highest_bidder = None
    session.current_bid = Decimal("0.00")
    session.last_action_type = "UNDO"
    session.last_action_payload = {
        "reversed_unsold": player.full_name,
        "undone_type": "UNSOLD",
        "player_id": player.id,
    }
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.UNDO,
        operator=operator,
        player=player,
        note=f"Reversed UNSOLD for {player.full_name}. Returned player to block.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def redo_last_action(tournament_id: int, operator=None) -> Dict[str, Any]:
    """Re-applies the most recently undone bid or reversed SOLD/UNSOLD transaction."""
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)

    if not session.current_player:
        raise ValueError("Nothing available to redo.")

    # Case 1: Restore the next undone bid for the current player
    undone_bid = (
        Bid.objects.filter(
            session=session, player=session.current_player, is_undone=True
        )
        .select_related("team")
        .order_by("created_at", "id")
        .first()
    )
    if undone_bid:
        remaining_pool = get_remaining_eligible_pool(
            session.tournament, exclude_player_id=session.current_player_id
        )
        calc = calculate_team_max_bid(
            team=undone_bid.team,
            settings_obj=session.tournament.settings,
            current_player=session.current_player,
            remaining_pool=remaining_pool,
            current_bid=session.current_bid,
            highest_bidder_id=None,
            next_bid_amount=undone_bid.amount,
        )
        if not calc["can_bid"]:
            raise ValueError(f"Cannot redo bid: {calc['ineligible_reason']}")

        undone_bid.is_undone = False
        undone_bid.save(update_fields=["is_undone"])

        session.current_bid = undone_bid.amount
        session.current_bid_increment = undone_bid.increment
        session.highest_bidder = undone_bid.team
        session.last_action_type = "REDO"
        session.last_action_payload = {
            "redone_bid": float(undone_bid.amount),
            "team_name": undone_bid.team.name,
        }
        session.save()

        AuctionEvent.objects.create(
            session=session,
            event_type=AuctionEvent.EventType.BID_PLACED,
            operator=operator,
            player=session.current_player,
            team=undone_bid.team,
            new_value={"current_bid": float(undone_bid.amount), "team_id": undone_bid.team_id},
            note=f"Redid bid of {session.tournament.currency_symbol}{undone_bid.amount:,.0f} by {undone_bid.team.name}.",
        )
        return broadcast_auction_state(tournament_id)

    # Case 2: Re-apply a reversed SOLD / UNSOLD transaction
    payload = session.last_action_payload if isinstance(session.last_action_payload, dict) else {}
    if (
        session.last_action_type == "UNDO"
        and payload.get("player_id") == session.current_player_id
    ):
        undone_type = payload.get("undone_type")
        if undone_type == "SOLD":
            if payload.get("is_rtm") and payload.get("team_id"):
                return apply_rtm(tournament_id, int(payload["team_id"]), operator=operator)
            return mark_sold(tournament_id, operator=operator)
        if undone_type == "UNSOLD":
            return mark_unsold(tournament_id, operator=operator)

    raise ValueError("Nothing available to redo for the current player.")


@transaction.atomic
def apply_rtm(tournament_id: int, team_id: int, operator=None) -> Dict[str, Any]:
    """
    Exercises Right To Match (RTM) for a franchise on the current player at the
    current bid (or base price if no bids yet), validating purse & squad limits.
    """
    session = _get_locked_session(tournament_id)
    _ensure_tournament_approved(session)

    if not session.current_player:
        raise ValueError("No player is currently on the block for RTM.")

    player = Player.objects.select_for_update().get(pk=session.current_player_id)
    team = Team.objects.select_for_update().filter(
        pk=team_id,
        tournament_id=tournament_id,
        registration_status=Team.RegistrationStatus.APPROVED,
    ).first()
    if not team:
        raise ValueError("Selected RTM team is not an approved team in this tournament.")

    settings_obj = session.tournament.settings
    final_price = Decimal(session.current_bid) if session.current_bid > 0 else Decimal(player.base_price)

    remaining_pool = get_remaining_eligible_pool(session.tournament, exclude_player_id=player.id)
    calc = calculate_team_max_bid(
        team=team,
        settings_obj=settings_obj,
        current_player=player,
        remaining_pool=remaining_pool,
        current_bid=final_price,
        highest_bidder_id=None,
        next_bid_amount=final_price,
    )
    if not calc["can_bid"]:
        raise ValueError(f"RTM blocked by budget/squad validation: {calc['ineligible_reason']}")

    player.auction_status = Player.AuctionStatus.SOLD
    player.sold_to_team = team
    player.sold_price = final_price
    player.sold_at = timezone.now()
    player.save(update_fields=["auction_status", "sold_to_team", "sold_price", "sold_at"])

    TeamSquadEntry.objects.update_or_create(
        player=player,
        defaults={
            "tournament": session.tournament,
            "team": team,
            "purchase_price": final_price,
            "round_number": session.current_round,
        },
    )

    team.recalculate_financials()

    sold_payload = {
        "player": _serialize_player(player),
        "team": {
            "id": team.id,
            "name": team.name,
            "short_name": team.short_name,
            "logo": _abs_media(team.logo),
            "primary_color": team.primary_color,
            "remaining_purse": float(team.remaining_purse),
            "players_purchased": team.players_purchased,
        },
        "final_price": float(final_price),
        "is_rtm": True,
        "timestamp": timezone.now().isoformat(),
    }

    session.current_player = None
    session.highest_bidder = None
    session.current_bid = Decimal("0.00")
    session.current_bid_increment = Decimal("0.00")
    session.timer_running = False
    session.last_action_type = "SOLD"
    session.last_action_payload = sold_payload
    session.save()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.PLAYER_SOLD,
        operator=operator,
        player=player,
        team=team,
        previous_value={"auction_status": "ON_BLOCK"},
        new_value={"sold_price": float(final_price), "team_id": team.id, "is_rtm": True},
        note=f"RTM SOLD! {team.name} used Right To Match for {player.full_name} at {session.tournament.currency_symbol}{final_price:,.0f}.",
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def timer_control(
    tournament_id: int,
    action: str,
    seconds: Optional[int] = None,
    operator=None,
) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    settings_obj = session.tournament.settings

    if action == "start":
        current_rem = _compute_live_timer(session)
        session.timer_seconds_remaining = seconds if seconds is not None else (current_rem or settings_obj.countdown_seconds)
        session.timer_running = True
        session.timer_started_at = timezone.now()
        ev_type = AuctionEvent.EventType.TIMER_STARTED
        note = f"Timer started ({session.timer_seconds_remaining}s)."
    elif action == "pause":
        session.timer_seconds_remaining = _compute_live_timer(session)
        session.timer_running = False
        session.timer_started_at = None
        ev_type = AuctionEvent.EventType.TIMER_PAUSED
        note = f"Timer paused at {session.timer_seconds_remaining}s."
    elif action == "reset":
        session.timer_seconds_remaining = seconds if seconds is not None else settings_obj.countdown_seconds
        session.timer_running = False
        session.timer_started_at = None
        ev_type = AuctionEvent.EventType.TIMER_RESET
        note = f"Timer reset to {session.timer_seconds_remaining}s."
    else:
        raise ValueError("Timer action must be 'start', 'pause', or 'reset'.")

    session.save()
    AuctionEvent.objects.create(
        session=session,
        event_type=ev_type,
        operator=operator,
        player=session.current_player,
        note=note,
    )
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def clear_overlay(tournament_id: int) -> Dict[str, Any]:
    session = _get_locked_session(tournament_id)
    if session.last_action_type in ("SOLD", "UNSOLD"):
        session.last_action_type = "NONE"
        session.last_action_payload = {}
        session.save(update_fields=["last_action_type", "last_action_payload"])
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def update_display_settings(
    tournament_id: int,
    updates: Dict[str, Any],
    operator=None,
) -> Dict[str, Any]:
    """
    Persists organizer-controlled player visibility toggles for the public
    live auction screen and broadcasts the updated state immediately.
    Never modifies any Player records in the database.
    """
    session = _get_locked_session(tournament_id)
    settings_obj = session.tournament.settings
    current = settings_obj.get_display_settings()
    if isinstance(updates, dict):
        for key in settings_obj.DEFAULT_DISPLAY_SETTINGS.keys():
            if key in updates:
                current[key] = bool(updates[key])
    settings_obj.display_settings = current
    settings_obj.save(update_fields=["display_settings", "updated_at"])
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def set_random_order(tournament_id: int, enabled: bool, operator=None) -> Dict[str, Any]:
    """Persists whether "New Player" picks randomly or goes in sequential order."""
    session = _get_locked_session(tournament_id)
    settings_obj = session.tournament.settings
    if enabled:
        settings_obj.auction_mode = "RANDOM"
    elif settings_obj.auction_mode == "RANDOM":
        settings_obj.auction_mode = "LIVE_OPERATOR"
    settings_obj.save(update_fields=["auction_mode", "updated_at"])
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def update_bid_increment(
    tournament_id: int,
    amount: Decimal,
    operator=None,
) -> Dict[str, Any]:
    """
    Updates the tournament's single configured bid increment (used uniformly by
    keyboard UP/DOWN arrows, footer arrows, team clicks, and Manage controls)
    and broadcasts immediately to all live auction viewers.
    """
    session = _get_locked_session(tournament_id)
    inc = Decimal(str(amount))
    if inc <= 0:
        raise ValueError("Bid increment must be greater than zero.")
    settings_obj = session.tournament.settings
    settings_obj.min_bid_increment = inc
    settings_obj.bid_increment_slabs = []
    settings_obj.save(update_fields=["min_bid_increment", "bid_increment_slabs", "updated_at"])
    return broadcast_auction_state(tournament_id)


@transaction.atomic
def update_team_purse(
    tournament_id: int,
    team_id: int,
    new_total_purse: Decimal,
    operator=None,
) -> Dict[str, Any]:
    """
    Updates a team's total purse during a live auction without resetting its
    purchased squad, retained players, or auction history, then recalculates
    financials and broadcasts updated state to all connected screens.
    """
    session = _get_locked_session(tournament_id)
    team = Team.objects.select_for_update().filter(
        pk=team_id,
        tournament_id=tournament_id,
    ).first()
    if team is None:
        raise ValueError("Team not found in this tournament.")

    purse = Decimal(str(new_total_purse))
    if purse < 0:
        raise ValueError("Total purse cannot be negative.")
    if purse < team.amount_spent:
        raise ValueError(
            f"Total purse cannot be lower than already spent amount "
            f"({session.tournament.currency_symbol}{team.amount_spent:,.0f})."
        )

    prev_purse = float(team.total_purse)
    team.total_purse = purse
    team.save(update_fields=["total_purse"])
    team.recalculate_financials()

    AuctionEvent.objects.create(
        session=session,
        event_type=AuctionEvent.EventType.BID_ADJUSTED,
        operator=operator,
        team=team,
        previous_value={"total_purse": prev_purse},
        new_value={"total_purse": float(purse), "remaining_purse": float(team.remaining_purse)},
        note=(
            f"Updated {team.short_name} total purse to "
            f"{session.tournament.currency_symbol}{purse:,.0f}."
        ),
    )
    return broadcast_auction_state(tournament_id)
