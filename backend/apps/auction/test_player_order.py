from unittest.mock import patch

from rest_framework.test import APITestCase

from apps.auction.services import engine
from apps.players.models import Player
from apps.tournaments.models import Tournament, TournamentSettings
from apps.users.models import User


class PlayerOrderTests(APITestCase):
    def setUp(self):
        self.org = User.objects.create_user("org", "org@t.local", "pass12345", role="ORGANIZER")
        self.t = Tournament.objects.create(name="Cup", created_by=self.org, approval_status="APPROVED")
        TournamentSettings.objects.get_or_create(tournament=self.t)
        self.ids = [
            Player.objects.create(
                tournament=self.t, full_name=f"P{i}", base_price=10000, registration_status="APPROVED"
            ).id
            for i in range(6)
        ]
        engine.start_auction(self.t.id)
        self.client.force_authenticate(self.org)

    def post(self, endpoint, data=None):
        r = self.client.post(f"/api/auction/{self.t.id}/{endpoint}/", data or {}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def next_id(self):
        return self.post("next-player")["current_player"]["id"]

    def test_sequential_moves_through_whole_queue_then_wraps(self):
        self.assertEqual([self.next_id() for _ in range(12)], self.ids * 2)

    def test_skipped_player_does_not_come_straight_back(self):
        seen = []
        for _ in range(6):
            seen.append(self.next_id())
            self.post("skip")
        self.assertEqual(seen, self.ids)

    def test_random_stays_on_until_disabled(self):
        self.assertEqual(self.post("random-order", {"enabled": True})["settings"]["auction_mode"], "RANDOM")
        # Always take the last candidate: proves every pick goes through the random chooser
        with patch.object(engine.random, "choice", side_effect=lambda c: c[-1]) as choice:
            self.assertEqual([self.next_id() for _ in range(4)], self.ids[:1:-1])
            self.assertEqual(choice.call_count, 4)
            self.post("random-order", {"enabled": False})
            self.assertEqual([self.next_id() for _ in range(2)], self.ids[:2])
            self.assertEqual(choice.call_count, 4)

    def test_random_shows_everyone_before_repeating(self):
        self.post("random-order", {"enabled": True})
        self.assertEqual(sorted(self.next_id() for _ in range(6)), self.ids)

    def test_random_applies_to_reauction_auto_load(self):
        self.post("random-order", {"enabled": True})
        Player.objects.filter(tournament=self.t).update(auction_status="UNSOLD")
        with patch.object(engine.random, "choice", side_effect=lambda c: c[-1]):
            state = self.post("reauction", {"auto_load": True})
        self.assertEqual(state["current_player"]["id"], self.ids[-1])

    def test_random_order_requires_boolean_and_access(self):
        url = f"/api/auction/{self.t.id}/random-order/"
        self.assertEqual(self.client.post(url, {"enabled": "no"}, format="json").status_code, 400)
        self.client.force_authenticate(
            User.objects.create_user("o2", "o2@t.local", "pass12345", role="ORGANIZER")
        )
        self.assertEqual(self.client.post(url, {"enabled": True}, format="json").status_code, 403)
