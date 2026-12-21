import re
import uuid
from decimal import Decimal
from django.db import models
from apps.tournaments.models import Tournament, PlayerCategory
from apps.teams.models import Team


def normalize_player_serial(raw_code: str, fallback_num: int = 1) -> str:
    """Normalizes player serial numbers to 3-digit numeric format: 001, 002, 003."""
    text = str(raw_code or "").strip()
    if text:
        match = re.search(r"(\d+)$", text)
        if match:
            return f"{int(match.group(1)):03d}"
    return f"{max(1, int(fallback_num)):03d}"


class Player(models.Model):
    class Role(models.TextChoices):
        BATTER = "BATTER", "Batter"
        BOWLER = "BOWLER", "Bowler"
        ALL_ROUNDER = "ALL_ROUNDER", "All-Rounder"
        WICKETKEEPER = "WICKETKEEPER", "Wicketkeeper"
        WICKETKEEPER_BATTER = "WICKETKEEPER_BATTER", "Wicketkeeper-Batter"

    class BattingStyle(models.TextChoices):
        RIGHT_HAND = "RIGHT_HAND", "Right-Hand Bat"
        LEFT_HAND = "LEFT_HAND", "Left-Hand Bat"

    class BowlingStyle(models.TextChoices):
        RIGHT_ARM_FAST = "RIGHT_ARM_FAST", "Right-Arm Fast"
        RIGHT_ARM_MEDIUM = "RIGHT_ARM_MEDIUM", "Right-Arm Medium"
        RIGHT_ARM_OFFBREAK = "RIGHT_ARM_OFFBREAK", "Right-Arm Offbreak"
        RIGHT_ARM_LEGBREAK = "RIGHT_ARM_LEGBREAK", "Right-Arm Legbreak"
        LEFT_ARM_FAST = "LEFT_ARM_FAST", "Left-Arm Fast"
        LEFT_ARM_MEDIUM = "LEFT_ARM_MEDIUM", "Left-Arm Medium"
        LEFT_ARM_ORTHODOX = "LEFT_ARM_ORTHODOX", "Left-Arm Orthodox"
        LEFT_ARM_CHINAMAN = "LEFT_ARM_CHINAMAN", "Left-Arm Wrist Spin"
        NONE = "NONE", "Does Not Bowl"

    class RegistrationStatus(models.TextChoices):
        PENDING = "PENDING", "Pending Approval"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    class RegistrationSource(models.TextChoices):
        MANUAL = "MANUAL", "Organizer Added"
        SELF_LINK = "SELF_LINK", "Self Registration"
        BULK_IMPORT = "BULK_IMPORT", "Bulk Import"

    class CategoryTier(models.TextChoices):
        STAR = "STAR", "Star Player"
        GOLD = "GOLD", "Gold Player"
        SILVER = "SILVER", "Silver Player"

    class AuctionStatus(models.TextChoices):
        UPCOMING = "UPCOMING", "Upcoming"
        ON_BLOCK = "ON_BLOCK", "On Auction Block"
        SOLD = "SOLD", "Sold"
        UNSOLD = "UNSOLD", "Unsold"
        SKIPPED = "SKIPPED", "Skipped"

    class TshirtSize(models.TextChoices):
        XS = "XS", "XS"
        S = "S", "S"
        M = "M", "M"
        L = "L", "L"
        XL = "XL", "XL"
        XXL = "XXL", "XXL"
        XXXL = "XXXL", "3XL"

    tournament = models.ForeignKey(
        Tournament, on_delete=models.CASCADE, related_name="players"
    )
    registration_code = models.CharField(max_length=30, unique=True, blank=True)
    player_code = models.CharField(max_length=30, blank=True)
    full_name = models.CharField(max_length=180)
    photo = models.ImageField(upload_to="uploads/players/photos/", blank=True, null=True)
    age = models.PositiveIntegerField(default=22)
    date_of_birth = models.DateField(null=True, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    city = models.CharField(max_length=120, blank=True)
    tshirt_size = models.CharField(max_length=5, choices=TshirtSize.choices, blank=True)
    jersey_number = models.CharField(max_length=3, blank=True)

    role = models.CharField(max_length=25, choices=Role.choices, default=Role.BATTER)
    batting_style = models.CharField(
        max_length=20, choices=BattingStyle.choices, default=BattingStyle.RIGHT_HAND
    )
    bowling_style = models.CharField(
        max_length=25, choices=BowlingStyle.choices, default=BowlingStyle.NONE
    )
    is_overseas = models.BooleanField(default=False)

    category = models.ForeignKey(
        PlayerCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="players",
    )
    category_tier = models.CharField(
        max_length=12,
        choices=CategoryTier.choices,
        default=CategoryTier.SILVER,
        db_index=True,
    )
    base_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("10000.00"))

    # Cricket Stats
    experience_years = models.PositiveIntegerField(default=0)
    matches = models.PositiveIntegerField(default=0)
    runs = models.PositiveIntegerField(default=0)
    wickets = models.PositiveIntegerField(default=0)
    batting_avg = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    strike_rate = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    economy_rate = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    highest_score = models.CharField(max_length=20, blank=True)
    best_bowling = models.CharField(max_length=20, blank=True)
    additional_stats = models.TextField(blank=True)

    registration_status = models.CharField(
        max_length=20, choices=RegistrationStatus.choices, default=RegistrationStatus.APPROVED
    )
    registered_via = models.CharField(
        max_length=20, choices=RegistrationSource.choices, default=RegistrationSource.MANUAL
    )

    auction_status = models.CharField(
        max_length=20, choices=AuctionStatus.choices, default=AuctionStatus.UPCOMING
    )
    sold_to_team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="purchased_players",
    )
    sold_price = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    sold_at = models.DateTimeField(null=True, blank=True)
    is_pre_purchased = models.BooleanField(default=False)
    auction_order = models.PositiveIntegerField(default=0)
    is_demo = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["auction_order", "id"]
        indexes = [
            models.Index(fields=["tournament", "registration_status", "auction_status"]),
            models.Index(fields=["tournament", "role"]),
            models.Index(fields=["tournament", "base_price"]),
        ]

    def save(self, *args, **kwargs):
        if not self.registration_code:
            self.registration_code = f"PL-{uuid.uuid4().hex[:8].upper()}"
        if not self.player_code:
            existing_codes = (
                Player.objects.filter(tournament=self.tournament)
                .exclude(pk=self.pk)
                .values_list("player_code", flat=True)
            )
            max_num = 0
            for code in existing_codes:
                m = re.search(r"(\d+)$", str(code or ""))
                if m:
                    max_num = max(max_num, int(m.group(1)))
            next_num = max(max_num + 1, Player.objects.filter(tournament=self.tournament).exclude(pk=self.pk).count() + 1)
            self.player_code = f"{next_num:03d}"
        else:
            # Strip any alphabet prefix (e.g. C001 / CB-001 -> 001)
            m = re.search(r"(\d+)$", str(self.player_code).strip())
            if m:
                self.player_code = f"{int(m.group(1)):03d}"
        if self.category and self.base_price == Decimal("10000.00") and not self.pk:
            self.base_price = self.category.base_price
        if not self.auction_order:
            self.auction_order = Player.objects.filter(tournament=self.tournament).count() + 1
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.player_code} - {self.full_name} ({self.get_role_display()})"
