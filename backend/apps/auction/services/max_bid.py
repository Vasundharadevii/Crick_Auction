from decimal import Decimal
from typing import Any, Dict, List, Optional
from apps.players.models import Player
from apps.teams.models import Team
from apps.tournaments.models import TournamentSettings


def _role_matches(player_role: str, required_role: str) -> bool:
    """Checks if a player's role satisfies a required role quota."""
    if player_role == required_role:
        return True
    # Wicketkeeper-Batter can fulfill Wicketkeeper or Batter requirement
    if player_role == Player.Role.WICKETKEEPER_BATTER and required_role in (
        Player.Role.WICKETKEEPER,
        Player.Role.BATTER,
    ):
        return True
    return False


def get_remaining_eligible_pool(tournament, exclude_player_id: Optional[int] = None) -> List[Player]:
    """
    Returns all approved players still available to be bought after the current player.
    Includes UPCOMING (and UNSOLD/SKIPPED if re-auction is allowed in settings).
    Ordered by base_price ascending for exact minimum reserve calculation.
    """
    settings_obj = tournament.settings
    statuses = [Player.AuctionStatus.UPCOMING]
    if settings_obj.allow_reauction:
        statuses.extend([Player.AuctionStatus.UNSOLD, Player.AuctionStatus.SKIPPED])

    qs = Player.objects.filter(
        tournament=tournament,
        registration_status=Player.RegistrationStatus.APPROVED,
        auction_status__in=statuses,
    )
    if exclude_player_id is not None:
        qs = qs.exclude(pk=exclude_player_id)
    return list(qs.order_by("base_price", "id"))


def calculate_team_max_bid(
    team: Team,
    settings_obj: TournamentSettings,
    current_player: Optional[Player],
    remaining_pool: List[Player],
    current_bid: Decimal = Decimal("0.00"),
    highest_bidder_id: Optional[int] = None,
    next_bid_amount: Optional[Decimal] = None,
) -> Dict[str, Any]:
    """
    Dynamic, backend-validated Maximum Bid Calculator.

    Core rule:
    Maximum allowed bid for current player =
      Remaining team purse
      - Minimum amount required to reserve for all mandatory squad slots
        (including mandatory role quotas) that must still be filled AFTER
        purchasing the current player, computed dynamically from the actual
        remaining eligible player pool.
    """
    purchased_players = list(
        team.purchased_players.filter(auction_status=Player.AuctionStatus.SOLD)
    )
    players_bought = len(purchased_players)
    remaining_purse = Decimal(team.remaining_purse)
    total_purse = Decimal(team.total_purse)
    amount_spent = Decimal(team.amount_spent)

    squad_target = settings_obj.squad_size
    min_squad = settings_obj.min_squad_size
    max_squad = settings_obj.max_squad_size
    default_base = Decimal(settings_obj.default_base_price)

    current_player_base = (
        Decimal(current_player.base_price) if current_player else default_base
    )

    # Required slots remaining BEFORE buying current player (based on min_squad_size, or squad_size)
    # Note: Using min_squad_size as mandatory floor (when min_squad_size == squad_size e.g. 15, identical to Section 11 example)
    required_squad_floor = min_squad
    remaining_slots_to_max = max(0, max_squad - players_bought)
    remaining_slots_to_target = max(0, squad_target - players_bought)

    # Compute current role distribution & overseas count
    role_counts: Dict[str, int] = {
        Player.Role.BATTER: 0,
        Player.Role.BOWLER: 0,
        Player.Role.ALL_ROUNDER: 0,
        Player.Role.WICKETKEEPER: 0,
        Player.Role.WICKETKEEPER_BATTER: 0,
    }
    overseas_count = 0
    for p in purchased_players:
        role_counts[p.role] = role_counts.get(p.role, 0) + 1
        if p.is_overseas:
            overseas_count += 1

    # Hard eligibility blockers
    can_bid = True
    ineligible_reason = ""
    warnings: List[str] = []

    if players_bought >= max_squad:
        can_bid = False
        ineligible_reason = f"Squad full ({players_bought}/{max_squad} players)."

    if (
        can_bid
        and current_player is not None
        and current_player.is_overseas
        and settings_obj.max_overseas_players > 0
        and overseas_count >= settings_obj.max_overseas_players
    ):
        can_bid = False
        ineligible_reason = (
            f"Overseas player limit reached ({overseas_count}/{settings_obj.max_overseas_players})."
        )

    # Slots required AFTER buying the current player
    slots_required_after = max(0, required_squad_floor - (players_bought + 1))

    # Role requirements evaluation
    role_reqs: Dict[str, int] = settings_obj.role_requirements or {}
    # Count roles AFTER buying current_player
    post_role_counts = dict(role_counts)
    if current_player is not None:
        post_role_counts[current_player.role] = post_role_counts.get(current_player.role, 0) + 1

    picked_ids = set()
    min_reserve = Decimal("0.00")
    mandatory_role_slots_needed = 0
    role_shortfalls: Dict[str, int] = {}

    # 1. Satisfy mandatory role requirements from cheapest eligible players in remaining pool
    for req_role, req_min in role_reqs.items():
        try:
            req_min_int = int(req_min)
        except (ValueError, TypeError):
            continue
        if req_min_int <= 0:
            continue

        # Count team players satisfying req_role after buying current_player
        have_count = 0
        for r_key, cnt in post_role_counts.items():
            if _role_matches(r_key, req_role):
                have_count += cnt
        need_for_role = max(0, req_min_int - have_count)
        if need_for_role <= 0:
            continue

        mandatory_role_slots_needed += need_for_role
        role_shortfalls[req_role] = need_for_role

        candidates = [
            p
            for p in remaining_pool
            if p.id not in picked_ids and _role_matches(p.role, req_role)
        ]
        # Filter out overseas if team already at overseas cap
        if settings_obj.max_overseas_players > 0:
            post_overseas = overseas_count + (1 if (current_player and current_player.is_overseas) else 0)
            if post_overseas >= settings_obj.max_overseas_players:
                candidates = [p for p in candidates if not p.is_overseas]

        for p in candidates[:need_for_role]:
            picked_ids.add(p.id)
            min_reserve += Decimal(p.base_price)

        if len(candidates) < need_for_role:
            short = need_for_role - len(candidates)
            min_reserve += default_base * short
            warnings.append(
                f"Only {len(candidates)} eligible {req_role} left in pool; need {need_for_role} more."
            )

    # Check if mandatory role slots exceed remaining max_squad capacity after buying current player
    max_slots_after = max(0, max_squad - (players_bought + 1))
    if can_bid and mandatory_role_slots_needed > max_slots_after:
        can_bid = False
        ineligible_reason = (
            f"Must reserve remaining {max_slots_after} slots for required roles ({role_shortfalls})."
        )

    # 2. Fill remaining mandatory squad slots (beyond role slots already picked) with cheapest remaining players
    extra_slots_needed = max(0, slots_required_after - len(picked_ids))
    if extra_slots_needed > 0:
        other_candidates = [p for p in remaining_pool if p.id not in picked_ids]
        if settings_obj.max_overseas_players > 0:
            post_overseas = overseas_count + (1 if (current_player and current_player.is_overseas) else 0)
            if post_overseas >= settings_obj.max_overseas_players:
                other_candidates = [p for p in other_candidates if not p.is_overseas]

        for p in other_candidates[:extra_slots_needed]:
            picked_ids.add(p.id)
            min_reserve += Decimal(p.base_price)

        if len(other_candidates) < extra_slots_needed:
            short = extra_slots_needed - len(other_candidates)
            min_reserve += default_base * short
            warnings.append(
                f"Remaining player pool has {len(other_candidates)} extra players for {extra_slots_needed} required slots (using base reserve fallback)."
            )

    max_bid_allowed = max(Decimal("0.00"), remaining_purse - min_reserve)

    # Determine required next bid amount
    if next_bid_amount is None:
        if current_player is None:
            next_bid_amount = default_base
        elif highest_bidder_id is None or current_bid <= 0:
            next_bid_amount = current_player_base
        else:
            inc = settings_obj.get_increment_for_bid(current_bid)
            if current_player.category and current_player.category.min_bid_increment:
                inc = current_player.category.min_bid_increment
            next_bid_amount = current_bid + inc

    if can_bid and highest_bidder_id == team.id:
        can_bid = False
        ineligible_reason = "Already the highest bidder."
    elif can_bid and max_bid_allowed < next_bid_amount:
        can_bid = False
        ineligible_reason = (
            f"Max bid allowed ({team.tournament.currency_symbol}{max_bid_allowed:,.0f}) is below "
            f"required bid ({team.tournament.currency_symbol}{next_bid_amount:,.0f}) after reserving "
            f"{team.tournament.currency_symbol}{min_reserve:,.0f} for {max(slots_required_after, mandatory_role_slots_needed)} remaining slots."
        )

    return {
        "team_id": team.id,
        "team_name": team.name,
        "short_name": team.short_name,
        "logo": team.logo.url if team.logo else None,
        "primary_color": team.primary_color,
        "total_purse": float(total_purse),
        "amount_spent": float(amount_spent),
        "remaining_purse": float(remaining_purse),
        "players_purchased": players_bought,
        "squad_size": squad_target,
        "min_squad_size": min_squad,
        "max_squad_size": max_squad,
        "remaining_slots": remaining_slots_to_target,
        "remaining_slots_to_max": remaining_slots_to_max,
        "slots_required_after_current": max(slots_required_after, mandatory_role_slots_needed),
        "current_player_base_price": float(current_player_base),
        "min_reserve_required": float(min_reserve),
        "max_bid_allowed": float(max_bid_allowed),
        "next_required_bid": float(next_bid_amount),
        "can_bid": can_bid,
        "ineligible_reason": ineligible_reason,
        "pool_warning": " ".join(warnings) if warnings else None,
        "overseas_count": overseas_count,
        "role_counts": role_counts,
    }
