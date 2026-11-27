class NoCacheAPIMiddleware:
    """
    Prevents browsers and intermediate CDNs from serving stale API responses
    or stale HTML SPA entry points after a new production deployment.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        path = request.path or ""
        content_type = response.get("Content-Type", "")
        if path.startswith("/api/") or path.endswith("version.json") or "text/html" in content_type:
            response["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
            response["Pragma"] = "no-cache"
            response["Expires"] = "0"
        return response
