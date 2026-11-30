from decimal import Decimal
from django.test import TestCase

from apps.tournaments.models import Tournament, TournamentSettings
from apps.teams.models import Team
from apps.players.models import Player
from apps.auction.models import AuctionSession
from apps.auction.services.max_bid import (
    calculate_team_max_bid,
    get_remaining_eligible_pool,
)
from apps.auction.services import engine


class MaxBidAndAuctionEngineTests(TestCase):
    def setUp(self):
        self.tournament = Tournament.objects.create(
            name="Test Championship",
            season="2026",
            currency="INR",
            currency_symbol="₹",
        )
        self.settings = TournamentSettings.objects.create(
            tournament=self.tournament,
            team_purse=Decimal("1500000.00"),
            squad_size=15,
            min_squad_size=15,
            max_squad_size=15,
            default_base_price=Decimal("10000.00"),
            min_bid_increment=Decimal("5000.00"),
            countdown_seconds=30,
            allow_reauction=True,
            role_requirements={},
        )
        self.session = AuctionSession.objects.create(
            tournament=self.tournament,
            timer_seconds_remaining=30,
        )
        self.team_a = Team.objects.create(
            tournament=self.tournament,
            name="Alpha XI",
            total_purse=Decimal("1500000.00"),
            remaining_purse=Decimal("1500000.00"),
        )
        self.team_b = Team.objects.create(
            tournament=self.tournament,
            name="Beta XI",
            total_purse=Decimal("1500000.00"),
            remaining_purse=Decimal("1500000.00"),
        )
        # Create 20 players with base price 10,000
        self.players = []
        for i in range(1, 21):
            p = Player.objects.create(
                tournament=self.tournament,
                full_name=f"Player {i}",
                role=Player.Role.BATTER if i % 2 == 0 else Player.Role.BOWLER,
                base_price=Decimal("10000.00"),
                registration_status=Player.RegistrationStatus.APPROVED,
            )
            self.players.append(p)

    def test_exact_section_11_max_bid_example(self):
        """
        Total purse: ₹15,00,000
        Squad size required: 15
        Players purchased: 0
        Current player base price: ₹10,000
        Remaining 14 players @ ₹10,000 = ₹1,40,000 reserve
        Max bid allowed: ₹13,60,000
        """
        current = self.players[0]
        pool = get_remaining_eligible_pool(self.tournament, exclude_player_id=current.id)
        calc = calculate_team_max_bid(
            team=self.team_a,
            settings_obj=self.settings,
            current_player=current,
            remaining_pool=pool,
        )
        self.assertEqual(calc["min_reserve_required"], 140000.0)
        self.assertEqual(calc["max_bid_allowed"], 1360000.0)
        self.assertEqual(calc["slots_required_after_current"], 14)
        self.assertTrue(calc["can_bid"])

    def test_dynamic_pool_base_prices_increase_reserve(self):
        """When remaining players have higher base prices, reserve uses actual pool prices."""
        # Raise base price of all other players to 20,000
        Player.objects.exclude(pk=self.players[0].id).update(base_price=Decimal("20000.00"))
        current = self.players[0]
        pool = get_remaining_eligible_pool(self.tournament, exclude_player_id=current.id)
        calc = calculate_team_max_bid(
            team=self.team_a,
            settings_obj=self.settings,
            current_player=current,
            remaining_pool=pool,
        )
        # 14 * 20,000 = 280,000 reserve -> 1,500,000 - 280,000 = 1,220,000
        self.assertEqual(calc["min_reserve_required"], 280000.0)
        self.assertEqual(calc["max_bid_allowed"], 1220000.0)

    def test_role_restriction_reserve(self):
        """If a team must still buy a Wicketkeeper and cheapest WK is 50,000, reserve includes 50,000."""
        self.settings.role_requirements = {"WICKETKEEPER": 1}
        self.settings.save()
        Player.objects.create(
            tournament=self.tournament,
            full_name="Keeper Star",
            role=Player.Role.WICKETKEEPER,
            base_price=Decimal("50000.00"),
            registration_status=Player.RegistrationStatus.APPROVED,
        )
        current = self.players[0]  # Bowler
        pool = get_remaining_eligible_pool(self.tournament, exclude_player_id=current.id)
        calc = calculate_team_max_bid(
            team=self.team_a,
            settings_obj=self.settings,
            current_player=current,
            remaining_pool=pool,
        )
        # 1 WK @ 50,000 + 13 others @ 10,000 = 180,000 reserve -> max bid 1,320,000
        self.assertEqual(calc["min_reserve_required"], 180000.0)
        self.assertEqual(calc["max_bid_allowed"], 1320000.0)

    def test_backend_rejects_bid_exceeding_max_bid(self):
        engine.start_auction(self.tournament.id)
        engine.select_player(self.tournament.id, self.players[0].id)
        # Attempt bid above ₹13,60,000 max bid
        with self.assertRaises(ValueError):
            engine.place_bid(self.tournament.id, self.team_a.id, custom_amount=Decimal("1400000.00"))

        # Valid bid at exact max bid succeeds
        state = engine.place_bid(self.tournament.id, self.team_a.id, custom_amount=Decimal("1360000.00"))
        self.assertEqual(state["session"]["current_bid"], 1360000.0)

    def test_sold_updates_purse_squad_and_undo_reverses_sale(self):
        engine.start_auction(self.tournament.id)
        engine.select_player(self.tournament.id, self.players[0].id)
        engine.place_bid(self.tournament.id, self.team_a.id, custom_amount=Decimal("100000.00"))
        sold_state = engine.mark_sold(self.tournament.id)

        self.team_a.refresh_from_db()
        self.players[0].refresh_from_db()
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.SOLD)
        self.assertEqual(self.team_a.players_purchased, 1)
        self.assertEqual(self.team_a.amount_spent, Decimal("100000.00"))
        self.assertEqual(self.team_a.remaining_purse, Decimal("1400000.00"))
        self.assertEqual(sold_state["session"]["last_action_type"], "SOLD")

        # Undo should reverse SOLD and restore team purse and player to ON_BLOCK
        undo_state = engine.undo_last_action(self.tournament.id)
        self.team_a.refresh_from_db()
        self.players[0].refresh_from_db()
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.ON_BLOCK)
        self.assertEqual(self.team_a.players_purchased, 0)
        self.assertEqual(self.team_a.remaining_purse, Decimal("1500000.00"))
        self.assertEqual(undo_state["current_player"]["id"], self.players[0].id)

    def test_unsold_and_reauction_workflow(self):
        engine.start_auction(self.tournament.id)
        engine.select_player(self.tournament.id, self.players[0].id)
        engine.mark_unsold(self.tournament.id)
        self.players[0].refresh_from_db()
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.UNSOLD)

        state = engine.reauction_unsold(self.tournament.id)
        self.players[0].refresh_from_db()
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.UPCOMING)
        self.assertEqual(state["session"]["current_round"], 2)

    def test_undo_and_redo_bid_and_rtm_workflow(self):
        engine.start_auction(self.tournament.id)
        engine.select_player(self.tournament.id, self.players[0].id)
        engine.place_bid(self.tournament.id, self.team_a.id, custom_amount=Decimal("20000.00"))
        engine.place_bid(self.tournament.id, self.team_b.id, custom_amount=Decimal("25000.00"))

        # Undo restores team_a @ 20,000 and enables redo
        after_undo = engine.undo_last_action(self.tournament.id)
        self.assertEqual(after_undo["session"]["current_bid"], 20000.0)
        self.assertEqual(after_undo["highest_bidder"]["team_id"], self.team_a.id)
        self.assertTrue(after_undo["session"]["can_redo"])

        # Redo restores team_b @ 25,000
        after_redo = engine.redo_last_action(self.tournament.id)
        self.assertEqual(after_redo["session"]["current_bid"], 25000.0)
        self.assertEqual(after_redo["highest_bidder"]["team_id"], self.team_b.id)
        self.assertFalse(after_redo["session"]["can_redo"])

        # RTM lets team_a match team_b's 25,000 bid and claim the player
        rtm_state = engine.apply_rtm(self.tournament.id, self.team_a.id)
        self.team_a.refresh_from_db()
        self.players[0].refresh_from_db()
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.SOLD)
        self.assertEqual(self.players[0].sold_to_team_id, self.team_a.id)
        self.assertEqual(self.players[0].sold_price, Decimal("25000.00"))
        self.assertTrue(rtm_state["session"]["last_action_payload"]["is_rtm"])
        self.assertEqual(self.team_a.remaining_purse, Decimal("1475000.00"))

        # Undo + Redo of RTM sale
        undone_rtm = engine.undo_last_action(self.tournament.id)
        self.assertTrue(undone_rtm["session"]["can_redo"])
        redone_rtm = engine.redo_last_action(self.tournament.id)
        self.assertEqual(redone_rtm["session"]["last_action_type"], "SOLD")
        self.assertTrue(redone_rtm["session"]["last_action_payload"]["is_rtm"])

    def test_paused_auction_blocks_bids_and_display_settings_persist(self):
        engine.start_auction(self.tournament.id)
        engine.select_player(self.tournament.id, self.players[0].id)
        engine.pause_auction(self.tournament.id)

        with self.assertRaises(ValueError):
            engine.place_bid(self.tournament.id, self.team_a.id)

        # Resume -> bid succeeds
        engine.start_auction(self.tournament.id)
        state = engine.place_bid(self.tournament.id, self.team_a.id)
        self.assertEqual(state["session"]["current_bid"], 10000.0)

        # Update display settings persists without modifying player DB data
        updated = engine.update_display_settings(
            self.tournament.id,
            {"show_category": False, "show_base_price": False},
        )
        self.assertFalse(updated["settings"]["display_settings"]["show_category"])
        self.assertFalse(updated["settings"]["display_settings"]["show_base_price"])
        self.assertTrue(updated["settings"]["display_settings"]["show_role"])

        self.players[0].refresh_from_db()
        self.assertEqual(self.players[0].base_price, Decimal("10000.00"))

    def test_custom_bid_increment_applies_uniformly_to_all_bidding(self):
        engine.start_auction(self.tournament.id)
        engine.select_player(self.tournament.id, self.players[0].id)

        # Configure custom increment ₹10,000 (overrides any legacy slabs)
        self.settings.bid_increment_slabs = [{"up_to": 50000, "increment": 25000}]
        self.settings.save()
        inc_state = engine.update_bid_increment(self.tournament.id, Decimal("10000.00"))
        self.assertEqual(inc_state["settings"]["min_bid_increment"], 10000.0)

        # Opening bid at base price (10,000)
        s1 = engine.place_bid(self.tournament.id, self.team_a.id)
        self.assertEqual(s1["session"]["current_bid"], 10000.0)

        # Next bid by team_b increases by exact configured ₹10,000 -> ₹20,000
        s2 = engine.place_bid(self.tournament.id, self.team_b.id)
        self.assertEqual(s2["session"]["current_bid"], 20000.0)

        # Keyboard UP (adjust_bid UP) raises by exact configured ₹10,000 -> ₹30,000
        s3 = engine.adjust_bid(self.tournament.id, "UP")
        self.assertEqual(s3["session"]["current_bid"], 30000.0)

        # Keyboard DOWN (adjust_bid DOWN) lowers by exact configured ₹10,000 -> ₹20,000
        s4 = engine.adjust_bid(self.tournament.id, "DOWN")
        self.assertEqual(s4["session"]["current_bid"], 20000.0)

    def test_organizer_and_tournament_approval_workflow(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient

        User = get_user_model()
        admin_user = User.objects.create_superuser(
            username="platform_admin_test",
            email="admin@test.local",
            password="adminpassword123",
            role="ADMIN",
        )
        client = APIClient()

        # 1. Public organizer registration creates PENDING account (no token)
        reg_res = client.post(
            "/api/auth/register/",
            {
                "organization_name": "Deccan Cricket Club",
                "first_name": "Kiran",
                "email": "kiran@deccan.test",
                "password": "password123",
            },
            format="json",
        )
        self.assertEqual(reg_res.status_code, 201)
        self.assertTrue(reg_res.data["pending_approval"])
        self.assertNotIn("token", reg_res.data)
        org_user_id = reg_res.data["user"]["id"]

        # 2. Pending organizer cannot log in yet
        blocked_login = client.post(
            "/api/auth/login/",
            {"username": "kiran@deccan.test", "password": "password123"},
            format="json",
        )
        self.assertEqual(blocked_login.status_code, 400)

        # 3. Platform Admin logs in via dedicated /api/auth/admin-login/ and approves organizer
        admin_login = client.post(
            "/api/auth/admin-login/",
            {"username": "platform_admin_test", "password": "adminpassword123"},
            format="json",
        )
        self.assertEqual(admin_login.status_code, 200)
        admin_token = admin_login.data["token"]

        client.credentials(HTTP_AUTHORIZATION=f"Token {admin_token}")
        approve_org = client.post(f"/api/auth/users/{org_user_id}/approve-organizer/")
        self.assertEqual(approve_org.status_code, 200)

        # 4. Approved organizer logs in, creates tournament -> PENDING_APPROVAL
        client.credentials()
        org_login = client.post(
            "/api/auth/login/",
            {"username": "kiran@deccan.test", "password": "password123"},
            format="json",
        )
        self.assertEqual(org_login.status_code, 200)
        org_token = org_login.data["token"]

        # Non-admin rejected from /api/auth/admin-login/
        non_admin = client.post(
            "/api/auth/admin-login/",
            {"username": "kiran@deccan.test", "password": "password123"},
            format="json",
        )
        self.assertEqual(non_admin.status_code, 403)

        client.credentials(HTTP_AUTHORIZATION=f"Token {org_token}")
        create_t = client.post(
            "/api/tournaments/",
            {"name": "Deccan Cup", "season": "2026"},
            format="json",
        )
        self.assertEqual(create_t.status_code, 201)
        self.assertEqual(create_t.data["approval_status"], "PENDING_APPROVAL")
        t_id = create_t.data["id"]
        p_token = create_t.data["player_registration_token"]

        # 5. Public player registration & auction start are BLOCKED before tournament approval
        blocked_reg = client.get(f"/api/public/registration/player/{p_token}/")
        self.assertEqual(blocked_reg.status_code, 403)
        blocked_start = client.post(f"/api/auction/{t_id}/start/")
        self.assertEqual(blocked_start.status_code, 400)

        # 6. Platform Admin approves tournament -> registration & auction become active!
        client.credentials(HTTP_AUTHORIZATION=f"Token {admin_token}")
        approve_t = client.post(f"/api/tournaments/{t_id}/approve-tournament/")
        self.assertEqual(approve_t.status_code, 200)
        self.assertEqual(approve_t.data["approval_status"], "APPROVED")

        client.credentials(HTTP_AUTHORIZATION=f"Token {org_token}")
        open_reg = client.get(f"/api/public/registration/player/{p_token}/")
        self.assertEqual(open_reg.status_code, 200)
        open_start = client.post(f"/api/auction/{t_id}/start/")
        self.assertEqual(open_start.status_code, 200)

    def test_reauction_auto_load_and_pdf_exports(self):
        from rest_framework.test import APIClient

        engine.start_auction(self.tournament.id)
        # Sell player 0 to Alpha XI and mark player 1 UNSOLD
        engine.select_player(self.tournament.id, self.players[0].id)
        engine.place_bid(self.tournament.id, self.team_a.id, custom_amount=Decimal("25000.00"))
        engine.mark_sold(self.tournament.id)

        engine.select_player(self.tournament.id, self.players[1].id)
        engine.mark_unsold(self.tournament.id)
        engine.end_auction(self.tournament.id)

        # Re-auction with auto_load=True reopens completed session and loads unsold player on block
        re_state = engine.reauction_unsold(self.tournament.id, auto_load=True)
        self.assertEqual(re_state["session"]["status"], "LIVE")
        self.assertEqual(re_state["current_player"]["id"], self.players[1].id)
        self.assertEqual(re_state["counts"]["unsold_count"], 0)

        # Verify both PDF download endpoints return valid PDF binaries
        client = APIClient()
        players_pdf = client.get(f"/api/tournaments/{self.tournament.id}/players/pdf/")
        self.assertEqual(players_pdf.status_code, 200)
        self.assertEqual(players_pdf["Content-Type"], "application/pdf")
        self.assertTrue(players_pdf.content.startswith(b"%PDF"))

        results_pdf = client.get(f"/api/tournaments/{self.tournament.id}/report/pdf/")
        self.assertEqual(results_pdf.status_code, 200)
        self.assertEqual(results_pdf["Content-Type"], "application/pdf")
        self.assertTrue(results_pdf.content.startswith(b"%PDF"))

    def test_strict_login_separation_and_set_admin_command(self):
        import io
        from django.contrib.auth import get_user_model
        from django.core.management import call_command
        from django.core.management.base import CommandError
        from rest_framework.authtoken.models import Token
        from rest_framework.test import APIClient

        User = get_user_model()
        admin_user = User.objects.create_superuser(
            username="primary_admin",
            email="old.admin@test.local",
            password="oldpassword123",
            role=User.Role.ADMIN,
        )
        org_user = User.objects.create_user(
            username="approved_org",
            email="org.only@test.local",
            password="orgpassword123",
            role=User.Role.ORGANIZER,
            approval_status=User.ApprovalStatus.APPROVED,
        )
        op_user = User.objects.create_user(
            username="op_only",
            email="op.only@test.local",
            password="oppassword123",
            role=User.Role.OPERATOR,
        )
        client = APIClient()

        # 1. Admin CANNOT log in via Organizer /api/auth/login/
        admin_on_org = client.post(
            "/api/auth/login/",
            {"username": "old.admin@test.local", "password": "oldpassword123"},
            format="json",
        )
        self.assertEqual(admin_on_org.status_code, 403)

        # 2. Organizer CANNOT log in via Admin /api/auth/admin-login/
        org_on_admin = client.post(
            "/api/auth/admin-login/",
            {"username": "org.only@test.local", "password": "orgpassword123"},
            format="json",
        )
        self.assertEqual(org_on_admin.status_code, 403)

        # 3. Operator CANNOT log in via either Organizer or Admin endpoints
        self.assertEqual(
            client.post(
                "/api/auth/login/",
                {"username": "op.only@test.local", "password": "oppassword123"},
                format="json",
            ).status_code,
            403,
        )
        self.assertEqual(
            client.post(
                "/api/auth/admin-login/",
                {"username": "op.only@test.local", "password": "oppassword123"},
                format="json",
            ).status_code,
            403,
        )

        # 4. Admin logs in via /api/auth/admin-login/ and gets token
        ok_admin = client.post(
            "/api/auth/admin-login/",
            {"username": "old.admin@test.local", "password": "oldpassword123"},
            format="json",
        )
        self.assertEqual(ok_admin.status_code, 200)
        old_token = ok_admin.data["token"]

        # 5. Organizer logs in via /api/auth/login/ and is blocked from admin-only endpoints
        ok_org = client.post(
            "/api/auth/login/",
            {"username": "org.only@test.local", "password": "orgpassword123"},
            format="json",
        )
        self.assertEqual(ok_org.status_code, 200)
        org_token = ok_org.data["token"]

        org_client = APIClient()
        org_client.credentials(HTTP_AUTHORIZATION=f"Token {org_token}")
        self.assertEqual(
            org_client.post(f"/api/auth/users/{org_user.id}/approve-organizer/").status_code, 403
        )
        self.assertEqual(
            org_client.post(f"/api/tournaments/{self.tournament.id}/approve-tournament/").status_code,
            403,
        )

        # 6. set_admin updates existing Admin in-place (no duplicate, hashed password, token revoked)
        out = io.StringIO()
        new_secret = "NewAdminPass#99"
        call_command(
            "set_admin",
            email="new.admin@test.local",
            password=new_secret,
            stdout=out,
        )
        output_text = out.getvalue()
        self.assertNotIn(new_secret, output_text)
        self.assertEqual(User.objects.filter(role=User.Role.ADMIN).count(), 1)
        admin_user.refresh_from_db()
        self.assertEqual(admin_user.email, "new.admin@test.local")
        self.assertTrue(admin_user.is_superuser)
        self.assertTrue(admin_user.is_staff)
        self.assertTrue(admin_user.check_password(new_secret))
        self.assertNotEqual(admin_user.password, new_secret)
        self.assertFalse(Token.objects.filter(key=old_token).exists())

        # Old credentials fail; new credentials succeed on /api/auth/admin-login/
        self.assertEqual(
            client.post(
                "/api/auth/admin-login/",
                {"username": "old.admin@test.local", "password": "oldpassword123"},
                format="json",
            ).status_code,
            400,
        )
        self.assertEqual(
            client.post(
                "/api/auth/admin-login/",
                {"username": "new.admin@test.local", "password": new_secret},
                format="json",
            ).status_code,
            200,
        )

        # Cannot assign an existing organizer's email to Admin
        with self.assertRaises(CommandError):
            call_command(
                "set_admin",
                email="org.only@test.local",
                password="anotherpassword123",
            )

        # In-app admin credential update endpoint (/api/auth/admin-credentials/)
        admin_login_resp = client.post(
            "/api/auth/admin-login/",
            {"username": "new.admin@test.local", "password": new_secret},
            format="json",
        )
        self.assertEqual(admin_login_resp.status_code, 200)
        client.credentials(HTTP_AUTHORIZATION=f"Token {admin_login_resp.data['token']}")

        # Wrong current password rejected
        bad_pwd = client.post(
            "/api/auth/admin-credentials/",
            {
                "current_password": "wrongpassword",
                "new_email": "final.admin@test.local",
                "new_password": "FinalStrongPassword!2026",
                "confirm_password": "FinalStrongPassword!2026",
            },
            format="json",
        )
        self.assertEqual(bad_pwd.status_code, 400)

        # Valid update rotates token and updates email + password
        ok_update = client.post(
            "/api/auth/admin-credentials/",
            {
                "current_password": new_secret,
                "new_email": "final.admin@test.local",
                "new_password": "FinalStrongPassword!2026",
                "confirm_password": "FinalStrongPassword!2026",
            },
            format="json",
        )
        self.assertEqual(ok_update.status_code, 200)
        self.assertNotEqual(ok_update.data["token"], admin_login_resp.data["token"])
        self.assertEqual(ok_update.data["user"]["email"], "final.admin@test.local")

        # Non-admin organizer blocked with 403 (clear rotated admin token first)
        client.credentials()
        org_login = client.post(
            "/api/auth/login/",
            {"username": "org.only@test.local", "password": "orgpassword123"},
            format="json",
        )
        self.assertEqual(org_login.status_code, 200)
        client.credentials(HTTP_AUTHORIZATION=f"Token {org_login.data['token']}")
        forbidden = client.post(
            "/api/auth/admin-credentials/",
            {"current_password": "orgpassword123", "new_email": "hack@test.local"},
            format="json",
        )
        self.assertEqual(forbidden.status_code, 403)

    def test_serial_numbers_pre_purchase_and_pdf_exports(self):
        import io
        from PIL import Image as PILImage
        from django.core.files.uploadedfile import SimpleUploadedFile
        from rest_framework.test import APIClient

        # 1. Verify 3-digit serial format (no alphabet prefix)
        self.assertEqual(self.players[0].player_code, "001")
        self.assertEqual(self.players[1].player_code, "002")

        prefixed = Player.objects.create(
            tournament=self.tournament,
            player_code="C009",
            full_name="Serial Prefix Player",
            age=25,
            role=Player.Role.BATTER,
            base_price=Decimal("10000.00"),
            registration_status=Player.RegistrationStatus.APPROVED,
        )
        self.assertEqual(prefixed.player_code, "009")

        # Attach a real portrait image to player 0 for individual PDF photo verification
        buf = io.BytesIO()
        PILImage.new("RGB", (300, 400), color=(25, 65, 145)).save(buf, format="PNG")
        buf.seek(0)
        self.players[0].photo = SimpleUploadedFile(
            "test_portrait.png", buf.read(), content_type="image/png"
        )
        self.players[0].save()

        # Authenticate as an admin/organizer user
        from django.contrib.auth import get_user_model
        User = get_user_model()
        org_user = User.objects.create_user(
            username="prepurchase_org_test",
            email="prepurchase@test.local",
            password="password123",
            role=User.Role.ORGANIZER,
            approval_status=User.ApprovalStatus.APPROVED,
        )
        self.tournament.created_by = org_user
        self.tournament.save(update_fields=["created_by"])

        client = APIClient()
        client.force_authenticate(user=org_user)

        # 2. Pre-purchase player 0 for Team A at ₹50,000 (Team A purse = ₹15,00,000)
        pre_res = client.post(
            f"/api/teams/{self.team_a.id}/pre-purchase/",
            {"player_id": self.players[0].id, "amount": "50000"},
            format="json",
        )
        self.assertEqual(pre_res.status_code, 200)
        self.team_a.refresh_from_db()
        self.players[0].refresh_from_db()
        self.assertEqual(self.team_a.amount_spent, Decimal("50000.00"))
        self.assertEqual(self.team_a.remaining_purse, Decimal("1450000.00"))
        self.assertEqual(self.team_a.players_purchased, 1)
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.SOLD)
        self.assertTrue(self.players[0].is_pre_purchased)
        self.assertEqual(self.players[0].sold_to_team_id, self.team_a.id)

        # 3. Duplicate pre-purchase by Team B must be rejected
        dup_res = client.post(
            f"/api/teams/{self.team_b.id}/pre-purchase/",
            {"player_id": self.players[0].id, "amount": "20000"},
            format="json",
        )
        self.assertEqual(dup_res.status_code, 400)

        # 4. Pre-purchased player must be excluded from live auction pool
        engine.start_auction(self.tournament.id)
        next_state = engine.next_player(self.tournament.id)
        self.assertIsNotNone(next_state["current_player"])
        self.assertNotEqual(next_state["current_player"]["id"], self.players[0].id)

        # 5. Smart search API: find player by team name and find team by player name/serial
        p_search = client.get(
            f"/api/players/?tournament={self.tournament.id}&search=Alpha"
        )
        self.assertEqual(p_search.status_code, 200)
        self.assertTrue(any(item["id"] == self.players[0].id for item in p_search.data))

        t_search = client.get(
            f"/api/teams/?tournament={self.tournament.id}&search=001"
        )
        self.assertEqual(t_search.status_code, 200)
        self.assertTrue(any(item["id"] == self.team_a.id for item in t_search.data))

        # 6. Individual Player PDF (with photo), Individual Team PDF, and All Teams PDF
        player_pdf = client.get(f"/api/players/{self.players[0].id}/pdf/")
        self.assertEqual(player_pdf.status_code, 200)
        self.assertEqual(player_pdf["Content-Type"], "application/pdf")
        self.assertTrue(player_pdf.content.startswith(b"%PDF"))

        team_pdf = client.get(f"/api/teams/{self.team_a.id}/pdf/")
        self.assertEqual(team_pdf.status_code, 200)
        self.assertEqual(team_pdf["Content-Type"], "application/pdf")
        self.assertTrue(team_pdf.content.startswith(b"%PDF"))

        all_teams_pdf = client.get(f"/api/tournaments/{self.tournament.id}/teams/pdf/")
        self.assertEqual(all_teams_pdf.status_code, 200)
        self.assertEqual(all_teams_pdf["Content-Type"], "application/pdf")
        self.assertTrue(all_teams_pdf.content.startswith(b"%PDF"))

        # 7. Remove pre-purchase refunds purse and restores player to UPCOMING
        rem_res = client.post(
            f"/api/teams/{self.team_a.id}/remove-pre-purchase/",
            {"player_id": self.players[0].id},
            format="json",
        )
        self.assertEqual(rem_res.status_code, 200)
        self.team_a.refresh_from_db()
        self.players[0].refresh_from_db()
        self.assertEqual(self.team_a.amount_spent, Decimal("0.00"))
        self.assertEqual(self.team_a.remaining_purse, Decimal("1500000.00"))
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.UPCOMING)
        self.assertFalse(self.players[0].is_pre_purchased)

    def test_rtm_undo_and_redo_budget_consistency(self):
        engine.start_auction(self.tournament.id)
        engine.select_player(self.tournament.id, self.players[0].id)
        engine.place_bid(self.tournament.id, self.team_a.id, custom_amount=Decimal("25000.00"))

        # Team B exercises RTM at ₹25,000
        rtm_state = engine.apply_rtm(self.tournament.id, self.team_b.id)
        self.assertTrue(rtm_state["session"]["last_action_payload"]["is_rtm"])
        self.team_b.refresh_from_db()
        self.team_a.refresh_from_db()
        self.assertEqual(self.team_b.amount_spent, Decimal("25000.00"))
        self.assertEqual(self.team_a.amount_spent, Decimal("0.00"))

        # Undo restores player on block with Team A still highest bidder & Team B refunded
        undo_state = engine.undo_last_action(self.tournament.id)
        self.team_b.refresh_from_db()
        self.players[0].refresh_from_db()
        self.assertEqual(self.team_b.amount_spent, Decimal("0.00"))
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.ON_BLOCK)
        self.assertEqual(undo_state["highest_bidder"]["team_id"], self.team_a.id)
        self.assertTrue(undo_state["session"]["can_redo"])

        # Redo re-applies RTM cleanly to Team B without duplicates
        redo_state = engine.redo_last_action(self.tournament.id)
        self.team_b.refresh_from_db()
        self.players[0].refresh_from_db()
        self.assertEqual(self.team_b.amount_spent, Decimal("25000.00"))
        self.assertEqual(self.players[0].auction_status, Player.AuctionStatus.SOLD)
        self.assertEqual(self.players[0].sold_to_team_id, self.team_b.id)
        self.assertTrue(redo_state["session"]["last_action_payload"]["is_rtm"])

    def test_photo_exports_zip_excel_pdf_and_payments_photo(self):
        import io
        import zipfile
        from PIL import Image as PILImage
        from openpyxl import load_workbook
        from django.core.files.uploadedfile import SimpleUploadedFile
        from rest_framework.test import APIClient
        from apps.payments.models import Payment
        from apps.payments.serializers import PaymentSerializer

        # Generate a real 3:4 portrait JPEG and attach to Player 0
        img_buf = io.BytesIO()
        PILImage.new("RGB", (300, 400), color=(30, 90, 210)).save(img_buf, format="JPEG")
        img_bytes = img_buf.getvalue()

        p0 = self.players[0]
        p0.photo.save("test_export_player_001.jpg", SimpleUploadedFile("test_export_player_001.jpg", img_bytes, content_type="image/jpeg"), save=True)

        try:
            # Create a payment record for Player 0 and verify PaymentSerializer exposes player_photo
            pay = Payment.objects.create(
                tournament=self.tournament,
                player=p0,
                amount=Decimal("500.00"),
                payment_method=Payment.Method.UPI,
                status=Payment.Status.PAID,
                transaction_id="TXN-PHOTO-001",
            )
            pay_data = PaymentSerializer(pay).data
            self.assertTrue(pay_data.get("player_photo"))
            self.assertEqual(pay_data.get("player_role"), p0.get_role_display())

            # Sell Player 0 to Team A so all team/sold reports include the player & photo
            engine.start_auction(self.tournament.id)
            engine.select_player(self.tournament.id, p0.id)
            engine.place_bid(self.tournament.id, self.team_a.id, custom_amount=Decimal("25000.00"))
            engine.mark_sold(self.tournament.id)

            client = APIClient()

            # 1. Report JSON includes player photo URL
            rep_json = client.get(f"/api/tournaments/{self.tournament.id}/report/")
            self.assertEqual(rep_json.status_code, 200)
            team_a_rep = next(t for t in rep_json.data["team_reports"] if t["team_id"] == self.team_a.id)
            self.assertTrue(team_a_rep["players"][0].get("photo"))

            # 2. All PDFs (Registered Players, All Teams, Individual Team, Auction Results) return valid PDF
            for url in [
                f"/api/tournaments/{self.tournament.id}/players/pdf/",
                f"/api/tournaments/{self.tournament.id}/teams/pdf/",
                f"/api/teams/{self.team_a.id}/pdf/",
                f"/api/tournaments/{self.tournament.id}/report/pdf/",
            ]:
                resp = client.get(url)
                self.assertEqual(resp.status_code, 200, f"Failed PDF endpoint: {url}")
                self.assertEqual(resp["Content-Type"], "application/pdf")
                self.assertTrue(resp.content.startswith(b"%PDF"))

            # 3. Excel (.xlsx) embeds real PIL image(s) on Sold Players & All Players sheets
            xlsx_resp = client.get(f"/api/tournaments/{self.tournament.id}/report/excel/")
            self.assertEqual(xlsx_resp.status_code, 200)
            wb = load_workbook(io.BytesIO(xlsx_resp.content))
            self.assertGreaterEqual(len(wb["Sold Players"]._images), 1)
            self.assertGreaterEqual(len(wb["All Players"]._images), 1)

            # 4. Complete ZIP archive bundles photos/, CSVs with relative paths, PDFs, and Excel
            zip_resp = client.get(f"/api/tournaments/{self.tournament.id}/export/zip/")
            self.assertEqual(zip_resp.status_code, 200)
            self.assertEqual(zip_resp["Content-Type"], "application/zip")
            with zipfile.ZipFile(io.BytesIO(zip_resp.content), "r") as zf:
                names = zf.namelist()
                self.assertIn("registered_players.csv", names)
                self.assertIn("team_squads.csv", names)
                self.assertTrue(any(n.endswith("registered-players.pdf") for n in names))
                self.assertTrue(any(n.endswith("all-teams.pdf") for n in names))
                self.assertTrue(any(n.endswith("auction-report.xlsx") for n in names))
                photo_entries = [n for n in names if n.startswith("photos/") and n.endswith(".jpg")]
                self.assertGreaterEqual(len(photo_entries), 1)
                # Ensure CSV references the local photo file inside the ZIP (no broken links)
                csv_text = zf.read("registered_players.csv").decode("utf-8")
                self.assertIn(photo_entries[0], csv_text)
        finally:
            if p0.photo:
                p0.photo.delete(save=False)

    def test_tournament_access_control_and_registration_status_scoping(self):
        from django.contrib.auth import get_user_model
        from rest_framework.authtoken.models import Token
        from rest_framework.test import APIClient
        from apps.payments.models import Payment

        User = get_user_model()
        admin_user = User.objects.create_superuser(
            username="acl_admin",
            email="acl_admin@test.local",
            password="Password123!",
            role=User.Role.ADMIN,
        )
        org_a = User.objects.create_user(
            username="org_alpha",
            email="org_alpha@test.local",
            password="Password123!",
            role=User.Role.ORGANIZER,
            approval_status=User.ApprovalStatus.APPROVED,
            organization_name="Alpha Cricket Org",
        )
        org_b = User.objects.create_user(
            username="org_beta",
            email="org_beta@test.local",
            password="Password123!",
            role=User.Role.ORGANIZER,
            approval_status=User.ApprovalStatus.APPROVED,
            organization_name="Beta Cricket Org",
        )

        # Create 3 tournaments: Org A's, Org B's, and a Demo Tournament
        t_a = Tournament.objects.create(
            name="Alpha Premier Cup",
            season="2026",
            created_by=org_a,
            approval_status=Tournament.ApprovalStatus.APPROVED,
            is_demo=False,
        )
        t_b = Tournament.objects.create(
            name="Beta Champions Trophy",
            season="2026",
            created_by=org_b,
            approval_status=Tournament.ApprovalStatus.APPROVED,
            is_demo=False,
        )
        t_demo = Tournament.objects.create(
            name="ArenaOS Demo Cup",
            season="2026",
            created_by=admin_user,
            approval_status=Tournament.ApprovalStatus.APPROVED,
            is_demo=True,
        )

        # Players in Org A and Org B sharing the same phone to test strict tournament scoping
        p_a = Player.objects.create(
            tournament=t_a,
            full_name="Alpha Player",
            phone="9998887776",
            role=Player.Role.BATTER,
            registration_status=Player.RegistrationStatus.PENDING,
        )
        p_b = Player.objects.create(
            tournament=t_b,
            full_name="Beta Player",
            phone="9998887776",
            role=Player.Role.BOWLER,
            registration_status=Player.RegistrationStatus.APPROVED,
        )
        Payment.objects.create(
            tournament=t_b,
            player=p_b,
            amount=Decimal("500.00"),
            status=Payment.Status.PAID,
        )

        def _client_for(u):
            tok, _ = Token.objects.get_or_create(user=u)
            c = APIClient()
            c.credentials(HTTP_AUTHORIZATION=f"Token {tok.key}")
            return c

        c_a = _client_for(org_a)
        c_admin = _client_for(admin_user)

        # 0. Anonymous visitor lists tournaments -> ONLY sees Demo Tournament (NEVER t_a or t_b!)
        anon = APIClient()
        list_anon = anon.get("/api/tournaments/")
        self.assertEqual(list_anon.status_code, 200)
        ids_anon = {item["id"] for item in list_anon.data}
        self.assertIn(t_demo.id, ids_anon)
        self.assertNotIn(t_a.id, ids_anon)
        self.assertNotIn(t_b.id, ids_anon)

        # 1. Organizer A lists tournaments -> ONLY sees tournaments created by Organizer A (NEVER t_b or demo!)
        list_a = c_a.get("/api/tournaments/")
        self.assertEqual(list_a.status_code, 200)
        ids_a = {item["id"] for item in list_a.data}
        self.assertEqual(ids_a, {t_a.id})
        self.assertNotIn(t_b.id, ids_a)

        # 2. Organizer A Dashboard Overview -> own tournaments separate from demo_tournaments, NEVER t_b
        ov_a = c_a.get("/api/dashboard/overview/")
        self.assertEqual(ov_a.status_code, 200)
        own_ids = {item["id"] for item in ov_a.data["recent_tournaments"]}
        demo_ids = {item["id"] for item in ov_a.data["demo_tournaments"]}
        self.assertEqual(own_ids, {t_a.id})
        self.assertIn(t_demo.id, demo_ids)
        self.assertNotIn(t_b.id, own_ids)

        # 3. Organizer A CANNOT retrieve, inspect players/payments, or control auction of Org B's tournament
        self.assertEqual(c_a.get(f"/api/tournaments/{t_b.id}/").status_code, 404)
        self.assertEqual(c_a.get(f"/api/players/?tournament={t_b.id}").data, [])
        self.assertEqual(c_a.get(f"/api/payments/?tournament={t_b.id}").data, [])
        self.assertEqual(c_a.get(f"/api/auction/{t_b.id}/state/").status_code, 403)
        self.assertEqual(c_a.post(f"/api/auction/{t_b.id}/start/").status_code, 403)

        # 4. Platform Admin sees ALL tournaments (t_a, t_b, t_demo)
        list_admin = c_admin.get("/api/tournaments/")
        self.assertEqual(list_admin.status_code, 200)
        ids_admin = {item["id"] for item in list_admin.data}
        self.assertTrue({t_a.id, t_b.id, t_demo.id}.issubset(ids_admin))

        # 5. Registration status scoped by tournament token shows ONLY that tournament's registration & live status updates
        st_before = anon.get(
            f"/api/public/registration-status/?q=9998887776&token={t_a.player_registration_token}"
        )
        self.assertEqual(st_before.status_code, 200)
        self.assertEqual(len(st_before.data["players"]), 1)
        self.assertEqual(st_before.data["players"][0]["id"], p_a.id)
        self.assertEqual(st_before.data["players"][0]["registration_status"], "PENDING")

        # Organizer A approves p_a -> status lookup immediately reflects APPROVED
        app_resp = c_a.post(f"/api/players/{p_a.id}/approve/")
        self.assertEqual(app_resp.status_code, 200)
        st_after = anon.get(
            f"/api/public/registration-status/?q=9998887776&token={t_a.player_registration_token}"
        )
        self.assertEqual(st_after.data["players"][0]["registration_status"], "APPROVED")
