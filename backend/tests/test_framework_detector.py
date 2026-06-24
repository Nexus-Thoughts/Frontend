import unittest
import tempfile
import shutil
import os
import json
import yaml
from backend.services.framework_detector import detect_framework

class TestFrameworkDetector(unittest.TestCase):
    def setUp(self):
        # Create a temporary directory for each test
        self.test_dir = tempfile.mkdtemp()

    def tearDown(self):
        # Remove directory after test
        shutil.rmtree(self.test_dir)

    def test_detect_nextjs(self):
        # Create nextjs package.json
        package_data = {
            "dependencies": {
                "next": "^14.0.0",
                "react": "^18.2.0"
            }
        }
        with open(os.path.join(self.test_dir, "package.json"), "w") as f:
            json.dump(package_data, f)
            
        result = detect_framework(self.test_dir)
        self.assertEqual(result["framework"], "nextjs")
        self.assertEqual(result["build_command"], "npm run build")
        self.assertEqual(result["output_directory"], ".next")

    def test_detect_react_vite(self):
        # Create vite react package.json
        package_data = {
            "dependencies": {
                "react": "^18.2.0",
                "react-dom": "^18.2.0"
            },
            "devDependencies": {
                "vite": "^5.0.0"
            }
        }
        with open(os.path.join(self.test_dir, "package.json"), "w") as f:
            json.dump(package_data, f)
            
        result = detect_framework(self.test_dir)
        self.assertEqual(result["framework"], "react")
        self.assertEqual(result["build_command"], "npm run build")
        self.assertEqual(result["output_directory"], "dist")

    def test_detect_vue(self):
        package_data = {
            "dependencies": {
                "vue": "^3.0.0"
            }
        }
        with open(os.path.join(self.test_dir, "package.json"), "w") as f:
            json.dump(package_data, f)
            
        result = detect_framework(self.test_dir)
        self.assertEqual(result["framework"], "vue")
        self.assertEqual(result["build_command"], "npm run build")
        self.assertEqual(result["output_directory"], "dist")

    def test_detect_python_requirements(self):
        # Create requirements.txt
        with open(os.path.join(self.test_dir, "requirements.txt"), "w") as f:
            f.write("fastapi==0.100.0\nuvicorn==0.22.0")
            
        result = detect_framework(self.test_dir)
        self.assertEqual(result["framework"], "python")
        self.assertEqual(result["install_command"], "pip install -r requirements.txt")

    def test_detect_static_html(self):
        # Create index.html
        with open(os.path.join(self.test_dir, "index.html"), "w") as f:
            f.write("<html><body><h1>Hello World</h1></body></html>")
            
        result = detect_framework(self.test_dir)
        self.assertEqual(result["framework"], "static")
        self.assertEqual(result["build_command"], "")
        self.assertEqual(result["output_directory"], ".")

if __name__ == "__main__":
    unittest.main()
