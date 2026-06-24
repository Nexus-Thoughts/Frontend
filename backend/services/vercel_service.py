import httpx
import json
from typing import Dict, Any, Optional, Generator

class VercelError(Exception):
    pass

class VercelService:
    def __init__(self, token: str, team_id: Optional[str] = None):
        if not token:
            raise VercelError("Vercel API token is required.")
        self.token = token
        self.team_id = team_id
        self.headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json"
        }
        self.base_url = "https://api.vercel.com"

    def _get_params(self, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        p = params.copy() if params else {}
        if self.team_id:
            p["teamId"] = self.team_id
        return p

    def create_project(self, name: str, repo_path: str, framework: str, env_vars: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
        """
        Creates a Vercel project and configures its Git repository link.
        """
        params = self._get_params()
        payload = {
            "name": name,
            "framework": framework if framework != "static" else None,
            "gitRepository": {
                "type": "github",
                "repo": repo_path # e.g. "username/repo"
            }
        }
        
        # Inject environment variables if provided
        if env_vars:
            vercel_env = []
            for k, v in env_vars.items():
                vercel_env.append({
                    "key": k,
                    "value": v,
                    "type": "secret", # Stored securely
                    "target": ["production", "preview", "development"]
                })
            payload["environmentVariables"] = vercel_env

        try:
            with httpx.Client() as client:
                response = client.post(
                    f"{self.base_url}/v9/projects",
                    headers=self.headers,
                    params=params,
                    json=payload
                )
                if response.status_code not in (200, 201):
                    raise VercelError(f"Failed to create Vercel project. Status: {response.status_code}, Error: {response.text}")
                return response.json()
        except httpx.RequestError as e:
            raise VercelError(f"Request to Vercel failed: {str(e)}")

    def configure_project_build(self, project_id: str, build_settings: Dict[str, str]) -> Dict[str, Any]:
        """
        Configures build commands and output directories for a project.
        """
        params = self._get_params()
        payload = {}
        if "build_command" in build_settings and build_settings["build_command"]:
            payload["buildCommand"] = build_settings["build_command"]
        if "output_directory" in build_settings and build_settings["output_directory"]:
            payload["outputDirectory"] = build_settings["output_directory"]
        if "install_command" in build_settings and build_settings["install_command"]:
            payload["installCommand"] = build_settings["install_command"]

        if not payload:
            return {}

        try:
            with httpx.Client() as client:
                response = client.patch(
                    f"{self.base_url}/v9/projects/{project_id}",
                    headers=self.headers,
                    params=params,
                    json=payload
                )
                if response.status_code != 200:
                    raise VercelError(f"Failed to configure Vercel build settings. Status: {response.status_code}, Error: {response.text}")
                return response.json()
        except httpx.RequestError as e:
            raise VercelError(f"Request to Vercel failed: {str(e)}")

    def create_deployment(self, project_name: str, repo_path: str, branch: str = "main") -> Dict[str, Any]:
        """
        Deploys the connected Git repository using Vercel POST /v13/deployments.
        """
        params = self._get_params()
        payload = {
            "name": project_name,
            "gitSource": {
                "type": "github",
                "repo": repo_path, # "username/repo"
                "ref": branch
            }
        }
        try:
            with httpx.Client() as client:
                response = client.post(
                    f"{self.base_url}/v13/deployments",
                    headers=self.headers,
                    params=params,
                    json=payload
                )
                if response.status_code not in (200, 201):
                    raise VercelError(f"Failed to trigger Vercel deployment. Status: {response.status_code}, Error: {response.text}")
                data = response.json()
                return {
                    "deployment_id": data["id"],
                    "url": data.get("url", ""),
                    "status": data.get("status", "QUEUED")
                }
        except httpx.RequestError as e:
            raise VercelError(f"Request to Vercel failed: {str(e)}")

    def get_deployment_status(self, deployment_id: str) -> Dict[str, Any]:
        """
        Fetches the status of a specific deployment.
        """
        params = self._get_params()
        try:
            with httpx.Client() as client:
                response = client.get(
                    f"{self.base_url}/v13/deployments/{deployment_id}",
                    headers=self.headers,
                    params=params
                )
                if response.status_code != 200:
                    raise VercelError(f"Failed to get deployment status. Status: {response.status_code}, Error: {response.text}")
                data = response.json()
                return {
                    "status": data.get("readyState", "QUEUED"), # READY, ERROR, BUILDING, QUEUED, CANCELED
                    "url": data.get("url", "")
                }
        except httpx.RequestError as e:
            raise VercelError(f"Request to Vercel failed: {str(e)}")

    def stream_build_logs(self, deployment_id: str) -> Generator[str, None, None]:
        """
        Queries and streams building logs from the Vercel Event Stream.
        Yields log messages as strings.
        """
        params = self._get_params({"follow": "1", "direction": "forward"})
        try:
            # Using httpx.stream to stream lines from Server-Sent Events endpoint
            with httpx.stream(
                "GET",
                f"{self.base_url}/v2/deployments/{deployment_id}/events",
                headers=self.headers,
                params=params,
                timeout=None
            ) as response:
                if response.status_code != 200:
                    yield f"Failed to connect to build log stream (Status {response.status_code})"
                    return
                
                for line in response.iter_lines():
                    if not line:
                        continue
                    try:
                        # Parse SSE format "data: { ... }"
                        if line.startswith("data:"):
                            data_str = line[5:].strip()
                            event_data = json.loads(data_str)
                            
                            # Standard Vercel event has type and text
                            payload = event_data.get("payload", {})
                            text = payload.get("text", "")
                            
                            # Sometimes the text itself is in event_data directly
                            if not text:
                                text = event_data.get("text", "")
                                
                            if text:
                                yield text
                    except Exception:
                        pass
        except Exception as e:
            yield f"Error in log stream: {str(e)}"
