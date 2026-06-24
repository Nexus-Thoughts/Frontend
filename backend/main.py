from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.database import engine, Base
from backend.api import auth, projects, deployments
from backend.config import settings

# Initialize Database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Vercel Deployer API by Colakin",
    description="Backend services for project parsing, git pushing, and Vercel deployments.",
    version="1.0.0"
)

# Configure CORS for Frontend local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, configure this specifically
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API Routers
app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(deployments.router)

@app.get("/")
def read_root():
    return {
        "status": "online",
        "service": "Auto Deployment Platform Engine",
        "docs_url": "/docs"
    }

@app.get("/api/health")
def health_check():
    return {"status": "healthy"}
