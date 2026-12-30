from decimal import Decimal, ROUND_HALF_UP
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from accounts.models import User
from accounts.permissions import IsAcceptedMember, IsAdminRole
from scoring.models import PointsLog
from tasks.models import Revision, Task, TaskComment, UserTask
from tasks.serializers import StartedUserTaskSerializer


class AdminSubmissionsListView(APIView):
    """List all started UserTasks for admin review/Kanban management."""
    permission_classes = [IsAuthenticated, IsAdminRole]

    def get(self, request):
        status_filter = request.query_params.get("status")
        domain_id = request.query_params.get("domain")
        qs = (
            UserTask.objects.exclude(status=UserTask.Status.QUEUED)
            .select_related("user", "user__domain", "task", "task__project", "task__domain")
            .prefetch_related("comments__author", "revisions__requested_by")
        )
        if status_filter:
            qs = qs.filter(status=status_filter)
        if domain_id:
            qs = qs.filter(task__domain_id=domain_id)
        return Response(StartedUserTaskSerializer(qs, many=True).data)


class AdminApproveTaskView(APIView):
    """Approve a Submitted task -> moves to Completed, finalizes points, logs to PointsLog."""
    permission_classes = [IsAuthenticated, IsAdminRole]

    @transaction.atomic
    def post(self, request, pk):
        ut = generics.get_object_or_404(
            UserTask.objects.select_related("user", "task", "task__project", "task__domain"),
            pk=pk,
        )
        if ut.status != UserTask.Status.SUBMITTED:
            return Response(
                {"detail": "Only a 'Submitted' task can be approved."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ut.status = UserTask.Status.COMPLETED
        ut.completed_at = timezone.now()
        awarded = ut.final_points if ut.final_points is not None else Decimal(str(ut.task.base_points))
        ut.final_points = awarded
        ut.save(update_fields=["status", "completed_at", "final_points", "updated_at"])

        user = ut.user
        prev_total = user.total_points
        new_total = (prev_total + awarded).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        user.total_points = new_total
        user.save(update_fields=["total_points"])

        PointsLog.objects.create(
            user=user,
            user_task=ut,
            delta=awarded,
            previous_total=prev_total,
            new_total=new_total,
            source=PointsLog.Source.TASK_APPROVAL,
            reason=f"Approved task: {ut.task.title}",
            created_by=request.user,
        )

        return Response(StartedUserTaskSerializer(ut).data, status=status.HTTP_200_OK)


class AdminRequestChangesView(APIView):
    """Request changes on a Submitted task with comment, revision difficulty, and revision duration."""
    permission_classes = [IsAuthenticated, IsAdminRole]

    @transaction.atomic
    def post(self, request, pk):
        ut = generics.get_object_or_404(
            UserTask.objects.select_related("user", "task", "task__project", "task__domain"),
            pk=pk,
        )
        if ut.status != UserTask.Status.SUBMITTED:
            return Response(
                {"detail": "Changes can only be requested on a 'Submitted' task."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        comment = (request.data.get("comment") or "").strip()
        rev_difficulty = request.data.get("revision_difficulty")
        rev_duration = request.data.get("revision_duration_hours")

        if not comment:
            return Response({"detail": "Comment is required when requesting changes."}, status=status.HTTP_400_BAD_REQUEST)
        if rev_difficulty not in (Task.Difficulty.EASY, Task.Difficulty.MEDIUM, Task.Difficulty.HARD):
            return Response(
                {"detail": "Valid revision_difficulty (Easy, Medium, Hard) is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            rev_duration_val = float(rev_duration)
            if rev_duration_val <= 0:
                raise ValueError()
        except (TypeError, ValueError):
            return Response(
                {"detail": "Positive revision_duration_hours is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ut.status = UserTask.Status.CHANGES_REQUESTED
        ut.is_revision_active = False
        ut.revision_difficulty = rev_difficulty
        ut.revision_duration_hours = rev_duration_val
        ut.revision_started_at = None
        ut.revision_deadline = None
        ut.revision_submitted_at = None
        ut.save()

        Revision.objects.create(
            user_task=ut,
            requested_by=request.user,
            comment=comment,
            difficulty=rev_difficulty,
            duration_hours=rev_duration_val,
            points_before=ut.final_points if ut.final_points is not None else ut.original_points,
        )
        TaskComment.objects.create(user_task=ut, author=request.user, content=comment)

        return Response(StartedUserTaskSerializer(ut).data, status=status.HTTP_200_OK)


class AdminAdjustPointsView(APIView):
    """Manually adjust a user's points with a required reason."""
    permission_classes = [IsAuthenticated, IsAdminRole]

    @transaction.atomic
    def post(self, request, user_id):
        user = generics.get_object_or_404(User, pk=user_id, role=User.Role.USER)
        reason = (request.data.get("reason") or "").strip()
        if not reason:
            return Response({"detail": "A reason is required to adjust points."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            delta = Decimal(str(request.data.get("delta"))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except Exception:
            return Response({"detail": "Valid numeric delta is required."}, status=status.HTTP_400_BAD_REQUEST)

        prev_total = user.total_points
        new_total = (prev_total + delta).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        user.total_points = new_total
        user.save(update_fields=["total_points"])

        log = PointsLog.objects.create(
            user=user,
            delta=delta,
            previous_total=prev_total,
            new_total=new_total,
            source=PointsLog.Source.MANUAL_ADJUSTMENT,
            reason=reason,
            created_by=request.user,
        )
        return Response(
            {
                "id": log.id,
                "user": user.id,
                "user_name": user.name,
                "delta": float(delta),
                "previous_total": float(prev_total),
                "new_total": float(new_total),
                "reason": reason,
                "created_at": log.created_at.isoformat(),
            },
            status=status.HTTP_200_OK,
        )


class PointsLogListView(APIView):
    """Admin can view all logs or filter by user; users see only their own logs."""
    permission_classes = [IsAuthenticated, IsAcceptedMember]

    def get(self, request):
        qs = PointsLog.objects.select_related("user", "created_by", "user_task__task")
        if request.user.role == User.Role.ADMIN:
            user_id = request.query_params.get("user_id")
            if user_id:
                qs = qs.filter(user_id=user_id)
        else:
            qs = qs.filter(user=request.user)

        data = [
            {
                "id": log.id,
                "user": log.user_id,
                "user_name": log.user.name,
                "task_title": log.user_task.task.title if log.user_task else None,
                "delta": float(log.delta),
                "previous_total": float(log.previous_total),
                "new_total": float(log.new_total),
                "source": log.source,
                "reason": log.reason,
                "created_by_name": log.created_by.name if log.created_by else None,
                "created_at": log.created_at.isoformat(),
            }
            for log in qs
        ]
        return Response(data)


class ScoreboardView(APIView):
    """Scoreboard ranked by total_points desc, tie-broken by on_time_pct desc.
    Supports optional ?domain=<id> filter.
    """
    permission_classes = [IsAuthenticated, IsAcceptedMember]

    def get(self, request):
        domain_id = request.query_params.get("domain")
        users = User.objects.filter(role=User.Role.USER, status=User.Status.ACCEPTED).select_related("domain")
        if domain_id:
            users = users.filter(domain_id=domain_id)

        rows = []
        for u in users:
            completed = UserTask.objects.filter(user=u, status=UserTask.Status.COMPLETED)
            completed_count = completed.count()
            on_time_count = completed.filter(was_on_time=True).count()
            on_time_pct = round((on_time_count / completed_count) * 100, 2) if completed_count > 0 else 0.0
            rows.append(
                {
                    "user_id": u.id,
                    "name": u.name,
                    "email": u.email,
                    "domain_id": u.domain_id,
                    "domain_name": u.domain.name if u.domain else None,
                    "total_points": float(u.total_points),
                    "tasks_completed": completed_count,
                    "on_time_pct": on_time_pct,
                }
            )

        rows.sort(key=lambda r: (-r["total_points"], -r["on_time_pct"], r["name"].lower()))
        for idx, row in enumerate(rows, start=1):
            row["rank"] = idx

        return Response(rows)


class TeamActivityView(APIView):
    """Cross-domain Team Activity page for all accepted users.
    STRICT privacy: for each task show ONLY title, difficulty, and allowed_duration_hours.
    Never expose descriptions, comments, points, or submissions.
    """
    permission_classes = [IsAuthenticated, IsAcceptedMember]

    def get(self, request):
        users = (
            User.objects.filter(role=User.Role.USER, status=User.Status.ACCEPTED)
            .select_related("domain")
            .order_by("domain__name", "name")
        )
        result = []
        for u in users:
            current_ut = (
                UserTask.objects.filter(user=u, status=UserTask.Status.IN_PROGRESS)
                .select_related("task")
                .first()
            )
            completed_uts = (
                UserTask.objects.filter(user=u, status=UserTask.Status.COMPLETED)
                .select_related("task")
                .order_by("-completed_at")
            )
            result.append(
                {
                    "user_id": u.id,
                    "name": u.name,
                    "domain": u.domain.name if u.domain else None,
                    "current_task": (
                        {
                            "title": current_ut.task.title,
                            "difficulty": current_ut.task.difficulty,
                            "allowed_duration_hours": current_ut.task.allowed_duration_hours,
                        }
                        if current_ut
                        else None
                    ),
                    "completed_tasks": [
                        {
                            "title": ct.task.title,
                            "difficulty": ct.task.difficulty,
                            "allowed_duration_hours": ct.task.allowed_duration_hours,
                        }
                        for ct in completed_uts
                    ],
                }
            )
        return Response(result)
