import os
import json
import yaml
from typing import Dict, Any

def detect_framework(project_path: str) -> Dict[str, Any]:
    """
    Scans project_path and returns framework details: name, build command, and output directory.
    Supported frameworks: Next.js, React, Vue, Angular, Flutter Web, Node.js, Python, Static HTML.
    """
    # Default values (Static HTML or Unknown)
    result = {
        "framework": "static",
        "build_command": "",
        "install_command": "",
        "output_directory": "."
    }

    # 1. Check for package.json (Node/JS projects)
    package_json_path = os.path.join(project_path, "package.json")
    if os.path.exists(package_json_path):
        try:
            with open(package_json_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                
            deps = data.get("dependencies", {})
            dev_deps = data.get("devDependencies", {})
            all_deps = {**deps, **dev_deps}
            
            result["install_command"] = "npm install"
            
            if "next" in all_deps:
                result["framework"] = "nextjs"
                result["build_command"] = "npm run build"
                result["output_directory"] = ".next"
            elif "react" in all_deps:
                result["framework"] = "react"
                result["build_command"] = "npm run build"
                result["output_directory"] = "dist" # Vite default, or build (CRA)
                # Check for public/index.html vs dist/index.html
                if os.path.exists(os.path.join(project_path, "public")):
                    # Likely CRA
                    result["output_directory"] = "build"
            elif "vue" in all_deps:
                result["framework"] = "vue"
                result["build_command"] = "npm run build"
                result["output_directory"] = "dist"
            elif "@angular/core" in all_deps:
                result["framework"] = "angular"
                result["build_command"] = "npm run build"
                result["output_directory"] = "dist"
            else:
                result["framework"] = "nodejs"
                # Check if build script exists
                if "build" in data.get("scripts", {}):
                    result["build_command"] = "npm run build"
                else:
                    result["build_command"] = ""
                result["output_directory"] = "."
                
            return result
        except Exception:
            # Fall through if JSON is malformed
            pass

    # 2. Check for pubspec.yaml (Flutter)
    pubspec_path = os.path.join(project_path, "pubspec.yaml")
    if os.path.exists(pubspec_path):
        try:
            with open(pubspec_path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f)
            if "flutter" in data.get("dependencies", {}):
                return {
                    "framework": "flutter",
                    "build_command": "flutter build web",
                    "install_command": "flutter pub get",
                    "output_directory": "build/web"
                }
        except Exception:
            pass

    # 3. Check for Python requirements
    requirements_path = os.path.join(project_path, "requirements.txt")
    pyproject_path = os.path.join(project_path, "pyproject.toml")
    pipfile_path = os.path.join(project_path, "Pipfile")
    
    if os.path.exists(requirements_path) or os.path.exists(pyproject_path) or os.path.exists(pipfile_path):
        return {
            "framework": "python",
            "build_command": "",
            "install_command": "pip install -r requirements.txt" if os.path.exists(requirements_path) else "pip install .",
            "output_directory": "."
        }

    # 4. Check for Static HTML
    index_html_path = os.path.join(project_path, "index.html")
    if os.path.exists(index_html_path):
        return {
            "framework": "static",
            "build_command": "",
            "install_command": "",
            "output_directory": "."
        }

    # Default fallback
    return result
