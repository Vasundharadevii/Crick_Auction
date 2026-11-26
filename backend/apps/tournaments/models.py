import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils.text import slugify
from apps.users.models import Organization


class Tournament(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        REGISTRATION_OPEN = "REGISTRATION_OPEN", "Registration Open"
        AUCTION_READY = "AUCTION_READY", "Auction Ready"
        LIVE = "LIVE", "Live Auction"
        COMPLETED = "COMPLETED", "Completed"

    class ApprovalStatus(models.TextChoices):
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Admin Approval"
        APPROVED = "APPROVED", "Approved by Admin"
        REJECTED = "REJECTED", "Rejected by Admin"

    organization = models.ForeignKey(
        Organization,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tournaments",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_tournaments",
    )
    name = models.CharField(max_length=220)
    slug = models.SlugField(max_length=240, unique=True, blank=True)
    season = models.CharField(max_length=100, default="Season 2026")
    description = models.TextField(blank=True)
    logo = models.ImageField(upload_to="uploads/tournaments/logos/", blank=True, null=True)
    banner = models.ImageField(upload_to="uploads/tournaments/banners/", blank=True, null=True)
    venue = models.CharField(max_length=220, blank=True)
    location = models.CharField(max_length=220, blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    auction_date = models.DateField(null=True, blank=True)
    auction_time = models.TimeField(null=True, blank=True)

    organizer_name = models.CharField(max_length=200, blank=True)
    organizer_email = models.EmailField(blank=True)
    organizer_phone = models.CharField(max_length=30, blank=True)

    currency = models.CharField(max_length=10, default="INR")
    currency_symbol = models.CharField(max_length=6, default="₹")
    registration_fee = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("500.00"))

    # Organizer Direct UPI / Phone / QR Payment Details
    payment_upi_id = models.CharField(max_length=120, blank=True)
    payment_phone = models.CharField(max_length=30, blank=True, default="8919910279")
    payment_qr_code = models.ImageField(upload_to="uploads/tournaments/qr/", blank=True, null=True)
    payment_instructions = models.TextField(blank=True)

    status = models.CharField(max_length=25, choices=Status.choices, default=Status.REGISTRATION_OPEN)
    approval_status = models.CharField(
        max_length=25, choices=ApprovalStatus.choices, default=ApprovalStatus.APPROVED
    )

    team_registration_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    player_registration_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    is_demo = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["slug"]),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(f"{self.name}-{self.season}")[:220] or "tournament"
            slug = base_slug
            counter = 1
            while Tournament.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base_slug}-{counter}"
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.season})"


class TournamentSettings(models.Model):
    class AuctionMode(models.TextChoices):
        LIVE_OPERATOR = "LIVE_OPERATOR", "Live Operator Controlled"
        CATEGORY_WISE = "CATEGORY_WISE", "Category-Wise Order"
        RANDOM = "RANDOM", "Random Player Order"
        MANUAL = "MANUAL", "Manual Player Selection"

    class UnsoldRule(models.TextChoices):
        REAUCTION_AT_BASE = "REAUCTION_AT_BASE", "Re-auction at Base Price"
        REAUCTION_HALF_BASE = "REAUCTION_HALF_BASE", "Re-auction at 50% Base Price"
        NO_REAUCTION = "NO_REAUCTION", "No Re-auction"

    tournament = models.OneToOneField(
        Tournament, on_delete=models.CASCADE, related_name="settings"
    )
    auction_mode = models.CharField(
        max_length=25, choices=AuctionMode.choices, default=AuctionMode.LIVE_OPERATOR
    )
    team_purse = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("1500000.00"))
    squad_size = models.PositiveIntegerField(default=15)
    min_squad_size = models.PositiveIntegerField(default=11)
    max_squad_size = models.PositiveIntegerField(default=18)

    default_base_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("10000.00"))
    star_base_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("50000.00"))
    gold_base_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("25000.00"))
    silver_base_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("10000.00"))
    min_bid_increment = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("5000.00"))
    bid_increment_slabs = models.JSONField(
        default=list,
        blank=True,
        help_text='Optional list of slabs, e.g. [{"up_to": 50000, "increment": 5000}, {"up_to": 200000, "increment": 10000}]',
    )

    countdown_seconds = models.PositiveIntegerField(default=30)
    reset_timer_on_bid = models.BooleanField(default=True)
    allow_reauction = models.BooleanField(default=True)
    unsold_rule = models.CharField(
        max_length=30, choices=UnsoldRule.choices, default=UnsoldRule.REAUCTION_AT_BASE
    )
    max_overseas_players = models.PositiveIntegerField(
        default=0, help_text="0 means no overseas limit"
    )
    role_requirements = models.JSONField(
        default=dict,
        blank=True,
        help_text='Optional minimum role counts per team, e.g. {"BATTER": 3, "BOWLER": 3, "ALL_ROUNDER": 2, "WICKETKEEPER": 1}',
    )
    payment_required_for_approval = models.BooleanField(default=False)
    display_settings = models.JSONField(
        default=dict,
        blank=True,
        help_text="Organizer-controlled player field visibility switches for the public live auction display.",
    )
    custom_rules = models.TextField(blank=True)

    updated_at = models.DateTimeField(auto_now=True)

    DEFAULT_DISPLAY_SETTINGS = {
        "show_category": True,
        "show_base_price": True,
        "show_serial_number": True,
        "show_role": True,
        "show_batting_style": True,
        "show_bowling_style": True,
        "show_age": True,
        "show_city": True,
        "show_overseas": True,
        "show_stats": True,
    }

    def get_display_settings(self) -> dict:
        stored = self.display_settings if isinstance(self.display_settings, dict) else {}
        return {
            key: bool(stored.get(key, default_val))
            for key, default_val in self.DEFAULT_DISPLAY_SETTINGS.items()
        }

    def get_tier_base_price(self, tier: str) -> Decimal:
        tier_upper = (tier or "SILVER").upper()
        if tier_upper == "STAR":
            return self.star_base_price
        if tier_upper == "GOLD":
            return self.gold_base_price
        if tier_upper == "SILVER":
            return self.silver_base_price
        return self.default_base_price

    def get_increment_for_bid(self, current_bid: Decimal) -> Decimal:
        """Returns bid increment based on configured slabs or min_bid_increment."""
        slabs = self.bid_increment_slabs or []
        if slabs:
            sorted_slabs = sorted(slabs, key=lambda x: Decimal(str(x.get("up_to", 0))))
            for slab in sorted_slabs:
                up_to = Decimal(str(slab.get("up_to", 0)))
                inc = Decimal(str(slab.get("increment", self.min_bid_increment)))
                if current_bid < up_to:
                    return inc
            return Decimal(str(sorted_slabs[-1].get("increment", self.min_bid_increment)))
        return self.min_bid_increment

    def __str__(self):
        return f"Settings for {self.tournament.name}"


class PlayerCategory(models.Model):
    tournament = models.ForeignKey(
        Tournament, on_delete=models.CASCADE, related_name="categories"
    )
    name = models.CharField(max_length=100)
    base_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("10000.00"))
    min_bid_increment = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    display_order = models.PositiveIntegerField(default=1)
    color_code = models.CharField(max_length=20, default="#00d4ff")
    description = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["display_order", "name"]
        unique_together = ("tournament", "name")

    def __str__(self):
        return f"{self.tournament.name} - {self.name}"


class OperatorPermission(models.Model):
    tournament = models.ForeignKey(
        Tournament, on_delete=models.CASCADE, related_name="operator_permissions"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tournament_permissions"
    )
    can_control_auction = models.BooleanField(default=True)
    can_approve_registrations = models.BooleanField(default=False)
    can_manage_payments = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("tournament", "user")

    def __str__(self):
        return f"{self.user.username} -> {self.tournament.name}"
