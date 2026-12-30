from django.urls import include, path
from rest_framework.routers import DefaultRouter
from tasks.views import (
    AdminProjectViewSet,
    AdminTaskViewSet,
    MyTaskListView,
    StartRevisionView,
    StartUserTaskView,
    SubmitUserTaskView,
    TaskCommentListCreateView,
)

router = DefaultRouter()
router.register(r"admin/projects", AdminProjectViewSet, basename="admin-projects")
router.register(r"admin/tasks", AdminTaskViewSet, basename="admin-tasks")

urlpatterns = [
    path("tasks/my/", MyTaskListView.as_view(), name="my-tasks"),
    path("tasks/<int:pk>/start/", StartUserTaskView.as_view(), name="task-start"),
    path("tasks/<int:pk>/submit/", SubmitUserTaskView.as_view(), name="task-submit"),
    path("tasks/<int:pk>/start-revision/", StartRevisionView.as_view(), name="task-start-revision"),
    path("tasks/<int:pk>/comments/", TaskCommentListCreateView.as_view(), name="task-comments"),
    path("", include(router.urls)),
]
