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
