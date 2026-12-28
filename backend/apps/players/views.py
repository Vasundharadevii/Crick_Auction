import csv
import io
from decimal import Decimal
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
import openpyxl
from rest_framework import permissions, serializers as drf_serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tournaments.models import Tournament, PlayerCategory
from apps.teams.models import Team
from apps.payments.models import Payment
from apps.users.permissions import (
    IsOrganizerOrAdmin,
    is_platform_admin,
    organizer_visible_tournaments_q,
    user_can_access_tournament,
)
from .models import Player, normalize_player_serial
from .photo_import import PhotoImportError, fetch_photo
from .serializers import PlayerSerializer, PublicPlayerRegistrationSerializer


ROLE_MAP = {
    "batter": Player.Role.BATTER,
    "batsman": Player.Role.BATTER,
    "bowler": Player.Role.BOWLER,
    "all-rounder": Player.Role.ALL_ROUNDER,
    "all_rounder": Player.Role.ALL_ROUNDER,
    "allrounder": Player.Role.ALL_ROUNDER,
    "all rounder": Player.Role.ALL_ROUNDER,
    "wicket keeper": Player.Role.WICKETKEEPER,
    "wicket-keeper": Player.Role.WICKETKEEPER,
    "wicketkeeper": Player.Role.WICKETKEEPER,
    "wk": Player.Role.WICKETKEEPER,
    "wicketkeeper-batter": Player.Role.WICKETKEEPER_BATTER,
    "wicketkeeper_batter": Player.Role.WICKETKEEPER_BATTER,
}


# Column names used by other auction sites' exports -> our bulk import column names.
IMPORT_COLUMN_ALIASES = {
    "full_name": ("name", "player name"),
    "phone": ("mobile", "mobile no", "mobile number", "phone number"),
    "role": ("specification 1",),
    "tshirt_size": ("tshirt", "t-shirt", "tshirt size", "t-shirt size"),
    "jersey_number": ("jersey no.", "jersey no", "jersey number"),
    "photo_url": ("image url", "photo", "photo url", "image"),
    "player_code": ("p. no.", "p.no.", "player no", "serial no"),
}

TSHIRT_SIZE_ALIASES = {
    "SMALL": "S", "MEDIUM": "M", "LARGE": "L", "3XL": "XXXL",
}


def normalize_import_row(row: dict) -> dict:
    """Trims cells, treats '-' as empty, and maps known column aliases to our names."""
    clean = {}
    for key, value in row.items():
        if isinstance(value, float) and value.is_integer():
            value = int(value)
        text = "" if value is None else str(value).strip()
        clean[key] = "" if text == "-" else text
    for field, aliases in IMPORT_COLUMN_ALIASES.items():
        if not clean.get(field):
            clean[field] = next((clean[a] for a in aliases if clean.get(a)), "")
    return clean


class PlayerViewSet(viewsets.ModelViewSet):
    serializer_class = PlayerSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "csv_template", "export_pdf"):
            return [permissions.AllowAny()]
        return [IsOrganizerOrAdmin()]

    def get_queryset(self):
        qs = Player.objects.select_related(
            "tournament", "category", "sold_to_team"
        ).prefetch_related("payments")
        user = self.request.user
        if user and user.is_authenticated and not is_platform_admin(user):
            qs = qs.filter(organizer_visible_tournaments_q(user, prefix="tournament")).distinct()
        elif not (user and user.is_authenticated):
            qs = qs.filter(tournament__approval_status=Tournament.ApprovalStatus.APPROVED)
        tournament_id = self.request.query_params.get("tournament")
        if tournament_id:
            qs = qs.filter(tournament_id=tournament_id)
        reg_status = self.request.query_params.get("status")
        if reg_status:
            qs = qs.filter(registration_status=reg_status)
        auction_status = self.request.query_params.get("auction_status")
        if auction_status:
            qs = qs.filter(auction_status=auction_status)
        role = self.request.query_params.get("role")
        if role:
            qs = qs.filter(role=role)
        category_id = self.request.query_params.get("category")
        if category_id:
            qs = qs.filter(category_id=category_id)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(player_code__icontains=search)
                | Q(city__icontains=search)
                | Q(registration_code__icontains=search)
                | Q(phone__icontains=search)
                | Q(sold_to_team__name__icontains=search)
                | Q(sold_to_team__short_name__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        tournament = serializer.validated_data["tournament"]
        if not user_can_access_tournament(self.request.user, tournament):
            raise drf_serializers.ValidationError(
                {"detail": "You do not have permission to manage players for this tournament."}
            )
        if tournament.approval_status != Tournament.ApprovalStatus.APPROVED:
            raise drf_serializers.ValidationError(
                {
                    "detail": "Your tournament is awaiting administrator approval. Player registration and auction features will become available after approval."
                }
            )
        if not self.request.FILES.get("photo") and not serializer.validated_data.get("photo"):
            raise drf_serializers.ValidationError({"photo": ["Player photo is required."]})

        phone = (serializer.validated_data.get("phone") or "").strip()
        if phone and (not phone.isdigit() or len(phone) != 10):
            raise drf_serializers.ValidationError(
                {"phone": ["Phone number must contain exactly 10 digits (numbers only)."]}
            )

        tier = serializer.validated_data.get("category_tier") or Player.CategoryTier.SILVER
        tier_base = (
            tournament.settings.get_tier_base_price(tier)
            if hasattr(tournament, "settings")
            else Decimal("10000.00")
        )
        raw_base = self.request.data.get("base_price")
        if raw_base not in (None, ""):
            base_price = Decimal(str(raw_base))
            if base_price < 0:
                raise drf_serializers.ValidationError({"base_price": ["Base price cannot be negative."]})
        else:
            base_price = tier_base

        player = serializer.save(
            category_tier=tier,
            base_price=base_price,
            registered_via=Player.RegistrationSource.MANUAL,
        )
        # Create a payment record if registration_fee > 0
        if tournament.registration_fee > 0:
            Payment.objects.create(
                tournament=tournament,
                player=player,
                amount=tournament.registration_fee,
                currency=tournament.currency,
                payment_method=Payment.Method.MANUAL,
                status=Payment.Status.MANUALLY_VERIFIED
                if player.registration_status == Player.RegistrationStatus.APPROVED
                else Payment.Status.PENDING,
                verified_by=self.request.user if self.request.user.is_authenticated else None,
            )

    def perform_update(self, serializer):
        instance = serializer.instance
        phone = serializer.validated_data.get("phone", instance.phone)
        if phone is not None:
            phone_str = str(phone).strip()
            if phone_str and (not phone_str.isdigit() or len(phone_str) != 10):
                raise drf_serializers.ValidationError(
                    {"phone": ["Phone number must contain exactly 10 digits (numbers only)."]}
                )

        if instance.auction_status == Player.AuctionStatus.SOLD:
            # Never alter historical sold player's base_price
            serializer.save(base_price=instance.base_price)
            return

        new_tier = serializer.validated_data.get("category_tier", instance.category_tier)
        explicit_base = "base_price" in self.request.data and self.request.data.get("base_price") not in (None, "")
        if explicit_base:
            new_base = Decimal(str(self.request.data.get("base_price")))
            if new_base < 0:
                raise drf_serializers.ValidationError({"base_price": ["Base price cannot be negative."]})
        elif new_tier != instance.category_tier and hasattr(instance.tournament, "settings"):
            new_base = instance.tournament.settings.get_tier_base_price(new_tier)
        else:
            new_base = instance.base_price

        serializer.save(category_tier=new_tier, base_price=new_base)

    @action(detail=True, methods=["get"], url_path="pdf")
    def export_pdf(self, request, pk=None):
        from apps.tournaments.reports import export_single_player_pdf

        player = self.get_object()
        include_contact = bool(
            request.user.is_authenticated
            and (request.user.is_superuser or request.user.role in ("ADMIN", "ORGANIZER", "OPERATOR"))
        )
        return export_single_player_pdf(player, include_contact=include_contact)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        player = self.get_object()
        if hasattr(player.tournament, "settings") and player.tournament.settings.payment_required_for_approval:
            has_paid = player.payments.filter(status__in=["PAID", "MANUALLY_VERIFIED"]).exists()
            if not has_paid and not request.data.get("override_payment"):
                return Response(
                    {"detail": "Registration payment must be verified before approving this player."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        player.registration_status = Player.RegistrationStatus.APPROVED
        player.save(update_fields=["registration_status"])
        return Response(PlayerSerializer(player, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        player = self.get_object()
        player.registration_status = Player.RegistrationStatus.REJECTED
        player.save(update_fields=["registration_status"])
        return Response(PlayerSerializer(player, context={"request": request}).data)

    @action(detail=False, methods=["get"], url_path="csv-template")
    def csv_template(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="cricbid-players-template.csv"'
        writer = csv.writer(response)
        writer.writerow([
            "full_name",
            "age",
            "city",
            "phone",
            "email",
            "role",
            "batting_style",
            "bowling_style",
            "category",
            "base_price",
            "matches",
            "runs",
            "wickets",
            "strike_rate",
            "batting_avg",
            "economy_rate",
            "is_overseas",
        ])
        writer.writerow([
            "Aarav Sharma",
            "24",
            "Mumbai",
            "9876543210",
            "aarav@example.com",
            "BATTER",
            "RIGHT_HAND",
            "NONE",
            "Grade A",
            "30000",
            "45",
            "1680",
            "2",
            "142.5",
            "41.2",
            "0",
            "false",
        ])
        return response

    @action(detail=False, methods=["post"], url_path="bulk-import")
    def bulk_import(self, request):
        tournament_id = request.data.get("tournament")
        file_obj = request.FILES.get("file")
        if not tournament_id or not file_obj:
            return Response(
                {"detail": "Both 'tournament' ID and CSV/Excel 'file' are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        tournament = get_object_or_404(Tournament, pk=tournament_id)
        if not user_can_access_tournament(request.user, tournament):
            return Response(
                {"detail": "You do not have permission to import players into this tournament."},
                status=status.HTTP_403_FORBIDDEN,
            )
        categories = {c.name.lower(): c for c in tournament.categories.all()}
        default_base = (
            tournament.settings.default_base_price
            if hasattr(tournament, "settings")
            else Decimal("10000.00")
        )

        rows = []
        filename = file_obj.name.lower()
        try:
            if filename.endswith(".xlsx") or filename.endswith(".xls"):
                wb = openpyxl.load_workbook(file_obj)
                ws = wb.active
                header = [str(cell.value or "").strip().lower() for cell in ws[1]]
                for r in ws.iter_rows(min_row=2, values_only=True):
                    if not any(r):
                        continue
                    rows.append({header[i]: r[i] for i in range(min(len(header), len(r)))})
            else:
                decoded = file_obj.read().decode("utf-8-sig")
                reader = csv.DictReader(io.StringIO(decoded))
                for r in reader:
                    rows.append({(k or "").strip().lower(): v for k, v in r.items()})
        except Exception as exc:
            return Response(
                {"detail": f"Could not parse import file: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        created = 0
        errors = []
        photo_jobs = []
        used_codes = set(tournament.players.values_list("player_code", flat=True))
        for idx, raw_row in enumerate(rows, start=2):
            row = normalize_import_row(raw_row)
            name = str(row.get("full_name") or row.get("name") or "").strip()
            if not name:
                errors.append(f"Row {idx}: Missing full_name.")
                continue
            raw_role = str(row.get("role") or "BATTER").strip().lower()
            role = ROLE_MAP.get(raw_role, Player.Role.BATTER)

            cat_name = str(row.get("category") or "").strip().lower()
            category = categories.get(cat_name)

            base_price = default_base

            def safe_int(val, default=0):
                try:
                    return int(float(val)) if val not in (None, "") else default
                except Exception:
                    return default

            def safe_dec(val, default="0"):
                try:
                    return Decimal(str(val)) if val not in (None, "") else Decimal(default)
                except Exception:
                    return Decimal(default)

            is_overseas = str(row.get("is_overseas") or "").strip().lower() in ("true", "1", "yes")
            batting = str(row.get("batting_style") or "RIGHT_HAND").strip().upper()
            if batting not in dict(Player.BattingStyle.choices):
                batting = Player.BattingStyle.RIGHT_HAND
            bowling = str(row.get("bowling_style") or "NONE").strip().upper()
            if bowling not in dict(Player.BowlingStyle.choices):
                bowling = Player.BowlingStyle.NONE

            size = row["tshirt_size"].upper()
            size = TSHIRT_SIZE_ALIASES.get(size, size)
            if size not in Player.TshirtSize.values:
                if size:
                    errors.append(f"Row {idx}: T-shirt size '{row['tshirt_size']}' not recognised, left blank.")
                size = ""
            jersey = row["jersey_number"]
            if jersey and not (jersey.isdigit() and len(jersey) <= 3):
                errors.append(f"Row {idx}: Jersey number '{jersey}' is not valid, left blank.")
                jersey = ""
            code = row["player_code"]
            code = f"{int(code):03d}" if code.isdecimal() and len(code) <= 6 else ""
            if code in used_codes:
                code = ""

            player = Player.objects.create(
                tournament=tournament,
                player_code=code,
                tshirt_size=size,
                jersey_number=jersey,
                full_name=name,
                age=safe_int(row.get("age"), 22),
                city=str(row.get("city") or "").strip(),
                phone=str(row.get("phone") or "").strip(),
                email=str(row.get("email") or "").strip(),
                role=role,
                batting_style=batting,
                bowling_style=bowling,
                category=category,
                base_price=base_price,
                matches=safe_int(row.get("matches"), 0),
                runs=safe_int(row.get("runs"), 0),
                wickets=safe_int(row.get("wickets"), 0),
                strike_rate=safe_dec(row.get("strike_rate"), "0"),
                batting_avg=safe_dec(row.get("batting_avg"), "0"),
                economy_rate=safe_dec(row.get("economy_rate"), "0"),
                is_overseas=is_overseas,
                registration_status=Player.RegistrationStatus.APPROVED,
                registered_via=Player.RegistrationSource.BULK_IMPORT,
            )
            created += 1
            used_codes.add(player.player_code)
            if row["photo_url"]:
                photo_jobs.append({"id": player.id, "name": name, "url": row["photo_url"]})

        return Response(
            {
                "detail": f"Imported {created} players successfully.",
                "created_count": created,
                "errors": errors,
                # The client saves these one by one, so a large sheet never hits a request timeout.
                "photo_jobs": photo_jobs,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="import-photo")
    def import_photo(self, request, pk=None):
        """Copies a player's photo from a public image link into our own storage."""
        player = self.get_object()
        if not user_can_access_tournament(request.user, player.tournament):
            return Response(
                {"detail": "You do not have permission to manage this player."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            photo = fetch_photo(str(request.data.get("url") or "").strip())
        except PhotoImportError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        player.photo.save(photo.name, photo, save=False)
        player.save(update_fields=["photo", "updated_at"])
        return Response(PlayerSerializer(player, context={"request": request}).data)


def _build_player_registration_status_payload(player: Player, request) -> dict:
    """Builds a consistent status payload for a single player's registration in a tournament."""
    latest_payment = player.payments.order_by("-created_at").first()
    photo_url = None
    if player.photo:
        try:
            photo_url = request.build_absolute_uri(player.photo.url)
        except Exception:
            photo_url = None
    return {
        "id": player.id,
        "registration_code": player.registration_code,
        "player_code": normalize_player_serial(player.player_code) or f"{player.id:03d}",
        "full_name": player.full_name,
        "email": player.email,
        "phone": player.phone,
        "photo": photo_url,
        "city": player.city,
        "age": player.age,
        "tournament_id": player.tournament_id,
        "tournament_name": player.tournament.name,
        "tournament_season": player.tournament.season,
        "currency_symbol": player.tournament.currency_symbol,
        "role": player.get_role_display(),
        "batting_style": player.get_batting_style_display(),
        "tshirt_size": player.tshirt_size,
        "jersey_number": player.jersey_number,
        "category_tier": player.category_tier,
        "base_price": float(player.base_price or 0),
        "registration_status": player.registration_status,
        "auction_status": player.auction_status,
        "sold_to_team": player.sold_to_team.name if player.sold_to_team else None,
        "sold_price": float(player.sold_price) if player.sold_price else None,
        "payment_registration_id": latest_payment.registration_id if latest_payment else None,
        "transaction_id": latest_payment.transaction_id if latest_payment else "",
        "payment_status": latest_payment.status if latest_payment else "NONE",
        "created_at": player.created_at.isoformat() if player.created_at else None,
    }


class PublicPlayerEmailCheckView(APIView):
    """Checks whether an email address is already registered for a specific tournament."""

    permission_classes = [permissions.AllowAny]

    def get(self, request, token):
        tournament = get_object_or_404(Tournament, player_registration_token=token)
        email = (request.query_params.get("email") or "").strip().lower()
        if not email:
            return Response({"registered": False})

        existing = (
            Player.objects.filter(tournament=tournament, email__iexact=email)
            .select_related("tournament", "category", "sold_to_team")
            .prefetch_related("payments")
            .first()
        )
        if not existing:
            return Response({"registered": False})

        return Response(
            {
                "registered": True,
                "message": "You have already registered for this tournament.",
                "player": _build_player_registration_status_payload(existing, request),
            }
        )


class PublicPlayerRegistrationView(APIView):
    permission_classes = [permissions.AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, token):
        tournament = get_object_or_404(Tournament, player_registration_token=token)
        if tournament.approval_status != Tournament.ApprovalStatus.APPROVED:
            return Response(
                {
                    "detail": "This tournament is awaiting administrator approval. Player registration will become available after approval."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        # Strict backend validation for mandatory player registration fields
        errors = {}
        full_name = (request.data.get("full_name") or "").strip()
        age_raw = str(request.data.get("age") or "").strip()
        phone = (request.data.get("phone") or "").strip()
        email = (request.data.get("email") or "").strip()
        city = (request.data.get("city") or "").strip()
        role = (request.data.get("role") or "").strip()
        batting_style = (request.data.get("batting_style") or "").strip()
        bowling_style = (request.data.get("bowling_style") or "").strip()
        tshirt_size = (request.data.get("tshirt_size") or "").strip().upper()
        jersey_number = (request.data.get("jersey_number") or "").strip()
        transaction_id = (request.data.get("transaction_id") or "").strip()
        photo = request.FILES.get("photo")
        payment_screenshot = request.FILES.get("payment_screenshot")

        if not full_name:
            errors["full_name"] = ["Player name is required."]
        if not age_raw or not age_raw.isdigit() or not (8 <= int(age_raw) <= 75):
            errors["age"] = ["Please enter a valid numeric age between 8 and 75."]
        # Strict 10-digit numeric phone validation
        if not phone or not phone.isdigit() or len(phone) != 10:
            errors["phone"] = ["Phone number must be exactly 10 digits (numbers only)."]
        # Email validation & strict per-tournament duplicate registration check
        if email:
            try:
                validate_email(email)
            except DjangoValidationError:
                errors["email"] = ["Please enter a valid email address."]
            else:
                existing_player = (
                    Player.objects.filter(tournament=tournament, email__iexact=email)
                    .select_related("tournament", "category", "sold_to_team")
                    .prefetch_related("payments")
                    .first()
                )
                if existing_player:
                    return Response(
                        {
                            "detail": "You have already registered for this tournament.",
                            "already_registered": True,
                            "player": _build_player_registration_status_payload(existing_player, request),
                        },
                        status=status.HTTP_409_CONFLICT,
                    )
        if not city:
            errors["city"] = ["City is required."]
        if role not in dict(Player.Role.choices):
            errors["role"] = ["Please select a player role."]
        if batting_style not in dict(Player.BattingStyle.choices):
            errors["batting_style"] = ["Please select a batting hand."]
        if bowling_style not in dict(Player.BowlingStyle.choices):
            errors["bowling_style"] = ["Please select a bowling style."]
        if tshirt_size not in dict(Player.TshirtSize.choices):
            errors["tshirt_size"] = ["Please select a T-shirt size."]
        if not (jersey_number.isdigit() and 1 <= len(jersey_number) <= 3):
            errors["jersey_number"] = ["Please enter a jersey number (1-3 digits)."]
        if not photo:
            errors["photo"] = ["Player photo is required."]
        # Mandatory payment proof: Payment Screenshot (Transaction ID is optional / not collected)
        if not payment_screenshot:
            errors["payment_screenshot"] = [
                "Payment screenshot / proof photo is mandatory."
            ]

        if errors:
            first_msg = next(iter(errors.values()))[0]
            return Response(
                {"detail": first_msg, **errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PublicPlayerRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # Players cannot choose their own category; defaults to Silver until Organizer assigns Star/Gold/Silver
        base_price = (
            tournament.settings.silver_base_price
            if hasattr(tournament, "settings")
            else Decimal("10000.00")
        )

        player = serializer.save(
            tournament=tournament,
            email=email,
            tshirt_size=tshirt_size,
            jersey_number=jersey_number,
            category=None,
            category_tier=Player.CategoryTier.SILVER,
            base_price=base_price,
            registration_status=Player.RegistrationStatus.PENDING,
            registered_via=Player.RegistrationSource.SELF_LINK,
        )

        # Create registration fee payment record with mandatory screenshot & transaction ID
        payment = Payment.objects.create(
            tournament=tournament,
            player=player,
            amount=tournament.registration_fee,
            currency=tournament.currency,
            payment_method=Payment.Method.UPI,
            status=Payment.Status.PENDING,
            transaction_id=transaction_id,
            screenshot=payment_screenshot,
            notes=request.data.get("payment_notes", "").strip(),
        )

        return Response(
            {
                "detail": "Registration successful! Thank you for registering for the tournament.",
                "player": PlayerSerializer(player, context={"request": request}).data,
                "payment": {
                    "id": payment.id,
                    "registration_id": payment.registration_id,
                    "transaction_id": payment.transaction_id,
                    "screenshot": request.build_absolute_uri(payment.screenshot.url) if payment.screenshot else None,
                    "amount": float(payment.amount),
                    "currency": payment.currency,
                    "status": payment.status,
                },
            },
            status=status.HTTP_201_CREATED,
        )


class PublicRegistrationStatusView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        query = (request.query_params.get("q") or "").strip()
        token = (request.query_params.get("token") or "").strip()
        tournament_id = (request.query_params.get("tournament") or "").strip()
        if not query:
            return Response(
                {"detail": "Provide registration code, email, or phone as ?q=..."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        scoped_tournament = None
        if token:
            scoped_tournament = Tournament.objects.filter(
                Q(player_registration_token=token) | Q(team_registration_token=token)
            ).first()
            if not scoped_tournament:
                return Response(
                    {"players": [], "teams": [], "scoped_tournament": None}
                )
        elif tournament_id and tournament_id.isdigit():
            scoped_tournament = Tournament.objects.filter(pk=int(tournament_id)).first()

        player_qs = Player.objects.filter(
            Q(registration_code__iexact=query)
            | Q(player_code__iexact=query)
            | Q(email__iexact=query)
            | Q(phone__iexact=query)
            | Q(payments__registration_id__iexact=query)
        ).select_related("tournament", "category", "sold_to_team").distinct()

        team_qs = Team.objects.filter(
            Q(registration_code__iexact=query)
            | Q(email__iexact=query)
            | Q(phone__iexact=query)
        ).select_related("tournament")

        # Never expose registrations from other tournaments/organizations when scoped
        if scoped_tournament is not None:
            player_qs = player_qs.filter(tournament=scoped_tournament)
            team_qs = team_qs.filter(tournament=scoped_tournament)
        else:
            player_qs = player_qs.filter(tournament__approval_status=Tournament.ApprovalStatus.APPROVED)
            team_qs = team_qs.filter(tournament__approval_status=Tournament.ApprovalStatus.APPROVED)

        players = player_qs[:10]
        teams = team_qs[:10]

        def _photo_url(field):
            if not field:
                return None
            try:
                return request.build_absolute_uri(field.url)
            except Exception:
                return None

        return Response(
            {
                "scoped_tournament": (
                    {
                        "id": scoped_tournament.id,
                        "name": scoped_tournament.name,
                        "season": scoped_tournament.season,
                    }
                    if scoped_tournament
                    else None
                ),
                "players": [
                    {
                        "id": p.id,
                        "registration_code": p.registration_code,
                        "player_code": normalize_player_serial(p.player_code) or f"{p.id:03d}",
                        "full_name": p.full_name,
                        "photo": _photo_url(p.photo),
                        "city": p.city,
                        "age": p.age,
                        "tournament_id": p.tournament_id,
                        "tournament_name": p.tournament.name,
                        "tournament_season": p.tournament.season,
                        "currency_symbol": p.tournament.currency_symbol,
                        "role": p.get_role_display(),
                        "batting_style": p.get_batting_style_display(),
                        "tshirt_size": p.tshirt_size,
                        "jersey_number": p.jersey_number,
                        "category_tier": p.category_tier,
                        "base_price": float(p.base_price or 0),
                        "registration_status": p.registration_status,
                        "auction_status": p.auction_status,
                        "sold_to_team": p.sold_to_team.name if p.sold_to_team else None,
                        "sold_price": float(p.sold_price) if p.sold_price else None,
                        "payment_registration_id": (
                            p.payments.order_by("-created_at").first().registration_id
                            if p.payments.exists()
                            else None
                        ),
                        "payment_status": (
                            p.payments.order_by("-created_at").first().status
                            if p.payments.exists()
                            else "NONE"
                        ),
                        "created_at": p.created_at.isoformat() if p.created_at else None,
                    }
                    for p in players
                ],
                "teams": [
                    {
                        "id": t.id,
                        "registration_code": t.registration_code,
                        "name": t.name,
                        "short_name": t.short_name,
                        "tournament_id": t.tournament_id,
                        "tournament_name": t.tournament.name,
                        "tournament_season": t.tournament.season,
                        "owner_name": t.owner_name,
                        "registration_status": t.registration_status,
                    }
                    for t in teams
                ],
            }
        )
