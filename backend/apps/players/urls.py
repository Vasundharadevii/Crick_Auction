from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    PlayerViewSet,
    PublicPlayerRegistrationView,
    PublicRegistrationStatusView,
)

router = DefaultRouter()
router.register(r"players", PlayerViewSet, basename="player")

urlpatterns = [
    path(
        "public/register/player/<uuid:token>/",
        PublicPlayerRegistrationView.as_view(),
        name="public-player-register",
    ),
    path(
        "public/registration-status/",
        PublicRegistrationStatusView.as_view(),
        name="public-registration-status",
    ),
    path("", include(router.urls)),
]
