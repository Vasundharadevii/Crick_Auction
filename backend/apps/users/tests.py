from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase
from .models import User

URL = "/api/auth/organizer-credentials/"


class OrganizerCredentialsTests(APITestCase):
    def setUp(self):
        self.org = User.objects.create_user("org", "org@test.local", "oldpass123", role="ORGANIZER")
        self.token = Token.objects.create(user=self.org).key
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token}")

    def login(self, email, password):
        self.client.credentials()
        return self.client.post("/api/auth/login/", {"username": email, "password": password}).status_code

    def test_changes_own_email_and_password(self):
        r = self.client.post(URL, {
            "current_email": "org@test.local", "current_password": "oldpass123", "new_email": "New@test.local",
            "new_password": "newpass123", "confirm_password": "newpass123",
        })
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn("Admin", r.data["detail"])
        self.assertNotEqual(r.data["token"], self.token)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.assertEqual(self.login("new@test.local", "newpass123"), 200)
        self.assertEqual(self.login("org@test.local", "oldpass123"), 400)

    def test_rejects_bad_requests(self):
        User.objects.create_user("other", "taken@test.local", "x12345678", role="ORGANIZER")
        for data in (
            {"current_email": "org@test.local", "current_password": "wrong", "new_password": "newpass123"},
            {"current_email": "org@test.local", "new_password": "newpass123"},
            {"current_password": "oldpass123", "new_password": "newpass123"},
            {"current_email": "wrong@test.local", "current_password": "oldpass123", "new_password": "newpass123"},
            {"current_email": "org@test.local", "current_password": "oldpass123", "new_email": "TAKEN@test.local"},
            {"current_email": "org@test.local", "current_password": "oldpass123", "new_password": "abc"},
            {"current_email": "org@test.local", "current_password": "oldpass123", "new_password": "newpass123", "confirm_password": "different"},
            {"current_email": "org@test.local", "current_password": "oldpass123"},
        ):
            self.assertEqual(self.client.post(URL, data).status_code, 400, data)
        self.assertEqual(self.login("org@test.local", "oldpass123"), 200)

    def test_only_organizers_allowed(self):
        self.client.credentials()
        self.assertIn(self.client.post(URL, {}).status_code, (401, 403))
        op = User.objects.create_user("op", "op@test.local", "oppass123", role="OPERATOR")
        self.client.force_authenticate(op)
        self.assertEqual(
            self.client.post(URL, {"current_password": "oppass123", "new_password": "newpass123"}).status_code, 403
        )
