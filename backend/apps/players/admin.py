from django.contrib import admin
from .models import Player


@admin.register(Player)
class PlayerAdmin(admin.ModelAdmin):
    list_display = ("player_code", "full_name", "tournament", "role", "base_price", "registration_status", "auction_status")
    list_filter = ("registration_status", "auction_status", "role", "tournament")
