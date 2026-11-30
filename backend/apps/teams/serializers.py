from rest_framework import serializers
from .models import Team


class TeamSquadPlayerMiniSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    player_code = serializers.CharField()
    full_name = serializers.CharField()
    photo = serializers.SerializerMethodField()
    role = serializers.CharField()
    role_display = serializers.CharField(source="get_role_display")
    category_tier = serializers.CharField()
    category_tier_display = serializers.CharField(source="get_category_tier_display")
    category_name = serializers.SerializerMethodField()
    base_price = serializers.DecimalField(max_digits=12, decimal_places=2)
    sold_price = serializers.DecimalField(max_digits=12, decimal_places=2)
    sold_at = serializers.DateTimeField()
    is_pre_purchased = serializers.BooleanField(default=False)

    def get_photo(self, obj):
        if obj.photo:
            req = self.context.get("request")
            return req.build_absolute_uri(obj.photo.url) if req else obj.photo.url
        return None

    def get_category_name(self, obj):
        return obj.get_category_tier_display() if obj.category_tier else (obj.category.name if obj.category else "Silver Player")


class TeamSerializer(serializers.ModelSerializer):
    remaining_slots = serializers.SerializerMethodField()
    squad_size_target = serializers.SerializerMethodField()
    tournament_name = serializers.CharField(source="tournament.name", read_only=True)
    currency_symbol = serializers.CharField(source="tournament.currency_symbol", read_only=True)

    class Meta:
        model = Team
        fields = [
            "id",
            "tournament",
            "tournament_name",
            "currency_symbol",
            "registration_code",
            "name",
            "short_name",
            "logo",
            "primary_color",
            "owner_name",
            "captain_name",
            "representative_name",
            "phone",
            "email",
            "city",
            "additional_details",
            "registration_status",
            "registered_via",
            "total_purse",
            "remaining_purse",
            "amount_spent",
            "players_purchased",
            "remaining_slots",
            "squad_size_target",
            "is_demo",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "registration_code",
            "amount_spent",
            "players_purchased",
            "created_at",
            "updated_at",
        ]

    def get_squad_size_target(self, obj):
        return obj.tournament.settings.squad_size if hasattr(obj.tournament, "settings") else 15

    def get_remaining_slots(self, obj):
        target = self.get_squad_size_target(obj)
        return max(0, target - obj.players_purchased)


class TeamDetailSerializer(TeamSerializer):
    squad = serializers.SerializerMethodField()

    class Meta(TeamSerializer.Meta):
        fields = TeamSerializer.Meta.fields + ["squad"]

    def get_squad(self, obj):
        players = obj.purchased_players.filter(auction_status="SOLD").select_related("category").order_by("-sold_price")
        return TeamSquadPlayerMiniSerializer(players, many=True, context=self.context).data


class PublicTeamRegistrationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Team
        fields = [
            "id",
            "registration_code",
            "name",
            "short_name",
            "logo",
            "primary_color",
            "owner_name",
            "captain_name",
            "representative_name",
            "phone",
            "email",
            "city",
            "additional_details",
            "registration_status",
        ]
        read_only_fields = ["id", "registration_code", "registration_status"]
