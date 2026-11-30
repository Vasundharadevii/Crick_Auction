import re
from django.db import migrations, models


def normalize_existing_serial_codes(apps, schema_editor):
    Player = apps.get_model("players", "Player")
    Tournament = apps.get_model("tournaments", "Tournament")

    for tournament in Tournament.objects.all():
        players = list(Player.objects.filter(tournament_id=tournament.id).order_by("auction_order", "id"))
        used_codes = set()
        next_fallback = 1
        for player in players:
            raw = str(player.player_code or "").strip()
            match = re.search(r"(\d+)$", raw)
            if match:
                candidate = f"{int(match.group(1)):03d}"
            else:
                candidate = f"{next_fallback:03d}"
            while candidate in used_codes:
                next_fallback += 1
                candidate = f"{next_fallback:03d}"
            used_codes.add(candidate)
            next_fallback = max(next_fallback + 1, int(candidate) + 1)
            if player.player_code != candidate:
                player.player_code = candidate
                player.save(update_fields=["player_code"])


class Migration(migrations.Migration):

    dependencies = [
        ("players", "0003_player_category_tier"),
    ]

    operations = [
        migrations.AddField(
            model_name="player",
            name="is_pre_purchased",
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(normalize_existing_serial_codes, migrations.RunPython.noop),
    ]
