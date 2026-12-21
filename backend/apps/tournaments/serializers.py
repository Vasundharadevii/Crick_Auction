import json
import re
from decimal import Decimal
from rest_framework import serializers
from .models import Tournament, TournamentSettings, PlayerCategory, OperatorPermission


class PlayerCategorySerializer(serializers.ModelSerializer):
    player_count = serializers.SerializerMethodField()

    class Meta:
        model = PlayerCategory
        fields = [
            "id",
            "tournament",
            "name",
            "base_price",
            "min_bid_increment",
            "display_order",
            "color_code",
            "description",
            "player_count",
        ]
        read_only_fields = ["id"]

    def get_player_count(self, obj):
        return obj.players.count()


class TournamentSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = TournamentSettings
        fields = [
            "id",
            "auction_mode",
            "team_purse",
            "squad_size",
            "min_squad_size",
            "max_squad_size",
            "default_base_price",
            "star_base_price",
            "gold_base_price",
            "silver_base_price",
            "min_bid_increment",
            "bid_increment_slabs",
            "countdown_seconds",
            "reset_timer_on_bid",
            "allow_reauction",
            "unsold_rule",
            "max_overseas_players",
            "role_requirements",
            "payment_required_for_approval",
            "display_settings",
            "custom_rules",
            "updated_at",
        ]
        read_only_fields = ["id", "updated_at"]

    def validate(self, attrs):
        min_sq = attrs.get("min_squad_size", getattr(self.instance, "min_squad_size", 11))
        sq = attrs.get("squad_size", getattr(self.instance, "squad_size", 15))
        max_sq = attrs.get("max_squad_size", getattr(self.instance, "max_squad_size", 18))
        if min_sq > max_sq:
            raise serializers.ValidationError("min_squad_size cannot exceed max_squad_size.")
        if sq < min_sq or sq > max_sq:
            raise serializers.ValidationError("squad_size must be between min_squad_size and max_squad_size.")
        base_price = attrs.get("default_base_price", getattr(self.instance, "default_base_price", Decimal("10000.00")))
        if base_price is not None and Decimal(str(base_price)) < 0:
            raise serializers.ValidationError("Common base price cannot be negative.")
        for field_name, label in (
            ("star_base_price", "Star Player base price"),
            ("gold_base_price", "Gold Player base price"),
            ("silver_base_price", "Silver Player base price"),
        ):
            val = attrs.get(field_name, getattr(self.instance, field_name, None))
            if val is not None and Decimal(str(val)) < 0:
                raise serializers.ValidationError(f"{label} cannot be negative.")
        bid_inc = attrs.get("min_bid_increment", getattr(self.instance, "min_bid_increment", Decimal("1000.00")))
        if bid_inc is not None and Decimal(str(bid_inc)) <= 0:
            raise serializers.ValidationError("Bid increment must be greater than zero.")
        return attrs


class TournamentSerializer(serializers.ModelSerializer):
    settings = TournamentSettingsSerializer(read_only=True)
    categories = PlayerCategorySerializer(many=True, read_only=True)
    stats = serializers.SerializerMethodField()
    creator_name = serializers.SerializerMethodField()
    creator_phone = serializers.SerializerMethodField()

    # Optional nested settings fields on creation
    team_purse = serializers.DecimalField(
        max_digits=14, decimal_places=2, write_only=True, required=False
    )
    squad_size = serializers.IntegerField(write_only=True, required=False)
    min_squad_size = serializers.IntegerField(write_only=True, required=False)
    max_squad_size = serializers.IntegerField(write_only=True, required=False)
    default_base_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, write_only=True, required=False
    )
    star_base_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, write_only=True, required=False
    )
    gold_base_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, write_only=True, required=False
    )
    silver_base_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, write_only=True, required=False
    )
    min_bid_increment = serializers.DecimalField(
        max_digits=12, decimal_places=2, write_only=True, required=False
    )
    countdown_seconds = serializers.IntegerField(write_only=True, required=False)
    auction_mode = serializers.CharField(write_only=True, required=False)
    custom_rules = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = Tournament
        fields = [
            "id",
            "organization",
            "created_by",
            "name",
            "slug",
            "season",
            "description",
            "logo",
            "banner",
            "venue",
            "location",
            "start_date",
            "end_date",
            "auction_date",
            "auction_time",
            "organizer_name",
            "organizer_email",
            "organizer_phone",
            "help_contacts",
            "creator_name",
            "creator_phone",
            "currency",
            "currency_symbol",
            "registration_fee",
            "payment_upi_id",
            "payment_phone",
            "payment_qr_code",
            "payment_instructions",
            "status",
            "approval_status",
            "team_registration_token",
            "player_registration_token",
            "is_demo",
            "settings",
            "categories",
            "stats",
            "created_at",
            "updated_at",
            # Write-only creation shortcuts
            "team_purse",
            "squad_size",
            "min_squad_size",
            "max_squad_size",
            "default_base_price",
            "star_base_price",
            "gold_base_price",
            "silver_base_price",
            "min_bid_increment",
            "countdown_seconds",
            "auction_mode",
            "custom_rules",
        ]
        read_only_fields = [
            "id",
            "slug",
            "created_by",
            "approval_status",
            "team_registration_token",
            "player_registration_token",
            "created_at",
            "updated_at",
        ]

    def validate_help_contacts(self, value):
        """Accepts a list (JSON body) or a JSON string (multipart form) of {name, phone} contacts."""
        if value in (None, ""):
            return []
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except ValueError:
                raise serializers.ValidationError("Help contacts must be a valid list.")
        if not isinstance(value, list):
            raise serializers.ValidationError("Help contacts must be a list.")
        cleaned = []
        for idx, item in enumerate(value, start=1):
            if isinstance(item, str):
                item = {"name": "", "phone": item}
            if not isinstance(item, dict):
                raise serializers.ValidationError(f"Help contact #{idx} is invalid.")
            name = str(item.get("name") or "").strip()[:100]
            phone = re.sub(r"[^\d]", "", str(item.get("phone") or ""))
            if not phone and not name:
                continue
            if not (10 <= len(phone) <= 13):
                raise serializers.ValidationError(
                    f"Help contact #{idx}: phone number must be 10 digits."
                )
            cleaned.append({"name": name, "phone": phone})
        if len(cleaned) > 10:
            raise serializers.ValidationError("You can add at most 10 help contact numbers.")
        return cleaned

    def get_creator_name(self, obj):
        if obj.organizer_name and obj.organizer_name.strip():
            return obj.organizer_name.strip()
        if obj.created_by:
            full = obj.created_by.get_full_name().strip()
            return full or obj.created_by.username
        return "ArenaOS Organizer"

    def get_creator_phone(self, obj):
        if obj.organizer_phone and obj.organizer_phone.strip():
            return obj.organizer_phone.strip()
        if obj.created_by and getattr(obj.created_by, "phone", ""):
            return obj.created_by.phone.strip()
        if obj.payment_phone and obj.payment_phone.strip():
            return obj.payment_phone.strip()
        return ""

    def get_stats(self, obj):
        teams_qs = obj.teams.all()
        players_qs = obj.players.all()
        payments_qs = obj.payments.all()
        auction_status = "NOT_STARTED"
        if hasattr(obj, "auction_session"):
            auction_status = obj.auction_session.status
        return {
            "total_teams": teams_qs.count(),
            "approved_teams": teams_qs.filter(registration_status="APPROVED").count(),
            "pending_teams": teams_qs.filter(registration_status="PENDING").count(),
            "total_players": players_qs.count(),
            "approved_players": players_qs.filter(registration_status="APPROVED").count(),
            "pending_players": players_qs.filter(registration_status="PENDING").count(),
            "sold_players": players_qs.filter(auction_status="SOLD").count(),
            "unsold_players": players_qs.filter(auction_status="UNSOLD").count(),
            "upcoming_players": players_qs.filter(
                registration_status="APPROVED", auction_status="UPCOMING"
            ).count(),
            "paid_registrations": payments_qs.filter(
                status__in=["PAID", "MANUALLY_VERIFIED"]
            ).count(),
            "pending_payments": payments_qs.filter(status="PENDING").count(),
            "auction_status": auction_status,
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)
        # New tournaments must publish at least one helpline number for players & teams
        if self.instance is None and not attrs.get("help_contacts"):
            raise serializers.ValidationError(
                {"help_contacts": ["Add at least one help contact phone number."]}
            )
        if self.instance is not None and "help_contacts" in attrs and not attrs["help_contacts"]:
            raise serializers.ValidationError(
                {"help_contacts": ["Keep at least one help contact phone number."]}
            )
        return attrs

    def create(self, validated_data):
        settings_keys = [
            "team_purse",
            "squad_size",
            "min_squad_size",
            "max_squad_size",
            "default_base_price",
            "star_base_price",
            "gold_base_price",
            "silver_base_price",
            "min_bid_increment",
            "countdown_seconds",
            "auction_mode",
            "custom_rules",
        ]
        settings_data = {}
        for k in settings_keys:
            if k in validated_data:
                settings_data[k] = validated_data.pop(k)

        # Keep default_base_price aligned with silver_base_price when silver is configured
        if "silver_base_price" in settings_data and "default_base_price" not in settings_data:
            settings_data["default_base_price"] = settings_data["silver_base_price"]
        elif "default_base_price" in settings_data and "silver_base_price" not in settings_data:
            settings_data["silver_base_price"] = settings_data["default_base_price"]

        tournament = super().create(validated_data)

        # Ensure sensible squad constraints
        squad_size = settings_data.get("squad_size", 15)
        min_sq = settings_data.get("min_squad_size", min(11, squad_size))
        max_sq = settings_data.get("max_squad_size", max(18, squad_size))
        settings_data["squad_size"] = squad_size
        settings_data["min_squad_size"] = min_sq
        settings_data["max_squad_size"] = max_sq

        settings_obj = TournamentSettings.objects.create(tournament=tournament, **settings_data)

        # Create Star, Gold, Silver categories using tournament-configured prices
        default_cats = [
            ("Star Player", settings_obj.star_base_price, 1, "#38bdf8"),
            ("Gold Player", settings_obj.gold_base_price, 2, "#f59e0b"),
            ("Silver Player", settings_obj.silver_base_price, 3, "#94a3b8"),
        ]
        for cname, cbase, corder, ccolor in default_cats:
            PlayerCategory.objects.create(
                tournament=tournament,
                name=cname,
                base_price=cbase,
                display_order=corder,
                color_code=ccolor,
            )

        # Initialize AuctionSession
        from apps.auction.models import AuctionSession

        AuctionSession.objects.create(
            tournament=tournament,
            timer_seconds_remaining=settings_data.get("countdown_seconds", 30),
        )
        return tournament


class OperatorPermissionSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    user_full_name = serializers.SerializerMethodField()
    user_email = serializers.CharField(source="user.email", read_only=True)

    class Meta:
        model = OperatorPermission
        fields = [
            "id",
            "tournament",
            "user",
            "username",
            "user_full_name",
            "user_email",
            "can_control_auction",
            "can_approve_registrations",
            "can_manage_payments",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def get_user_full_name(self, obj):
        return obj.user.get_full_name().strip() or obj.user.username
