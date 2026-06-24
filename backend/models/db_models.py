from sqlalchemy import Column, Integer, String, Text, ForeignKey, DateTime, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from backend.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=True)  # Nullable for Supabase-only users
    supabase_uid = Column(String, unique=True, index=True, nullable=True)  # Supabase Auth UUID
    github_token = Column(Text, nullable=True) # Encrypted
    vercel_token = Column(Text, nullable=True) # Encrypted
    
    projects = relationship("Project", back_populates="owner", cascade="all, delete-orphan")

class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True, nullable=False)
    framework = Column(String, nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # GitHub integration data
    github_repo_url = Column(String, nullable=True)
    github_repo_name = Column(String, nullable=True)
    github_id = Column(String, nullable=True)
    
    # Vercel integration data
    vercel_project_id = Column(String, nullable=True)
    vercel_project_name = Column(String, nullable=True)
    
    # Project-specific credentials overrides (encrypted)
    github_token = Column(Text, nullable=True)
    vercel_token = Column(Text, nullable=True)
    vercel_team_id = Column(String, nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    owner = relationship("User", back_populates="projects")
    deployments = relationship("Deployment", back_populates="project", cascade="all, delete-orphan")
    env_vars = relationship("EnvVar", back_populates="project", cascade="all, delete-orphan")

class Deployment(Base):
    __tablename__ = "deployments"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    
    commit_hash = Column(String, nullable=True)
    commit_message = Column(String, nullable=True)
    vercel_deployment_id = Column(String, nullable=True)
    deployment_url = Column(String, nullable=True)
    
    # States: Queued, Uploading, Creating Repo, Pushing Code, Creating Vercel Project, Building, Deploying, Ready, Failed
    status = Column(String, default="Queued", nullable=False)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    
    logs = Column(Text, default="", nullable=False) # JSON or Text logs
    
    project = relationship("Project", back_populates="deployments")

class EnvVar(Base):
    __tablename__ = "env_vars"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    key = Column(String, nullable=False)
    value = Column(Text, nullable=False) # Encrypted value
    
    project = relationship("Project", back_populates="env_vars")
