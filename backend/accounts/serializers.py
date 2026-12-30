from django.contrib.auth import authenticate
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken
from accounts.models import Domain, User


class DomainSerializer(serializers.ModelSerializer):
    class Meta:
        model = Domain
        fields = ["id", "name", "description", "created_at"]
        read_only_fields = ["id", "created_at"]


class UserSummarySerializer(serializers.ModelSerializer):
    domain_name = serializers.CharField(source="domain.name", read_only=True, default=None)
    preferred_domain_name = serializers.CharField(
        source="preferred_domain.name", read_only=True, default=None
    )

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "name",
            "role",
            "status",
            "domain",
            "domain_name",
            "preferred_domain",
            "preferred_domain_name",
            "skills",
            "note",
            "total_points",
            "created_at",
        ]
        read_only_fields = ["id", "email", "role", "status", "total_points", "created_at"]


class BaseLoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    expected_role = None

    def validate(self, attrs):
        email = attrs.get("email", "").strip().lower()
        password = attrs.get("password", "")

        user = User.objects.filter(email__iexact=email).first()
        if user is None or not user.check_password(password):
            raise serializers.ValidationError({"detail": "Invalid email or password."})

        if not user.is_active:
            raise serializers.ValidationError({"detail": "Your account is inactive."})

        if self.expected_role and user.role != self.expected_role:
            if self.expected_role == User.Role.ADMIN:
                raise serializers.ValidationError(
                    {"detail": "This login is for admins only. Please use the user login page."}
                )
            raise serializers.ValidationError(
                {"detail": "Admins must sign in via the admin login page."}
            )

        if user.status == User.Status.PENDING:
            raise serializers.ValidationError(
                {
                    "detail": "Your access request is still pending admin approval.",
                    "status": User.Status.PENDING,
                }
            )
        if user.status == User.Status.REJECTED:
            raise serializers.ValidationError(
                {
                    "detail": "Your access request was rejected by the admin.",
                    "status": User.Status.REJECTED,
                }
            )

        refresh = RefreshToken.for_user(user)
        return {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "user": UserSummarySerializer(user).data,
        }


class UserLoginSerializer(BaseLoginSerializer):
    expected_role = User.Role.USER


class AdminLoginSerializer(BaseLoginSerializer):
    expected_role = User.Role.ADMIN


class AccessRequestSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    preferred_domain = serializers.PrimaryKeyRelatedField(
        queryset=Domain.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "password",
            "preferred_domain",
            "skills",
            "note",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "status", "created_at"]

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError("An account or access request with this email already exists.")
        return email

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(
            role=User.Role.USER,
            status=User.Status.PENDING,
            **validated_data,
        )
        user.set_password(password)
        user.save()
        return user


class AcceptAccessRequestSerializer(serializers.Serializer):
    domain_id = serializers.PrimaryKeyRelatedField(queryset=Domain.objects.all(), source="domain")
