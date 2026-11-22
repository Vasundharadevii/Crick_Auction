from decimal import Decimal
from django.conf import settings
from django.db import models
from apps.tournaments.models import Tournament
from apps.teams.models import Team
from apps.players.models import Player


class AuctionSession(models.Model):
    class Status(models.TextChoices):
        NOT_STARTED = "NOT_STARTED", "Not Started"
        LIVE = "LIVE", "Live"
        PAUSED = "PAUSED", "Paused"
        COMPLETED = "COMPLETED", "Completed"

    tournament = models.OneToOneField(
        Tournament, on_delete=models.CASCADE, related_name="auction_session"
    )
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.NOT_STARTED
    )
    current_round = models.PositiveIntegerField(default=1)
    current_player = models.ForeignKey(
        Player,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="active_auction_sessions",
    )
    current_bid = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    current_bid_increment = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    highest_bidder = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="leading_auctions",
    )

    timer_seconds_remaining = models.PositiveIntegerField(default=30)
    timer_running = models.BooleanField(default=False)
    timer_started_at = models.DateTimeField(null=True, blank=True)

    last_action_type = models.CharField(max_length=40, default="NONE")
    last_action_payload = models.JSONField(default=dict, blank=True)

    started_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Auction Session: {self.tournament.name} ({self.status})"


class Bid(models.Model):
    session = models.ForeignKey(
        AuctionSession, on_delete=models.CASCADE, related_name="bids"
    )
    player = models.ForeignKey(Player, on_delete=models.CASCADE, related_name="bids")
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="bids")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    increment = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    round_number = models.PositiveIntegerField(default=1)
    placed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="placed_bids",
    )
    is_undone = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["session", "player", "is_undone"]),
        ]

    def __str__(self):
        return f"{self.team.name} bid {self.amount} for {self.player.full_name}"


class TeamSquadEntry(models.Model):
    tournament = models.ForeignKey(
        Tournament, on_delete=models.CASCADE, related_name="squad_entries"
    )
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="squad_entries")
    player = models.OneToOneField(
        Player, on_delete=models.CASCADE, related_name="squad_entry"
    )
    purchase_price = models.DecimalField(max_digits=14, decimal_places=2)
    round_number = models.PositiveIntegerField(default=1)
    purchased_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-purchased_at"]

    def __str__(self):
        return f"{self.player.full_name} -> {self.team.name} ({self.purchase_price})"


class AuctionEvent(models.Model):
    class EventType(models.TextChoices):
        AUCTION_STARTED = "AUCTION_STARTED", "Auction Started"
        AUCTION_PAUSED = "AUCTION_PAUSED", "Auction Paused"
        AUCTION_RESUMED = "AUCTION_RESUMED", "Auction Resumed"
        AUCTION_ENDED = "AUCTION_ENDED", "Auction Ended"
        PLAYER_SELECTED = "PLAYER_SELECTED", "Player Selected"
        BID_PLACED = "BID_PLACED", "Bid Placed"
        BID_ADJUSTED = "BID_ADJUSTED", "Bid Adjusted"
        TEAM_SELECTED = "TEAM_SELECTED", "Team Selected"
        TIMER_STARTED = "TIMER_STARTED", "Timer Started"
        TIMER_PAUSED = "TIMER_PAUSED", "Timer Paused"
        TIMER_RESET = "TIMER_RESET", "Timer Reset"
        PLAYER_SOLD = "PLAYER_SOLD", "Player Sold"
        PLAYER_UNSOLD = "PLAYER_UNSOLD", "Player Unsold"
        PLAYER_SKIPPED = "PLAYER_SKIPPED", "Player Skipped"
        PLAYER_REAUCTIONED = "PLAYER_REAUCTIONED", "Player Re-auctioned"
        UNDO = "UNDO", "Undo Action"

    session = models.ForeignKey(
        AuctionSession, on_delete=models.CASCADE, related_name="events"
    )
    event_type = models.CharField(max_length=30, choices=EventType.choices)
    operator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="auction_events",
    )
    player = models.ForeignKey(
        Player, on_delete=models.SET_NULL, null=True, blank=True, related_name="auction_events"
    )
    team = models.ForeignKey(
        Team, on_delete=models.SET_NULL, null=True, blank=True, related_name="auction_events"
    )
    previous_value = models.JSONField(default=dict, blank=True)
    new_value = models.JSONField(default=dict, blank=True)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["session", "created_at"]),
        ]

    def __str__(self):
        return f"[{self.event_type}] {self.note or self.session.tournament.name}"
