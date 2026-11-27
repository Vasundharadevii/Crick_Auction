from rest_framework import permissions


def _is_approved_organizer_user(user) -> bool:
    if user.is_superuser or user.role == "ADMIN":
        return True
    if user.role == "ORGANIZER":
        return getattr(user, "approval_status", "APPROVED") == "APPROVED"
    return True


class IsPlatformAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return bool(request.user.is_superuser or request.user.role == "ADMIN")


class IsOrganizerOrAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_superuser or request.user.role == "ADMIN":
            return True
        return request.user.role == "ORGANIZER" and _is_approved_organizer_user(request.user)


class IsOperatorOrAbove(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_superuser or request.user.role == "ADMIN":
            return True
        return request.user.role in ("ORGANIZER", "OPERATOR") and _is_approved_organizer_user(request.user)
