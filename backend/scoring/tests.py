from datetime import timedelta
from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from accounts.models import Domain, User
from scoring.models import PointsLog
from scoring.services import calculate_initial_points, calculate_revision_points
from tasks.models import Project, Task, UserTask


class PointsAndReviewTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.frontend = Domain.objects.create(name="Frontend")
        self.backend = Domain.objects.create(name="Backend")
        self.admin = User.objects.create_superuser(
            email="admin_s@test.com", name="Admin", password="Password123!"
        )
        self.user1 = User.objects.create_user(
            email="s1@test.com",
            name="Alice",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.ACCEPTED,
            domain=self.frontend,
        )
        self.user2 = User.objects.create_user(
            email="s2@test.com",
            name="Bob",
            password="Password123!",
            role=User.Role.USER,
            status=User.Status.ACCEPTED,
            domain=self.backend,
        )
        self.project = Project.objects.create(name="Scoring Proj", created_by=self.admin)
        self.task = Task.objects.create(
            title="Build Widget",
            description="Confidential task description",
            project=self.project,
            domain=self.frontend,
            priority=Task.Priority.HIGH,
            difficulty=Task.Difficulty.MEDIUM,
            allowed_duration_hours=4.0,
            created_by=self.admin,
        )
        self.ut1 = UserTask.objects.create(user=self.user1, task=self.task)

    def test_on_time_points_formula(self):
        now = timezone.now()
        # Medium: base 100, allowed 4h, finished in 2h (remaining = 2h = 0.5)
        # Expected: 100 + 0.2 * 100 * 0.5 = 110.00
        pts, on_time = calculate_initial_points("Medium", 4.0, now, now + timedelta(hours=2))
        self.assertTrue(on_time)
        self.assertEqual(pts, Decimal("110.00"))

    def test_late_points_formula_and_minimum_clamp(self):
        now = timezone.now()
        # Easy: base 50, k=1.0, allowed 4h, finished in 6h (overtime = 2h, ratio = 0.5)
        # Expected: 50 * max(0.1, 1 - 1.0 * 0.5) = 25.00
        pts, on_time = calculate_initial_points("Easy", 4.0, now, now + timedelta(hours=6))
        self.assertFalse(on_time)
        self.assertEqual(pts, Decimal("25.00"))

        # Very late Easy -> clamped at 0.1 * 50 = 5.00
        pts_clamped, on_time2 = calculate_initial_points("Easy", 4.0, now, now + timedelta(hours=20))
        self.assertFalse(on_time2)
        self.assertEqual(pts_clamped, Decimal("5.00"))

    def test_revision_points_on_time_and_late(self):
        now = timezone.now()
        # Revision on time keeps original points
        pts_ok, rev_on_time = calculate_revision_points(Decimal("110.00"), "Hard", 2.0, now, now + timedelta(hours=1))
        self.assertTrue(rev_on_time)
        self.assertEqual(pts_ok, Decimal("110.00"))

        # Revision late: Hard k=0.5, allowed 2h, finished in 3h (overtime=1h, ratio=0.5)
        # Expected: 110 * (1 - min(0.9, 0.5 * 0.5)) = 110 * 0.75 = 82.50
        pts_late, rev_on_time2 = calculate_revision_points(Decimal("110.00"), "Hard", 2.0, now, now + timedelta(hours=3))
        self.assertFalse(rev_on_time2)
        self.assertEqual(pts_late, Decimal("82.50"))

    def test_team_activity_privacy(self):
        self.ut1.status = UserTask.Status.IN_PROGRESS
        self.ut1.started_at = timezone.now()
        self.ut1.save()

        self.client.force_authenticate(user=self.user2)
        res = self.client.get("/api/team-activity/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        alice_entry = next(r for r in res.data if r["name"] == "Alice")
        cur = alice_entry["current_task"]
        self.assertEqual(set(cur.keys()), {"title", "difficulty", "allowed_duration_hours"})
        self.assertNotIn("description", cur)
        self.assertNotIn("points", cur)
        self.assertNotIn("comments", cur)

    def test_manual_points_adjustment_requires_reason_and_logs(self):
        self.client.force_authenticate(user=self.admin)
        # Missing reason rejected
        res_bad = self.client.post(
            f"/api/admin/users/{self.user1.id}/adjust-points/",
            {"delta": 15, "reason": ""},
            format="json",
        )
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)

        res_ok = self.client.post(
            f"/api/admin/users/{self.user1.id}/adjust-points/",
            {"delta": 15.5, "reason": "Helpful code review"},
            format="json",
        )
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.user1.refresh_from_db()
        self.assertEqual(self.user1.total_points, Decimal("15.50"))
        self.assertTrue(PointsLog.objects.filter(user=self.user1, source=PointsLog.Source.MANUAL_ADJUSTMENT).exists())

    def test_scoreboard_ranking_and_tie_break(self):
        # Give both users same points, Alice has 100% on-time, Bob has 0%
        self.user1.total_points = Decimal("100.00")
        self.user1.save()
        self.user2.total_points = Decimal("100.00")
        self.user2.save()

        UserTask.objects.filter(user=self.user1, task=self.task).update(
            status=UserTask.Status.COMPLETED, was_on_time=True, completed_at=timezone.now()
        )

        self.client.force_authenticate(user=self.admin)
        res = self.client.get("/api/scoreboard/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data[0]["name"], "Alice")
        self.assertEqual(res.data[0]["rank"], 1)
        self.assertEqual(res.data[1]["name"], "Bob")
        self.assertEqual(res.data[1]["rank"], 2)
