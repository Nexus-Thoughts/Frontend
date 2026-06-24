import subprocess
import os
import shutil
import urllib.parse
from typing import Tuple

class GitError(Exception):
    pass

def run_git_command(args: list, cwd: str) -> str:
    """Runs a git command and returns the output or raises a GitError."""
    try:
        # Set environment variables to prevent git prompts from hanging
        env = os.environ.copy()
        env['GIT_TERMINAL_PROMPT'] = '0'
        env['GIT_ASKPASS'] = 'echo'
        
        result = subprocess.run(
            args,
            cwd=cwd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            check=True,
            env=env
        )
        return result.stdout.strip()
    except subprocess.CalledProcessError as e:
        error_msg = e.stderr.strip() or e.stdout.strip() or str(e)
        
        # Sanitize GitHub tokens from arguments to prevent leakage in log outputs
        sanitized_args = []
        for arg in args:
            if "@github.com" in arg:
                parts = arg.split("@github.com")
                sanitized_args.append(f"https://<token>@github.com{parts[1]}")
            else:
                sanitized_args.append(arg)
                
        # Sanitize GitHub tokens from stderr error message
        import re
        error_msg = re.sub(r'https://[^@]+@github\.com', 'https://<token>@github.com', error_msg)
        
        raise GitError(f"Git command failed: {' '.join(sanitized_args)}. Error: {error_msg}")

def git_init(repo_path: str) -> str:
    return run_git_command(["git", "init"], cwd=repo_path)

def git_add_all(repo_path: str) -> str:
    return run_git_command(["git", "add", "."], cwd=repo_path)

def git_commit(repo_path: str, message: str) -> str:
    # Setup standard git user config in this repository if not set globally
    # to avoid "Please tell me who you are" error
    try:
        run_git_command(["git", "config", "user.name", "Auto Deployer"], cwd=repo_path)
        run_git_command(["git", "config", "user.email", "deployer@autodeploy.internal"], cwd=repo_path)
    except Exception:
        pass
    
    return run_git_command(["git", "commit", "-m", message], cwd=repo_path)

def git_push(repo_path: str, remote_url: str, token: str, branch: str = "main") -> str:
    """
    Pushes code to GitHub by inserting the token into the remote URL.
    """
    # Parse the remote URL to inject the token
    # e.g., https://github.com/username/repo.git -> https://<token>@github.com/username/repo.git
    parsed = urllib.parse.urlparse(remote_url)
    if parsed.scheme == "https" and parsed.netloc == "github.com":
        authed_netloc = f"{token}@github.com"
        authed_url = parsed._replace(netloc=authed_netloc).geturl()
    else:
        authed_url = remote_url
        
    # Check if remote already exists, if so delete it first or modify it
    try:
        run_git_command(["git", "remote", "remove", "origin"], cwd=repo_path)
    except Exception:
        pass
        
    run_git_command(["git", "remote", "add", "origin", authed_url], cwd=repo_path)
    
    # Rename current branch to main to match standard Vercel default branch
    try:
        run_git_command(["git", "branch", "-M", branch], cwd=repo_path)
    except Exception:
        pass
        
    return run_git_command(["git", "push", "-u", "origin", branch, "--force"], cwd=repo_path)
