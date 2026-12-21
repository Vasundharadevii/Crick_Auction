import math
from decimal import Decimal
from pathlib import Path
from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from apps.users.models import User, Organization
from apps.tournaments.models import Tournament, TournamentSettings, PlayerCategory, OperatorPermission
from apps.teams.models import Team
from apps.players.models import Player
from apps.payments.models import Payment
from apps.auction.models import AuctionSession, Bid, TeamSquadEntry, AuctionEvent


def _generate_crest_png(path: Path, initials: str, bg_hex: str, accent_hex: str, subtitle: str = ""):
    """Generates a sharp broadcast-ready circular/shield team or tournament emblem PNG."""
    path.parent.mkdir(parents=True, exist_ok=True)
    size = 320
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    def hex_to_rgb(h):
        h = h.lstrip("#")
        return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))

    bg = hex_to_rgb(bg_hex)
    acc = hex_to_rgb(accent_hex)

    # Outer glow ring
    draw.ellipse((10, 10, size - 10, size - 10), fill=(*acc, 255))
    draw.ellipse((20, 20, size - 20, size - 20), fill=(*bg, 255))
    draw.ellipse((32, 32, size - 32, size - 32), outline=(*acc, 220), width=5)

    # Geometric shield polygon inside
    cx, cy = size // 2, size // 2
    shield = [
        (cx - 88, cy - 72),
        (cx + 88, cy - 72),
        (cx + 78, cy + 28),
        (cx, cy + 96),
        (cx - 78, cy + 28),
    ]
    dark_bg = tuple(max(0, int(c * 0.65)) for c in bg)
    draw.polygon(shield, fill=(*dark_bg, 240), outline=(*acc, 255))

    # Diagonal highlight stripe
    draw.line((cx - 70, cy - 60, cx + 70, cy + 20), fill=(*acc, 90), width=16)

    # Load font fallback safely
    try:
        font_lg = ImageFont.truetype("arialbd.ttf", 74)
        font_sm = ImageFont.truetype("arialbd.ttf", 22)
    except Exception:
        font_lg = ImageFont.load_default()
        font_sm = ImageFont.load_default()

    bbox = draw.textbbox((0, 0), initials, font=font_lg)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text((cx - tw / 2, cy - th / 2 - 14), initials, fill=(255, 255, 255, 255), font=font_lg)

    if subtitle:
        sb = draw.textbbox((0, 0), subtitle, font=font_sm)
        sw = sb[2] - sb[0]
        draw.text((cx - sw / 2, cy + 44), subtitle, fill=(*acc, 255), font=font_sm)

    img.save(path, "PNG")


def _generate_fallback_player_portrait(path: Path, initials: str, role_color: str):
    """Generates a styled broadcast studio silhouette avatar if photo is missing."""
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    w, h = 480, 560
    img = Image.new("RGB", (w, h), (9, 20, 44))
    draw = ImageDraw.Draw(img)

    hc = role_color.lstrip("#")
    acc = tuple(int(hc[i : i + 2], 16) for i in (0, 2, 4))

    # Radial spotlight effect
    for r in range(260, 20, -12):
        alpha = int(35 * (1 - r / 260))
        col = (min(255, 10 + alpha), min(255, 28 + int(alpha * 1.8)), min(255, 65 + int(alpha * 2.5)))
        draw.ellipse((w // 2 - r, h // 2 - 60 - r, w // 2 + r, h // 2 - 60 + r), fill=col)

    # Stylized athlete shoulders & head
    draw.ellipse((w // 2 - 75, 100, w // 2 + 75, 250), fill=(24, 46, 86), outline=acc, width=4)
    draw.pieslice((w // 2 - 175, 255, w // 2 + 175, 590), 180, 360, fill=(20, 40, 78), outline=acc, width=4)

    try:
        font = ImageFont.truetype("arialbd.ttf", 72)
    except Exception:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), initials, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text((w // 2 - tw / 2, 175 - th / 2), initials, fill=(255, 255, 255), font=font)
    img.save(path, "PNG")


class Command(BaseCommand):
    help = "Seeds demo HammerSold data (clearly marked as demo data) for full end-to-end testing."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing demo tournament before seeding.")

    def handle(self, *args, **options):
        media_root = Path(settings.MEDIA_ROOT)
        demo_dir = media_root / "demo"
        (demo_dir / "logos").mkdir(parents=True, exist_ok=True)
        (demo_dir / "players").mkdir(parents=True, exist_ok=True)

        # 1. Create Demo Users
        organizer, _ = User.objects.get_or_create(
            username="organizer",
            defaults={
                "email": "organizer@cricbid.demo",
                "first_name": "Arjun",
                "last_name": "Mehta",
                "role": User.Role.ADMIN,
                "phone": "+91 98201 11223",
                "is_staff": True,
                "is_superuser": True,
            },
        )
        organizer.set_password("cricbid123")
        organizer.save()

        operator, _ = User.objects.get_or_create(
            username="operator",
            defaults={
                "email": "operator@cricbid.demo",
                "first_name": "Rohan",
                "last_name": "Kulkarni",
                "role": User.Role.OPERATOR,
                "phone": "+91 98201 44556",
            },
        )
        operator.set_password("cricbid123")
        operator.save()

        # 2. Organization
        org, _ = Organization.objects.get_or_create(
            slug="cricbid-premier-sports-demo",
            defaults={
                "name": "HammerSold Premier Sports League [DEMO]",
                "description": "Demo sports organization for testing live cricket player auctions.",
                "contact_email": "events@cricbid.demo",
                "contact_phone": "+91 98201 11223",
                "city": "Mumbai",
                "owner": organizer,
            },
        )

        if options["reset"]:
            from apps.auction.services.demo import get_or_create_public_demo_tournament, reset_demo_tournament

            public_demo = get_or_create_public_demo_tournament()
            reset_demo_tournament(public_demo, owner_user=None)
            self.stdout.write(
                self.style.SUCCESS(
                    f"Reset public demo tournament '{public_demo.name}' (ID={public_demo.id}) to pristine starting state."
                )
            )
            return

        existing = Tournament.objects.filter(slug="cricbid-premier-league-2026-demo").first()
        if existing:
            self.stdout.write(self.style.WARNING("Demo tournament already exists. Use --reset to recreate."))
            return

        # Generate Tournament Logo
        t_logo_rel = "demo/logos/tournament_cpl.png"
        _generate_crest_png(media_root / t_logo_rel, "CPL", "#0b1e47", "#00e5ff", "2026")

        # 3. Create Demo Tournament
        tournament = Tournament.objects.create(
            organization=org,
            created_by=organizer,
            name="HammerSold Premier League [DEMO]",
            slug="cricbid-premier-league-2026-demo",
            season="Season 2026 — Demo Edition",
            description="Official demo tournament showcasing HammerSold's live LED broadcast system, dynamic maximum bid calculator, real-time bidding console, and automated squad management.",
            logo=t_logo_rel,
            venue="Wankhede Broadcast Arena",
            location="Mumbai, India",
            start_date=timezone.now().date() + timezone.timedelta(days=14),
            end_date=timezone.now().date() + timezone.timedelta(days=30),
            auction_date=timezone.now().date(),
            organizer_name="HammerSold Events (Demo)",
            organizer_email="events@cricbid.demo",
            organizer_phone="+91 98201 11223",
            currency="INR",
            currency_symbol="₹",
            registration_fee=Decimal("500.00"),
            payment_phone="8919910279",
            status=Tournament.Status.LIVE,
            is_demo=True,
        )

        settings_obj = TournamentSettings.objects.create(
            tournament=tournament,
            auction_mode=TournamentSettings.AuctionMode.LIVE_OPERATOR,
            team_purse=Decimal("1500000.00"),
            squad_size=15,
            min_squad_size=11,
            max_squad_size=18,
            default_base_price=Decimal("10000.00"),
            min_bid_increment=Decimal("5000.00"),
            bid_increment_slabs=[
                {"up_to": 50000, "increment": 5000},
                {"up_to": 150000, "increment": 10000},
                {"up_to": 500000, "increment": 25000},
            ],
            countdown_seconds=30,
            reset_timer_on_bid=True,
            allow_reauction=True,
            unsold_rule=TournamentSettings.UnsoldRule.REAUCTION_AT_BASE,
            max_overseas_players=4,
            role_requirements={"BATTER": 2, "BOWLER": 2, "ALL_ROUNDER": 1, "WICKETKEEPER": 1},
            payment_required_for_approval=False,
            custom_rules="Demo tournament rules: Minimum 11 players per squad (2 Batters, 2 Bowlers, 1 All-Rounder, 1 Wicketkeeper). Max 4 overseas players. Unsold players eligible for Round 2 re-auction.",
        )

        OperatorPermission.objects.get_or_create(
            tournament=tournament,
            user=operator,
            defaults={
                "can_control_auction": True,
                "can_approve_registrations": True,
                "can_manage_payments": True,
            },
        )

        # 4. Player Categories
        cat_marquee = PlayerCategory.objects.create(
            tournament=tournament, name="Marquee", base_price=Decimal("50000.00"),
            min_bid_increment=Decimal("10000.00"), display_order=1, color_code="#f59e0b",
            description="Icon & Marquee franchise stars",
        )
        cat_a = PlayerCategory.objects.create(
            tournament=tournament, name="Grade A", base_price=Decimal("30000.00"),
            min_bid_increment=Decimal("5000.00"), display_order=2, color_code="#00d4ff",
            description="Premier domestic & international specialists",
        )
        cat_b = PlayerCategory.objects.create(
            tournament=tournament, name="Grade B", base_price=Decimal("20000.00"),
            min_bid_increment=Decimal("5000.00"), display_order=3, color_code="#3b82f6",
            description="Proven league performers",
        )
        cat_em = PlayerCategory.objects.create(
            tournament=tournament, name="Emerging", base_price=Decimal("10000.00"),
            min_bid_increment=Decimal("5000.00"), display_order=4, color_code="#10b981",
            description="Rising youth & uncapped talent",
        )

        # 5. Create Demo Teams with custom generated logos & varied purses
        team_specs = [
            ("Mumbai Thunderbolts", "MTB", "#0c2d6b", "#00e5ff", "Vikram Singhania", "Mumbai", Decimal("1500000"), Team.RegistrationStatus.APPROVED),
            ("Royal Bengaluru Strikers", "RBS", "#58111a", "#f59e0b", "Ananya Rao", "Bengaluru", Decimal("1500000"), Team.RegistrationStatus.APPROVED),
            ("Chennai Marina Kings", "CMK", "#713f12", "#facc15", "Karthik Subramanian", "Chennai", Decimal("1450000"), Team.RegistrationStatus.APPROVED),
            ("Delhi Capital Hawks", "DCH", "#1e3a8a", "#38bdf8", "Siddharth Malhotra", "New Delhi", Decimal("1600000"), Team.RegistrationStatus.APPROVED),
            ("Kolkata Knight Falcons", "KKF", "#3b0764", "#c084fc", "Debashish Bose", "Kolkata", Decimal("1500000"), Team.RegistrationStatus.APPROVED),
            ("Hyderabad Solar Titans", "HST", "#7c2d12", "#fb923c", "Praveen Reddy", "Hyderabad", Decimal("1400000"), Team.RegistrationStatus.APPROVED),
            ("Jaipur Desert Royals", "JDR", "#831843", "#f472b6", "Rajeshwar Rathore", "Jaipur", Decimal("1500000"), Team.RegistrationStatus.PENDING),
        ]

        teams = []
        for name, short, bg, acc, owner, city, purse, reg_status in team_specs:
            logo_rel = f"demo/logos/team_{short.lower()}.png"
            _generate_crest_png(media_root / logo_rel, short, bg, acc, "HAMMERSOLD")
            t = Team.objects.create(
                tournament=tournament,
                name=name,
                short_name=short,
                logo=logo_rel,
                primary_color=acc,
                owner_name=owner,
                representative_name=owner,
                phone="+91 98000 12345",
                email=f"{short.lower()}@cricbid.demo",
                city=city,
                registration_status=reg_status,
                registered_via=(
                    Team.RegistrationSource.SELF_LINK
                    if reg_status == Team.RegistrationStatus.PENDING
                    else Team.RegistrationSource.MANUAL
                ),
                total_purse=purse,
                remaining_purse=purse,
                is_demo=True,
            )
            teams.append(t)

        # Check available generated studio portraits
        portrait_map = {
            Player.Role.BATTER: "demo/players/player_batter_1.jpg",
            Player.Role.BOWLER: "demo/players/player_bowler_1.jpg",
            Player.Role.ALL_ROUNDER: "demo/players/player_allrounder_1.jpg",
            Player.Role.WICKETKEEPER: "demo/players/player_keeper_1.jpg",
            Player.Role.WICKETKEEPER_BATTER: "demo/players/player_keeper_1.jpg",
        }
        # Ensure fallback images exist if studio portraits weren't copied yet
        for role_key, rel_path in portrait_map.items():
            if not (media_root / rel_path).exists():
                _generate_fallback_player_portrait(media_root / rel_path, role_key[:2], "#00e5ff")

        # 6. Create 24 diverse Demo Players
        players_spec = [
            # (name, age, city, role, bat, bowl, cat, base, matches, runs, wkts, avg, sr, econ, hs, bb, overseas, reg_status)
            ("Aarav Verma", 26, "Mumbai", Player.Role.BATTER, "RIGHT_HAND", "NONE", cat_marquee, 50000, 74, 2890, 4, 44.5, 148.2, 0, "114*", "1/18", False, "APPROVED"),
            ("Kabir Deshmukh", 25, "Pune", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_FAST", cat_marquee, 50000, 62, 180, 98, 12.1, 108.0, 7.25, "28", "5/21", False, "APPROVED"),
            ("Liam Henderson", 28, "Melbourne", Player.Role.ALL_ROUNDER, "LEFT_HAND", "RIGHT_ARM_MEDIUM", cat_marquee, 50000, 88, 2140, 76, 34.8, 152.4, 7.80, "92*", "4/26", True, "APPROVED"),
            ("Rishabh Nair", 24, "Kochi", Player.Role.WICKETKEEPER_BATTER, "LEFT_HAND", "NONE", cat_marquee, 50000, 58, 1890, 0, 38.6, 145.9, 0, "102*", "-", False, "APPROVED"),
            ("Devansh Rathore", 27, "Jaipur", Player.Role.BATTER, "RIGHT_HAND", "RIGHT_ARM_OFFBREAK", cat_a, 30000, 54, 1740, 12, 36.2, 138.4, 8.10, "89", "2/24", False, "APPROVED"),
            ("Harshvardhan Gill", 23, "Chandigarh", Player.Role.BOWLER, "LEFT_HAND", "LEFT_ARM_FAST", cat_a, 30000, 41, 95, 64, 9.5, 98.0, 7.65, "19*", "4/19", False, "APPROVED"),
            ("Marcus Stoinis-Vance", 29, "Perth", Player.Role.ALL_ROUNDER, "RIGHT_HAND", "RIGHT_ARM_FAST", cat_a, 30000, 79, 1680, 58, 31.4, 144.8, 8.40, "84*", "3/22", True, "APPROVED"),
            ("Pranav Iyer", 26, "Chennai", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_LEGBREAK", cat_a, 30000, 52, 210, 74, 14.0, 112.0, 6.92, "31", "4/16", False, "APPROVED"),
            ("Yashwant Choudhary", 25, "Lucknow", Player.Role.WICKETKEEPER, "RIGHT_HAND", "NONE", cat_a, 30000, 48, 1210, 0, 31.0, 132.5, 0, "76*", "-", False, "APPROVED"),
            ("Surya Prakash Reddy", 22, "Hyderabad", Player.Role.ALL_ROUNDER, "RIGHT_HAND", "RIGHT_ARM_MEDIUM", cat_b, 20000, 36, 980, 34, 29.8, 141.0, 7.95, "71*", "3/28", False, "APPROVED"),
            ("Kunal Chatterjee", 27, "Kolkata", Player.Role.BOWLER, "LEFT_HAND", "LEFT_ARM_ORTHODOX", cat_b, 20000, 49, 260, 61, 15.3, 115.2, 6.85, "34*", "4/23", False, "APPROVED"),
            ("Nikhil Joshi", 24, "Ahmedabad", Player.Role.BATTER, "LEFT_HAND", "NONE", cat_b, 20000, 42, 1320, 0, 34.7, 136.8, 0, "95", "-", False, "APPROVED"),
            ("Dwayne Fletcher", 30, "Kingston", Player.Role.ALL_ROUNDER, "RIGHT_HAND", "RIGHT_ARM_MEDIUM", cat_b, 20000, 66, 1290, 52, 27.4, 156.2, 8.60, "81*", "3/31", True, "APPROVED"),
            ("Raghavendra Kulkarni", 25, "Nagpur", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_OFFBREAK", cat_b, 20000, 38, 140, 48, 11.2, 102.0, 7.12, "22", "3/17", False, "APPROVED"),
            ("Tanmay Tiwari", 21, "Indore", Player.Role.BATTER, "RIGHT_HAND", "NONE", cat_em, 10000, 22, 690, 0, 34.5, 140.2, 0, "78*", "-", False, "APPROVED"),
            ("Shubham Patil", 20, "Kolhapur", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_FAST", cat_em, 10000, 19, 45, 29, 9.0, 95.0, 7.88, "14", "3/24", False, "APPROVED"),
            ("Zaid Siddiqui", 22, "Bhopal", Player.Role.ALL_ROUNDER, "LEFT_HAND", "LEFT_ARM_ORTHODOX", cat_em, 10000, 27, 540, 31, 25.7, 133.4, 7.35, "64", "3/19", False, "APPROVED"),
            ("Arnav Banerjee", 19, "Kolkata", Player.Role.WICKETKEEPER_BATTER, "RIGHT_HAND", "NONE", cat_em, 10000, 16, 480, 0, 32.0, 137.5, 0, "69*", "-", False, "APPROVED"),
            ("Vikrant Tomar", 23, "Dehradun", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_MEDIUM", cat_em, 10000, 24, 110, 33, 12.2, 104.5, 7.72, "21*", "3/26", False, "APPROVED"),
            ("Omkar Sawant", 21, "Nashik", Player.Role.BATTER, "LEFT_HAND", "NONE", cat_em, 10000, 20, 610, 0, 32.1, 139.0, 0, "82", "-", False, "APPROVED"),
            ("Callum Brooks", 26, "Auckland", Player.Role.BOWLER, "LEFT_HAND", "LEFT_ARM_FAST", cat_em, 10000, 31, 88, 44, 11.0, 101.0, 7.90, "18", "4/29", True, "APPROVED"),
            ("Pratik Sharma", 22, "Surat", Player.Role.ALL_ROUNDER, "RIGHT_HAND", "RIGHT_ARM_LEGBREAK", cat_em, 10000, 25, 470, 28, 24.7, 131.8, 7.45, "58*", "3/22", False, "APPROVED"),
            # 2 Pending Self-Registered Players for approval & payment testing
            ("Ishaan Malhotra", 21, "Noida", Player.Role.BATTER, "RIGHT_HAND", "NONE", cat_em, 10000, 18, 520, 0, 30.6, 135.4, 0, "74", "-", False, "PENDING"),
            ("Tejas Gowda", 23, "Mysuru", Player.Role.BOWLER, "RIGHT_HAND", "RIGHT_ARM_FAST", cat_b, 20000, 29, 75, 39, 10.5, 96.0, 7.60, "16", "4/27", False, "PENDING"),
        ]

        created_players = []
        for idx, spec in enumerate(players_spec, start=1):
            (
                name, age, city, role, bat, bowl, cat, base, matches, runs, wkts,
                avg, sr, econ, hs, bb, overseas, reg_status
            ) = spec
            p = Player.objects.create(
                tournament=tournament,
                player_code=f"CPL-{idx:03d}",
                full_name=name,
                photo=portrait_map[role],
                age=age,
                city=city,
                phone=f"+91 98100 {10000 + idx}",
                email=f"{name.lower().replace(' ', '.')}@cricbid.demo",
                role=role,
                batting_style=bat,
                bowling_style=bowl,
                is_overseas=overseas,
                category=cat,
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
                auction_order=idx,
                is_demo=True,
            )
            created_players.append(p)

            # Registration payment record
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
                verified_by=organizer if reg_status == "APPROVED" else None,
                notes="Demo seed payment record",
            )

        # 7. Create Live Auction Session with realistic in-progress state
        session = AuctionSession.objects.create(
            tournament=tournament,
            status=AuctionSession.Status.LIVE,
            current_round=1,
            timer_seconds_remaining=settings_obj.countdown_seconds,
            timer_running=False,
            started_at=timezone.now(),
        )

        # Mark 4 players SOLD to different teams
        pre_sales = [
            (created_players[0], teams[0], Decimal("210000.00")),  # Aarav Verma -> Mumbai Thunderbolts
            (created_players[1], teams[1], Decimal("185000.00")),  # Kabir Deshmukh -> Royal Bengaluru Strikers
            (created_players[2], teams[2], Decimal("240000.00")),  # Liam Henderson -> Chennai Marina Kings
            (created_players[3], teams[3], Decimal("175000.00")),  # Rishabh Nair -> Delhi Capital Hawks
        ]
        for player, team, price in pre_sales:
            player.auction_status = Player.AuctionStatus.SOLD
            player.sold_to_team = team
            player.sold_price = price
            player.sold_at = timezone.now()
            player.save()
            TeamSquadEntry.objects.create(
                tournament=tournament,
                team=team,
                player=player,
                purchase_price=price,
                round_number=1,
            )
            Bid.objects.create(
                session=session,
                player=player,
                team=team,
                amount=price,
                increment=Decimal("10000.00"),
                round_number=1,
                placed_by=operator,
            )
            AuctionEvent.objects.create(
                session=session,
                event_type=AuctionEvent.EventType.PLAYER_SOLD,
                operator=operator,
                player=player,
                team=team,
                new_value={"sold_price": float(price)},
                note=f"SOLD! {player.full_name} sold to {team.name} for ₹{price:,.0f}.",
            )
            team.recalculate_financials()

        # Mark 2 players UNSOLD so re-auction can be tested right away
        for unsold_p in (created_players[12], created_players[13]):
            unsold_p.auction_status = Player.AuctionStatus.UNSOLD
            unsold_p.save(update_fields=["auction_status"])
            AuctionEvent.objects.create(
                session=session,
                event_type=AuctionEvent.EventType.PLAYER_UNSOLD,
                operator=operator,
                player=unsold_p,
                note=f"UNSOLD: {unsold_p.full_name}.",
            )

        # Put player #5 (Devansh Rathore) live ON_BLOCK with active bidding!
        live_player = created_players[4]
        live_player.auction_status = Player.AuctionStatus.ON_BLOCK
        live_player.save(update_fields=["auction_status"])

        Bid.objects.create(
            session=session,
            player=live_player,
            team=teams[4],
            amount=Decimal("30000.00"),
            increment=Decimal("0.00"),
            round_number=1,
            placed_by=operator,
        )
        Bid.objects.create(
            session=session,
            player=live_player,
            team=teams[0],
            amount=Decimal("45000.00"),
            increment=Decimal("5000.00"),
            round_number=1,
            placed_by=operator,
        )

        session.current_player = live_player
        session.highest_bidder = teams[0]
        session.current_bid = Decimal("45000.00")
        session.current_bid_increment = Decimal("5000.00")
        session.timer_seconds_remaining = 24
        session.timer_running = False
        session.last_action_type = "BID"
        session.last_action_payload = {
            "team_id": teams[0].id,
            "team_name": teams[0].name,
            "amount": 45000.0,
            "increment": 5000.0,
        }
        session.save()

        AuctionEvent.objects.create(
            session=session,
            event_type=AuctionEvent.EventType.BID_PLACED,
            operator=operator,
            player=live_player,
            team=teams[0],
            new_value={"current_bid": 45000.0},
            note=f"{teams[0].name} bid ₹45,000 for {live_player.full_name}.",
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded demo tournament '{tournament.name}' (ID={tournament.id}) with "
                f"{len(teams)} teams, {len(created_players)} players, and active live auction session!\n"
                f"Demo Organizer Login: organizer / cricbid123\n"
                f"Demo Operator Login:  operator  / cricbid123"
            )
        )
