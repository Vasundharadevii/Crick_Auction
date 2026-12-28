from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase
from apps.tournaments.models import Tournament
from .models import User


class AdminManagesLoginsTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user("adm", "adm@test.local", "adminpass123", role="ADMIN")
        cls.org = User.objects.create_user("org", "org@test.local", "oldpass123", role="ORGANIZER")
        cls.other = User.objects.create_user("other", "taken@test.local", "x12345678", role="ORGANIZER")

    def url(self, user, suffix="set-credentials/"):
        return f"/api/auth/users/{user.id}/{suffix}"

    def login(self, email, password):
        self.client.force_authenticate(None)
        return self.client.post("/api/auth/login/", {"username": email, "password": password}).status_code

    def test_admin_changes_organizer_login(self):
        Token.objects.create(user=self.org)
        self.client.force_authenticate(self.admin)
        r = self.client.post(self.url(self.org), {"new_email": "New@test.local", "new_password": "newpass123"})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn("password", r.data["user"])
        self.assertFalse(Token.objects.filter(user=self.org).exists())
        self.assertEqual(self.login("new@test.local", "newpass123"), 200)
        self.assertEqual(self.login("org@test.local", "oldpass123"), 400)

    def test_bad_values_rejected(self):
        self.client.force_authenticate(self.admin)
        for data in ({}, {"new_email": "nope"}, {"new_email": "TAKEN@test.local"},
                     {"new_email": "ok@test.local", "new_password": "abc"}):
            self.assertEqual(self.client.post(self.url(self.org), data).status_code, 400, data)
        self.assertEqual(self.login("org@test.local", "oldpass123"), 200)

    def test_organizer_cannot_change_or_delete_logins(self):
        self.client.force_authenticate(self.org)
        for target in (self.org, self.other):
            self.assertEqual(self.client.post(self.url(target), {"new_password": "newpass123"}).status_code, 403)
            self.assertEqual(self.client.delete(self.url(target, "")).status_code, 403)
        self.assertEqual(self.client.post("/api/auth/organizer-credentials/", {}).status_code, 404)
        r = self.client.patch("/api/auth/me/", {"email": "self@test.local", "phone": "123"})
        self.assertEqual((r.data["email"], r.data["phone"]), ("org@test.local", "123"))

    def test_delete_keeps_tournaments_and_protects_admins(self):
        t = Tournament.objects.create(name="Cup", created_by=self.org)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.delete(self.url(self.org, "")).status_code, 204)
        t.refresh_from_db()
        self.assertIsNone(t.created_by)
        self.assertEqual(self.client.delete(self.url(self.admin, "")).status_code, 403)
        self.assertEqual(self.client.post(self.url(self.admin), {"new_password": "newpass123"}).status_code, 403)
