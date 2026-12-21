from rest_framework import serializers
from .models import Player


class PlayerSerializer(serializers.ModelSerializer):
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    batting_style_display = serializers.CharField(source="get_batting_style_display", read_only=True)
    bowling_style_display = serializers.CharField(source="get_bowling_style_display", read_only=True)
    category_tier_display = serializers.CharField(source="get_category_tier_display", read_only=True)
    category_name = serializers.SerializerMethodField()
    category_color = serializers.SerializerMethodField()
    sold_to_team_name = serializers.SerializerMethodField()
    sold_to_team_short_name = serializers.SerializerMethodField()
    sold_to_team_logo = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()
    payment_id = serializers.SerializerMethodField()
    payment_transaction_id = serializers.SerializerMethodField()
    payment_screenshot = serializers.SerializerMethodField()
    payment_method = serializers.SerializerMethodField()
    payment_registration_id = serializers.SerializerMethodField()
    registration_fee = serializers.SerializerMethodField()

    class Meta:
        model = Player
        fields = [
            "id",
            "tournament",
            "registration_code",
            "player_code",
            "full_name",
            "photo",
            "age",
            "date_of_birth",
            "phone",
            "email",
            "city",
            "tshirt_size",
            "jersey_number",
            "role",
            "role_display",
            "batting_style",
            "batting_style_display",
            "bowling_style",
            "bowling_style_display",
            "is_overseas",
            "category",
            "category_tier",
            "category_tier_display",
            "category_name",
            "category_color",
            "base_price",
            "experience_years",
            "matches",
            "runs",
            "wickets",
            "batting_avg",
            "strike_rate",
            "economy_rate",
            "highest_score",
            "best_bowling",
            "additional_stats",
            "registration_status",
            "registered_via",
            "auction_status",
            "sold_to_team",
            "sold_to_team_name",
            "sold_to_team_short_name",
            "sold_to_team_logo",
            "sold_price",
            "sold_at",
            "is_pre_purchased",
            "auction_order",
            "payment_status",
            "payment_id",
            "payment_transaction_id",
            "payment_screenshot",
            "payment_method",
            "payment_registration_id",
            "registration_fee",
            "is_demo",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "registration_code",
            "sold_to_team",
            "sold_price",
            "sold_at",
            "created_at",
            "updated_at",
        ]

    def get_category_name(self, obj):
        return obj.get_category_tier_display() if obj.category_tier else (obj.category.name if obj.category else "Silver Player")

    def get_category_color(self, obj):
        tier_colors = {"STAR": "#38bdf8", "GOLD": "#f59e0b", "SILVER": "#94a3b8"}
        if obj.category_tier in tier_colors:
            return tier_colors[obj.category_tier]
        return obj.category.color_code if obj.category else "#94a3b8"

    def get_sold_to_team_name(self, obj):
        return obj.sold_to_team.name if obj.sold_to_team else None

    def get_sold_to_team_short_name(self, obj):
        return obj.sold_to_team.short_name if obj.sold_to_team else None

    def get_sold_to_team_logo(self, obj):
        if obj.sold_to_team and obj.sold_to_team.logo:
            req = self.context.get("request")
            return req.build_absolute_uri(obj.sold_to_team.logo.url) if req else obj.sold_to_team.logo.url
        return None

    def get_payment_status(self, obj):
        payment = obj.payments.order_by("-created_at").first()
        return payment.status if payment else "NONE"

    def get_payment_id(self, obj):
        payment = obj.payments.order_by("-created_at").first()
        return payment.id if payment else None

    def get_payment_transaction_id(self, obj):
        payment = obj.payments.order_by("-created_at").first()
        return payment.transaction_id if payment else ""

    def get_payment_screenshot(self, obj):
        payment = obj.payments.order_by("-created_at").first()
        if payment and payment.screenshot:
            req = self.context.get("request")
            return req.build_absolute_uri(payment.screenshot.url) if req else payment.screenshot.url
        return None

    def get_payment_method(self, obj):
        payment = obj.payments.order_by("-created_at").first()
        return payment.payment_method if payment else ""

    def get_payment_registration_id(self, obj):
        payment = obj.payments.order_by("-created_at").first()
        return payment.registration_id if payment else ""

    def get_registration_fee(self, obj):
        return float(obj.tournament.registration_fee) if obj.tournament else 0.0


class PublicPlayerRegistrationSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=False, allow_blank=True)

    class Meta:
        model = Player
        fields = [
            "id",
            "registration_code",
            "player_code",
            "full_name",
            "photo",
            "age",
            "date_of_birth",
            "phone",
            "email",
            "city",
            "tshirt_size",
            "jersey_number",
            "role",
            "batting_style",
            "bowling_style",
            "is_overseas",
            "experience_years",
            "matches",
            "runs",
            "wickets",
            "batting_avg",
            "strike_rate",
            "economy_rate",
            "highest_score",
            "best_bowling",
            "additional_stats",
        ]
        read_only_fields = ["id", "registration_code", "player_code"]
