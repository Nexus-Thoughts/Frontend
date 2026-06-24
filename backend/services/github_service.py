import httpx
from typing import Dict, Any, Optional

class GitHubError(Exception):
    pass

class GitHubService:
    def __init__(self, token: str):
        if not token:
            raise GitHubError("GitHub API token is required.")
        self.token = token
        self.headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28"
        }
        self.base_url = "https://api.github.com"

    def get_user(self) -> Dict[str, Any]:
        """Fetches current user profile details from GitHub."""
        try:
            with httpx.Client() as client:
                response = client.get(f"{self.base_url}/user", headers=self.headers)
                if response.status_code != 200:
                    raise GitHubError(f"Failed to fetch user. Status: {response.status_code}, Error: {response.text}")
                return response.json()
        except httpx.RequestError as e:
            raise GitHubError(f"Request to GitHub failed: {str(e)}")

    def create_repository(self, name: str, private: bool = True) -> Dict[str, Any]:
        """Creates a new repository on GitHub."""
        payload = {
            "name": name,
            "private": private,
            "auto_init": False
        }
        try:
            with httpx.Client() as client:
                response = client.post(f"{self.base_url}/user/repos", headers=self.headers, json=payload)
                if response.status_code == 422:
                    # Repo might already exist, handle gracefully or raise
                    raise GitHubError(f"Repository '{name}' already exists or has invalid name.")
                elif response.status_code != 201:
                    raise GitHubError(f"Failed to create repository. Status: {response.status_code}, Error: {response.text}")
                
                data = response.json()
                return {
                    "repo_url": data["clone_url"],
                    "repo_name": data["name"],
                    "repo_owner": data["owner"]["login"],
                    "github_id": str(data["id"])
                }
        except httpx.RequestError as e:
            raise GitHubError(f"Request to GitHub failed: {str(e)}")
            
    def check_repository_exists(self, owner: str, repo_name: str) -> bool:
        """Checks if a repository exists."""
        try:
            with httpx.Client() as client:
                response = client.get(f"{self.base_url}/repos/{owner}/{repo_name}", headers=self.headers)
                return response.status_code == 200
        except httpx.RequestError:
            return False
