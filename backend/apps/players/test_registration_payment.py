from django.test import TestCase
from rest_framework.test import APIClient
from apps.auction.test_api import _dummy_png_upload
from apps.users.models import User
from apps.tournaments.models import Tournament


class NewRegistrationFlowTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username="adm", email="a@t.com", password="pw123456", role=User.Role.ADMIN, is_superuser=True)
        self.org = User.objects.create_user(username="org", email="o@t.com", password="pw123456", role=User.Role.ORGANIZER)
        c = APIClient()
        tok = c.post("/api/auth/login/", {"username": "org", "password": "pw123456"}, format="json").data["token"]
        self.oc = APIClient(); self.oc.credentials(HTTP_AUTHORIZATION=f"Token {tok}")

    def test_flow(self):
        anon = APIClient()
        # Separate logins
        self.assertEqual(anon.post("/api/auth/login/", {"username": "adm", "password": "pw123456"}, format="json").status_code, 403)
        self.assertEqual(anon.post("/api/auth/admin-login/", {"username": "org", "password": "pw123456"}, format="json").status_code, 403)
        # Organizer cannot hit admin-only endpoints
        lst = self.oc.get("/api/auth/users/")
        self.assertEqual(lst.status_code, 200)
        self.assertNotIn("adm", [u["username"] for u in lst.data])
        self.assertEqual(self.oc.post("/api/auth/users/", {"email": "x@t.com", "password": "pw123456", "role": "ADMIN"}, format="json").status_code, 403)
        self.assertEqual(self.oc.post("/api/auth/users/", {"email": "y@t.com", "password": "pw123456", "role": "ORGANIZER"}, format="json").status_code, 201)
        self.assertEqual(self.oc.patch(f"/api/auth/users/{self.org.id}/", {"first_name": "z"}, format="json").status_code, 403)
        self.assertEqual(self.oc.delete(f"/api/auth/users/{self.admin.id}/").status_code, 403)
        self.assertEqual(self.oc.post(f"/api/auth/users/{self.org.id}/approve-organizer/").status_code, 403)

        no_help = self.oc.post("/api/tournaments/", {"name": "GMPL"}, format="multipart")
        self.assertEqual(no_help.status_code, 400)
        self.assertIn("help_contacts", no_help.data)
        r = self.oc.post("/api/tournaments/", {
            "help_contacts": '[{"name": "Ravi", "phone": "98765 43210"}, {"name": "", "phone": "9123456789"}]',
            "name": "GMPL", "registration_fee": "350", "payment_instructions": "Pay via PhonePe",
            "banner": _dummy_png_upload("b.png"), "payment_qr_code": _dummy_png_upload("q.png"),
        }, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        t = Tournament.objects.get(pk=r.data["id"])
        self.assertEqual(t.payment_phone, "")
        self.assertTrue(t.banner and t.payment_qr_code)
        tid = t.id
        # Organizer cannot self-approve
        self.assertEqual(self.oc.post(f"/api/tournaments/{tid}/approve-tournament/").status_code, 403)
        t.approval_status = "APPROVED"; t.save()

        pub = anon.get(f"/api/public/registration/player/{t.player_registration_token}/")
        self.assertEqual(pub.status_code, 200)
        self.assertEqual(pub.data["help_contacts"], [{"name": "Ravi", "phone": "9876543210"}, {"name": "", "phone": "9123456789"}])
        self.assertTrue(pub.data["banner"]); self.assertTrue(pub.data["payment_qr_code"])
        self.assertEqual(float(pub.data["registration_fee"]), 350.0)

        base = {"full_name": "Sankar", "age": "40", "phone": "9876543210", "city": "Gurla",
                "role": "BATTER", "batting_style": "RIGHT_HAND", "bowling_style": "NONE", "tshirt_size": "XL", "jersey_number": "18"}
        url = f"/api/public/register/player/{t.player_registration_token}/"
        no_ss = anon.post(url, {**base, "photo": _dummy_png_upload()}, format="multipart")
        self.assertEqual(no_ss.status_code, 400)
        self.assertIn("payment_screenshot", no_ss.data)
        bad = anon.post(url, {**base, "tshirt_size": "HUGE", "jersey_number": "abcd", "photo": _dummy_png_upload(), "payment_screenshot": _dummy_png_upload("s.png")}, format="multipart")
        self.assertEqual(bad.status_code, 400)
        self.assertIn("tshirt_size", bad.data); self.assertIn("jersey_number", bad.data)
        ok = anon.post(url, {**base, "photo": _dummy_png_upload(), "payment_screenshot": _dummy_png_upload("s.png")}, format="multipart")
        self.assertEqual(ok.status_code, 201, ok.data)
        self.assertEqual(ok.data["payment"]["amount"], 350.0)
        self.assertEqual(ok.data["payment"]["transaction_id"], "")
        self.assertTrue(ok.data["payment"]["screenshot"])
        self.assertEqual(ok.data["player"]["tshirt_size"], "XL")
        self.assertEqual(ok.data["player"]["jersey_number"], "18")
        self.assertNotIn("pending", ok.data["detail"].lower())
