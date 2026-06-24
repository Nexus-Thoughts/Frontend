import os
from pydantic_settings import BaseSettings
from cryptography.fernet import Fernet

class Settings(BaseSettings):
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./deployments.db")
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    
    # Secret keys
    JWT_SECRET: str = os.getenv("JWT_SECRET", "super-secret-jwt-key-change-in-production")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    
    # Encryption key for tokens and env vars. Must be a valid Fernet key.
    # We generate a random one if not set in environment.
    ENCRYPTION_KEY: str = os.getenv("ENCRYPTION_KEY", "")
    
    # Optional global API tokens
    GITHUB_GLOBAL_TOKEN: str = os.getenv("GITHUB_GLOBAL_TOKEN", "")
    VERCEL_GLOBAL_TOKEN: str = os.getenv("VERCEL_GLOBAL_TOKEN", "")
    
    # Supabase Authentication
    SUPABASE_JWT_SECRET: str = os.getenv("SUPABASE_JWT_SECRET", "")
    
    # Upload and workspace settings
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "./workspace/uploads")
    PROJECTS_DIR: str = os.getenv("PROJECTS_DIR", "./workspace/projects")
    
    class Config:
        env_file = ".env"
        extra = "ignore"

# Ensure the upload and workspace dirs exist
settings = Settings()

# Setup encryption key
if not settings.ENCRYPTION_KEY:
    # Use a stable default key for local development to prevent losing decrypted tokens on restart
    settings.ENCRYPTION_KEY = "8V3sC7sV0JmP2_hOQG4_Jz77Q9m5S1eO3dF7bH5vM0o="

os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
os.makedirs(settings.PROJECTS_DIR, exist_ok=True)
