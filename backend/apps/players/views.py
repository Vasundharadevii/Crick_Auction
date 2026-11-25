import csv
import io
from decimal import Decimal
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
import openpyxl
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tournaments.models import Tournament, PlayerCategory
from apps.teams.models import Team
from apps.payments.models import Payment
from apps.users.permissions import IsOrganizerOrAdmin
from .models import Player
from .serializers import PlayerSerializer, PublicPlayerRegistrationSerializer


ROLE_MAP = {
    "batter": Player.Role.BATTER,
    "batsman": Player.Role.BATTER,
    "bowler": Player.Role.BOWLER,
    "all-rounder": Player.Role.ALL_ROUNDER,
    "all_rounder": Player.Role.ALL_ROUNDER,
    "allrounder": Player.Role.ALL_ROUNDER,
    "wicketkeeper": Player.Role.WICKETKEEPER,
    "wk": Player.Role.WICKETKEEPER,
    "wicketkeeper-batter": Player.Role.WICKETKEEPER_BATTER,
    "wicketkeeper_batter": Player.Role.WICKETKEEPER_BATTER,
}


class PlayerViewSet(viewsets.ModelViewSet):
    serializer_class = PlayerSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "csv_template"):
            return [permissions.AllowAny()]
        return [IsOrganizerOrAdmin()]

    def get_queryset(self):
        qs = Player.objects.select_related(
            "tournament", "category", "sold_to_team"
        ).prefetch_related("payments")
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
            )
        return qs

    def perform_create(self, serializer):
        tournament = serializer.validated_data["tournament"]
        base_price = serializer.validated_data.get("base_price")
        category = serializer.validated_data.get("category")
        if not base_price:
            if category:
                base_price = category.base_price
            elif hasattr(tournament, "settings"):
                base_price = tournament.settings.default_base_price
            else:
                base_price = Decimal("10000.00")
        player = serializer.save(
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
        for idx, row in enumerate(rows, start=2):
            name = str(row.get("full_name") or row.get("name") or "").strip()
            if not name:
                errors.append(f"Row {idx}: Missing full_name.")
                continue
            raw_role = str(row.get("role") or "BATTER").strip().lower()
            role = ROLE_MAP.get(raw_role, Player.Role.BATTER)

            cat_name = str(row.get("category") or "").strip().lower()
            category = categories.get(cat_name)

            try:
                raw_base = row.get("base_price")
                base_price = (
                    Decimal(str(raw_base))
                    if raw_base not in (None, "")
                    else (category.base_price if category else default_base)
                )
            except Exception:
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

            Player.objects.create(
                tournament=tournament,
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

        return Response(
            {
                "detail": f"Imported {created} players successfully.",
                "created_count": created,
                "errors": errors,
            },
            status=status.HTTP_201_CREATED,
        )


class PublicPlayerRegistrationView(APIView):
    permission_classes = [permissions.AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, token):
        tournament = get_object_or_404(Tournament, player_registration_token=token)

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
        transaction_id = (request.data.get("transaction_id") or "").strip()
        photo = request.FILES.get("photo")

        if not full_name:
            errors["full_name"] = ["Player name is required."]
        if not age_raw or not age_raw.isdigit() or not (8 <= int(age_raw) <= 75):
            errors["age"] = ["Please enter a valid numeric age between 8 and 75."]
        if not phone or len("".join(c for c in phone if c.isdigit())) < 8:
            errors["phone"] = ["A valid phone number is required."]
        if not email:
            errors["email"] = ["Email address is required."]
        if not city:
            errors["city"] = ["City is required."]
        if role not in dict(Player.Role.choices):
            errors["role"] = ["Please select a player role."]
        if batting_style not in dict(Player.BattingStyle.choices):
            errors["batting_style"] = ["Please select a batting hand."]
        if bowling_style not in dict(Player.BowlingStyle.choices):
            errors["bowling_style"] = ["Please select a bowling style."]
        if not photo:
            errors["photo"] = ["Player photo is required."]
        if tournament.registration_fee > 0 and len(transaction_id) < 4:
            errors["transaction_id"] = [
                "Payment Transaction ID / UTR is mandatory (minimum 4 characters)."
            ]

        if errors:
            first_msg = next(iter(errors.values()))[0]
            return Response(
                {"detail": first_msg, **errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PublicPlayerRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        category = serializer.validated_data.get("category")
        if category and category.tournament_id != tournament.id:
            category = None
        base_price = (
            category.base_price
            if category
            else (
                tournament.settings.default_base_price
                if hasattr(tournament, "settings")
                else Decimal("10000.00")
            )
        )

        player = serializer.save(
            tournament=tournament,
            category=category,
            base_price=base_price,
            registration_status=Player.RegistrationStatus.PENDING,
            registered_via=Player.RegistrationSource.SELF_LINK,
        )

        # Create registration fee payment record
        payment = Payment.objects.create(
            tournament=tournament,
            player=player,
            amount=tournament.registration_fee,
            currency=tournament.currency,
            payment_method=Payment.Method.UPI if transaction_id else Payment.Method.MANUAL,
            status=(
                Payment.Status.PAID
                if tournament.registration_fee == 0
                else Payment.Status.PENDING
            ),
            transaction_id=transaction_id,
            notes=request.data.get("payment_notes", "").strip(),
        )

        return Response(
            {
                "detail": "Player registration submitted successfully! Pending organizer verification.",
                "player": PlayerSerializer(player, context={"request": request}).data,
                "payment": {
                    "id": payment.id,
                    "registration_id": payment.registration_id,
                    "transaction_id": payment.transaction_id,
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
        if not query:
            return Response(
                {"detail": "Provide registration code, email, or phone as ?q=..."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        players = Player.objects.filter(
            Q(registration_code__iexact=query)
            | Q(player_code__iexact=query)
            | Q(email__iexact=query)
            | Q(phone__iexact=query)
            | Q(payments__registration_id__iexact=query)
        ).select_related("tournament", "category", "sold_to_team").distinct()[:10]

        teams = Team.objects.filter(
            Q(registration_code__iexact=query)
            | Q(email__iexact=query)
            | Q(phone__iexact=query)
        ).select_related("tournament")[:10]

        return Response(
            {
                "players": [
                    {
                        "id": p.id,
                        "registration_code": p.registration_code,
                        "player_code": p.player_code,
                        "full_name": p.full_name,
                        "tournament_name": p.tournament.name,
                        "role": p.get_role_display(),
                        "registration_status": p.registration_status,
                        "auction_status": p.auction_status,
                        "sold_to_team": p.sold_to_team.name if p.sold_to_team else None,
                        "sold_price": float(p.sold_price) if p.sold_price else None,
                        "payment_status": (
                            p.payments.order_by("-created_at").first().status
                            if p.payments.exists()
                            else "NONE"
                        ),
                    }
                    for p in players
                ],
                "teams": [
                    {
                        "id": t.id,
                        "registration_code": t.registration_code,
                        "name": t.name,
                        "tournament_name": t.tournament.name,
                        "owner_name": t.owner_name,
                        "registration_status": t.registration_status,
                    }
                    for t in teams
                ],
            }
        )
