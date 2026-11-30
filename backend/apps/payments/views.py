import hashlib
import hmac
import requests
from django.conf import settings
from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.users.permissions import (
    IsOrganizerOrAdmin,
    is_platform_admin,
    organizer_visible_tournaments_q,
)
from .models import Payment
from .serializers import PaymentSerializer


class PaymentConfigView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response(
            {
                "razorpay_enabled": settings.RAZORPAY_ENABLED,
                "razorpay_key_id": settings.RAZORPAY_KEY_ID if settings.RAZORPAY_ENABLED else "",
                "manual_verification_enabled": True,
            }
        )


class PaymentViewSet(viewsets.ModelViewSet):
    serializer_class = PaymentSerializer

    def get_permissions(self):
        if self.action in ("create_razorpay_order", "verify_razorpay_payment", "submit_manual_reference"):
            return [permissions.AllowAny()]
        return [IsOrganizerOrAdmin()]

    def get_queryset(self):
        qs = Payment.objects.select_related("tournament", "player", "verified_by")
        user = self.request.user
        if self.action not in ("create_razorpay_order", "verify_razorpay_payment", "submit_manual_reference"):
            if user and user.is_authenticated and not is_platform_admin(user):
                qs = qs.filter(organizer_visible_tournaments_q(user, prefix="tournament")).distinct()
        tournament_id = self.request.query_params.get("tournament")
        if tournament_id:
            qs = qs.filter(tournament_id=tournament_id)
        pay_status = self.request.query_params.get("status")
        if pay_status:
            qs = qs.filter(status=pay_status)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(registration_id__icontains=search)
                | Q(transaction_id__icontains=search)
                | Q(player__full_name__icontains=search)
                | Q(player__phone__icontains=search)
            )
        return qs

    @action(detail=True, methods=["post"], url_path="verify-manual")
    def verify_manual(self, request, pk=None):
        payment = self.get_object()
        payment.status = request.data.get("status", Payment.Status.MANUALLY_VERIFIED)
        if request.data.get("transaction_id"):
            payment.transaction_id = request.data["transaction_id"]
        if request.data.get("payment_method"):
            payment.payment_method = request.data["payment_method"]
        if "notes" in request.data:
            payment.notes = request.data["notes"]
        payment.verified_by = request.user
        if payment.status in (Payment.Status.PAID, Payment.Status.MANUALLY_VERIFIED):
            payment.payment_date = timezone.now()
        payment.save()
        return Response(PaymentSerializer(payment).data)

    @action(detail=True, methods=["post"], url_path="submit-reference")
    def submit_manual_reference(self, request, pk=None):
        """Allows a registering player to submit their manual UPI/bank reference ID."""
        payment = self.get_object()
        tx_id = (request.data.get("transaction_id") or "").strip()
        method = request.data.get("payment_method", Payment.Method.UPI)
        if not tx_id:
            return Response({"detail": "Transaction reference ID is required."}, status=status.HTTP_400_BAD_REQUEST)
        payment.transaction_id = tx_id
        payment.payment_method = method
        payment.notes = request.data.get("notes", payment.notes)
        payment.save(update_fields=["transaction_id", "payment_method", "notes", "updated_at"])
        return Response(PaymentSerializer(payment).data)

    @action(detail=True, methods=["post"], url_path="razorpay/create-order")
    def create_razorpay_order(self, request, pk=None):
        if not settings.RAZORPAY_ENABLED:
            return Response(
                {
                    "detail": "Razorpay credentials are not configured on this server. Use manual payment tracking or configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env."
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        payment = self.get_object()
        amount_paise = int(payment.amount * 100)
        resp = requests.post(
            "https://api.razorpay.com/v1/orders",
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
            json={
                "amount": amount_paise,
                "currency": payment.currency or "INR",
                "receipt": payment.registration_id,
            },
            timeout=15,
        )
        if resp.status_code not in (200, 201):
            return Response({"detail": "Razorpay order creation failed.", "gateway": resp.text}, status=400)
        order = resp.json()
        payment.gateway_order_id = order["id"]
        payment.payment_method = Payment.Method.RAZORPAY
        payment.save(update_fields=["gateway_order_id", "payment_method"])
        return Response({"order": order, "key_id": settings.RAZORPAY_KEY_ID})

    @action(detail=True, methods=["post"], url_path="razorpay/verify")
    def verify_razorpay_payment(self, request, pk=None):
        if not settings.RAZORPAY_ENABLED:
            return Response({"detail": "Razorpay is not configured."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        payment = self.get_object()
        order_id = request.data.get("razorpay_order_id", "")
        payment_id = request.data.get("razorpay_payment_id", "")
        signature = request.data.get("razorpay_signature", "")

        expected = hmac.new(
            settings.RAZORPAY_KEY_SECRET.encode(),
            f"{order_id}|{payment_id}".encode(),
            hashlib.sha256,
        ).hexdigest()

        if hmac.compare_digest(expected, signature):
            payment.gateway_order_id = order_id
            payment.gateway_payment_id = payment_id
            payment.transaction_id = payment_id
            payment.status = Payment.Status.PAID
            payment.payment_date = timezone.now()
            payment.save()
            return Response(PaymentSerializer(payment).data)

        payment.status = Payment.Status.FAILED
        payment.save(update_fields=["status"])
        return Response({"detail": "Invalid payment signature."}, status=status.HTTP_400_BAD_REQUEST)
