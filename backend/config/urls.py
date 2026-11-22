from pathlib import Path
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import HttpResponse, JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve

FRONTEND_DIST = settings.PROJECT_ROOT / "frontend" / "dist"


def health_check(request):
    return JsonResponse(
        {
            "status": "ok",
            "service": "CricBid API",
            "db_engine": settings.DB_ENGINE,
            "razorpay_configured": settings.RAZORPAY_ENABLED,
        }
    )


def spa_index(request):
    index_file = FRONTEND_DIST / "index.html"
    if not index_file.exists():
        return HttpResponse(
            "<h1>CricBid frontend build not found</h1>"
            "<p>Run <code>npm run build --prefix frontend</code> first.</p>",
            status=503,
        )
    return HttpResponse(index_file.read_text(encoding="utf-8"), content_type="text/html")


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health-check"),
    path("api/auth/", include("apps.users.urls")),
    path("api/", include("apps.tournaments.urls")),
    path("api/", include("apps.teams.urls")),
    path("api/", include("apps.players.urls")),
    path("api/", include("apps.payments.urls")),
    path("api/", include("apps.auction.urls")),
    # Serve built React assets and uploaded media from the single unified server
    re_path(
        r"^assets/(?P<path>.*)$",
        serve,
        {"document_root": FRONTEND_DIST / "assets"},
    ),
    re_path(
        r"^media/(?P<path>.*)$",
        serve,
        {"document_root": settings.MEDIA_ROOT},
    ),
]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)

# Catch-all for React Router SPA pages (Home, Dashboard, Live LED Display, Operator Console, etc.)
urlpatterns += [
    re_path(r"^(?!api/|admin/|media/|static/|assets/|ws/).*$", spa_index, name="spa-index"),
]
