import getpass

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.db.models import Q
from rest_framework.authtoken.models import Token

from apps.users.models import User


class Command(BaseCommand):
    help = (
        "Updates the existing Website Admin account email and password securely "
        "(or creates one if none exists) without creating duplicate admin accounts."
    )

    def add_arguments(self, parser):
        parser.add_argument("--email", required=False, help="New Admin email address")
        parser.add_argument("--password", required=False, help="New Admin password (min 6 chars)")
        parser.add_argument(
            "--name",
            required=False,
            default=None,
            help="Optional Admin display name (preserves existing name if omitted)",
        )
        parser.add_argument(
            "--remove-demo-admin",
            action="store_true",
            help="Demote any separate demo organizer superuser back to a regular ORGANIZER",
        )

    def _prompt_email(self) -> str:
        while True:
            raw = input("Enter new Admin Email: ").strip().lower()
            if not raw:
                self.stderr.write("Email cannot be empty.")
                continue
            try:
                validate_email(raw)
                return raw
            except ValidationError:
                self.stderr.write("Please enter a valid email address.")

    def _prompt_password(self) -> str:
        while True:
            pwd = getpass.getpass("Enter new Admin Password (hidden, min 6 characters): ")
            if len(pwd) < 6:
                self.stderr.write("Password must be at least 6 characters long.")
                continue
            confirm = getpass.getpass("Confirm new Admin Password (hidden): ")
            if pwd != confirm:
                self.stderr.write("Passwords did not match. Please try again.")
                continue
            return pwd

    def handle(self, *args, **options):
        email = (options.get("email") or "").strip().lower()
        if email:
            try:
                validate_email(email)
            except ValidationError as exc:
                raise CommandError("Please provide a valid Admin email address.") from exc
        else:
            email = self._prompt_email()

        password = options.get("password")
        if password is not None:
            if len(password) < 6:
                raise CommandError("Admin password must be at least 6 characters long.")
        else:
            password = self._prompt_password()

        # Prevent overwriting a regular non-admin user's email
        non_admin_conflict = (
            User.objects.filter(email__iexact=email)
            .exclude(Q(role=User.Role.ADMIN) | Q(is_superuser=True))
            .first()
        )
        if non_admin_conflict:
            raise CommandError(
                f"The email '{email}' is already registered to a non-admin account "
                f"({non_admin_conflict.username} / {non_admin_conflict.role}). "
                "Please choose a different email for the Admin account."
            )

        # Find existing Admin account to update in-place (never create duplicate Admin accounts)
        existing_admins = list(
            User.objects.filter(Q(role=User.Role.ADMIN) | Q(is_superuser=True)).order_by("id")
        )
        user = None
        if existing_admins:
            user = next((u for u in existing_admins if (u.email or "").lower() == email), None)
            if not user:
                user = next(
                    (u for u in existing_admins if (u.email or "").lower() != "organizer@cricbid.demo"),
                    existing_admins[0],
                )
            action_verb = "updated"
        else:
            username = email.split("@")[0] or "admin"
            base_u = username
            i = 1
            while User.objects.filter(username__iexact=username).exists():
                username = f"{base_u}{i}"
                i += 1
            user = User(username=username, email=email)
            action_verb = "created"

        user.email = email
        if options.get("name"):
            name_parts = options["name"].strip().split(" ", 1)
            user.first_name = name_parts[0]
            user.last_name = name_parts[1] if len(name_parts) > 1 else ""
        elif action_verb == "created" and not user.first_name:
            user.first_name = "Website"
            user.last_name = "Admin"

        user.role = User.Role.ADMIN
        user.approval_status = User.ApprovalStatus.APPROVED
        user.is_staff = True
        user.is_superuser = True
        user.is_active = True
        user.set_password(password)
        user.save()

        # Invalidate old API tokens so the new credentials take effect immediately
        Token.objects.filter(user=user).delete()

        # If a separate demo admin account exists alongside this admin, demote it
        if options.get("remove_demo_admin"):
            User.objects.filter(
                username="organizer",
                email="organizer@cricbid.demo",
            ).exclude(pk=user.pk).update(
                is_superuser=False,
                is_staff=False,
                role=User.Role.ORGANIZER,
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"\nWebsite Admin account {action_verb} successfully!\n"
                f"Admin Email: {user.email} (Username: {user.username})\n"
                f"Role: ADMIN (Superuser & full approval permissions preserved)\n"
                f"Password: Updated securely (hashed in database)."
            )
        )
