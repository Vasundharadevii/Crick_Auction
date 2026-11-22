from django.contrib import admin
from .models import Tournament, TournamentSettings, PlayerCategory, OperatorPermission


@admin.register(Tournament)
class TournamentAdmin(admin.ModelAdmin):
    list_display = ("name", "season", "status", "currency_symbol", "is_demo", "created_at")
    list_filter = ("status", "is_demo")


@admin.register(TournamentSettings)
class TournamentSettingsAdmin(admin.ModelAdmin):
    list_display = ("tournament", "team_purse", "squad_size", "min_squad_size", "max_squad_size")


admin.site.register(PlayerCategory)
admin.site.register(OperatorPermission)
