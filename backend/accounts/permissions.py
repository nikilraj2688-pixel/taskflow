from rest_framework.permissions import BasePermission
from accounts.models import User


class IsAdminRole(BasePermission):
    message = "Admin privileges are required to perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.ADMIN
            and request.user.status == User.Status.ACCEPTED
        )


class IsAcceptedUser(BasePermission):
    message = "Only accepted users can access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.USER
            and request.user.status == User.Status.ACCEPTED
        )


class IsAcceptedMember(BasePermission):
    message = "Only accepted members (users or admins) can access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.status == User.Status.ACCEPTED
        )
