# VeloDeploy: Auto Deployment Platform

VeloDeploy is a production-grade, full-stack Auto Deployment Platform that automatically takes source code (from local folders or uploaded ZIP files), pushes it to a new private GitHub repository, deploys it to Vercel, streams deployment logs in real time via WebSockets, and manages deployment history.

It replicates the core developer experience of platforms like Vercel and Railway.

---

## Architecture Overview

```mermaid
graph TD
    Client[React Frontend] -->|HTTP / WebSockets| API[FastAPI Backend]
    API -->|Enqueue Job| Redis[Redis Broker]
    Redis -->|Run Task| Worker[Celery Workers]
    Worker -->|1. Extract Files| Workspace[(Shared Workspace)]
    Worker -->|2. Detect Framework| Detector[Framework Detector]
    Worker -->|3. Create Repo & Push| GitHub[GitHub REST API]
    Worker -->|4. Link & Deploy| Vercel[Vercel REST API]
    Worker -->|5. Stream Events| RedisPub[Redis Pub/Sub Channel]
    RedisPub -->|Subscribe & Push| WSLogs[WebSocket Logs Stream]
    WSLogs --> Client
```

### Stack Components
- **Frontend**: React (Vite), TypeScript, TailwindCSS, Zustand (State Management), React Query (Data Fetching), Framer Motion (Transitions).
- **Backend**: FastAPI (Python), SQLAlchemy (ORM), Celery (Background Processing), Redis (Message Broker & Pub/Sub), PostgreSQL (Primary DB).
- **Orchestration**: Docker Compose.

---

## Features

1. **Flexible Upload Modes**:
   - **Upload ZIP**: Upload a compressed archive directly.
   - **Local Folder Path**: Enter the directory path of a local project (validated and staged by the backend).
2. **Framework Auto-Detection**:
   - Analyzes project files (e.g. `package.json`, `pubspec.yaml`, `requirements.txt`) to detect React, Next.js, Vue, Angular, Node.js, Python, Flutter, and Static HTML.
   - Configures default build commands, install commands, and output directories automatically.
3. **GitHub Automation**:
   - Automatically provisions a new private GitHub repository under the user's account.
   - Initializes Git, configures temporary commit settings, commits code, and pushes to `main`.
4. **Vercel Automation**:
   - Creates a Vercel project, connects the newly created GitHub repository, sets up build configurations, and triggers a build.
5. **Real-Time Log Streaming**:
   - Subscribes to Vercel build log events via Server-Sent Events (SSE).
   - Publishes logs through a Redis channel to FastAPI WebSockets, showing real-time console logs and a pipeline stepper in the UI.
6. **Encrypted Environments**:
   - Securely stores user environment variables (encrypted at rest in DB using Fernet) and injects them dynamically into Vercel builds.
7. **Rollback & Promoting**:
   - One-click rollback promoting an older deployment to production instantly using the Vercel Promote API (takes 0 seconds of compile time).

---

## Setup & Running Guide

### Option A: Running with Docker Compose (Recommended)

Make sure you have [Docker](https://www.docker.com/) and Docker Compose installed.

1. **Clone/Create files** and go to the project directory:
   ```bash
   cd auto-deploy-platform
   ```

2. **Configure Environment Variables**:
   In `docker-compose.yml`, the environment contains default credentials. To customize or pass global tokens, you can modify the environment variables of the `backend` and `celery_worker` services.

3. **Build and Run the Containers**:
   ```bash
   docker-compose up --build -d
   ```

4. **Access the Dashboard**:
   - **Frontend**: [http://localhost:3001](http://localhost:3001)
   - **FastAPI Documentation**: [http://localhost:8000/docs](http://localhost:8000/docs)

---

### Option B: Local Running without Docker (Development Mode)

If you wish to run the components separately on your local machine:

#### 1. Start Redis
Make sure Redis is running locally on port `6379`.

#### 2. Setup Backend
1. Go to the backend folder:
   ```bash
   cd backend
   ```
2. Create and activate a python virtual environment:
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Run migrations/start API server:
   ```bash
   uvicorn backend.main:app --reload --port 8000
   ```
5. In a separate terminal session, start the Celery worker:
   ```bash
   celery -A backend.workers.celery_worker.celery_app worker --loglevel=info
   ```

#### 3. Setup Frontend
1. Go to the frontend folder:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the Vite development server:
   ```bash
   npm run dev
   ```
4. Access the client at [http://localhost:5173](http://localhost:5173).

---

## Configuring Accounts & Tokens

When you access the platform for the first time:
1. Register a new developer profile on the Login page.
2. In the sidebar/top bar settings, configure your personal:
   - **GitHub Personal Access Token (PAT)**: Requires `repo` permissions to create and push repositories.
   - **Vercel Personal Access Token**: Generate this in your Vercel Dashboard under account settings.
3. These keys are encrypted in PostgreSQL using Fernet cryptography. They are decrypted in-memory only during Git pushes and Vercel project linking.

---

## Directory Staging Volume Details

For safety and decoupling:
- The backend staging and build processes occur inside the shared workspace directories:
  - `./workspace/uploads/` (temporary uploads)
  - `./workspace/projects/` (git local workspaces)
- When running in Docker, these are shared automatically via a Docker Named Volume (`workspace_data`). This ensures both the backend web process and worker process share identical file pointers.
