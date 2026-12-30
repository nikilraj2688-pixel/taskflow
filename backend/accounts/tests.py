from django.core.management import call_command
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from accounts.models import Domain, User


class AuthAndModelsTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.domain = Domain.objects.create(name="Frontend")
        self.admin = User.objects.create_superuser(
            email="admin@test.com", name="Admin", password="Password123!"
        )
        self.accepted_user = User.objects.create_user(
            email="user@test.com",
            name="Accepted User",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.ACCEPTED,
            domain=self.domain,
        )
        self.pending_user = User.objects.create_user(
            email="pending@test.com",
            name="Pending User",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.PENDING,
        )
        self.rejected_user = User.objects.create_user(
            email="rejected@test.com",
            name="Rejected User",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.REJECTED,
        )

    def test_accepted_user_login_success(self):
        res = self.client.post(
            "/api/auth/login/",
            {"email": "user@test.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("access", res.data)
        self.assertEqual(res.data["user"]["role"], User.Role.USER)

    def test_admin_login_success(self):
        res = self.client.post(
            "/api/auth/admin/login/",
            {"email": "admin@test.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("access", res.data)
        self.assertEqual(res.data["user"]["role"], User.Role.ADMIN)

    def test_user_cannot_login_at_admin_endpoint(self):
        res = self.client.post(
            "/api/auth/admin/login/",
            {"email": "user@test.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_cannot_login_at_user_endpoint(self):
        res = self.client.post(
            "/api/auth/login/",
            {"email": "admin@test.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_pending_user_denied_with_clear_message(self):
        res = self.client.post(
            "/api/auth/login/",
            {"email": "pending@test.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("pending", str(res.data).lower())

    def test_rejected_user_denied_with_clear_message(self):
        res = self.client.post(
            "/api/auth/login/",
            {"email": "rejected@test.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("rejected", str(res.data).lower())

    def test_me_requires_auth(self):
        res = self.client.get("/api/auth/me/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_returns_user(self):
        self.client.force_authenticate(user=self.accepted_user)
        res = self.client.get("/api/auth/me/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["email"], "user@test.com")

    def test_seed_command_creates_expected_records(self):
        call_command("seed_data")
        self.assertTrue(User.objects.filter(email="admin@taskboard.local", role=User.Role.ADMIN).exists())
        self.assertGreaterEqual(Domain.objects.count(), 2)
        self.assertGreaterEqual(User.objects.filter(role=User.Role.USER, status=User.Status.ACCEPTED).count(), 4)


class AccessRequestAndDomainTestCase(TestCase):
    def setUp(self):
        from tasks.models import Project, Task
        self.client = APIClient()
        self.frontend = Domain.objects.create(name="Frontend")
        self.backend = Domain.objects.create(name="Backend")
        self.admin = User.objects.create_superuser(
            email="admin2@test.com", name="Admin", password="Password123!"
        )
        self.user = User.objects.create_user(
            email="accepted2@test.com",
            name="Accepted",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.ACCEPTED,
            domain=self.frontend,
        )
        self.project = Project.objects.create(name="Proj", created_by=self.admin)
        self.backend_task = Task.objects.create(
            title="Existing Backend Task",
            description="Do API work",
            project=self.project,
            domain=self.backend,
            priority=Task.Priority.MEDIUM,
            difficulty=Task.Difficulty.MEDIUM,
            allowed_duration_hours=4.0,
            created_by=self.admin,
        )

    def test_public_access_request_submission(self):
        res = self.client.post(
            "/api/access-requests/",
            {
                "name": "New Intern",
                "email": "intern@test.com",
                "password": "Password123!",
                "preferred_domain": self.backend.id,
                "skills": "Python, Django",
                "note": "Excited to join!",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(email="intern@test.com")
        self.assertEqual(user.status, User.Status.PENDING)
        self.assertEqual(user.role, User.Role.USER)

    def test_admin_accept_assigns_domain_and_provisions_existing_tasks(self):
        from tasks.models import UserTask
        pending = User.objects.create_user(
            email="late@test.com",
            name="Late Joiner",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.PENDING,
        )
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            f"/api/admin/access-requests/{pending.id}/accept/",
            {"domain_id": self.backend.id},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        pending.refresh_from_db()
        self.assertEqual(pending.status, User.Status.ACCEPTED)
        self.assertEqual(pending.domain, self.backend)
        self.assertTrue(UserTask.objects.filter(user=pending, task=self.backend_task).exists())

    def test_admin_reject_request(self):
        pending = User.objects.create_user(
            email="rejectme@test.com",
            name="Reject Me",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.PENDING,
        )
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(f"/api/admin/access-requests/{pending.id}/reject/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        pending.refresh_from_db()
        self.assertEqual(pending.status, User.Status.REJECTED)

    def test_regular_user_cannot_access_admin_endpoints(self):
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.get("/api/admin/access-requests/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post("/api/admin/domains/", {"name": "AI/ML"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_admin_can_create_and_edit_domain(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post("/api/admin/domains/", {"name": "AI/ML", "description": "ML tasks"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        domain_id = res.data["id"]
        res2 = self.client.patch(
            f"/api/admin/domains/{domain_id}/",
            {"description": "Updated ML description"},
            format="json",
        )
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data["description"], "Updated ML description")
