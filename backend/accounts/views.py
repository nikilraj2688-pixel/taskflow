from django.db import transaction
from rest_framework import generics, status, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from accounts.models import Domain, User
from accounts.permissions import IsAcceptedMember, IsAdminRole
from accounts.serializers import (
    AcceptAccessRequestSerializer,
    AccessRequestSerializer,
    AdminLoginSerializer,
    DomainSerializer,
    UserLoginSerializer,
    UserSummarySerializer,
)
from tasks.models import Task, UserTask


class UserLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = UserLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data, status=status.HTTP_200_OK)


class AdminLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = AdminLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data, status=status.HTTP_200_OK)


class MeView(APIView):
    permission_classes = [IsAuthenticated, IsAcceptedMember]

    def get(self, request):
        return Response(UserSummarySerializer(request.user).data)


class PublicDomainListView(generics.ListAPIView):
    """Public list of domains for the access request form dropdown."""
    permission_classes = [AllowAny]
    queryset = Domain.objects.all()
    serializer_class = DomainSerializer


class AdminDomainViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsAdminRole]
    queryset = Domain.objects.all()
    serializer_class = DomainSerializer


class AccessRequestCreateView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = AccessRequestSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {
                "message": "Your access request has been submitted and is pending admin approval.",
                "request": UserSummarySerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminAccessRequestListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsAdminRole]
    serializer_class = UserSummarySerializer

    def get_queryset(self):
        qs = User.objects.filter(role=User.Role.USER).select_related("domain", "preferred_domain")
        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter.upper())
        return qs


class AdminAcceptAccessRequestView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]

    @transaction.atomic
    def post(self, request, pk):
        user = generics.get_object_or_404(User, pk=pk, role=User.Role.USER)
        serializer = AcceptAccessRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        domain = serializer.validated_data["domain"]

        user.status = User.Status.ACCEPTED
        user.domain = domain
        user.save(update_fields=["status", "domain"])

        # Provision all existing tasks for the assigned domain
        existing_tasks = Task.objects.filter(domain=domain)
        created_count = 0
        for task in existing_tasks:
            _, created = UserTask.objects.get_or_create(user=user, task=task)
            if created:
                created_count += 1

        return Response(
            {
                "message": f"{user.name} accepted into {domain.name}.",
                "provisioned_tasks": created_count,
                "user": UserSummarySerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminRejectAccessRequestView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]

    def post(self, request, pk):
        user = generics.get_object_or_404(User, pk=pk, role=User.Role.USER)
        user.status = User.Status.REJECTED
        user.save(update_fields=["status"])
        return Response(
            {
                "message": f"{user.name}'s access request has been rejected.",
                "user": UserSummarySerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminUserListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsAdminRole]
    serializer_class = UserSummarySerializer

    def get_queryset(self):
        qs = User.objects.filter(role=User.Role.USER, status=User.Status.ACCEPTED).select_related("domain")
        domain_id = self.request.query_params.get("domain")
        if domain_id:
            qs = qs.filter(domain_id=domain_id)
        return qs


class AdminDeleteUserView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]

    def delete(self, request, pk):
        user = generics.get_object_or_404(User, pk=pk, role=User.Role.USER)
        name = user.name
        user.delete()
        return Response({"message": f"Removed {name}."}, status=status.HTTP_200_OK)


class AdminPromoteUserView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]

    def post(self, request, pk):
        user = generics.get_object_or_404(User, pk=pk, role=User.Role.USER)
        if user.status != User.Status.ACCEPTED:
            return Response(
                {"detail": "Only accepted users can be promoted to admin."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.role = User.Role.ADMIN
        user.is_staff = True
        user.save(update_fields=["role", "is_staff"])
        return Response(
            {
                "message": f"{user.name} has been promoted to Admin.",
                "user": UserSummarySerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminChangeUserDomainView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]

    @transaction.atomic
    def patch(self, request, pk):
        user = generics.get_object_or_404(User, pk=pk, role=User.Role.USER)
        serializer = AcceptAccessRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        domain = serializer.validated_data["domain"]

        user.domain = domain
        user.save(update_fields=["domain"])

        created_count = 0
        for task in Task.objects.filter(domain=domain):
            _, created = UserTask.objects.get_or_create(user=user, task=task)
            if created:
                created_count += 1

        return Response(
            {
                "message": f"{user.name} moved to {domain.name}.",
                "provisioned_tasks": created_count,
                "user": UserSummarySerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
