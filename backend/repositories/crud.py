from sqlalchemy.orm import Session
from datetime import datetime
from typing import List, Dict, Any, Optional
from backend.models import db_models
from backend.utils.security import hash_password, encrypt_value, decrypt_value

# --- User CRUD ---
def get_user(db: Session, user_id: int) -> Optional[db_models.User]:
    return db.query(db_models.User).filter(db_models.User.id == user_id).first()

def get_user_by_username(db: Session, username: str) -> Optional[db_models.User]:
    return db.query(db_models.User).filter(db_models.User.username == username).first()

def create_user(db: Session, user_data: Dict[str, Any]) -> db_models.User:
    hashed_pwd = hash_password(user_data["password"])
    db_user = db_models.User(
        username=user_data["username"],
        hashed_password=hashed_pwd,
        github_token=encrypt_value(user_data.get("github_token", "")),
        vercel_token=encrypt_value(user_data.get("vercel_token", ""))
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def update_user_tokens(db: Session, user_id: int, github_token: Optional[str] = None, vercel_token: Optional[str] = None) -> db_models.User:
    db_user = get_user(db, user_id)
    if not db_user:
        raise ValueError("User not found")
    if github_token is not None:
        db_user.github_token = encrypt_value(github_token)
    if vercel_token is not None:
        db_user.vercel_token = encrypt_value(vercel_token)
    db.commit()
    db.refresh(db_user)
    return db_user

def get_user_by_supabase_uid(db: Session, supabase_uid: str) -> Optional[db_models.User]:
    """Look up a local user by their Supabase Auth UUID."""
    return db.query(db_models.User).filter(db_models.User.supabase_uid == supabase_uid).first()

def create_supabase_user(db: Session, supabase_uid: str, email: str) -> db_models.User:
    """Just-in-Time provision a local user record from a Supabase Auth session.
    Uses the email prefix as the username, deduplicating if needed."""
    base_username = email.split("@")[0] if email else f"user_{supabase_uid[:8]}"
    username = base_username
    counter = 1
    while db.query(db_models.User).filter(db_models.User.username == username).first():
        username = f"{base_username}_{counter}"
        counter += 1
    db_user = db_models.User(
        username=username,
        hashed_password=None,
        supabase_uid=supabase_uid,
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

# --- Project CRUD ---
def get_project(db: Session, project_id: int) -> Optional[db_models.Project]:
    return db.query(db_models.Project).filter(db_models.Project.id == project_id).first()

def get_projects_by_user(db: Session, user_id: int) -> List[db_models.Project]:
    return db.query(db_models.Project).filter(db_models.Project.user_id == user_id).all()

def create_project(db: Session, user_id: int, project_data: Dict[str, Any]) -> db_models.Project:
    db_project = db_models.Project(
        name=project_data["name"],
        framework=project_data.get("framework", "static"),
        user_id=user_id,
        github_repo_url=project_data.get("github_repo_url"),
        github_repo_name=project_data.get("github_repo_name"),
        github_id=project_data.get("github_id"),
        vercel_project_id=project_data.get("vercel_project_id"),
        vercel_project_name=project_data.get("vercel_project_name"),
        github_token=encrypt_value(project_data["github_token"]) if project_data.get("github_token") else None,
        vercel_token=encrypt_value(project_data["vercel_token"]) if project_data.get("vercel_token") else None,
        vercel_team_id=project_data.get("vercel_team_id")
    )
    db.add(db_project)
    db.commit()
    db.refresh(db_project)
    return db_project

def update_project(db: Session, project_id: int, updates: Dict[str, Any]) -> db_models.Project:
    db_project = get_project(db, project_id)
    if not db_project:
        raise ValueError("Project not found")
    for key, val in updates.items():
        if key in ("github_token", "vercel_token"):
            if val is not None:
                val = encrypt_value(val) if val else None
        if hasattr(db_project, key):
            setattr(db_project, key, val)
    db.commit()
    db.refresh(db_project)
    return db_project

def delete_project(db: Session, project_id: int) -> bool:
    db_project = get_project(db, project_id)
    if db_project:
        db.delete(db_project)
        db.commit()
        return True
    return False

# --- Deployment CRUD ---
def get_deployment(db: Session, deployment_id: int) -> Optional[db_models.Deployment]:
    return db.query(db_models.Deployment).filter(db_models.Deployment.id == deployment_id).first()

def get_deployments_by_project(db: Session, project_id: int) -> List[db_models.Deployment]:
    return db.query(db_models.Deployment).filter(db_models.Deployment.project_id == project_id).order_by(db_models.Deployment.created_at.desc()).all()

def create_deployment(db: Session, project_id: int, data: Dict[str, Any]) -> db_models.Deployment:
    db_deploy = db_models.Deployment(
        project_id=project_id,
        commit_hash=data.get("commit_hash"),
        commit_message=data.get("commit_message", "Initial Deployment"),
        status="Queued",
        logs=""
    )
    db.add(db_deploy)
    db.commit()
    db.refresh(db_deploy)
    return db_deploy

def update_deployment(db: Session, deployment_id: int, updates: Dict[str, Any]) -> db_models.Deployment:
    db_deploy = get_deployment(db, deployment_id)
    if not db_deploy:
        raise ValueError("Deployment not found")
    for key, val in updates.items():
        if hasattr(db_deploy, key):
            setattr(db_deploy, key, val)
    if "status" in updates and updates["status"] in ("Ready", "Failed", "Canceled"):
        db_deploy.completed_at = datetime.utcnow()
    db.commit()
    db.refresh(db_deploy)
    return db_deploy

def append_deployment_log(db: Session, deployment_id: int, log_line: str) -> db_models.Deployment:
    db_deploy = get_deployment(db, deployment_id)
    if not db_deploy:
        raise ValueError("Deployment not found")
    # Append line with a newline
    timestamp = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    formatted_line = f"[{timestamp}] {log_line}\n"
    db_deploy.logs = (db_deploy.logs or "") + formatted_line
    db.commit()
    db.refresh(db_deploy)
    return db_deploy

# --- EnvVar CRUD ---
def get_env_vars(db: Session, project_id: int) -> List[db_models.EnvVar]:
    return db.query(db_models.EnvVar).filter(db_models.EnvVar.project_id == project_id).all()

def get_env_vars_dict(db: Session, project_id: int) -> Dict[str, str]:
    db_vars = get_env_vars(db, project_id)
    return {v.key: decrypt_value(v.value) for v in db_vars}

def set_env_vars(db: Session, project_id: int, env_vars: Dict[str, str]) -> List[db_models.EnvVar]:
    # Delete existing variables first
    db.query(db_models.EnvVar).filter(db_models.EnvVar.project_id == project_id).delete()
    
    # Write new variables
    db_vars = []
    for k, v in env_vars.items():
        db_var = db_models.EnvVar(
            project_id=project_id,
            key=k,
            value=encrypt_value(v)
        )
        db.add(db_var)
        db_vars.append(db_var)
    db.commit()
    return db_vars
