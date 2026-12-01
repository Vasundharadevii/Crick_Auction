from django.db.models import Q
from rest_framework import permissions


def is_platform_admin(user) -> bool:
    return bool(user and user.is_authenticated and (user.is_superuser or getattr(user, "role", None) == "ADMIN"))


def _is_approved_organizer_user(user) -> bool:
    if is_platform_admin(user):
        return True
    if getattr(user, "role", None) == "ORGANIZER":
        return getattr(user, "approval_status", "APPROVED") == "APPROVED"
    return True


def organizer_owned_tournaments_q(user, prefix: str = "") -> Q:
    """Matches tournaments owned by, in an organization owned by, or assigned to this user."""
    p = f"{prefix}__" if prefix else ""
    return (
        Q(**{f"{p}created_by": user})
        | Q(**{f"{p}organization__owner": user})
        | Q(**{f"{p}operator_permissions__user": user})
    )


def organizer_visible_tournaments_q(user, prefix: str = "") -> Q:
    """
    Matches tournaments visible to an authenticated organizer/operator:
    - Their own/assigned real tournaments
    - Their OWN personal isolated demo tournament (created_by=user, is_demo=True)
    - The public base demo template (slug='cricbid-premier-league-2026-demo') for read/redirect only
    NEVER exposes another operator's personal demo clone or another organizer's real tournament!
    """
    p = f"{prefix}__" if prefix else ""
    return (
        organizer_owned_tournaments_q(user, prefix=prefix)
        | Q(**{f"{p}is_demo": True, f"{p}slug": "cricbid-premier-league-2026-demo"})
    )


def user_can_access_tournament(user, tournament, allow_public_approved: bool = False) -> bool:
    """Strict tournament-level access control across Organizers, Admins, and isolated per-operator demos."""
    if tournament is None:
        return False
    if is_platform_admin(user):
        return True
    if user and user.is_authenticated:
        if getattr(tournament, "is_demo", False):
            # Operators may access ONLY their own demo clone or the base public demo template
            if getattr(tournament, "created_by_id", None) == user.id:
                return True
            if getattr(tournament, "slug", "") == "cricbid-premier-league-2026-demo":
                return True
            return False
        if getattr(tournament, "created_by_id", None) == user.id:
            return True
        org = getattr(tournament, "organization", None)
        if org is not None and getattr(org, "owner_id", None) == user.id:
            return True
        if tournament.operator_permissions.filter(user=user).exists():
            return True
        return False
    if allow_public_approved:
        return getattr(tournament, "approval_status", "") == "APPROVED"
    return False


class IsPlatformAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return is_platform_admin(request.user)


class IsOrganizerOrAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if is_platform_admin(request.user):
            return True
        return request.user.role == "ORGANIZER" and _is_approved_organizer_user(request.user)


class IsOperatorOrAbove(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if is_platform_admin(request.user):
            return True
        return request.user.role in ("ORGANIZER", "OPERATOR") and _is_approved_organizer_user(request.user)
