import uuid
from decimal import Decimal
from django.db import models
from apps.tournaments.models import Tournament


class Team(models.Model):
    class RegistrationStatus(models.TextChoices):
        PENDING = "PENDING", "Pending Approval"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    class RegistrationSource(models.TextChoices):
        MANUAL = "MANUAL", "Organizer Added"
        SELF_LINK = "SELF_LINK", "Self Registration"

    tournament = models.ForeignKey(
        Tournament, on_delete=models.CASCADE, related_name="teams"
    )
    registration_code = models.CharField(max_length=30, unique=True, blank=True)
    name = models.CharField(max_length=160)
    short_name = models.CharField(max_length=12, blank=True)
    logo = models.ImageField(upload_to="uploads/teams/logos/", blank=True, null=True)
    primary_color = models.CharField(max_length=20, default="#0ea5e9")

    owner_name = models.CharField(max_length=160, blank=True)
    captain_name = models.CharField(max_length=160, blank=True)
    representative_name = models.CharField(max_length=160, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    city = models.CharField(max_length=120, blank=True)
    additional_details = models.TextField(blank=True)

    registration_status = models.CharField(
        max_length=20, choices=RegistrationStatus.choices, default=RegistrationStatus.APPROVED
    )
    registered_via = models.CharField(
        max_length=20, choices=RegistrationSource.choices, default=RegistrationSource.MANUAL
    )

    total_purse = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("1500000.00"))
    remaining_purse = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("1500000.00"))
    amount_spent = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    players_purchased = models.PositiveIntegerField(default=0)
    is_demo = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        unique_together = ("tournament", "name")
        indexes = [
            models.Index(fields=["tournament", "registration_status"]),
        ]

    def save(self, *args, **kwargs):
        if not self.registration_code:
            self.registration_code = f"TM-{uuid.uuid4().hex[:8].upper()}"
        if not self.short_name and self.name:
            parts = [w[0] for w in self.name.split() if w]
            self.short_name = "".join(parts[:4]).upper() or self.name[:3].upper()
        if not self.pk:
            # Inherit purse from tournament settings if not explicitly set
            if self.total_purse == Decimal("1500000.00") and hasattr(self.tournament, "settings"):
                self.total_purse = self.tournament.settings.team_purse
            if self.amount_spent == Decimal("0.00"):
                self.remaining_purse = self.total_purse
        super().save(*args, **kwargs)

    def recalculate_financials(self):
        """Recalculates amount_spent, remaining_purse, and players_purchased from sold players."""
        sold = self.purchased_players.filter(auction_status="SOLD")
        total_spent = sum((p.sold_price or Decimal("0.00") for p in sold), Decimal("0.00"))
        self.players_purchased = sold.count()
        self.amount_spent = total_spent
        self.remaining_purse = max(Decimal("0.00"), self.total_purse - total_spent)
        self.save(update_fields=["players_purchased", "amount_spent", "remaining_purse"])

    def __str__(self):
        return f"{self.name} ({self.tournament.name})"
