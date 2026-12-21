from decimal import Decimal
from pathlib import Path
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.auction.models import AuctionEvent, AuctionSession, Bid, TeamSquadEntry
from apps.payments.models import Payment
from apps.players.models import Player
from apps.teams.models import Team
from apps.tournaments.models import PlayerCategory, Tournament, TournamentSettings
from apps.users.models import Organization


PUBLIC_DEMO_SLUG = "cricbid-premier-league-2026-demo"
DEMO_ASSETS_DIR = Path(__file__).resolve().parent.parent / "demo_assets"

DEMO_TEAM_SPECS = [
    ("Mumbai Thunderbolts", "MTB", "#00e5ff", "Vikram Singhania", "Mumbai", Decimal("1500000.00")),
    ("Royal Bengaluru Strikers", "RBS", "#f59e0b", "Ananya Rao", "Bengaluru", Decimal("1500000.00")),
    ("Chennai Marina Kings", "CMK", "#facc15", "Karthik Subramanian", "Chennai", Decimal("1500000.00")),
    ("Delhi Capital Hawks", "DCH", "#38bdf8", "Siddharth Malhotra", "New Delhi", Decimal("1500000.00")),
    ("Kolkata Knight Falcons", "KKF", "#c084fc", "Debashish Bose", "Kolkata", Decimal("1500000.00")),
    ("Hyderabad Solar Titans", "HST", "#fb923c", "Praveen Reddy", "Hyderabad", Decimal("1500000.00")),
    ("Jaipur Desert Royals", "JDR", "#f472b6", "Rajeshwar Rathore", "Jaipur", Decimal("1500000.00")),
]

PORTRAIT_BY_ROLE = {
    Player.Role.BATTER: "demo/players/player_batter_1.jpg",
    Player.Role.BOWLER: "demo/players/player_bowler_1.jpg",
    Player.Role.ALL_ROUNDER: "demo/players/player_allrounder_1.jpg",
    Player.Role.WICKETKEEPER: "demo/players/player_keeper_1.jpg",
    Player.Role.WICKETKEEPER_BATTER: "demo/players/player_keeper_1.jpg",
}

DEMO_PLAYER_SPECS = [
    # (name, age, city, role, bat, bowl, tier, base, matches, runs, wkts, avg, sr, econ, hs, bb, overseas, reg_status)
    ("Aarav Verma", 26, "Mumbai", Player.Role.BATTER, "RIGHT_HAND", "NONE", "STAR", 50000, 74, 2890, 4, 44.5, 148.2, 0, "114*", "1/18", False, "APPROVED"),
    ("Kabir Deshmukh", 25, "Pune", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_FAST", "STAR", 50000, 62, 180, 98, 12.1, 108.0, 7.25, "28", "5/21", False, "APPROVED"),
    ("Liam Henderson", 28, "Melbourne", Player.Role.ALL_ROUNDER, "LEFT_HAND", "RIGHT_ARM_MEDIUM", "STAR", 50000, 88, 2140, 76, 34.8, 152.4, 7.80, "92*", "4/26", True, "APPROVED"),
    ("Rishabh Nair", 24, "Kochi", Player.Role.WICKETKEEPER_BATTER, "LEFT_HAND", "NONE", "STAR", 50000, 58, 1890, 0, 38.6, 145.9, 0, "102*", "-", False, "APPROVED"),
    ("Devansh Rathore", 27, "Jaipur", Player.Role.BATTER, "RIGHT_HAND", "RIGHT_ARM_OFFBREAK", "GOLD", 25000, 54, 1740, 12, 36.2, 138.4, 8.10, "89", "2/24", False, "APPROVED"),
    ("Harshvardhan Gill", 23, "Chandigarh", Player.Role.BOWLER, "LEFT_HAND", "LEFT_ARM_FAST", "GOLD", 25000, 41, 95, 64, 9.5, 98.0, 7.65, "19*", "4/19", False, "APPROVED"),
    ("Marcus Stoinis-Vance", 29, "Perth", Player.Role.ALL_ROUNDER, "RIGHT_HAND", "RIGHT_ARM_FAST", "GOLD", 25000, 79, 1680, 58, 31.4, 144.8, 8.40, "84*", "3/22", True, "APPROVED"),
    ("Pranav Iyer", 26, "Chennai", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_LEGBREAK", "GOLD", 25000, 52, 210, 74, 14.0, 112.0, 6.92, "31", "4/16", False, "APPROVED"),
    ("Yashwant Choudhary", 25, "Lucknow", Player.Role.WICKETKEEPER, "RIGHT_HAND", "NONE", "GOLD", 25000, 48, 1210, 0, 31.0, 132.5, 0, "76*", "-", False, "APPROVED"),
    ("Surya Prakash Reddy", 22, "Hyderabad", Player.Role.ALL_ROUNDER, "RIGHT_HAND", "RIGHT_ARM_MEDIUM", "GOLD", 25000, 36, 980, 34, 29.8, 141.0, 7.95, "71*", "3/28", False, "APPROVED"),
    ("Kunal Chatterjee", 27, "Kolkata", Player.Role.BOWLER, "LEFT_HAND", "LEFT_ARM_ORTHODOX", "SILVER", 10000, 49, 260, 61, 15.3, 115.2, 6.85, "34*", "4/23", False, "APPROVED"),
    ("Nikhil Joshi", 24, "Ahmedabad", Player.Role.BATTER, "LEFT_HAND", "NONE", "SILVER", 10000, 42, 1320, 0, 34.7, 136.8, 0, "95", "-", False, "APPROVED"),
    ("Dwayne Fletcher", 30, "Kingston", Player.Role.ALL_ROUNDER, "RIGHT_HAND", "RIGHT_ARM_MEDIUM", "SILVER", 10000, 66, 1290, 52, 27.4, 156.2, 8.60, "81*", "3/31", True, "APPROVED"),
    ("Raghavendra Kulkarni", 25, "Nagpur", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_OFFBREAK", "SILVER", 10000, 38, 140, 48, 11.2, 102.0, 7.12, "22", "3/17", False, "APPROVED"),
    ("Tanmay Tiwari", 21, "Indore", Player.Role.BATTER, "RIGHT_HAND", "NONE", "SILVER", 10000, 22, 690, 0, 34.5, 140.2, 0, "78*", "-", False, "APPROVED"),
    ("Shubham Patil", 20, "Kolhapur", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_FAST", "SILVER", 10000, 19, 45, 29, 9.0, 95.0, 7.88, "14", "3/24", False, "APPROVED"),
    ("Zaid Siddiqui", 22, "Bhopal", Player.Role.ALL_ROUNDER, "LEFT_HAND", "LEFT_ARM_ORTHODOX", "SILVER", 10000, 27, 540, 31, 25.7, 133.4, 7.35, "64", "3/19", False, "APPROVED"),
    ("Arnav Banerjee", 19, "Kolkata", Player.Role.WICKETKEEPER_BATTER, "RIGHT_HAND", "NONE", "SILVER", 10000, 16, 480, 0, 32.0, 137.5, 0, "69*", "-", False, "APPROVED"),
    ("Vikrant Tomar", 23, "Dehradun", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_MEDIUM", "SILVER", 10000, 24, 110, 33, 12.2, 104.5, 7.72, "21*", "3/26", False, "APPROVED"),
    ("Omkar Sawant", 21, "Nashik", Player.Role.BATTER, "LEFT_HAND", "NONE", "SILVER", 10000, 20, 610, 0, 32.1, 139.0, 0, "82", "-", False, "APPROVED"),
    ("Callum Brooks", 26, "Auckland", Player.Role.BOWLER, "LEFT_HAND", "LEFT_ARM_FAST", "SILVER", 10000, 31, 88, 44, 11.0, 101.0, 7.90, "18", "4/29", True, "APPROVED"),
    ("Pratik Sharma", 22, "Surat", Player.Role.ALL_ROUNDER, "RIGHT_HAND", "RIGHT_ARM_LEGBREAK", "SILVER", 10000, 25, 470, 28, 24.7, 131.8, 7.45, "58*", "3/22", False, "APPROVED"),
    ("Ishaan Malhotra", 21, "Noida", Player.Role.BATTER, "RIGHT_HAND", "NONE", "SILVER", 10000, 18, 520, 0, 30.6, 135.4, 0, "74", "-", False, "PENDING"),
    ("Tejas Gowda", 23, "Mysuru", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_FAST", "GOLD", 25000, 29, 75, 39, 10.5, 96.0, 7.60, "16", "4/27", False, "PENDING"),
]

# Retained / pre-purchased marquee stars included in the fresh starting demo state
INITIAL_RETAINED_SPEC = [
    (0, 0, Decimal("200000.00")),  # 001 Aarav Verma -> Mumbai Thunderbolts (MTB)
    (1, 1, Decimal("180000.00")),  # 002 Kabir Deshmukh -> Royal Bengaluru Strikers (RBS)
    (2, 2, Decimal("220000.00")),  # 003 Liam Henderson -> Chennai Marina Kings (CMK)
]


def get_user_demo_slug(user) -> str:
    return f"cricbid-demo-user-{user.id}"


def _ensure_local_demo_media():
    """Ensures local MEDIA_ROOT/demo files exist by copying from committed demo_assets."""
    try:
        media_root = Path(settings.MEDIA_ROOT)
        for subdir in ("logos", "players"):
            src_dir = DEMO_ASSETS_DIR / subdir
            dst_dir = media_root / "demo" / subdir
            if not src_dir.exists():
                continue
            dst_dir.mkdir(parents=True, exist_ok=True)
            for src_file in src_dir.iterdir():
                if src_file.is_file():
                    dst_file = dst_dir / src_file.name
                    if not dst_file.exists():
                        dst_file.write_bytes(src_file.read_bytes())
    except OSError:
        # Non-fatal on read-only cloud filesystems; /demo-assets/ serves committed assets directly
        pass


def reset_demo_tournament(tournament: Tournament, owner_user=None) -> Tournament:
    """
    Completely resets a demo tournament in-place back to its pristine starting state.
    Strictly refuses to reset non-demo tournaments so real organization data is never touched.
    """
    if not tournament.is_demo:
        raise ValueError("Reset Demo can only be performed on a Demo Tournament.")

    _ensure_local_demo_media()

    with transaction.atomic():
        # Clear ONLY this demo tournament's auction/squad/payment/player/team records
        TeamSquadEntry.objects.filter(tournament=tournament).delete()
        AuctionSession.objects.filter(tournament=tournament).delete()
        Payment.objects.filter(tournament=tournament).delete()
        Player.objects.filter(tournament=tournament).delete()
        Team.objects.filter(tournament=tournament).delete()
        PlayerCategory.objects.filter(tournament=tournament).delete()

        # Restore original tournament branding & details
        tournament.name = "HammerSold Premier League [DEMO]"
        tournament.season = "Season 2026 — Demo Edition"
        tournament.description = (
            "Interactive cricket auction demo featuring ArenaOS live broadcast display, "
            "dynamic Max Bid calculation, retained players, team purse management, and instant exports."
        )
        tournament.logo = "demo/logos/tournament_cpl.png"
        tournament.venue = "Wankhede Broadcast Arena"
        tournament.location = "Mumbai, India"
        tournament.start_date = timezone.now().date() + timezone.timedelta(days=14)
        tournament.end_date = timezone.now().date() + timezone.timedelta(days=30)
        tournament.auction_date = timezone.now().date()
        tournament.organizer_name = (
            getattr(owner_user, "organization_name", "") or getattr(owner_user, "get_full_name", lambda: "")() or "ArenaOS Demo"
            if owner_user
            else "ArenaOS Demo"
        )
        tournament.organizer_email = getattr(owner_user, "email", "") or "events@cricbid.demo" if owner_user else "events@cricbid.demo"
        tournament.organizer_phone = "+91 98201 11223"
        tournament.currency = "INR"
        tournament.currency_symbol = "₹"
        tournament.registration_fee = Decimal("500.00")
        tournament.payment_phone = "8919910279"
        tournament.status = Tournament.Status.AUCTION_READY
        tournament.approval_status = Tournament.ApprovalStatus.APPROVED
        tournament.is_demo = True
        tournament.save()

        settings_obj, _ = TournamentSettings.objects.update_or_create(
            tournament=tournament,
            defaults={
                "auction_mode": TournamentSettings.AuctionMode.LIVE_OPERATOR,
                "team_purse": Decimal("1500000.00"),
                "squad_size": 15,
                "min_squad_size": 11,
                "max_squad_size": 18,
                "default_base_price": Decimal("10000.00"),
                "star_base_price": Decimal("50000.00"),
                "gold_base_price": Decimal("25000.00"),
                "silver_base_price": Decimal("10000.00"),
                "min_bid_increment": Decimal("5000.00"),
                "bid_increment_slabs": [
                    {"up_to": 50000, "increment": 5000},
                    {"up_to": 150000, "increment": 10000},
                    {"up_to": 500000, "increment": 25000},
                ],
                "countdown_seconds": 30,
                "reset_timer_on_bid": True,
                "allow_reauction": True,
                "unsold_rule": TournamentSettings.UnsoldRule.REAUCTION_AT_BASE,
                "max_overseas_players": 4,
                "role_requirements": {"BATTER": 2, "BOWLER": 2, "ALL_ROUNDER": 1, "WICKETKEEPER": 1},
                "payment_required_for_approval": False,
                "display_settings": dict(TournamentSettings.DEFAULT_DISPLAY_SETTINGS),
                "custom_rules": (
                    "Demo tournament rules: Minimum 11 players per squad. "
                    "3 marquee players are pre-retained before the live auction starts."
                ),
            },
        )

        # Categories
        cat_star = PlayerCategory.objects.create(
            tournament=tournament,
            name="Star Player",
            base_price=Decimal("50000.00"),
            min_bid_increment=Decimal("10000.00"),
            display_order=1,
            color_code="#f59e0b",
            description="Icon & Marquee franchise stars",
        )
        cat_gold = PlayerCategory.objects.create(
            tournament=tournament,
            name="Gold Player",
            base_price=Decimal("25000.00"),
            min_bid_increment=Decimal("5000.00"),
            display_order=2,
            color_code="#00d4ff",
            description="Premier domestic & international specialists",
        )
        cat_silver = PlayerCategory.objects.create(
            tournament=tournament,
            name="Silver Player",
            base_price=Decimal("10000.00"),
            min_bid_increment=Decimal("5000.00"),
            display_order=3,
            color_code="#3b82f6",
            description="Proven league & emerging performers",
        )
        tier_cat_map = {"STAR": cat_star, "GOLD": cat_gold, "SILVER": cat_silver}

        # 7 Approved Teams with guaranteed crisp logos & original purses
        created_teams = []
        for name, short, accent, owner, city, purse in DEMO_TEAM_SPECS:
            team = Team.objects.create(
                tournament=tournament,
                name=name,
                short_name=short,
                logo=f"demo/logos/team_{short.lower()}.png",
                primary_color=accent,
                owner_name=owner,
                representative_name=owner,
                phone="9800012345",
                email=f"{short.lower()}@cricbid.demo",
                city=city,
                registration_status=Team.RegistrationStatus.APPROVED,
                registered_via=Team.RegistrationSource.MANUAL,
                total_purse=purse,
                remaining_purse=purse,
                is_demo=True,
            )
            created_teams.append(team)

        # 24 Players with crisp studio photographs, 3-digit serials, and payment records
        created_players = []
        for idx, spec in enumerate(DEMO_PLAYER_SPECS, start=1):
            (
                name, age, city, role, bat, bowl, tier, base,
                matches, runs, wkts, avg, sr, econ, hs, bb, overseas, reg_status,
            ) = spec
            p = Player.objects.create(
                tournament=tournament,
                player_code=f"{idx:03d}",
                full_name=name,
                photo=PORTRAIT_BY_ROLE[role],
                age=age,
                city=city,
                phone=f"98100{10000 + idx}",
                email=f"{name.lower().replace(' ', '.')}@cricbid.demo",
                role=role,
                batting_style=bat,
                bowling_style=bowl,
                is_overseas=overseas,
                category=tier_cat_map[tier],
                category_tier=tier,
                base_price=Decimal(str(base)),
                experience_years=max(1, age - 17),
                matches=matches,
                runs=runs,
                wickets=wkts,
                batting_avg=Decimal(str(avg)),
                strike_rate=Decimal(str(sr)),
                economy_rate=Decimal(str(econ)),
                highest_score=hs,
                best_bowling=bb,
                registration_status=reg_status,
                registered_via=(
                    Player.RegistrationSource.SELF_LINK
                    if reg_status == "PENDING"
                    else Player.RegistrationSource.MANUAL
                ),
                auction_status=Player.AuctionStatus.UPCOMING,
                auction_order=idx,
                is_demo=True,
            )
            created_players.append(p)

            Payment.objects.create(
                tournament=tournament,
                player=p,
                amount=tournament.registration_fee,
                currency=tournament.currency,
                transaction_id=f"DEMO-TXN-{idx:04d}" if reg_status == "APPROVED" else "",
                payment_method=Payment.Method.UPI if reg_status == "APPROVED" else Payment.Method.MANUAL,
                status=(
                    Payment.Status.MANUALLY_VERIFIED
                    if reg_status == "APPROVED"
                    else Payment.Status.PENDING
                ),
                verified_by=owner_user if (owner_user and reg_status == "APPROVED") else None,
                notes="Demo registration payment",
            )

        # Fresh starting session (NOT_STARTED -> displays Large Tournament Logo starting screen!)
        session = AuctionSession.objects.create(
            tournament=tournament,
            status=AuctionSession.Status.NOT_STARTED,
            current_round=1,
            current_player=None,
            highest_bidder=None,
            current_bid=Decimal("0.00"),
            current_bid_increment=settings_obj.min_bid_increment,
            timer_seconds_remaining=settings_obj.countdown_seconds,
            timer_running=False,
            last_action_type="",
            last_action_payload={},
        )

        # Pre-auction Retained / Pre-Purchased Marquee Players (deducted from team purse immediately)
        for p_idx, t_idx, retention_amount in INITIAL_RETAINED_SPEC:
            player = created_players[p_idx]
            team = created_teams[t_idx]
            player.auction_status = Player.AuctionStatus.SOLD
            player.sold_to_team = team
            player.sold_price = retention_amount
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
            TeamSquadEntry.objects.create(
                tournament=tournament,
                team=team,
                player=player,
                purchase_price=retention_amount,
                round_number=0,
            )
            AuctionEvent.objects.create(
                session=session,
                event_type=AuctionEvent.EventType.PLAYER_SOLD,
                operator=owner_user,
                player=player,
                team=team,
                new_value={"sold_price": float(retention_amount), "is_pre_purchased": True},
                note=f"RETAINED: {player.full_name} retained by {team.name} for ₹{retention_amount:,.0f}.",
            )
            team.recalculate_financials()

    return tournament


def get_or_create_public_demo_tournament() -> Tournament:
    """Returns the shared public read-only Demo Tournament shown to anonymous visitors."""
    existing = Tournament.objects.filter(slug=PUBLIC_DEMO_SLUG, is_demo=True).first()
    if existing:
        return existing
    org, _ = Organization.objects.get_or_create(
        slug="cricbid-premier-sports-demo",
        defaults={
            "name": "HammerSold Premier Sports League [DEMO]",
            "description": "Public ArenaOS demo organization.",
            "contact_email": "events@cricbid.demo",
            "city": "Mumbai",
        },
    )
    tournament = Tournament.objects.create(
        organization=org,
        created_by=None,
        name="HammerSold Premier League [DEMO]",
        slug=PUBLIC_DEMO_SLUG,
        season="Season 2026 — Demo Edition",
        logo="demo/logos/tournament_cpl.png",
        status=Tournament.Status.AUCTION_READY,
        approval_status=Tournament.ApprovalStatus.APPROVED,
        is_demo=True,
    )
    return reset_demo_tournament(tournament, owner_user=None)


def get_or_create_user_demo_tournament(user) -> Tournament:
    """
    Returns this authenticated operator's completely isolated personal Demo Tournament.
    Changes made by Operator A (purses, sales, edits, reset) NEVER affect Operator B!
    """
    user_slug = get_user_demo_slug(user)
    existing = Tournament.objects.filter(slug=user_slug, is_demo=True, created_by=user).first()
    if existing:
        return existing

    with transaction.atomic():
        # Double-check inside atomic transaction to avoid race condition on concurrent requests
        existing = Tournament.objects.select_for_update().filter(
            slug=user_slug, is_demo=True, created_by=user
        ).first()
        if existing:
            return existing

        org, _ = Organization.objects.get_or_create(
            slug="cricbid-premier-sports-demo",
            defaults={
                "name": "HammerSold Premier Sports League [DEMO]",
                "description": "ArenaOS demo sandbox organization.",
                "contact_email": "events@cricbid.demo",
                "city": "Mumbai",
            },
        )
        tournament = Tournament.objects.create(
            organization=org,
            created_by=user,
            name="HammerSold Premier League [DEMO]",
            slug=user_slug,
            season="Season 2026 — Demo Edition",
            logo="demo/logos/tournament_cpl.png",
            status=Tournament.Status.AUCTION_READY,
            approval_status=Tournament.ApprovalStatus.APPROVED,
            is_demo=True,
        )
        return reset_demo_tournament(tournament, owner_user=user)
