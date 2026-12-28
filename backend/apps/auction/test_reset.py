from decimal import Decimal
from rest_framework.test import APITestCase
from apps.auction.models import AuctionEvent, AuctionSession, Bid, TeamSquadEntry
from apps.auction.services import engine
from apps.players.models import Player
from apps.teams.models import Team
from apps.tournaments.models import Tournament, TournamentSettings
from apps.users.models import User


class ResetAuctionTests(APITestCase):
    def build(self, name, owner):
        t = Tournament.objects.create(name=name, created_by=owner, approval_status="APPROVED")
        TournamentSettings.objects.update_or_create(
            tournament=t, defaults={"team_purse": 1000000, "min_squad_size": 1, "squad_size": 3, "max_squad_size": 6}
        )
        team = Team.objects.create(tournament=t, name="A", total_purse=1000000, remaining_purse=1000000)
        ps = [Player.objects.create(tournament=t, full_name=f"P{i}", base_price=10000) for i in range(4)]
        kept = ps[3]
        kept.auction_status, kept.sold_to_team, kept.sold_price, kept.is_pre_purchased = "SOLD", team, Decimal(50000), True
        kept.save()
        TeamSquadEntry.objects.create(tournament=t, team=team, player=kept, purchase_price=50000)
        team.recalculate_financials()
        engine.start_auction(t.id)
        engine.next_player(t.id)
        engine.place_bid(t.id, team.id)
        engine.mark_sold(t.id)
        engine.next_player(t.id)
        engine.mark_unsold(t.id)
        engine.reauction_unsold(t.id)
        engine.next_player(t.id)
        engine.place_bid(t.id, team.id)
        return t, team, kept

    def setUp(self):
        self.org = User.objects.create_user("org", "org@t.local", "pass12345", role="ORGANIZER")
        self.t, self.team, self.kept = self.build("Cup", self.org)
        self.url = f"/api/auction/{self.t.id}/reset/"

    def test_reset_restarts_only_this_auction_and_keeps_pre_purchases(self):
        other, other_team, _ = self.build("Other", self.org)
        self.client.force_authenticate(self.org)
        r = self.client.post(self.url, {"confirm": "RESET"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        s = AuctionSession.objects.get(tournament=self.t)
        self.assertEqual((s.status, s.current_round, s.current_player, s.current_bid), ("NOT_STARTED", 1, None, 0))
        self.assertEqual(self.t.players.count(), 4)
        self.assertEqual(self.t.players.filter(auction_status="UPCOMING", sold_to_team=None, sold_price=None).count(), 3)
        self.kept.refresh_from_db()
        self.assertEqual((self.kept.auction_status, self.kept.sold_to_team), ("SOLD", self.team))
        self.team.refresh_from_db()
        self.assertEqual((self.team.remaining_purse, self.team.players_purchased), (950000, 1))
        self.assertEqual(TeamSquadEntry.objects.filter(tournament=self.t).count(), 1)
        self.assertFalse(Bid.objects.filter(session=s).exists())
        self.assertFalse(AuctionEvent.objects.filter(session=s).exists())
        self.t.refresh_from_db()
        self.assertEqual(self.t.status, "AUCTION_READY")
        # The other tournament is untouched
        self.assertTrue(Bid.objects.filter(session__tournament=other).exists())
        other_team.refresh_from_db()
        self.assertEqual(other_team.players_purchased, 2)
        # The auction can be run again
        engine.start_auction(self.t.id)
        engine.next_player(self.t.id)
        engine.place_bid(self.t.id, self.team.id)
        engine.mark_sold(self.t.id)

    def test_reset_is_protected(self):
        def post(user, body, url=self.url):
            self.client.force_authenticate(user)
            return self.client.post(url, body, format="json").status_code

        stranger = User.objects.create_user("x", "x@t.local", "pass12345", role="ORGANIZER")
        operator = User.objects.create_user("op", "op@t.local", "pass12345", role="OPERATOR")
        ok = {"confirm": "RESET"}
        self.assertEqual(post(self.org, {}), 400)
        self.assertEqual(post(stranger, ok), 403)
        self.assertEqual(post(operator, ok), 403)
        self.assertIn(post(None, ok), (401, 403))
        Tournament.objects.filter(pk=self.t.pk).update(is_demo=True)
        self.assertEqual(post(self.org, ok), 400)
        self.assertEqual(Bid.objects.filter(session__tournament=self.t).count(), 2)
