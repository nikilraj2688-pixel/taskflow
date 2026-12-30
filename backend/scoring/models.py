from django.db import models
from accounts.models import User
from tasks.models import UserTask


class PointsLog(models.Model):
    class Source(models.TextChoices):
        TASK_APPROVAL = "TASK_APPROVAL", "Task Approval"
        MANUAL_ADJUSTMENT = "MANUAL_ADJUSTMENT", "Manual Adjustment"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="points_logs")
    user_task = models.ForeignKey(
        UserTask, on_delete=models.SET_NULL, null=True, blank=True, related_name="points_logs"
    )
    delta = models.DecimalField(max_digits=10, decimal_places=2)
    previous_total = models.DecimalField(max_digits=10, decimal_places=2)
    new_total = models.DecimalField(max_digits=10, decimal_places=2)
    source = models.CharField(max_length=30, choices=Source.choices)
    reason = models.TextField()
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="issued_points_logs"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user.name}: {self.delta:+} ({self.source})"
