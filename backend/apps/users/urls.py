from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    RegisterView,
    LoginView,
    AdminLoginView,
    LogoutView,
    MeView,
    UpdateAdminCredentialsView,
    UpdateOrganizerCredentialsView,
    UserViewSet,
    OrganizationViewSet,
)

router = DefaultRouter()
router.register(r"users", UserViewSet, basename="user")
router.register(r"organizations", OrganizationViewSet, basename="organization")

urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("admin-login/", AdminLoginView.as_view(), name="auth-admin-login"),
    path("admin-credentials/", UpdateAdminCredentialsView.as_view(), name="auth-admin-credentials"),
    path("organizer-credentials/", UpdateOrganizerCredentialsView.as_view(), name="auth-organizer-credentials"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("", include(router.urls)),
]
