from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from accounts.models import User
from accounts.permissions import IsAdminRole
from ml.predictor import predict_completion_time
from tasks.models import Task


class AdminMLPredictView(APIView):
    """Admin-only completion time prediction endpoint."""
    permission_classes = [IsAuthenticated, IsAdminRole]

    def get(self, request):
        user_id = request.query_params.get("user_id")
        task_id = request.query_params.get("task_id")
        if not user_id or not task_id:
            return Response(
                {"detail": "Both user_id and task_id query parameters are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = generics.get_object_or_404(User, pk=user_id, role=User.Role.USER)
        task = generics.get_object_or_404(Task.objects.select_related("domain"), pk=task_id)
        return Response(predict_completion_time(user, task), status=status.HTTP_200_OK)
