import io
from unittest.mock import patch
from django.test import TestCase
from PIL import Image
from apps.players.models import Player
from apps.teams.models import Team
from apps.tournaments import reports
from apps.tournaments.models import Tournament, TournamentSettings


def jpeg(color):
    out = io.BytesIO()
    Image.new("RGB", (420, 560), color).save(out, format="JPEG")
    return out.getvalue()


class ExportTests(TestCase):
    def setUp(self):
        self.t = Tournament.objects.create(name="Cup", approval_status="APPROVED")
        TournamentSettings.objects.get_or_create(tournament=self.t)
        self.team = Team.objects.create(tournament=self.t, name="A", total_purse=100000)
        self.photos = {f"p{i}.jpg": jpeg((i * 60, 20, 90)) for i in range(4)}
        for i, name in enumerate(self.photos):
            Player.objects.create(
                tournament=self.t, full_name=name, photo=name, base_price=1000,
                auction_status="SOLD" if i < 2 else "UNSOLD",
                sold_to_team=self.team if i < 2 else None, sold_price=2000 if i < 2 else None,
            )

    def test_pdfs_embed_each_photo_without_reencoding(self):
        with patch.object(reports, "_fetch_resized", lambda f, px: self.photos.get(f.name) if f else None):
            pdf = reports.export_registered_players_pdf(self.t).content
            for data in self.photos.values():
                self.assertEqual(pdf.count(data), 1)
            for res in (
                reports.export_all_teams_pdf(self.t),
                reports.export_report_pdf(self.t),
                reports.export_single_player_pdf(self.t.players.first()),
            ):
                self.assertTrue(res.content.startswith(b"%PDF"))
            self.assertTrue(reports.export_report_excel(self.t).content.startswith(b"PK"))
            self.assertTrue(reports.export_tournament_zip(self.t).content.startswith(b"PK"))

    def test_exports_still_work_when_photos_cannot_be_loaded(self):
        with patch.object(reports, "_fetch_resized", return_value=None), patch.object(
            reports, "_load_image_bytes", return_value=None
        ):
            self.assertTrue(reports.export_registered_players_pdf(self.t).content.startswith(b"%PDF"))
            self.assertTrue(reports.export_report_excel(self.t).content.startswith(b"PK"))
