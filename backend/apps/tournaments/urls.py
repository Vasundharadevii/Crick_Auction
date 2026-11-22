from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    DashboardOverviewView,
    TournamentViewSet,
    PlayerCategoryViewSet,
    OperatorPermissionViewSet,
    PublicTournamentTokenView,
)

router = DefaultRouter()
router.register(r"tournaments", TournamentViewSet, basename="tournament")
router.register(r"categories", PlayerCategoryViewSet, basename="category")
router.register(r"operator-permissions", OperatorPermissionViewSet, basename="operator-permission")

urlpatterns = [
    path("dashboard/overview/", DashboardOverviewView.as_view(), name="dashboard-overview"),
    path(
        "public/registration/<str:reg_type>/<uuid:token>/",
        PublicTournamentTokenView.as_view(),
        name="public-registration-info",
    ),
    path("", include(router.urls)),
]
