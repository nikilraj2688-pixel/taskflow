from django.conf import settings
from django.db import models
from accounts.models import Domain, User


class Project(models.Model):
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, related_name="created_projects"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.name


class Task(models.Model):
    class Difficulty(models.TextChoices):
        EASY = "Easy", "Easy"
        MEDIUM = "Medium", "Medium"
        HARD = "Hard", "Hard"

    class Priority(models.TextChoices):
        LOW = "Low", "Low"
        MEDIUM = "Medium", "Medium"
        HIGH = "High", "High"
        URGENT = "Urgent", "Urgent"

    title = models.CharField(max_length=200)
    description = models.TextField()
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="tasks")
    domain = models.ForeignKey(Domain, on_delete=models.CASCADE, related_name="tasks")
    priority = models.CharField(max_length=20, choices=Priority.choices, default=Priority.MEDIUM)
    difficulty = models.CharField(max_length=20, choices=Difficulty.choices)
    allowed_duration_hours = models.FloatField()
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, related_name="created_tasks"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def base_points(self):
        return settings.TASK_BASE_POINTS.get(self.difficulty, 0)

    def __str__(self):
        return f"{self.title} [{self.domain.name} - {self.difficulty}]"


class UserTask(models.Model):
    class Status(models.TextChoices):
        QUEUED = "Queued", "Queued"
        IN_PROGRESS = "In Progress", "In Progress"
        SUBMITTED = "Submitted", "Submitted"
        CHANGES_REQUESTED = "Changes Requested", "Changes Requested"
        COMPLETED = "Completed", "Completed"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="user_tasks")
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="assignments")
    status = models.CharField(max_length=25, choices=Status.choices, default=Status.QUEUED)

    # Initial attempt timing
    started_at = models.DateTimeField(null=True, blank=True)
    deadline = models.DateTimeField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    # Scoring
    original_points = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    final_points = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    was_on_time = models.BooleanField(null=True, blank=True)

    # Active revision state (mirrors latest Revision if Changes Requested / revised)
    revision_difficulty = models.CharField(
        max_length=20, choices=Task.Difficulty.choices, null=True, blank=True
    )
    revision_duration_hours = models.FloatField(null=True, blank=True)
    revision_started_at = models.DateTimeField(null=True, blank=True)
    revision_deadline = models.DateTimeField(null=True, blank=True)
    revision_submitted_at = models.DateTimeField(null=True, blank=True)
    is_revision_active = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("user", "task")
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user.name} - {self.task.title} ({self.status})"


class Revision(models.Model):
    user_task = models.ForeignKey(UserTask, on_delete=models.CASCADE, related_name="revisions")
    requested_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="requested_revisions")
    comment = models.TextField()
    difficulty = models.CharField(max_length=20, choices=Task.Difficulty.choices)
    duration_hours = models.FloatField()
    started_at = models.DateTimeField(null=True, blank=True)
    deadline = models.DateTimeField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    points_before = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    points_after = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    was_on_time = models.BooleanField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class TaskComment(models.Model):
    user_task = models.ForeignKey(UserTask, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(User, on_delete=models.CASCADE, related_name="task_comments")
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"Comment by {self.author.name} on {self.user_task_id}"
