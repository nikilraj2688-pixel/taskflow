from django.core.management.base import BaseCommand
from django.db import transaction
from accounts.models import Domain, User
from tasks.models import Project, Task, UserTask
import os

class Command(BaseCommand):
    help = "Seed initial admin, domains, users, project, and tasks."

    @transaction.atomic
    def handle(self, *args, **options):
        # 1. Admin (no public admin signup)
        admin, created = User.objects.get_or_create(
            email="admin@taskboard.local",
            defaults={
                "name": "System Admin",
                "role": User.Role.ADMIN,
                "status": User.Status.ACCEPTED,
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if created:
            admin.set_password(os.getenv("SEED_ADMIN_PASSWORD", "Admin@12345"))
            admin.save()
            self.stdout.write(self.style.SUCCESS("Created admin: admin@taskboard.local / Admin@12345"))
        else:
            self.stdout.write("Admin already exists.")

        # 2. Domains (2 domains)
        frontend, _ = Domain.objects.get_or_create(
            name="Frontend",
            defaults={"description": "UI engineering, React, CSS, accessibility, and browser APIs."},
        )
        backend, _ = Domain.objects.get_or_create(
            name="Backend",
            defaults={"description": "APIs, databases, authentication, services, and ML integration."},
        )

        # 3. Users (4 accepted users: 2 per domain)
        users_spec = [
            ("alice@taskboard.local", "Alice Johnson", frontend, "React, TypeScript, CSS"),
            ("bob@taskboard.local", "Bob Smith", frontend, "Vite, Redux, Testing"),
            ("charlie@taskboard.local", "Charlie Brown", backend, "Django, PostgreSQL, REST"),
            ("diana@taskboard.local", "Diana Prince", backend, "Python, scikit-learn, Docker"),
        ]
        for email, name, domain, skills in users_spec:
            u, u_created = User.objects.get_or_create(
                email=email,
                defaults={
                    "name": name,
                    "role": User.Role.USER,
                    "status": User.Status.ACCEPTED,
                    "domain": domain,
                    "preferred_domain": domain,
                    "skills": skills,
                    "note": "Seeded internship participant.",
                },
            )
            if u_created:
                u.set_password(os.getenv("SEED_USER_PASSWORD", "User@12345"))
                u.save()
                self.stdout.write(self.style.SUCCESS(f"Created user: {email} / User@12345"))

        # 4. Project & Tasks (all difficulties: Easy, Medium, Hard)
        project, _ = Project.objects.get_or_create(
            name="Internship Portal v1",
            defaults={
                "description": "Core Kanban board and analytics features for the internship portal.",
                "created_by": admin,
            },
        )

        tasks_spec = [
            (
                "Build Responsive Navbar",
                "Create a responsive navigation bar with mobile drawer support and active route links.",
                frontend,
                Task.Priority.LOW,
                Task.Difficulty.EASY,
                3.0,
            ),
            (
                "Implement Kanban Card Component",
                "Design and implement draggable Kanban cards with status badges and countdown timer display.",
                frontend,
                Task.Priority.MEDIUM,
                Task.Difficulty.MEDIUM,
                6.0,
            ),
            (
                "Optimize Drag-and-Drop Accessibility",
                "Add full keyboard navigation, ARIA labels, and focus management to the @dnd-kit board.",
                frontend,
                Task.Priority.HIGH,
                Task.Difficulty.HARD,
                10.0,
            ),
            (
                "Create Health Check Endpoint",
                "Add a lightweight API endpoint returning service status and server timestamp.",
                backend,
                Task.Priority.LOW,
                Task.Difficulty.EASY,
                2.0,
            ),
            (
                "Implement Domain Access Filtering",
                "Ensure every task query strictly scopes results to the authenticated user's assigned domain.",
                backend,
                Task.Priority.MEDIUM,
                Task.Difficulty.MEDIUM,
                5.0,
            ),
            (
                "Build ML Retraining Pipeline",
                "Implement feature extraction from completed tasks and retrain the scikit-learn regression model.",
                backend,
                Task.Priority.URGENT,
                Task.Difficulty.HARD,
                12.0,
            ),
        ]

        for title, description, domain, priority, difficulty, hours in tasks_spec:
            task, _ = Task.objects.get_or_create(
                title=title,
                project=project,
                domain=domain,
                defaults={
                    "description": description,
                    "priority": priority,
                    "difficulty": difficulty,
                    "allowed_duration_hours": hours,
                    "created_by": admin,
                },
            )
            # Provision UserTask copy for every accepted user in this domain
            for user in User.objects.filter(role=User.Role.USER, status=User.Status.ACCEPTED, domain=domain):
                UserTask.objects.get_or_create(user=user, task=task)

        self.stdout.write(self.style.SUCCESS("Seed data completed successfully."))
