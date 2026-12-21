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
            "service": "HammerSold API",
            "db_engine": settings.DB_ENGINE,
            "cloudinary_enabled": settings.USE_CLOUDINARY,
            "razorpay_configured": settings.RAZORPAY_ENABLED,
        }
    )


def spa_index(request):
    index_file = FRONTEND_DIST / "index.html"
    if not index_file.exists():
        return JsonResponse(
            {
                "service": "HammerSold Backend API",
                "status": "ok",
                "health": "/api/health/",
            }
        )
    return HttpResponse(index_file.read_text(encoding="utf-8"), content_type="text/html")


def spa_version(request):
    version_file = FRONTEND_DIST / "version.json"
    if version_file.exists():
        resp = HttpResponse(version_file.read_text(encoding="utf-8"), content_type="application/json")
        resp["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        return resp
    return JsonResponse({"version": "dev"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("version.json", spa_version, name="spa-version"),
    path("api/health/", health_check, name="health-check"),
    path("api/auth/", include("apps.users.urls")),
    path("api/", include("apps.tournaments.urls")),
    path("api/", include("apps.teams.urls")),
    path("api/", include("apps.players.urls")),
    path("api/", include("apps.payments.urls")),
    path("api/", include("apps.auction.urls")),
]

# Serve bundled demo assets cleanly on both local unified server and API host
urlpatterns += [
    re_path(
        r"^demo-assets/(?P<path>.*)$",
        serve,
        {"document_root": settings.BASE_DIR / "apps" / "auction" / "demo_assets"},
    ),
]

# Serve built React assets when running locally in unified mode
if (FRONTEND_DIST / "assets").exists():
    urlpatterns += [
        re_path(
            r"^assets/(?P<path>.*)$",
            serve,
            {"document_root": FRONTEND_DIST / "assets"},
        ),
    ]

# Serve local media files when not using Cloudinary
if not settings.USE_CLOUDINARY:
    urlpatterns += [
        re_path(
            r"^media/(?P<path>.*)$",
            serve,
            {"document_root": settings.MEDIA_ROOT},
        ),
    ]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)

# Catch-all for React Router SPA pages in unified mode (or clean JSON status on API-only host)
urlpatterns += [
    re_path(r"^(?!api/|admin/|media/|static/|assets/|demo-assets/|ws/).*$", spa_index, name="spa-index"),
]
