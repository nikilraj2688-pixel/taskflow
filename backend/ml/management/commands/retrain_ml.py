from django.core.management.base import BaseCommand
from ml.predictor import retrain_on_real_tasks


class Command(BaseCommand):
    help = "Retrain the ML completion time model on real completed tasks (falls back to synthetic if < 5 real tasks)."

    def handle(self, *args, **options):
        source, count = retrain_on_real_tasks()
        self.stdout.write(
            self.style.SUCCESS(f"ML model trained using '{source}' (real completed tasks found: {count}).")
        )
