import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone
from apps.tournaments.models import Tournament
from apps.players.models import Player


class Payment(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PAID = "PAID", "Paid"
        FAILED = "FAILED", "Failed"
        REFUNDED = "REFUNDED", "Refunded"
        MANUALLY_VERIFIED = "MANUALLY_VERIFIED", "Manually Verified"

    class Method(models.TextChoices):
        RAZORPAY = "RAZORPAY", "Razorpay"
        UPI = "UPI", "UPI"
        CASH = "CASH", "Cash"
        BANK_TRANSFER = "BANK_TRANSFER", "Bank Transfer"
        CARD = "CARD", "Card"
        MANUAL = "MANUAL", "Manual"

    tournament = models.ForeignKey(
        Tournament, on_delete=models.CASCADE, related_name="payments"
    )
    player = models.ForeignKey(
        Player, on_delete=models.CASCADE, related_name="payments"
    )
    registration_id = models.CharField(max_length=40, unique=True, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    currency = models.CharField(max_length=10, default="INR")
    transaction_id = models.CharField(max_length=120, blank=True)
    screenshot = models.ImageField(
        upload_to="uploads/payments/screenshots/", blank=True, null=True
    )
    payment_date = models.DateTimeField(null=True, blank=True)
    payment_method = models.CharField(
        max_length=25, choices=Method.choices, default=Method.MANUAL
    )
    status = models.CharField(
        max_length=25, choices=Status.choices, default=Status.PENDING
    )
    gateway_order_id = models.CharField(max_length=120, blank=True)
    gateway_payment_id = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_payments",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["tournament", "status"]),
            models.Index(fields=["registration_id"]),
        ]

    def save(self, *args, **kwargs):
        if not self.registration_id:
            self.registration_id = f"REG-{uuid.uuid4().hex[:8].upper()}"
        if self.status in (self.Status.PAID, self.Status.MANUALLY_VERIFIED) and not self.payment_date:
            self.payment_date = timezone.now()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.registration_id} - {self.player.full_name} ({self.status})"
