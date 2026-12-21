import io
from decimal import Decimal
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from apps.users.models import User
from apps.tournaments.models import Tournament
from apps.teams.models import Team
from apps.players.models import Player
from apps.payments.models import Payment


def _dummy_png_upload(name="test.png"):
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (0, 120, 255)).save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


class CricBidEndToEndAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_user = User.objects.create_user(
            username="super_admin_test",
            email="admin@test.com",
            password="password123",
            role=User.Role.ADMIN,
            is_superuser=True,
        )
        admin_login = self.client.post(
            "/api/auth/admin-login/",
            {"username": "admin@test.com", "password": "password123"},
            format="json",
        )
        self.assertEqual(admin_login.status_code, 200)
        self.admin_client = APIClient()
        self.admin_client.credentials(HTTP_AUTHORIZATION=f"Token {admin_login.data['token']}")

        self.organizer = User.objects.create_user(
            username="org_test",
            email="org@test.com",
            password="password123",
            role=User.Role.ORGANIZER,
        )
        res = self.client.post(
            "/api/auth/login/",
            {"username": "org_test", "password": "password123"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.token = res.data["token"]
        self.auth_client = APIClient()
        self.auth_client.credentials(HTTP_AUTHORIZATION=f"Token {self.token}")

    def test_full_tournament_registration_upload_auction_and_reports_flow(self):
        # 1. Create tournament with Star/Gold/Silver category base prices & logo upload
        t_res = self.auth_client.post(
            "/api/tournaments/",
            {
                "name": "API Championship",
                "season": "2026",
                "team_purse": "1500000",
                "squad_size": "15",
                "min_squad_size": "15",
                "max_squad_size": "15",
                "default_base_price": "10000",
                "star_base_price": "50000",
                "gold_base_price": "25000",
                "silver_base_price": "10000",
                "min_bid_increment": "5000",
                "registration_fee": "500",
                "logo": _dummy_png_upload("t_logo.png"),
                "help_contacts": '[{"name": "Desk", "phone": "9876543210"}]',
            },
            format="multipart",
        )
        self.assertEqual(t_res.status_code, 201, t_res.data)
        tid = t_res.data["id"]
        self.assertEqual(Decimal(str(t_res.data["settings"]["star_base_price"])), Decimal("50000.00"))
        self.assertEqual(Decimal(str(t_res.data["settings"]["gold_base_price"])), Decimal("25000.00"))
        self.assertEqual(Decimal(str(t_res.data["settings"]["silver_base_price"])), Decimal("10000.00"))
        self.assertEqual(t_res.data["approval_status"], "PENDING_APPROVAL")
        # Organizer cannot start auction before Website Admin approves
        blocked_start = self.auth_client.post(f"/api/auction/{tid}/start/")
        self.assertEqual(blocked_start.status_code, 400)
        # Website Admin approves the tournament
        approve_t = self.admin_client.post(f"/api/tournaments/{tid}/approve-tournament/")
        self.assertEqual(approve_t.status_code, 200)
        self.assertEqual(approve_t.data["approval_status"], "APPROVED")

        team_token = t_res.data["team_registration_token"]
        player_token = t_res.data["player_registration_token"]

        # 2. Public team self-registration with logo upload
        tm_pub = self.client.post(
            f"/api/public/register/team/{team_token}/",
            {
                "name": "Solar Warriors",
                "short_name": "SW",
                "owner_name": "Ramesh",
                "phone": "9999988888",
                "email": "sw@example.com",
                "city": "Pune",
                "logo": _dummy_png_upload("team_logo.png"),
            },
            format="multipart",
        )
        self.assertEqual(tm_pub.status_code, 201, tm_pub.data)
        team_id = tm_pub.data["team"]["id"]
        self.assertEqual(tm_pub.data["team"]["registration_status"], "PENDING")

        # Approve team
        ap_res = self.auth_client.post(f"/api/teams/{team_id}/approve/")
        self.assertEqual(ap_res.status_code, 200)
        self.assertEqual(ap_res.data["registration_status"], "APPROVED")

        # Organizer manual team creation requires a logo
        tm2_missing_logo = self.auth_client.post(
            "/api/teams/",
            {"tournament": tid, "name": "Metro Lions", "short_name": "ML"},
            format="multipart",
        )
        self.assertEqual(tm2_missing_logo.status_code, 400)

        # Add a second team manually with logo
        tm2_res = self.auth_client.post(
            "/api/teams/",
            {
                "tournament": tid,
                "name": "Metro Lions",
                "short_name": "ML",
                "logo": _dummy_png_upload("team2_logo.png"),
            },
            format="multipart",
        )
        self.assertEqual(tm2_res.status_code, 201, tm2_res.data)
        team2_id = tm2_res.data["id"]

        # 3. Public player self-registration validation checks:
        # 3a. Missing payment screenshot rejected
        bad_pl_no_ss = self.client.post(
            f"/api/public/register/player/{player_token}/",
            {
                "full_name": "Rohan Star",
                "age": "24",
                "phone": "9876543210",
                "city": "Mumbai",
                "role": "BATTER",
                "batting_style": "RIGHT_HAND",
                "bowling_style": "NONE",
                "tshirt_size": "L",
                "jersey_number": "7",
                "transaction_id": "UTR432198765432",
                "photo": _dummy_png_upload("player_photo.png"),
            },
            format="multipart",
        )
        self.assertEqual(bad_pl_no_ss.status_code, 400)

        # 3b. Invalid phone (not 10 digits) rejected
        bad_pl_phone = self.client.post(
            f"/api/public/register/player/{player_token}/",
            {
                "full_name": "Rohan Star",
                "age": "24",
                "phone": "98765",
                "city": "Mumbai",
                "role": "BATTER",
                "batting_style": "RIGHT_HAND",
                "bowling_style": "NONE",
                "tshirt_size": "L",
                "jersey_number": "7",
                "transaction_id": "UTR432198765432",
                "photo": _dummy_png_upload("player_photo.png"),
                "payment_screenshot": _dummy_png_upload("pay_proof.png"),
            },
            format="multipart",
        )
        self.assertEqual(bad_pl_phone.status_code, 400)

        # 3c. Valid public player self-registration WITHOUT email (optional!), with 10-digit phone, photo, Txn ID & payment screenshot
        pl_pub = self.client.post(
            f"/api/public/register/player/{player_token}/",
            {
                "full_name": "Rohan Star",
                "age": "24",
                "phone": "9876543210",
                "email": "",
                "city": "Mumbai",
                "role": "BATTER",
                "batting_style": "RIGHT_HAND",
                "bowling_style": "NONE",
                "tshirt_size": "L",
                "jersey_number": "7",
                "transaction_id": "UTR432198765432",
                "photo": _dummy_png_upload("player_photo.png"),
                "payment_screenshot": _dummy_png_upload("pay_proof.png"),
            },
            format="multipart",
        )
        self.assertEqual(pl_pub.status_code, 201, pl_pub.data)
        self.assertTrue(bool(pl_pub.data["payment"]["screenshot"]))
        self.assertEqual(pl_pub.data["player"]["category_tier"], "SILVER")
        self.assertEqual(Decimal(str(pl_pub.data["player"]["base_price"])), Decimal("10000.00"))
        player_id = pl_pub.data["player"]["id"]
        payment_id = pl_pub.data["payment"]["id"]

        # Edit registered team & player in place; test organizer Star/Gold/Silver category assignment
        edit_tm = self.auth_client.patch(
            f"/api/teams/{team_id}/",
            {"short_name": "SLW", "city": "Mumbai"},
            format="multipart",
        )
        self.assertEqual(edit_tm.status_code, 200)
        self.assertEqual(edit_tm.data["short_name"], "SLW")

        # Organizer upgrades player to STAR -> base_price auto-becomes 50000
        edit_pl_star = self.auth_client.patch(
            f"/api/players/{player_id}/",
            {"full_name": "Rohan Star Updated", "category_tier": "STAR"},
            format="multipart",
        )
        self.assertEqual(edit_pl_star.status_code, 200, edit_pl_star.data)
        self.assertEqual(edit_pl_star.data["category_tier"], "STAR")
        self.assertEqual(Decimal(str(edit_pl_star.data["base_price"])), Decimal("50000.00"))

        # Restore back to SILVER (10000) for exact max-bid calculation test below
        edit_pl_silver = self.auth_client.patch(
            f"/api/players/{player_id}/",
            {"category_tier": "SILVER"},
            format="multipart",
        )
        self.assertEqual(edit_pl_silver.status_code, 200)
        self.assertEqual(Decimal(str(edit_pl_silver.data["base_price"])), Decimal("10000.00"))

        # Verify payment manually
        pay_res = self.auth_client.post(
            f"/api/payments/{payment_id}/verify-manual/",
            {"status": "MANUALLY_VERIFIED", "transaction_id": "UPI123456"},
            format="json",
        )
        self.assertEqual(pay_res.status_code, 200)
        self.assertEqual(pay_res.data["status"], "MANUALLY_VERIFIED")

        # Approve player
        p_ap = self.auth_client.post(f"/api/players/{player_id}/approve/")
        self.assertEqual(p_ap.status_code, 200)

        # Add 14 more players so pool has 15 players total
        tournament = Tournament.objects.get(pk=tid)
        for i in range(14):
            Player.objects.create(
                tournament=tournament,
                full_name=f"Squad Filler {i+1}",
                base_price=Decimal("10000.00"),
                registration_status=Player.RegistrationStatus.APPROVED,
            )

        # 4. Run live auction via API (including Pause & Resume)
        self.assertEqual(self.auth_client.post(f"/api/auction/{tid}/start/").status_code, 200)
        pause_res = self.auth_client.post(f"/api/auction/{tid}/pause/")
        self.assertEqual(pause_res.status_code, 200)
        self.assertEqual(pause_res.data["session"]["status"], "PAUSED")
        resume_res = self.auth_client.post(f"/api/auction/{tid}/start/")
        self.assertEqual(resume_res.status_code, 200)
        self.assertEqual(resume_res.data["session"]["status"], "LIVE")
        sel = self.auth_client.post(
            f"/api/auction/{tid}/select-player/", {"player_id": player_id}, format="json"
        )
        self.assertEqual(sel.status_code, 200)

        # Check calculated max bid = 13,60,000
        team1_state = next(t for t in sel.data["teams"] if t["team_id"] == team_id)
        self.assertEqual(team1_state["max_bid_allowed"], 1360000.0)

        # Invalid bid > max_bid rejected by backend
        bad_bid = self.auth_client.post(
            f"/api/auction/{tid}/bid/",
            {"team_id": team_id, "amount": 1400000},
            format="json",
        )
        self.assertEqual(bad_bid.status_code, 400)

        # Valid bid accepted
        ok_bid = self.auth_client.post(
            f"/api/auction/{tid}/bid/",
            {"team_id": team_id, "amount": 50000},
            format="json",
        )
        self.assertEqual(ok_bid.status_code, 200)
        self.assertEqual(ok_bid.data["session"]["current_bid"], 50000.0)

        # Flexible bid increase by team2 (e.g. +1,500 instead of forced +5,000!)
        ok_bid2 = self.auth_client.post(
            f"/api/auction/{tid}/bid/",
            {"team_id": team2_id, "amount": 51500},
            format="json",
        )
        self.assertEqual(ok_bid2.status_code, 200)
        self.assertEqual(ok_bid2.data["session"]["current_bid"], 51500.0)

        # Mark SOLD
        sold_res = self.auth_client.post(f"/api/auction/{tid}/sold/")
        self.assertEqual(sold_res.status_code, 200)
        self.assertEqual(sold_res.data["session"]["last_action_type"], "SOLD")

        # 4b. Edit tournament-level base price & bid increment after a player is SOLD
        upd_settings = self.auth_client.patch(
            f"/api/tournaments/{tid}/settings/",
            {"default_base_price": "20000", "min_bid_increment": "1000"},
            format="json",
        )
        self.assertEqual(upd_settings.status_code, 200, upd_settings.data)
        self.assertEqual(upd_settings.data["updated_players_count"], 14)

        # Already SOLD player's historical base_price and sold_price must remain untouched
        sold_player = Player.objects.get(pk=player_id)
        self.assertEqual(sold_player.sold_price, Decimal("51500.00"))
        self.assertEqual(sold_player.base_price, Decimal("10000.00"))

        # Un-auctioned players automatically receive the new tournament base price (20000)
        next_sel = self.auth_client.post(f"/api/auction/{tid}/next-player/", {}, format="json")
        self.assertEqual(next_sel.status_code, 200)
        self.assertEqual(next_sel.data["current_player"]["base_price"], 20000.0)
        self.assertEqual(next_sel.data["settings"]["min_bid_increment"], 1000.0)

        # Opening bid at base price (20000), then UP (+1000 -> 21000), UP (+1000 -> 22000), DOWN (21000)
        open_bid = self.auth_client.post(
            f"/api/auction/{tid}/bid/", {"team_id": team_id}, format="json"
        )
        self.assertEqual(open_bid.status_code, 200)
        self.assertEqual(open_bid.data["session"]["current_bid"], 20000.0)

        up1 = self.auth_client.post(
            f"/api/auction/{tid}/adjust-bid/", {"direction": "UP"}, format="json"
        )
        self.assertEqual(up1.status_code, 200)
        self.assertEqual(up1.data["session"]["current_bid"], 21000.0)

        up2 = self.auth_client.post(
            f"/api/auction/{tid}/adjust-bid/", {"direction": "UP"}, format="json"
        )
        self.assertEqual(up2.status_code, 200)
        self.assertEqual(up2.data["session"]["current_bid"], 22000.0)

        down1 = self.auth_client.post(
            f"/api/auction/{tid}/adjust-bid/", {"direction": "DOWN"}, format="json"
        )
        self.assertEqual(down1.status_code, 200)
        self.assertEqual(down1.data["session"]["current_bid"], 21000.0)

        down2 = self.auth_client.post(
            f"/api/auction/{tid}/adjust-bid/", {"direction": "DOWN"}, format="json"
        )
        self.assertEqual(down2.status_code, 200)
        self.assertEqual(down2.data["session"]["current_bid"], 20000.0)

        # Cannot adjust below base price
        down_blocked = self.auth_client.post(
            f"/api/auction/{tid}/adjust-bid/", {"direction": "DOWN"}, format="json"
        )
        self.assertEqual(down_blocked.status_code, 400)

        # 5. Verify reports (JSON, CSV, Excel, PDF)
        self.assertEqual(self.client.get(f"/api/tournaments/{tid}/report/").status_code, 200)
        self.assertEqual(self.client.get(f"/api/tournaments/{tid}/report/csv/").status_code, 200)
        self.assertEqual(self.client.get(f"/api/tournaments/{tid}/report/excel/").status_code, 200)
        self.assertEqual(self.client.get(f"/api/tournaments/{tid}/report/pdf/").status_code, 200)
