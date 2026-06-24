from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from backend.database import get_db
from backend.repositories import crud
from backend.utils import security
from backend.models import db_models
from backend.config import settings
import jwt as pyjwt

router = APIRouter(prefix="/api/auth", tags=["auth"])

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")

# Pydantic Schemas
class UserCreate(BaseModel):
    username: str
    password: str
    github_token: Optional[str] = None
    vercel_token: Optional[str] = None

class UserLogin(BaseModel):
    username: str
    password: str

class UserResponse(BaseModel):
    id: int
    username: str
    has_github_token: bool
    has_vercel_token: bool

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse

class TokenUpdate(BaseModel):
    github_token: Optional[str] = None
    vercel_token: Optional[str] = None

# Dependencies
def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> db_models.User:
    """Dual-mode auth: tries Supabase JWT first, falls back to local JWT."""
    
    # --- Attempt 1: Supabase JWT ---
    if settings.SUPABASE_JWT_SECRET:
        try:
            payload = pyjwt.decode(
                token,
                settings.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                audience="authenticated",
            )
            supabase_uid = payload.get("sub")
            email = payload.get("email", "")
            
            if supabase_uid:
                # Look up or JIT-provision local user
                db_user = crud.get_user_by_supabase_uid(db, supabase_uid)
                if not db_user:
                    db_user = crud.create_supabase_user(db, supabase_uid, email)
                return db_user
        except pyjwt.PyJWTError:
            pass  # Not a valid Supabase token — fall through to local auth
    
    # --- Attempt 2: Local custom JWT ---
    payload = security.decode_access_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = payload["sub"]
    db_user = crud.get_user(db, int(user_id))
    if not db_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    return db_user

@router.post("/register", response_model=UserResponse)
def register(user_in: UserCreate, db: Session = Depends(get_db)):
    db_user = crud.get_user_by_username(db, user_in.username)
    if db_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )
    
    user_dict = user_in.dict()
    user = crud.create_user(db, user_dict)
    
    return UserResponse(
        id=user.id,
        username=user.username,
        has_github_token=bool(user.github_token),
        has_vercel_token=bool(user.vercel_token)
    )

@router.post("/login", response_model=TokenResponse)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = crud.get_user_by_username(db, form_data.username)
    if not user or not security.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token = security.create_access_token(data={"sub": str(user.id)})
    
    user_resp = UserResponse(
        id=user.id,
        username=user.username,
        has_github_token=bool(user.github_token),
        has_vercel_token=bool(user.vercel_token)
    )
    
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=user_resp
    )

@router.get("/me", response_model=UserResponse)
def read_users_me(current_user: db_models.User = Depends(get_current_user)):
    return UserResponse(
        id=current_user.id,
        username=current_user.username,
        has_github_token=bool(current_user.github_token),
        has_vercel_token=bool(current_user.vercel_token)
    )

@router.put("/tokens", response_model=UserResponse)
def update_tokens(
    tokens: TokenUpdate, 
    current_user: db_models.User = Depends(get_current_user), 
    db: Session = Depends(get_db)
):
    user = crud.update_user_tokens(
        db, 
        current_user.id, 
        github_token=tokens.github_token, 
        vercel_token=tokens.vercel_token
    )
    return UserResponse(
        id=user.id,
        username=user.username,
        has_github_token=bool(user.github_token),
        has_vercel_token=bool(user.vercel_token)
    )
