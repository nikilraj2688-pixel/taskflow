from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from accounts.models import Domain, User
from tasks.models import Project, Task


class MLPredictionTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.domain = Domain.objects.create(name="AI/ML")
        self.admin = User.objects.create_superuser(
            email="admin_ml@test.com", name="Admin", password="Password123!"
        )
        self.user = User.objects.create_user(
            email="user_ml@test.com",
            name="ML Intern",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.ACCEPTED,
            domain=self.domain,
        )
        self.project = Project.objects.create(name="ML Proj", created_by=self.admin)
        self.task = Task.objects.create(
            title="Train Classifier",
            description="Train and evaluate a classifier on the provided dataset.",
            project=self.project,
            domain=self.domain,
            priority=Task.Priority.HIGH,
            difficulty=Task.Difficulty.HARD,
            allowed_duration_hours=6.0,
            created_by=self.admin,
        )

    def test_regular_user_cannot_access_ml_prediction(self):
        self.client.force_authenticate(user=self.user)
        res = self.client.get(f"/api/admin/ml/predict/?user_id={self.user.id}&task_id={self.task.id}")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_gets_ml_prediction(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get(f"/api/admin/ml/predict/?user_id={self.user.id}&task_id={self.task.id}")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("predicted_hours", res.data)
        self.assertIn("exceeds_allowed_duration", res.data)
        self.assertEqual(res.data["model_source"], "synthetic_initial")
