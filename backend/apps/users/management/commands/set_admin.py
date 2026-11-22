from django.core.management.base import BaseCommand
from apps.users.models import User


class Command(BaseCommand):
    help = "Creates or updates the Website Super-Admin account with your personal email and password."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True, help="Admin email address")
        parser.add_argument("--password", required=True, help="Admin password")
        parser.add_argument("--name", default="Website Admin", help="Admin display name")
        parser.add_argument(
            "--remove-demo-admin",
            action="store_true",
            help="Demote/disable the default demo organizer superuser if desired",
        )

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        password = options["password"]
        name_parts = options["name"].strip().split(" ", 1)
        first_name = name_parts[0]
        last_name = name_parts[1] if len(name_parts) > 1 else ""

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            username = email.split("@")[0]
            base_u = username
            i = 1
            while User.objects.filter(username=username).exists():
                username = f"{base_u}{i}"
                i += 1
            user = User(username=username, email=email)

        user.first_name = first_name
        user.last_name = last_name
        user.role = User.Role.ADMIN
        user.is_staff = True
        user.is_superuser = True
        user.is_active = True
        user.set_password(password)
        user.save()

        if options["remove_demo_admin"]:
            User.objects.filter(username="organizer", email="organizer@cricbid.demo").update(
                is_superuser=False, role=User.Role.ORGANIZER
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Website Super-Admin ready!\n"
                f"Login Email: {user.email} (Username: {user.username})\n"
                f"Role: ADMIN (Full approval control over all tournaments)"
            )
        )
