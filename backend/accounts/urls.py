from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from accounts.views import (
    AccessRequestCreateView,
    AdminAcceptAccessRequestView,
    AdminAccessRequestListView,
    AdminChangeUserDomainView,
    AdminDeleteUserView,
    AdminDomainViewSet,
    AdminLoginView,
    AdminPromoteUserView,
    AdminRejectAccessRequestView,
    AdminUserListView,
    MeView,
    PublicDomainListView,
    UserLoginView,
)

router = DefaultRouter()
router.register(r"admin/domains", AdminDomainViewSet, basename="admin-domains")

urlpatterns = [
    path("auth/login/", UserLoginView.as_view(), name="user-login"),
    path("auth/admin/login/", AdminLoginView.as_view(), name="admin-login"),
    path("auth/token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("auth/me/", MeView.as_view(), name="auth-me"),
    path("domains/", PublicDomainListView.as_view(), name="public-domains"),
    path("access-requests/", AccessRequestCreateView.as_view(), name="access-request-create"),
    path("admin/access-requests/", AdminAccessRequestListView.as_view(), name="admin-access-requests"),
    path("admin/access-requests/<int:pk>/accept/", AdminAcceptAccessRequestView.as_view(), name="admin-access-request-accept"),
    path("admin/access-requests/<int:pk>/reject/", AdminRejectAccessRequestView.as_view(), name="admin-access-request-reject"),
    path("admin/users/", AdminUserListView.as_view(), name="admin-users"),
    path("admin/users/<int:pk>/", AdminDeleteUserView.as_view(), name="admin-delete-user"),
    path("admin/users/<int:pk>/promote/", AdminPromoteUserView.as_view(), name="admin-promote-user"),
    path("admin/users/<int:pk>/domain/", AdminChangeUserDomainView.as_view(), name="admin-change-user-domain"),
    path("", include(router.urls)),
]
