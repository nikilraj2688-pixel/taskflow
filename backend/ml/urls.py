from django.urls import path
from ml.views import AdminMLPredictView

urlpatterns = [
    path("admin/ml/predict/", AdminMLPredictView.as_view(), name="admin-ml-predict"),
]
