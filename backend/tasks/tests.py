from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from accounts.models import Domain, User
from tasks.models import Project, Task, UserTask


class TaskQueueAndTimerTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.domain = Domain.objects.create(name="Backend")
        self.admin = User.objects.create_superuser(
            email="admin_t@test.com", name="Admin", password="Password123!"
        )
        self.user1 = User.objects.create_user(
            email="u1@test.com",
            name="User One",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.ACCEPTED,
            domain=self.domain,
        )
        self.user2 = User.objects.create_user(
            email="u2@test.com",
            name="User Two",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.ACCEPTED,
            domain=self.domain,
        )
        self.project = Project.objects.create(name="Core API", created_by=self.admin)

        self.client.force_authenticate(user=self.admin)
        self.client.post(
            "/api/admin/tasks/",
            {
                "title": "Task A",
                "description": "Secret description A",
                "project": self.project.id,
                "domain": self.domain.id,
                "priority": "High",
                "difficulty": "Easy",
                "allowed_duration_hours": 2.0,
            },
            format="json",
        )
        self.client.post(
            "/api/admin/tasks/",
            {
                "title": "Task B",
                "description": "Secret description B",
                "project": self.project.id,
                "domain": self.domain.id,
                "priority": "Urgent",
                "difficulty": "Hard",
                "allowed_duration_hours": 5.0,
            },
            format="json",
        )
        self.ut1_a = UserTask.objects.get(user=self.user1, task__title="Task A")
        self.ut1_b = UserTask.objects.get(user=self.user1, task__title="Task B")
        self.ut2_a = UserTask.objects.get(user=self.user2, task__title="Task A")

    def test_queued_task_hides_description_priority_and_points(self):
        self.client.force_authenticate(user=self.user1)
        res = self.client.get("/api/tasks/my/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["tasks"]), 2)
        for card in res.data["tasks"]:
            self.assertEqual(card["status"], "Queued")
            self.assertIn("title", card)
            self.assertIn("difficulty", card)
            self.assertIn("allowed_duration_hours", card)
            self.assertNotIn("description", card)
            self.assertNotIn("priority", card)
            self.assertNotIn("points", card)
            self.assertNotIn("base_points", card)

    def test_user_can_start_any_queued_task_in_any_order(self):
        self.client.force_authenticate(user=self.user1)
        # Start Task B first (out of order)
        res = self.client.post(f"/api/tasks/{self.ut1_b.id}/start/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["status"], "In Progress")
        self.assertIsNotNone(res.data["started_at"])
        self.assertIsNotNone(res.data["deadline"])
        self.assertEqual(res.data["description"], "Secret description B")
        self.assertEqual(res.data["priority"], "Urgent")

    def test_one_running_task_limit_per_user(self):
        self.client.force_authenticate(user=self.user1)
        res1 = self.client.post(f"/api/tasks/{self.ut1_a.id}/start/")
        self.assertEqual(res1.status_code, status.HTTP_200_OK)

        # Second concurrent start must fail
        res2 = self.client.post(f"/api/tasks/{self.ut1_b.id}/start/")
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

        # User 2 is unaffected
        self.client.force_authenticate(user=self.user2)
        res3 = self.client.post(f"/api/tasks/{self.ut2_a.id}/start/")
        self.assertEqual(res3.status_code, status.HTTP_200_OK)

    def test_invalid_move_submit_queued_task_rejected(self):
        self.client.force_authenticate(user=self.user1)
        res = self.client.post(f"/api/tasks/{self.ut1_a.id}/submit/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_comments_blocked_before_start_allowed_after(self):
        self.client.force_authenticate(user=self.user1)
        res_before = self.client.post(
            f"/api/tasks/{self.ut1_a.id}/comments/", {"content": "Too early"}, format="json"
        )
        self.assertEqual(res_before.status_code, status.HTTP_400_BAD_REQUEST)

        self.client.post(f"/api/tasks/{self.ut1_a.id}/start/")
        res_after = self.client.post(
            f"/api/tasks/{self.ut1_a.id}/comments/", {"content": "Working on it"}, format="json"
        )
        self.assertEqual(res_after.status_code, status.HTTP_201_CREATED)
