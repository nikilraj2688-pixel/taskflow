import joblib
import numpy as np
from pathlib import Path
from django.conf import settings
from sklearn.ensemble import RandomForestRegressor

MODEL_PATH = Path(settings.ML_MODEL_DIR) / "completion_time_model.joblib"

DIFFICULTY_MAP = {"Easy": 1.0, "Medium": 2.0, "Hard": 3.0}
PRIORITY_MAP = {"Low": 1.0, "Medium": 2.0, "High": 3.0, "Urgent": 4.0}


def encode_domain(domain_name: str) -> float:
    if not domain_name:
        return 0.0
    return float(sum(ord(c) for c in domain_name.lower()) % 50)


def generate_synthetic_training_data(n_samples: int = 200, seed: int = 42):
    """Clearly labelled SYNTHETIC training data used only until enough real
    completed tasks exist to retrain the model via `manage.py retrain_ml`.
    Features:
      [domain_code, difficulty_num, priority_num, allowed_duration_hours,
       description_length, user_past_avg_hours, user_on_time_rate]
    """
    rng = np.random.default_rng(seed)
    domain_codes = rng.uniform(0, 49, size=n_samples)
    difficulties = rng.choice([1.0, 2.0, 3.0], size=n_samples)
    priorities = rng.choice([1.0, 2.0, 3.0, 4.0], size=n_samples)
    allowed_hours = rng.uniform(1.5, 16.0, size=n_samples)
    desc_lengths = rng.uniform(40, 600, size=n_samples)
    past_avg = allowed_hours * rng.uniform(0.7, 1.35, size=n_samples)
    on_time_rate = rng.uniform(0.3, 1.0, size=n_samples)

    # Target completion time (hours)
    noise = rng.normal(0, 0.35, size=n_samples)
    y = (
        0.55 * allowed_hours
        + 0.35 * past_avg
        + 0.45 * difficulties
        - 1.2 * (on_time_rate - 0.5)
        + 0.001 * desc_lengths
        + noise
    )
    y = np.clip(y, 0.5, 40.0)

    X = np.column_stack([
        domain_codes,
        difficulties,
        priorities,
        allowed_hours,
        desc_lengths,
        past_avg,
        on_time_rate,
    ])
    return X, y


def train_and_save_synthetic_model():
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    X, y = generate_synthetic_training_data()
    model = RandomForestRegressor(n_estimators=60, random_state=42)
    model.fit(X, y)
    bundle = {"model": model, "source": "synthetic_initial"}
    joblib.dump(bundle, MODEL_PATH)
    return bundle


def load_or_train_model():
    if MODEL_PATH.exists():
        return joblib.load(MODEL_PATH)
    return train_and_save_synthetic_model()


def get_user_history_features(user, fallback_allowed_hours: float):
    from tasks.models import UserTask

    completed = UserTask.objects.filter(
        user=user,
        status=UserTask.Status.COMPLETED,
        started_at__isnull=False,
        submitted_at__isnull=False,
    )
    count = completed.count()
    if count == 0:
        return fallback_allowed_hours, 0.8

    durations = [
        max((ut.submitted_at - ut.started_at).total_seconds() / 3600.0, 0.1)
        for ut in completed
    ]
    avg_hours = float(sum(durations) / len(durations))
    on_time_count = completed.filter(was_on_time=True).count()
    on_time_rate = float(on_time_count / count)
    return avg_hours, on_time_rate


def predict_completion_time(user, task) -> dict:
    bundle = load_or_train_model()
    model = bundle["model"]
    source = bundle["source"]

    past_avg, on_time_rate = get_user_history_features(user, task.allowed_duration_hours)
    features = np.array([[
        encode_domain(task.domain.name if task.domain else ""),
        DIFFICULTY_MAP.get(task.difficulty, 2.0),
        PRIORITY_MAP.get(task.priority, 2.0),
        float(task.allowed_duration_hours),
        float(len(task.description or "")),
        float(past_avg),
        float(on_time_rate),
    ]])

    predicted_hours = round(float(model.predict(features)[0]), 2)
    return {
        "user_id": user.id,
        "task_id": task.id,
        "predicted_hours": predicted_hours,
        "allowed_duration_hours": float(task.allowed_duration_hours),
        "exceeds_allowed_duration": predicted_hours > float(task.allowed_duration_hours),
        "model_source": source,
    }


def retrain_on_real_tasks():
    from tasks.models import UserTask

    completed = UserTask.objects.filter(
        status=UserTask.Status.COMPLETED,
        started_at__isnull=False,
        submitted_at__isnull=False,
    ).select_related("user", "task", "task__domain")

    rows_X = []
    rows_y = []
    for ut in completed:
        actual_hours = max((ut.submitted_at - ut.started_at).total_seconds() / 3600.0, 0.1)
        past_avg, on_time_rate = get_user_history_features(ut.user, ut.task.allowed_duration_hours)
        rows_X.append([
            encode_domain(ut.task.domain.name if ut.task.domain else ""),
            DIFFICULTY_MAP.get(ut.task.difficulty, 2.0),
            PRIORITY_MAP.get(ut.task.priority, 2.0),
            float(ut.task.allowed_duration_hours),
            float(len(ut.task.description or "")),
            float(past_avg),
            float(on_time_rate),
        ])
        rows_y.append(actual_hours)

    if len(rows_X) < 5:
        return train_and_save_synthetic_model()["source"], len(rows_X)

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    model = RandomForestRegressor(n_estimators=80, random_state=42)
    model.fit(np.array(rows_X), np.array(rows_y))
    joblib.dump({"model": model, "source": "real_completed_tasks"}, MODEL_PATH)
    return "real_completed_tasks", len(rows_X)
