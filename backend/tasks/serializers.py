from django.utils import timezone
from rest_framework import serializers
from tasks.models import Project, Revision, Task, TaskComment, UserTask


class ProjectSerializer(serializers.ModelSerializer):
    task_count = serializers.IntegerField(source="tasks.count", read_only=True)

    class Meta:
        model = Project
        fields = ["id", "name", "description", "task_count", "created_at"]
        read_only_fields = ["id", "task_count", "created_at"]


class TaskAdminSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source="project.name", read_only=True)
    domain_name = serializers.CharField(source="domain.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.name", read_only=True, default="—")
    base_points = serializers.IntegerField(read_only=True)

    class Meta:
        model = Task
        fields = [
            "id",
            "title",
            "description",
            "project",
            "project_name",
            "domain",
            "domain_name",
            "priority",
            "difficulty",
            "allowed_duration_hours",
            "base_points",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = ["id", "project_name", "domain_name", "base_points", "created_by_name", "created_at"]


class TaskCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.name", read_only=True)
    author_role = serializers.CharField(source="author.role", read_only=True)

    class Meta:
        model = TaskComment
        fields = ["id", "author", "author_name", "author_role", "content", "created_at"]
        read_only_fields = ["id", "author", "author_name", "author_role", "created_at"]


class RevisionSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.CharField(source="requested_by.name", read_only=True, default=None)

    class Meta:
        model = Revision
        fields = [
            "id",
            "comment",
            "difficulty",
            "duration_hours",
            "requested_by_name",
            "started_at",
            "deadline",
            "submitted_at",
            "points_before",
            "points_after",
            "was_on_time",
            "created_at",
        ]


class QueuedUserTaskSerializer(serializers.ModelSerializer):
    """STRICT privacy serializer for Queued tasks.
    Description, priority, and points MUST NOT be included.
    """
    title = serializers.CharField(source="task.title", read_only=True)
    difficulty = serializers.CharField(source="task.difficulty", read_only=True)
    allowed_duration_hours = serializers.FloatField(source="task.allowed_duration_hours", read_only=True)

    class Meta:
        model = UserTask
        fields = ["id", "title", "difficulty", "allowed_duration_hours", "status"]


class StartedUserTaskSerializer(serializers.ModelSerializer):
    """Full serializer for started tasks (In Progress, Submitted, Changes Requested, Completed)."""
    title = serializers.CharField(source="task.title", read_only=True)
    description = serializers.CharField(source="task.description", read_only=True)
    project = serializers.IntegerField(source="task.project_id", read_only=True)
    project_name = serializers.CharField(source="task.project.name", read_only=True)
    domain_name = serializers.CharField(source="task.domain.name", read_only=True)
    priority = serializers.CharField(source="task.priority", read_only=True)
    difficulty = serializers.CharField(source="task.difficulty", read_only=True)
    allowed_duration_hours = serializers.FloatField(source="task.allowed_duration_hours", read_only=True)
    base_points = serializers.IntegerField(source="task.base_points", read_only=True)
    server_now = serializers.SerializerMethodField()
    active_deadline = serializers.SerializerMethodField()
    remaining_seconds = serializers.SerializerMethodField()
    points = serializers.SerializerMethodField()
    user_name = serializers.CharField(source="user.name", read_only=True)
    user_email = serializers.CharField(source="user.email", read_only=True)
    comments = TaskCommentSerializer(many=True, read_only=True)
    revisions = RevisionSerializer(many=True, read_only=True)

    class Meta:
        model = UserTask
        fields = [
            "id",
            "user",
            "user_name",
            "user_email",
            "title",
            "description",
            "project",
            "project_name",
            "domain_name",
            "priority",
            "difficulty",
            "allowed_duration_hours",
            "base_points",
            "status",
            "started_at",
            "deadline",
            "submitted_at",
            "completed_at",
            "original_points",
            "final_points",
            "points",
            "was_on_time",
            "is_revision_active",
            "revision_difficulty",
            "revision_duration_hours",
            "revision_started_at",
            "revision_deadline",
            "revision_submitted_at",
            "server_now",
            "active_deadline",
            "remaining_seconds",
            "comments",
            "revisions",
        ]

    def get_server_now(self, obj):
        return timezone.now().isoformat()

    def get_active_deadline(self, obj):
        dt = obj.revision_deadline if obj.is_revision_active and obj.revision_deadline else obj.deadline
        return dt.isoformat() if dt else None

    def get_remaining_seconds(self, obj):
        if obj.status != UserTask.Status.IN_PROGRESS:
            return None
        dt = obj.revision_deadline if obj.is_revision_active and obj.revision_deadline else obj.deadline
        if not dt:
            return None
        return round((dt - timezone.now()).total_seconds(), 2)

    def get_points(self, obj):
        if obj.final_points is not None:
            return float(obj.final_points)
        if obj.original_points is not None:
            return float(obj.original_points)
        return float(obj.task.base_points)
