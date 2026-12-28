import io
import tempfile
from unittest.mock import patch

import openpyxl
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.tournaments.models import Tournament
from apps.users.models import User
from .models import Player
from .photo_import import PhotoImportError, fetch_photo

HEADER = ["P. No.", "Name", "Mobile", "Age", "Specification 1", "Tshirt", "Jersey No.", "Image URL"]


def png():
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), "red").save(buf, "PNG")
    return buf.getvalue()


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class BulkImportTests(TestCase):
    def setUp(self):
        self.user = self.organizer("org")
        self.tournament = Tournament.objects.create(name="T", created_by=self.user, approval_status="APPROVED")
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def organizer(self, name):
        return User.objects.create_user(username=name, password="x", role="ORGANIZER", approval_status="APPROVED")

    def upload(self, *rows, header=HEADER):
        wb = openpyxl.Workbook()
        for row in (header, *rows):
            wb.active.append(row)
        buf = io.BytesIO()
        wb.save(buf)
        return self.client.post(
            "/api/players/bulk-import/",
            {"tournament": self.tournament.id, "file": SimpleUploadedFile("p.xlsx", buf.getvalue())},
        )

    def test_reads_other_sites_export_columns(self):
        res = self.upload(
            ["7", "Suresh", "9948306547", 30, "All Rounder", "m", "04", "https://example.com/a.png"],
            ["8", "Sai", "-", "-", "-", "long", "Roko", "-"],
        )
        self.assertEqual(res.status_code, 201)
        a, b = Player.objects.order_by("id")
        self.assertEqual(
            (a.player_code, a.phone, a.age, a.role, a.tshirt_size, a.jersey_number),
            ("007", "9948306547", 30, "ALL_ROUNDER", "M", "04"),
        )
        self.assertEqual((b.phone, b.role, b.tshirt_size, b.jersey_number), ("", "BATTER", "", ""))
        self.assertEqual(res.data["photo_jobs"], [{"id": a.id, "name": "Suresh", "url": "https://example.com/a.png"}])
        self.assertEqual(len(res.data["errors"]), 2)

    def test_duplicate_number_gets_next_free_one(self):
        self.upload(["1", "A"], ["1", "B"])
        self.assertEqual(list(Player.objects.order_by("id").values_list("player_code", flat=True)), ["001", "002"])

    def test_original_template_columns_still_work(self):
        self.upload(["Aarav", 24, 9876543210, "BOWLER"], header=["full_name", "age", "phone", "role"])
        p = Player.objects.get()
        self.assertEqual((p.full_name, p.age, p.phone, p.role), ("Aarav", 24, "9876543210", "BOWLER"))

    def test_import_photo_stores_exact_image(self):
        player = Player.objects.create(tournament=self.tournament, full_name="A")
        with patch("apps.players.photo_import._download", return_value=png()):
            res = self.client.post(f"/api/players/{player.id}/import-photo/", {"url": "https://example.com/a.png"})
        self.assertEqual(res.status_code, 200)
        player.refresh_from_db()
        self.assertEqual(player.photo.read(), png())

    def test_import_photo_blocked_for_other_organizer(self):
        player = Player.objects.create(tournament=self.tournament, full_name="A")
        self.client.force_authenticate(self.organizer("other"))
        res = self.client.post(f"/api/players/{player.id}/import-photo/", {"url": "https://example.com/a.png"})
        self.assertEqual(res.status_code, 404)

    def test_rejects_private_links_and_non_images(self):
        for url in ("", "file:///etc/passwd", "http://127.0.0.1/a.png", "http://169.254.169.254/", "http://[::1]/", "http://10.0.0.1:8000/"):
            with self.assertRaises(PhotoImportError), patch("requests.get") as get:
                fetch_photo(url)
            get.assert_not_called()
        with patch("apps.players.photo_import._download", return_value=b"<html>"), self.assertRaises(PhotoImportError):
            fetch_photo("https://example.com/a.png")
