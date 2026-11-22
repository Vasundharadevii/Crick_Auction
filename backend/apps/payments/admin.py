from django.contrib import admin
from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("registration_id", "player", "tournament", "amount", "payment_method", "status", "payment_date")
    list_filter = ("status", "payment_method", "tournament")
