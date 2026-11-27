from django.contrib.auth import authenticate
from django.utils.text import slugify
from rest_framework import serializers
from .models import User, Organization


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "organization_name",
            "role",
            "approval_status",
            "phone",
            "avatar",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "role", "approval_status", "created_at"]

    def get_full_name(self, obj):
        return obj.get_full_name().strip() or obj.organization_name or obj.username


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    username = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField(required=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
            "organization_name",
            "role",
            "approval_status",
            "phone",
        ]

    def validate_email(self, value):
        clean = value.strip().lower()
        if User.objects.filter(email__iexact=clean).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return clean

    def validate(self, attrs):
        raw_username = (attrs.get("username") or "").strip()
        if not raw_username:
            email = attrs.get("email", "")
            base = slugify(email.split("@")[0] or attrs.get("organization_name") or "organizer").replace("-", "_")
            candidate = base[:120] or "organizer"
            idx = 1
            while User.objects.filter(username__iexact=candidate).exists():
                candidate = f"{base[:110]}_{idx}"
                idx += 1
            attrs["username"] = candidate
        elif User.objects.filter(username__iexact=raw_username).exists():
            raise serializers.ValidationError({"username": "This username is already taken."})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        username = attrs.get("username", "").strip()
        password = attrs.get("password", "")
        user = authenticate(username=username, password=password)
        if not user and "@" in username:
            # Allow login by email too
            candidate = User.objects.filter(email__iexact=username).first()
            if candidate:
                user = authenticate(username=candidate.username, password=password)
        if not user:
            raise serializers.ValidationError("Invalid email/username or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account is disabled.")
        if (
            not user.is_superuser
            and user.role == User.Role.ORGANIZER
            and user.approval_status == User.ApprovalStatus.PENDING
        ):
            raise serializers.ValidationError(
                "Your organization is awaiting platform administrator approval."
            )
        if (
            not user.is_superuser
            and user.approval_status == User.ApprovalStatus.REJECTED
        ):
            raise serializers.ValidationError(
                "Your organization registration was rejected by the platform administrator."
            )
        attrs["user"] = user
        return attrs


class OrganizationSerializer(serializers.ModelSerializer):
    owner_name = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "slug",
            "logo",
            "description",
            "contact_email",
            "contact_phone",
            "city",
            "website",
            "owner",
            "owner_name",
            "created_at",
        ]
        read_only_fields = ["id", "slug", "created_at"]

    def get_owner_name(self, obj):
        if obj.owner:
            return obj.owner.get_full_name().strip() or obj.owner.username
        return ""

    def create(self, validated_data):
        base_slug = slugify(validated_data["name"]) or "org"
        slug = base_slug
        counter = 1
        while Organization.objects.filter(slug=slug).exists():
            slug = f"{base_slug}-{counter}"
            counter += 1
        validated_data["slug"] = slug
        return super().create(validated_data)
