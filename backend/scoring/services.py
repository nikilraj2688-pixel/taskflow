from decimal import Decimal, ROUND_HALF_UP
from django.conf import settings


def _round2(value: float) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calculate_initial_points(difficulty: str, allowed_duration_hours: float, started_at, submitted_at):
    """Calculate points for the initial task submission.
    On time: base + 0.2 * base * (time_remaining / allowed_duration)
    Late: base * max(0.1, 1 - k * (overtime / allowed_duration))
    Returns (Decimal points, bool was_on_time).
    """
    base = float(settings.TASK_BASE_POINTS[difficulty])
    k = float(settings.TASK_LATE_K[difficulty])
    bonus_rate = float(settings.TASK_ON_TIME_BONUS_RATE)
    min_factor = float(settings.TASK_MIN_POINT_FACTOR)

    allowed_seconds = max(float(allowed_duration_hours) * 3600.0, 1.0)
    elapsed_seconds = (submitted_at - started_at).total_seconds()

    if elapsed_seconds <= allowed_seconds:
        time_remaining = max(allowed_seconds - elapsed_seconds, 0.0)
        points = base + bonus_rate * base * (time_remaining / allowed_seconds)
        return _round2(points), True
    else:
        overtime = elapsed_seconds - allowed_seconds
        factor = max(min_factor, 1.0 - k * (overtime / allowed_seconds))
        points = base * factor
        return _round2(points), False


def calculate_revision_points(
    original_points,
    revision_difficulty: str,
    revision_duration_hours: float,
    started_at,
    submitted_at,
):
    """Calculate points after a revision submission.
    On time: keep original points.
    Late: final = original_points * (1 - min(0.9, k * (overtime / revision_duration)))
    Returns (Decimal points, bool was_on_time).
    """
    orig = float(original_points)
    k = float(settings.TASK_LATE_K[revision_difficulty])
    max_penalty = float(settings.TASK_MAX_REVISION_PENALTY_FACTOR)

    allowed_seconds = max(float(revision_duration_hours) * 3600.0, 1.0)
    elapsed_seconds = (submitted_at - started_at).total_seconds()

    if elapsed_seconds <= allowed_seconds:
        return _round2(orig), True
    else:
        overtime = elapsed_seconds - allowed_seconds
        penalty = min(max_penalty, k * (overtime / allowed_seconds))
        points = orig * (1.0 - penalty)
        return _round2(points), False
