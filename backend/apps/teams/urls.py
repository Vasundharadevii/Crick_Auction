from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import TeamViewSet, PublicTeamRegistrationView

router = DefaultRouter()
router.register(r"teams", TeamViewSet, basename="team")

urlpatterns = [
    path(
        "public/register/team/<uuid:token>/",
        PublicTeamRegistrationView.as_view(),
        name="public-team-register",
    ),
    path("", include(router.urls)),
]
