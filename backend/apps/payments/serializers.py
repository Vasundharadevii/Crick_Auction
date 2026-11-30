from rest_framework import serializers
from apps.players.models import normalize_player_serial
from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    player_name = serializers.CharField(source="player.full_name", read_only=True)
    player_code = serializers.SerializerMethodField()
    player_phone = serializers.CharField(source="player.phone", read_only=True)
    player_photo = serializers.SerializerMethodField()
    player_role = serializers.CharField(source="player.get_role_display", read_only=True)
    tournament_name = serializers.CharField(source="tournament.name", read_only=True)
    currency_symbol = serializers.CharField(source="tournament.currency_symbol", read_only=True)
    verified_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "id",
            "tournament",
            "tournament_name",
            "currency_symbol",
            "player",
            "player_name",
            "player_code",
            "player_phone",
            "player_photo",
            "player_role",
            "registration_id",
            "amount",
            "currency",
            "transaction_id",
            "screenshot",
            "payment_date",
            "payment_method",
            "status",
            "gateway_order_id",
            "gateway_payment_id",
            "notes",
            "verified_by",
            "verified_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "registration_id", "verified_by", "created_at", "updated_at"]

    def get_player_code(self, obj):
        if obj.player_id and obj.player:
            return normalize_player_serial(obj.player.player_code) or f"{obj.player.id:03d}"
        return ""

    def get_player_photo(self, obj):
        if obj.player_id and obj.player and obj.player.photo:
            try:
                return obj.player.photo.url
            except Exception:
                return None
        return None

    def get_verified_by_name(self, obj):
        if obj.verified_by:
            return obj.verified_by.get_full_name().strip() or obj.verified_by.username
        return ""
