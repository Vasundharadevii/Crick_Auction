from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, Organization


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ("username", "email", "role", "is_active", "is_staff")
    fieldsets = UserAdmin.fieldsets + (("HammerSold Profile", {"fields": ("role", "phone", "avatar")}),)


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "city", "owner", "created_at")
    prepopulated_fields = {"slug": ("name",)}
