# Task Management & Kanban Board (Internship Project)

Full-stack Task Management / Kanban Board built with **React (Vite, React Router, Axios, @dnd-kit)**, **Django + Django REST Framework (JWT)**, **PostgreSQL**, and **scikit-learn**.

## Setup

### 1. Environment Variables
Copy `.env.example` to `.env` and update your PostgreSQL credentials (or set `USE_SQLITE=True` for quick local testing without PostgreSQL).

### 2. Backend
```powershell
cd backend
python -m venv venv
.\venv\Scripts\pip install -r requirements.txt
.\venv\Scripts\python manage.py migrate
.\venv\Scripts\python manage.py seed_data
.\venv\Scripts\python manage.py retrain_ml
.\venv\Scripts\python manage.py runserver
```

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```

## Seeded Accounts
- **Admin** (`/admin/login`): `admin@taskboard.local` / `Admin@12345`
- **Frontend Users** (`/login`):
  - `alice@taskboard.local` / `User@12345`
  - `bob@taskboard.local` / `User@12345`
- **Backend Users** (`/login`):
  - `charlie@taskboard.local` / `User@12345`
  - `diana@taskboard.local` / `User@12345`

## Running Tests
```powershell
$env:USE_SQLITE="True"
backend\venv\Scripts\python.exe backend\manage.py test accounts tasks scoring ml
```

## ML Retraining
The initial prediction model uses clearly labelled **synthetic training data** (`synthetic_initial`). Once real tasks are completed, retrain with:
```powershell
backend\venv\Scripts\python.exe backend\manage.py retrain_ml
```
