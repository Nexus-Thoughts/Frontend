import asyncio
import os
import json
import redis
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, BackgroundTasks
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
from backend.database import get_db
from backend.repositories import crud
from backend.api.auth import get_current_user
from backend.models import db_models
from backend.config import settings
from backend.workers.celery_worker import run_deployment_flow
from backend.services.vercel_service import VercelService
from backend.utils.security import decrypt_value

router = APIRouter(prefix="/api/deployments", tags=["deployments"])

# Pydantic Schemas
class DeploymentResponse(BaseModel):
    id: int
    project_id: int
    commit_hash: Optional[str]
    commit_message: Optional[str]
    vercel_deployment_id: Optional[str]
    deployment_url: Optional[str]
    status: str
    created_at: str
    completed_at: Optional[str]
    logs: str

    class Config:
        from_attributes = True

@router.get("/project/{project_id}", response_model=List[DeploymentResponse])
def get_project_deployments(
    project_id: int,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    project = crud.get_project(db, project_id)
    if not project or project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Project not found")
        
    deploys = crud.get_deployments_by_project(db, project_id)
    return [
        DeploymentResponse(
            id=d.id,
            project_id=d.project_id,
            commit_hash=d.commit_hash,
            commit_message=d.commit_message,
            vercel_deployment_id=d.vercel_deployment_id,
            deployment_url=d.deployment_url,
            status=d.status,
            created_at=d.created_at.isoformat(),
            completed_at=d.completed_at.isoformat() if d.completed_at else None,
            logs=d.logs
        ) for d in deploys
    ]

@router.get("/{deployment_id}", response_model=DeploymentResponse)
def get_deployment_details(
    deployment_id: int,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    deploy = crud.get_deployment(db, deployment_id)
    if not deploy or deploy.project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Deployment not found")
        
    return DeploymentResponse(
        id=deploy.id,
        project_id=deploy.project_id,
        commit_hash=deploy.commit_hash,
        commit_message=deploy.commit_message,
        vercel_deployment_id=deploy.vercel_deployment_id,
        deployment_url=deploy.deployment_url,
        status=deploy.status,
        created_at=deploy.created_at.isoformat(),
        completed_at=deploy.completed_at.isoformat() if deploy.completed_at else None,
        logs=deploy.logs
    )

@router.post("/{deployment_id}/retry")
def retry_deployment(
    deployment_id: int,
    background_tasks: BackgroundTasks,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    old_deploy = crud.get_deployment(db, deployment_id)
    if not old_deploy or old_deploy.project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Deployment not found")
        
    project = old_deploy.project
    
    # Create a new deployment referencing the same source code
    project_workspace = os.path.abspath(os.path.join(settings.PROJECTS_DIR, f"project_{project.id}"))
    if not os.path.exists(project_workspace):
        raise HTTPException(status_code=400, detail="Local project cache has been cleaned up. Please upload the project files again.")
        
    new_deploy_data = {
        "commit_hash": old_deploy.commit_hash,
        "commit_message": f"Retry: {old_deploy.commit_message or 'Initial Commit'}"
    }
    
    new_deploy = crud.create_deployment(db, project.id, new_deploy_data)
    
    try:
        run_deployment_flow.delay(new_deploy.id, local_folder_path=project_workspace)
    except Exception as e:
        print(f"Celery error: {e}, falling back to thread")
        background_tasks.add_task(run_deployment_flow, new_deploy.id, local_folder_path=project_workspace)
        
    return {"success": True, "deployment_id": new_deploy.id}

@router.post("/{deployment_id}/rollback")
def rollback_deployment(
    deployment_id: int,
    current_user: db_models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    target_deploy = crud.get_deployment(db, deployment_id)
    if not target_deploy or target_deploy.project.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Deployment not found")
        
    if target_deploy.status != "Ready":
        raise HTTPException(status_code=400, detail="Cannot rollback to an unsuccessful deployment")
        
    project = target_deploy.project
    vercel_token = decrypt_value(current_user.vercel_token) or settings.VERCEL_GLOBAL_TOKEN
    
    if not vercel_token:
        raise HTTPException(status_code=400, detail="Vercel token is not configured")
        
    # Promote deployment using Vercel API
    vercel_service = VercelService(vercel_token)
    try:
        # Vercel endpoint: POST /v10/projects/{projectId}/promote/{deploymentId}
        import httpx
        url = f"https://api.vercel.com/v10/projects/{project.vercel_project_id}/promote/{target_deploy.vercel_deployment_id}"
        headers = {"Authorization": f"Bearer {vercel_token}"}
        
        with httpx.Client() as client:
            response = client.post(url, headers=headers)
            if response.status_code not in (200, 201):
                raise Exception(f"Vercel Promote API returned {response.status_code}: {response.text}")
                
        # Create a new deployment in our DB to log the Rollback action
        rollback_deploy = crud.create_deployment(db, project.id, {
            "commit_hash": target_deploy.commit_hash,
            "commit_message": f"Rollback to deployment #{target_deploy.id}"
        })
        crud.update_deployment(db, rollback_deploy.id, {
            "status": "Ready",
            "deployment_url": target_deploy.deployment_url,
            "logs": f"Rollback initiated. Promoted Vercel Deployment {target_deploy.vercel_deployment_id} to Production."
        })
        
        return {"success": True, "deployment_id": rollback_deploy.id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Rollback failed: {str(e)}")

# Feature 5: Real-Time WebSockets log streaming
@router.websocket("/{deployment_id}/logs")
async def websocket_endpoint(websocket: WebSocket, deployment_id: int, db: Session = Depends(get_db)):
    await websocket.accept()
    
    # 1. Fetch deployment
    deploy = crud.get_deployment(db, deployment_id)
    if not deploy:
        await websocket.send_json({"error": "Deployment not found"})
        await websocket.close()
        return

    # Send current logs
    await websocket.send_json({
        "status": deploy.status,
        "logs": deploy.logs,
        "url": deploy.deployment_url
    })

    # If deployment is finished, we don't need to stream. Just keep connection open or close.
    if deploy.status in ("Ready", "Failed", "Canceled"):
        # Keep open in case they want to see, but send complete signal
        await websocket.send_json({"status": deploy.status, "complete": True})
        try:
            # Keep connection open for heartbeat/pings
            while True:
                await websocket.receive_text()
        except WebSocketDisconnect:
            return

    # Subscribe to Redis Pub/Sub for live logs
    pubsub_thread = None
    try:
        r = redis.Redis.from_url(settings.REDIS_URL)
        pubsub = r.pubsub()
        pubsub.subscribe(f"logs:{deployment_id}")
        
        # Stream messages from Redis
        while True:
            # Check db status in case worker finished but didn't write to pubsub
            db.refresh(deploy)
            
            # Non-blocking check for redis message
            msg = pubsub.get_message(ignore_subscribe_messages=True, timeout=0.5)
            if msg:
                data = json.loads(msg["data"].decode("utf-8"))
                await websocket.send_json({
                    "status": data["status"],
                    "log": data["log"],
                    "timestamp": data["timestamp"]
                })
                if data["status"] in ("Ready", "Failed", "Canceled"):
                    break
            
            if deploy.status in ("Ready", "Failed", "Canceled"):
                await websocket.send_json({"status": deploy.status, "complete": True})
                break
                
            await asyncio.sleep(0.1)
            
    except Exception as e:
        print(f"WS Redis error, falling back to DB polling: {e}")
        # Fallback to polling the DB logs
        last_logs_len = len(deploy.logs)
        while True:
            db.refresh(deploy)
            current_logs = deploy.logs
            if len(current_logs) > last_logs_len:
                new_logs = current_logs[last_logs_len:]
                await websocket.send_json({
                    "status": deploy.status,
                    "log": new_logs,
                    "timestamp": datetime.utcnow().timestamp()
                })
                last_logs_len = len(current_logs)
                
            if deploy.status in ("Ready", "Failed", "Canceled"):
                await websocket.send_json({"status": deploy.status, "complete": True})
                break
            await asyncio.sleep(1.0)
            
    finally:
        try:
            await websocket.close()
        except Exception:
            pass
