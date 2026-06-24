import os
import zipfile
import shutil
import json
import redis
import time
from celery import Celery
from sqlalchemy.orm import Session
from backend.config import settings
from backend.database import SessionLocal
from backend.models import db_models
from backend.repositories import crud
from backend.services.framework_detector import detect_framework
from backend.services.github_service import GitHubService
from backend.services.vercel_service import VercelService
from backend.utils.security import decrypt_value
from typing import Optional
from backend.utils import git_utils

# Initialize Celery app
celery_app = Celery("deploy_worker", broker=settings.REDIS_URL, backend=settings.REDIS_URL)

# Configure Celery
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    broker_connection_retry_on_startup=True
)

def publish_log(redis_client: redis.Redis, deployment_id: int, status: str, log_message: str):
    """Utility to write logs to DB, print them, and publish to Redis Pub/Sub."""
    db: Session = SessionLocal()
    try:
        crud.append_deployment_log(db, deployment_id, log_message)
        # Update status in db
        crud.update_deployment(db, deployment_id, {"status": status})
    except Exception as e:
        print(f"Error updating logs: {e}")
    finally:
        db.close()

    # Publish log to Redis for WebSocket client
    try:
        if redis_client:
            payload = {
                "status": status,
                "log": log_message,
                "timestamp": time.time()
            }
            redis_client.publish(f"logs:{deployment_id}", json.dumps(payload))
    except Exception as e:
        print(f"Redis publish failed: {e}")


def safe_extract_zip(zip_path: str, extract_to: str):
    """Extracts a zip file while preventing directory traversal (Zip Slip vulnerability)."""
    with zipfile.ZipFile(zip_path, 'r') as zip_ref:
        for member in zip_ref.infolist():
            # Resolve absolute path
            target_path = os.path.abspath(os.path.join(extract_to, member.filename))
            # Check if it starts with extract_to path
            if not target_path.startswith(os.path.abspath(extract_to)):
                raise Exception(f"Attempted Directory Traversal in ZIP: {member.filename}")
        
        # Safe to extract if verified
        zip_ref.extractall(extract_to)


@celery_app.task(name="tasks.run_deployment_flow")
def run_deployment_flow(deployment_id: int, zip_path: Optional[str] = None, local_folder_path: Optional[str] = None):
    """
    Orchestrates the entire Git + GitHub + Vercel build and deployment flow.
    """
    # Create Redis Client for Pub/Sub
    try:
        redis_client = redis.Redis.from_url(settings.REDIS_URL)
    except Exception:
        redis_client = None

    db: Session = SessionLocal()
    
    publish_log(redis_client, deployment_id, "Uploading", "Starting deployment job...")
    
    try:
        # 1. Fetch deployment & project details
        deployment = crud.get_deployment(db, deployment_id)
        if not deployment:
            raise ValueError(f"Deployment {deployment_id} not found.")
        
        project = deployment.project
        user = project.owner
        
        # Get tokens (check project-specific overrides first)
        github_token = decrypt_value(project.github_token) or decrypt_value(user.github_token) or settings.GITHUB_GLOBAL_TOKEN
        vercel_token = decrypt_value(project.vercel_token) or decrypt_value(user.vercel_token) or settings.VERCEL_GLOBAL_TOKEN
        vercel_team_id = project.vercel_team_id
        
        if not github_token:
            raise ValueError("No GitHub token configured. Please connect your GitHub account.")
        if not vercel_token:
            raise ValueError("No Vercel token configured. Please connect your Vercel account.")
            
        # 2. Setup project folder in workspace
        project_workspace = os.path.abspath(os.path.join(settings.PROJECTS_DIR, f"project_{project.id}"))
        if os.path.exists(project_workspace):
            shutil.rmtree(project_workspace)
        os.makedirs(project_workspace, exist_ok=True)
        
        # Extract ZIP or copy local folder
        if zip_path and os.path.exists(zip_path):
            publish_log(redis_client, deployment_id, "Uploading", "Extracting uploaded archive...")
            safe_extract_zip(zip_path, project_workspace)
            # Remove zip file after extraction
            try:
                os.remove(zip_path)
            except Exception:
                pass
        elif local_folder_path and os.path.exists(local_folder_path):
            publish_log(redis_client, deployment_id, "Uploading", f"Copying project from {local_folder_path}...")
            # Copy all files to project_workspace
            for item in os.listdir(local_folder_path):
                s = os.path.join(local_folder_path, item)
                d = os.path.join(project_workspace, item)
                if os.path.isdir(s):
                    shutil.copytree(s, d, dirs_exist_ok=True)
                else:
                    shutil.copy2(s, d)
        else:
            raise ValueError("No project source provided.")

        # Check if project contains files or single subfolder
        items = os.listdir(project_workspace)
        if len(items) == 1 and os.path.isdir(os.path.join(project_workspace, items[0])):
            # Project was zipped inside a subfolder, let's lift the contents
            subfolder = os.path.join(project_workspace, items[0])
            for item in os.listdir(subfolder):
                shutil.move(os.path.join(subfolder, item), os.path.join(project_workspace, item))
            shutil.rmtree(subfolder)

        publish_log(redis_client, deployment_id, "Uploading", "Project files staging complete.")

        # 3. Detect Framework
        publish_log(redis_client, deployment_id, "Uploading", "Analyzing framework type...")
        detector_result = detect_framework(project_workspace)
        framework = detector_result["framework"]
        publish_log(redis_client, deployment_id, "Uploading", f"Detected framework: {framework.upper()}")
        
        # Update project framework
        crud.update_project(db, project.id, {"framework": framework})

        # 4. GitHub Operations (Create Repo & Push Code)
        github_service = GitHubService(github_token)
        repo_name = project.github_repo_name or f"deploy-{project.name.lower().replace(' ', '-')}-{int(time.time())}"
        
        # Retrieve GitHub username
        publish_log(redis_client, deployment_id, "Creating Repo", "Connecting to GitHub...")
        github_user = github_service.get_user()
        owner_name = github_user["login"]
        
        # Create GitHub repo if it doesn't exist
        repo_url = project.github_repo_url
        if not repo_url:
            publish_log(redis_client, deployment_id, "Creating Repo", f"Creating private GitHub repository: {owner_name}/{repo_name}...")
            repo_info = github_service.create_repository(repo_name, private=True)
            repo_url = repo_info["repo_url"]
            repo_name = repo_info["repo_name"]
            # Save GitHub repo info to Project
            crud.update_project(db, project.id, {
                "github_repo_url": repo_url,
                "github_repo_name": repo_name,
                "github_id": repo_info["github_id"]
            })
            publish_log(redis_client, deployment_id, "Creating Repo", f"GitHub repository created successfully: {repo_url}")
        else:
            publish_log(redis_client, deployment_id, "Creating Repo", f"Using existing GitHub repository: {repo_name}")
            
        # Git Push
        publish_log(redis_client, deployment_id, "Pushing Code", "Initializing local Git repository...")
        git_utils.git_init(project_workspace)
        
        publish_log(redis_client, deployment_id, "Pushing Code", "Staging files...")
        git_utils.git_add_all(project_workspace)
        
        publish_log(redis_client, deployment_id, "Pushing Code", "Committing files...")
        commit_message = deployment.commit_message or "Initial Commit from Auto Deploy Platform"
        git_utils.git_commit(project_workspace, commit_message)
        
        # Find commit hash
        try:
            commit_hash = git_utils.run_git_command(["git", "rev-parse", "HEAD"], cwd=project_workspace)
            crud.update_deployment(db, deployment_id, {"commit_hash": commit_hash})
        except Exception:
            commit_hash = "main"

        publish_log(redis_client, deployment_id, "Pushing Code", f"Pushing source code to branch 'main'...")
        git_utils.git_push(project_workspace, repo_url, github_token, branch="main")
        publish_log(redis_client, deployment_id, "Pushing Code", "Source code successfully pushed to GitHub.")

        # 5. Vercel Operations
        vercel_service = VercelService(vercel_token, team_id=vercel_team_id)
        vercel_proj_name = project.vercel_project_name or f"deploy-{project.name.lower().replace(' ', '-')}"
        
        # Format repo full name (e.g. "username/reponame")
        github_full_repo = f"{owner_name}/{repo_name}"

        # Fetch environment variables for the project to inject into Vercel
        env_vars = crud.get_env_vars_dict(db, project.id)

        # Create/Link Vercel project
        vercel_project_id = project.vercel_project_id
        if not vercel_project_id:
            publish_log(redis_client, deployment_id, "Creating Vercel Project", f"Creating project on Vercel: {vercel_proj_name}...")
            vercel_proj = vercel_service.create_project(vercel_proj_name, github_full_repo, framework, env_vars)
            vercel_project_id = vercel_proj["id"]
            vercel_proj_name = vercel_proj["name"]
            
            # Save Vercel project info to Project in DB
            crud.update_project(db, project.id, {
                "vercel_project_id": vercel_project_id,
                "vercel_project_name": vercel_proj_name
            })
            publish_log(redis_client, deployment_id, "Creating Vercel Project", "Vercel project linked successfully.")
        else:
            publish_log(redis_client, deployment_id, "Creating Vercel Project", f"Using existing Vercel project: {vercel_proj_name}")
            
        # Configure Build settings
        build_settings = {
            "build_command": detector_result["build_command"],
            "output_directory": detector_result["output_directory"],
            "install_command": detector_result["install_command"]
        }
        publish_log(redis_client, deployment_id, "Creating Vercel Project", "Applying framework build configurations...")
        vercel_service.configure_project_build(vercel_project_id, build_settings)

        # 6. Deploy Project
        publish_log(redis_client, deployment_id, "Deploying", "Triggering Vercel deployment...")
        vercel_deploy = vercel_service.create_deployment(vercel_proj_name, github_full_repo, branch="main")
        vercel_deploy_id = vercel_deploy["deployment_id"]
        
        crud.update_deployment(db, deployment_id, {
            "vercel_deployment_id": vercel_deploy_id,
            "deployment_url": f"https://{vercel_deploy['url']}"
        })
        publish_log(redis_client, deployment_id, "Deploying", f"Vercel Deployment ID: {vercel_deploy_id}")

        # 7. Poll and Stream Logs
        publish_log(redis_client, deployment_id, "Building", "Building project on Vercel...")
        
        # Start streaming build logs in a separate flow or process
        # Vercel takes some time, so we stream logs and monitor the readiness status
        is_completed = False
        attempts = 0
        max_attempts = 150 # 5 minutes max polling
        
        # Create generator to stream build logs
        log_generator = vercel_service.stream_build_logs(vercel_deploy_id)
        
        # We poll status and stream logs until Vercel completes
        while not is_completed and attempts < max_attempts:
            status_data = vercel_service.get_deployment_status(vercel_deploy_id)
            current_status = status_data["status"]
            deploy_url = f"https://{status_data['url']}"
            
            # Read whatever log lines are available
            try:
                # We consume some items from the stream generator
                log_line = next(log_generator)
                if log_line:
                    publish_log(redis_client, deployment_id, "Building", f"[Vercel Build] {log_line}")
            except StopIteration:
                pass
            except Exception as le:
                print(f"Log stream read exception: {le}")

            if current_status == "READY":
                is_completed = True
                publish_log(redis_client, deployment_id, "Ready", "Build succeeded! Site is live.")
                crud.update_deployment(db, deployment_id, {
                    "status": "Ready",
                    "deployment_url": deploy_url
                })
            elif current_status in ("ERROR", "FAILED"):
                is_completed = True
                publish_log(redis_client, deployment_id, "Failed", "Vercel build failed. Check Vercel dashboard logs.")
                crud.update_deployment(db, deployment_id, {"status": "Failed"})
                raise Exception("Vercel deployment failed.")
            elif current_status == "CANCELED":
                is_completed = True
                publish_log(redis_client, deployment_id, "Failed", "Deployment was canceled on Vercel.")
                crud.update_deployment(db, deployment_id, {"status": "Failed"})
                raise Exception("Vercel deployment was canceled.")
                
            time.sleep(2)
            attempts += 1

        if not is_completed:
            publish_log(redis_client, deployment_id, "Failed", "Build timed out (exceeded 5 minutes).")
            crud.update_deployment(db, deployment_id, {"status": "Failed"})

    except Exception as e:
        error_msg = f"Deployment failed: {str(e)}"
        print(error_msg)
        publish_log(redis_client, deployment_id, "Failed", error_msg)
        crud.update_deployment(db, deployment_id, {"status": "Failed"})
    finally:
        db.close()
