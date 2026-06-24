import os
import shutil
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional, Dict
from backend.database import get_db
from backend.repositories import crud
from backend.api.auth import get_current_user
from backend.models import db_models
from backend.config import settings
from backend.workers.celery_worker import run_deployment_flow
from backend.services.framework_detector import detect_framework

router = APIRouter(prefix="/api/projects", tags=["projects"])

# Pydantic Schemas
class ProjectResponse(BaseModel):
    id: int
    name: str
    framework: Optional[str]
    github_repo_url: Optional[str]
    github_repo_name: Optional[str]
    vercel_project_id: Optional[str]
    vercel_project_name: Optional[str]
    created_at: str
    has_custom_github_token: bool
    has_custom_vercel_token: bool
    vercel_team_id: Optional[str]

    class Config:
        from_attributes = True

class ProjectCreate(BaseModel):
    name: str
    framework: Optional[str] = "static"
    github_token: Optional[str] = None
    vercel_token: Optional[str] = None
    vercel_team_id: Optional[str] = None

class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    github_token: Optional[str] = None
    vercel_token: Optional[str] = None
    vercel_team_id: Optional[str] = None

class EnvVarRequest(BaseModel):
    env_vars: Dict[str, str]

class EnvVarResponse(BaseModel):
    key: str
    value: str # Masked e.g. "••••••••"

# Helper for triggering deployments
def trigger_deployment(
    db: Session,
    project_id: int,
    background_tasks: BackgroundTasks,
    zip_path: Optional[str] = None,
    local_folder_path: Optional[str] = None,
    commit_message: Optional[str] = "Initial Commit"
):
    # 1. Create a deployment entry
    deploy_data = {
        "commit_hash": "",
        "commit_message": commit_message
    }
    deployment = crud.create_deployment(db, project_id, deploy_data)
    
    # 2. Trigger worker
    # We attempt Celery. If celery broker is unavailable or celery is not running, 
    # we run it as a FastAPI background task to ensure it functions without Celery setup.
    try:
        run_deployment_flow.delay(deployment.id, zip_path=zip_path, local_folder_path=local_folder_path)
    except Exception as e:
        print(f"Celery failed to queue task, falling back to local background thread: {e}")
        # Run directly in background task thread
        background_tasks.add_task(
            run_deployment_flow,
            deployment.id,
            zip_path=zip_path,
            local_folder_path=local_folder_path
        )
        
    return deployment

@router.get("", response_model=List[ProjectResponse])
def list_projects(
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    projects = crud.get_projects_by_user(db, current_user.id)
    return [
        ProjectResponse(
            id=p.id,
            name=p.name,
            framework=p.framework,
            github_repo_url=p.github_repo_url,
            github_repo_name=p.github_repo_name,
            vercel_project_id=p.vercel_project_id,
            vercel_project_name=p.vercel_project_name,
            created_at=p.created_at.isoformat(),
            has_custom_github_token=bool(p.github_token),
            has_custom_vercel_token=bool(p.vercel_token),
            vercel_team_id=p.vercel_team_id
        ) for p in projects
    ]

@router.post("", response_model=ProjectResponse)
def create_project(
    project_in: ProjectCreate,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    proj = crud.create_project(db, current_user.id, project_in.dict())
    return ProjectResponse(
        id=proj.id,
        name=proj.name,
        framework=proj.framework,
        github_repo_url=proj.github_repo_url,
        github_repo_name=proj.github_repo_name,
        vercel_project_id=proj.vercel_project_id,
        vercel_project_name=proj.vercel_project_name,
        created_at=proj.created_at.isoformat(),
        has_custom_github_token=bool(proj.github_token),
        has_custom_vercel_token=bool(proj.vercel_token),
        vercel_team_id=proj.vercel_team_id
    )

@router.get("/{project_id}", response_model=ProjectResponse)
def get_project_details(
    project_id: int,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    project = crud.get_project(db, project_id)
    if not project or project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Project not found")
        
    return ProjectResponse(
        id=project.id,
        name=project.name,
        framework=project.framework,
        github_repo_url=project.github_repo_url,
        github_repo_name=project.github_repo_name,
        vercel_project_id=project.vercel_project_id,
        vercel_project_name=project.vercel_project_name,
        created_at=project.created_at.isoformat(),
        has_custom_github_token=bool(project.github_token),
        has_custom_vercel_token=bool(project.vercel_token),
        vercel_team_id=project.vercel_team_id
    )

@router.patch("/{project_id}", response_model=ProjectResponse)
def update_project_settings(
    project_id: int,
    project_in: ProjectUpdate,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    project = crud.get_project(db, project_id)
    if not project or project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Project not found")
        
    updates = project_in.dict(exclude_unset=True)
    
    # Do not overwrite with mask placeholders
    if "github_token" in updates and updates["github_token"] == "••••••••":
        updates.pop("github_token")
    if "vercel_token" in updates and updates["vercel_token"] == "••••••••":
        updates.pop("vercel_token")
        
    proj = crud.update_project(db, project_id, updates)
    return ProjectResponse(
        id=proj.id,
        name=proj.name,
        framework=proj.framework,
        github_repo_url=proj.github_repo_url,
        github_repo_name=proj.github_repo_name,
        vercel_project_id=proj.vercel_project_id,
        vercel_project_name=proj.vercel_project_name,
        created_at=proj.created_at.isoformat(),
        has_custom_github_token=bool(proj.github_token),
        has_custom_vercel_token=bool(proj.vercel_token),
        vercel_team_id=proj.vercel_team_id
    )

@router.delete("/{project_id}")
def delete_project(
    project_id: int,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    project = crud.get_project(db, project_id)
    if not project or project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Delete local project files from workspace
    project_workspace = os.path.join(settings.PROJECTS_DIR, f"project_{project.id}")
    if os.path.exists(project_workspace):
        try:
            shutil.rmtree(project_workspace)
        except Exception:
            pass

    crud.delete_project(db, project_id)
    return {"success": True, "message": "Project deleted successfully"}

# Feature 1: Project Upload API
@router.post("/{project_id}/deploy-zip")
def deploy_zip(
    project_id: int,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    commit_message: Optional[str] = Form("Initial Zip Upload"),
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    project = crud.get_project(db, project_id)
    if not project or project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Project not found")
        
    # File validation
    if not file.filename.endswith(".zip"):
        raise HTTPException(status_code=400, detail="Only ZIP files are supported.")
        
    # Limit size to 2GB
    MAX_SIZE = 2048 * 1024 * 1024
    size = 0
    temp_zip_name = f"{uuid.uuid4()}-{file.filename}"
    temp_zip_path = os.path.join(settings.UPLOAD_DIR, temp_zip_name)
    
    try:
        with open(temp_zip_path, "wb") as buffer:
            while chunk := file.file.read(8192):
                size += len(chunk)
                if size > MAX_SIZE:
                    raise HTTPException(status_code=400, detail="File too large. Maximum size is 2GB.")
                buffer.write(chunk)
    except HTTPException:
        if os.path.exists(temp_zip_path):
            os.remove(temp_zip_path)
        raise
    except Exception as e:
        if os.path.exists(temp_zip_path):
            os.remove(temp_zip_path)
        raise HTTPException(status_code=500, detail=f"Failed to save zip upload: {str(e)}")
        
    deployment = trigger_deployment(
        db, 
        project_id, 
        background_tasks, 
        zip_path=temp_zip_path, 
        commit_message=commit_message
    )
    
    return {
        "success": True, 
        "deployment_id": deployment.id,
        "status": deployment.status
    }

@router.post("/{project_id}/deploy-folder")
def deploy_folder(
    project_id: int,
    background_tasks: BackgroundTasks,
    folder_path: str = Form(...),
    commit_message: Optional[str] = Form("Initial Folder Deploy"),
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    project = crud.get_project(db, project_id)
    if not project or project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Project not found")
        
    # Clean and sanitize local directory path (remove whitespaces and surrounding quotes)
    cleaned_path = folder_path.strip().strip('"').strip("'")
        
    # Validate local directory exists
    if not os.path.exists(cleaned_path) or not os.path.isdir(cleaned_path):
        raise HTTPException(status_code=400, detail=f"Provided directory path '{cleaned_path}' does not exist or is not a folder.")
        
    deployment = trigger_deployment(
        db, 
        project_id, 
        background_tasks, 
        local_folder_path=cleaned_path, 
        commit_message=commit_message
    )
    
    return {
        "success": True, 
        "deployment_id": deployment.id,
        "status": deployment.status
    }

# Feature 2: Framework Detection API (Pre-deploy validation)
@router.post("/detect-framework")
def detect_framework_api(
    folder_path: str = Form(...),
    current_user: db_models.User = Depends(get_current_user)
):
    cleaned_path = folder_path.strip().strip('"').strip("'")
    if not os.path.exists(cleaned_path) or not os.path.isdir(cleaned_path):
        raise HTTPException(status_code=400, detail=f"Invalid folder path: '{cleaned_path}'")
    result = detect_framework(cleaned_path)
    return result

# Feature 7: Environment Variables API
@router.get("/{project_id}/env", response_model=List[EnvVarResponse])
def get_env_variables(
    project_id: int,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    project = crud.get_project(db, project_id)
    if not project or project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Project not found")
        
    db_vars = crud.get_env_vars(db, project_id)
    return [
        EnvVarResponse(key=v.key, value="••••••••")
        for v in db_vars
    ]

@router.post("/{project_id}/env")
def save_env_variables(
    project_id: int,
    payload: EnvVarRequest,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    project = crud.get_project(db, project_id)
    if not project or project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Project not found")
        
    # Process environment variables: if value is masked, reuse old decrypted value
    old_vars = crud.get_env_vars_dict(db, project_id)
    processed_vars = {}
    for k, v in payload.env_vars.items():
        if v == "••••••••" and k in old_vars:
            processed_vars[k] = old_vars[k]
        else:
            processed_vars[k] = v
            
    crud.set_env_vars(db, project_id, processed_vars)
    return {"success": True, "message": "Environment variables saved successfully"}
