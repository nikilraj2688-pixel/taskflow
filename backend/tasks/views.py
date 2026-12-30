from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from accounts.models import User
from accounts.permissions import IsAcceptedMember, IsAcceptedUser, IsAdminRole
from tasks.models import Project, Task, TaskComment, UserTask
from tasks.serializers import (
    ProjectSerializer,
    QueuedUserTaskSerializer,
    StartedUserTaskSerializer,
    TaskAdminSerializer,
    TaskCommentSerializer,
)


class AdminProjectViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsAdminRole]
    queryset = Project.objects.all()
    serializer_class = ProjectSerializer

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class AdminTaskViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsAdminRole]
    queryset = Task.objects.select_related("project", "domain", "created_by").all()
    serializer_class = TaskAdminSerializer

    @transaction.atomic
    def perform_create(self, serializer):
        task = serializer.save(created_by=self.request.user)
        # Provision a copy for every accepted user in this domain
        users = User.objects.filter(
            role=User.Role.USER, status=User.Status.ACCEPTED, domain=task.domain
        )
        UserTask.objects.bulk_create(
            [UserTask(user=u, task=task) for u in users],
            ignore_conflicts=True,
        )


class MyTaskListView(APIView):
    """Returns the authenticated user's own Kanban tasks.
    Strictly hides description, priority, and points for Queued tasks.
    """
    permission_classes = [IsAuthenticated, IsAcceptedUser]

    def get(self, request):
        user_tasks = (
            UserTask.objects.filter(user=request.user)
            .select_related("task", "task__project", "task__domain", "user")
            .prefetch_related("comments__author", "revisions__requested_by")
        )
        data = []
        for ut in user_tasks:
            if ut.status == UserTask.Status.QUEUED:
                data.append(QueuedUserTaskSerializer(ut).data)
            else:
                data.append(StartedUserTaskSerializer(ut).data)
        return Response({"server_now": timezone.now().isoformat(), "tasks": data})


class StartUserTaskView(APIView):
    """Starts ANY Queued task in any order if no other task is In Progress."""
    permission_classes = [IsAuthenticated, IsAcceptedUser]

    @transaction.atomic
    def post(self, request, pk):
        ut = generics.get_object_or_404(
            UserTask.objects.select_related("task", "task__project", "task__domain"),
            pk=pk,
            user=request.user,
        )
        if ut.status != UserTask.Status.QUEUED:
            return Response(
                {"detail": f"Cannot start a task with status '{ut.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        has_running = UserTask.objects.filter(
            user=request.user, status=UserTask.Status.IN_PROGRESS
        ).exists()
        if has_running:
            return Response(
                {"detail": "You already have a task In Progress. Submit it before starting another."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        ut.status = UserTask.Status.IN_PROGRESS
        ut.started_at = now
        ut.deadline = now + timedelta(hours=ut.task.allowed_duration_hours)
        ut.is_revision_active = False
        ut.save(update_fields=["status", "started_at", "deadline", "is_revision_active", "updated_at"])

        return Response(StartedUserTaskSerializer(ut).data, status=status.HTTP_200_OK)


class SubmitUserTaskView(APIView):
    """Stops the timer and submits an In Progress task for admin review."""
    permission_classes = [IsAuthenticated, IsAcceptedUser]

    @transaction.atomic
    def post(self, request, pk):
        from scoring.services import calculate_initial_points, calculate_revision_points

        ut = generics.get_object_or_404(
            UserTask.objects.select_related("task", "task__project", "task__domain"),
            pk=pk,
            user=request.user,
        )
        if ut.status != UserTask.Status.IN_PROGRESS:
            return Response(
                {"detail": "Only an 'In Progress' task can be submitted."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        ut.status = UserTask.Status.SUBMITTED

        if ut.is_revision_active:
            ut.revision_submitted_at = now
            latest_rev = ut.revisions.order_by("-created_at").first()
            points_after, was_on_time = calculate_revision_points(
                original_points=ut.original_points if ut.original_points is not None else ut.task.base_points,
                revision_difficulty=ut.revision_difficulty or ut.task.difficulty,
                revision_duration_hours=ut.revision_duration_hours or ut.task.allowed_duration_hours,
                started_at=ut.revision_started_at,
                submitted_at=now,
            )
            ut.final_points = points_after
            if latest_rev:
                latest_rev.submitted_at = now
                latest_rev.points_after = points_after
                latest_rev.was_on_time = was_on_time
                latest_rev.save(update_fields=["submitted_at", "points_after", "was_on_time"])
        else:
            ut.submitted_at = now
            pts, was_on_time = calculate_initial_points(
                difficulty=ut.task.difficulty,
                allowed_duration_hours=ut.task.allowed_duration_hours,
                started_at=ut.started_at,
                submitted_at=now,
            )
            ut.original_points = pts
            ut.final_points = pts
            ut.was_on_time = was_on_time

        ut.save()
        return Response(StartedUserTaskSerializer(ut).data, status=status.HTTP_200_OK)


class StartRevisionView(APIView):
    """Starts a Changes Requested revision if no other task is In Progress."""
    permission_classes = [IsAuthenticated, IsAcceptedUser]

    @transaction.atomic
    def post(self, request, pk):
        ut = generics.get_object_or_404(
            UserTask.objects.select_related("task", "task__project", "task__domain"),
            pk=pk,
            user=request.user,
        )
        if ut.status != UserTask.Status.CHANGES_REQUESTED:
            return Response(
                {"detail": "Only a 'Changes Requested' task can start a revision."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        has_running = UserTask.objects.filter(
            user=request.user, status=UserTask.Status.IN_PROGRESS
        ).exists()
        if has_running:
            return Response(
                {"detail": "You already have a task In Progress. Submit it before starting a revision."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        duration_hours = ut.revision_duration_hours or ut.task.allowed_duration_hours
        ut.status = UserTask.Status.IN_PROGRESS
        ut.is_revision_active = True
        ut.revision_started_at = now
        ut.revision_deadline = now + timedelta(hours=duration_hours)
        ut.revision_submitted_at = None
        ut.save(
            update_fields=[
                "status",
                "is_revision_active",
                "revision_started_at",
                "revision_deadline",
                "revision_submitted_at",
                "updated_at",
            ]
        )

        latest_rev = ut.revisions.order_by("-created_at").first()
        if latest_rev:
            latest_rev.started_at = now
            latest_rev.deadline = ut.revision_deadline
            latest_rev.save(update_fields=["started_at", "deadline"])

        return Response(StartedUserTaskSerializer(ut).data, status=status.HTTP_200_OK)


class TaskCommentListCreateView(APIView):
    """Comments are allowed once the user has started the task."""
    permission_classes = [IsAuthenticated, IsAcceptedMember]

    def _get_user_task(self, request, pk):
        ut = generics.get_object_or_404(UserTask, pk=pk)
        if request.user.role != User.Role.ADMIN and ut.user_id != request.user.id:
            return None, Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if ut.status == UserTask.Status.QUEUED:
            return None, Response(
                {"detail": "Comments are only available once the task has been started."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return ut, None

    def get(self, request, pk):
        ut, err = self._get_user_task(request, pk)
        if err:
            return err
        return Response(TaskCommentSerializer(ut.comments.select_related("author"), many=True).data)

    def post(self, request, pk):
        ut, err = self._get_user_task(request, pk)
        if err:
            return err
        content = (request.data.get("content") or "").strip()
        if not content:
            return Response({"detail": "Comment content is required."}, status=status.HTTP_400_BAD_REQUEST)
        comment = TaskComment.objects.create(user_task=ut, author=request.user, content=content)
        return Response(TaskCommentSerializer(comment).data, status=status.HTTP_201_CREATED)
