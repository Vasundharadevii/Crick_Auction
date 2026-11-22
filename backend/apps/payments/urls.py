from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import PaymentViewSet, PaymentConfigView

router = DefaultRouter()
router.register(r"payments", PaymentViewSet, basename="payment")

urlpatterns = [
    path("payments/config/", PaymentConfigView.as_view(), name="payment-config"),
    path("", include(router.urls)),
]
