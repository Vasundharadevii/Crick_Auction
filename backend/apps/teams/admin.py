from django.contrib import admin
from .models import Team


@admin.register(Team)
class TeamAdmin(admin.ModelAdmin):
    list_display = ("name", "tournament", "registration_status", "total_purse", "remaining_purse", "players_purchased")
    list_filter = ("registration_status", "tournament")
