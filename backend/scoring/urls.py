from django.urls import path
from scoring.views import (
    AdminAdjustPointsView,
    AdminApproveTaskView,
    AdminRequestChangesView,
    AdminSubmissionsListView,
    PointsLogListView,
    ScoreboardView,
    TeamActivityView,
)

urlpatterns = [
    path("admin/submissions/", AdminSubmissionsListView.as_view(), name="admin-submissions"),
    path("admin/user-tasks/<int:pk>/approve/", AdminApproveTaskView.as_view(), name="admin-approve-task"),
    path("admin/user-tasks/<int:pk>/request-changes/", AdminRequestChangesView.as_view(), name="admin-request-changes"),
    path("admin/users/<int:user_id>/adjust-points/", AdminAdjustPointsView.as_view(), name="admin-adjust-points"),
    path("points-log/", PointsLogListView.as_view(), name="points-log"),
    path("scoreboard/", ScoreboardView.as_view(), name="scoreboard"),
    path("team-activity/", TeamActivityView.as_view(), name="team-activity"),
]
