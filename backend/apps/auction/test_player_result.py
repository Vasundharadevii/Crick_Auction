from decimal import Decimal
from rest_framework.test import APITestCase
from apps.auction.models import AuctionEvent, AuctionSession, TeamSquadEntry
from apps.auction.services import engine
from apps.players.models import Player
from apps.teams.models import Team
from apps.tournaments.models import Tournament, TournamentSettings
from apps.users.models import User


class CorrectPlayerResultTests(APITestCase):
    def setUp(self):
        self.org = User.objects.create_user("org", "org@t.local", "pass12345", role="ORGANIZER")
        self.t = Tournament.objects.create(
            name="Cup", created_by=self.org, approval_status="APPROVED", status="COMPLETED"
        )
        TournamentSettings.objects.update_or_create(
            tournament=self.t, defaults={"min_squad_size": 1, "squad_size": 2, "max_squad_size": 2}
        )
        self.a, self.b = [
            Team.objects.create(tournament=self.t, name=n, total_purse=100000, remaining_purse=100000) for n in "AB"
        ]
        self.p = [Player.objects.create(tournament=self.t, full_name=f"P{i}", base_price=1000) for i in range(4)]
        for p, team, price in ((self.p[0], self.a, 12000), (self.p[1], self.a, 14000), (self.p[2], self.b, 2000)):
            Player.objects.filter(pk=p.pk).update(auction_status="SOLD", sold_to_team=team, sold_price=price)
            TeamSquadEntry.objects.create(tournament=self.t, team=team, player=p, purchase_price=price)
        Player.objects.filter(pk=self.p[3].pk).update(auction_status="UNSOLD")
        self.a.recalculate_financials()
        self.b.recalculate_financials()
        self.client.force_authenticate(self.org)

    def post(self, player, result, **extra):
        return self.client.post(
            f"/api/auction/{self.t.id}/player-result/",
            {"player_id": player.id, "result": result, **extra},
            format="json",
        )

    def money(self, team):
        team.refresh_from_db()
        return int(team.amount_spent), int(team.remaining_purse), team.players_purchased

    def snapshot(self, *skip):
        return list(
            Player.objects.exclude(pk__in=[p.pk for p in skip]).values_list(
                "id", "auction_status", "sold_to_team", "sold_price"
            )
        )

    def test_sold_to_unsold_refunds_only_that_team(self):
        others = self.snapshot(self.p[0])
        r = self.post(self.p[0], "UNSOLD")
        self.assertEqual(r.status_code, 200, r.data)
        self.p[0].refresh_from_db()
        self.assertEqual(
            (self.p[0].auction_status, self.p[0].sold_to_team, self.p[0].sold_price), ("UNSOLD", None, None)
        )
        self.assertEqual(self.money(self.a), (14000, 86000, 1))
        self.assertEqual(self.money(self.b), (2000, 98000, 1))
        self.assertFalse(TeamSquadEntry.objects.filter(player=self.p[0]).exists())
        self.assertEqual(self.snapshot(self.p[0]), others)
        self.t.refresh_from_db()
        self.assertEqual(self.t.status, "COMPLETED")
        self.assertEqual(self.post(self.p[0], "UNSOLD").status_code, 400)

    def test_unsold_to_sold_charges_team_and_round_trips(self):
        r = self.post(self.p[3], "SOLD", team_id=self.b.id, price="3500")
        self.assertEqual(r.status_code, 200, r.data)
        self.p[3].refresh_from_db()
        self.assertEqual(
            (self.p[3].auction_status, self.p[3].sold_to_team, self.p[3].sold_price),
            ("SOLD", self.b, Decimal(3500)),
        )
        self.assertEqual(self.money(self.b), (5500, 94500, 2))
        self.assertEqual(TeamSquadEntry.objects.get(player=self.p[3]).team, self.b)
        self.assertEqual(self.post(self.p[3], "UNSOLD").status_code, 200)
        self.assertEqual(self.money(self.b), (2000, 98000, 1))

    def test_invalid_changes_leave_everything_untouched(self):
        other_t = Tournament.objects.create(name="Other", created_by=self.org, approval_status="APPROVED")
        foreign = Team.objects.create(tournament=other_t, name="X", total_purse=100000, remaining_purse=100000)
        before = self.snapshot(), self.money(self.a), self.money(self.b)
        for extra in (
            {"team_id": self.b.id, "price": 98001},
            {"team_id": self.b.id, "price": 0},
            {"team_id": self.b.id, "price": "NaN"},
            {"team_id": self.b.id, "price": "abc"},
            {"team_id": self.b.id},
            {"team_id": self.a.id, "price": 1000},  # squad full
            {"team_id": foreign.id, "price": 1000},
            {"price": 1000},
        ):
            self.assertEqual(self.post(self.p[3], "SOLD", **extra).status_code, 400, extra)
        self.assertEqual(self.post(self.p[0], "SOLD", team_id=self.b.id, price=1000).status_code, 400)
        self.assertEqual(self.post(self.p[0], "UPCOMING").status_code, 400)
        Player.objects.filter(pk=self.p[0].pk).update(is_pre_purchased=True)
        self.assertEqual(self.post(self.p[0], "UNSOLD").status_code, 400)
        self.assertEqual((self.snapshot(), self.money(self.a), self.money(self.b)), before)
        self.assertFalse(AuctionEvent.objects.exists())

    def test_player_on_block_and_other_users_are_refused(self):
        s, _ = AuctionSession.objects.get_or_create(tournament=self.t)
        s.current_player = self.p[3]
        s.save()
        self.assertEqual(self.post(self.p[3], "SOLD", team_id=self.b.id, price=1000).status_code, 400)
        for role in ("ORGANIZER", "OPERATOR"):
            self.client.force_authenticate(User.objects.create_user(role, f"{role}@t.local", "pass12345", role=role))
            self.assertEqual(self.post(self.p[0], "UNSOLD").status_code, 403)
        self.client.force_authenticate(None)
        self.assertIn(self.post(self.p[0], "UNSOLD").status_code, (401, 403))

    def test_live_undo_after_a_correction_stays_consistent(self):
        self.post(self.p[3], "SOLD", team_id=self.b.id, price=3500)
        engine.undo_last_action(self.t.id)
        self.p[3].refresh_from_db()
        self.assertEqual((self.p[3].auction_status, self.p[3].sold_to_team), ("ON_BLOCK", None))
        self.assertEqual(self.money(self.b), (2000, 98000, 1))
