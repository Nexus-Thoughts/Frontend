import unittest
from unittest.mock import patch, MagicMock
import subprocess
from backend.utils.git_utils import run_git_command, GitError

class TestGitSecurity(unittest.TestCase):
    @patch("subprocess.run")
    def test_git_token_sanitization_on_error(self, mock_run):
        # Mock subprocess.run to simulate a git command failure
        mock_error = subprocess.CalledProcessError(
            returncode=1,
            cmd=["git", "push"],
            stderr="fatal: Authentication failed for 'https://ghp_MySecretGitHubToken12345@github.com/myuser/myrepo.git/'"
        )
        mock_run.side_effect = mock_error
        
        args = ["git", "push", "origin", "https://ghp_MySecretGitHubToken12345@github.com/myuser/myrepo.git"]
        
        with self.assertRaises(GitError) as context:
            run_git_command(args, cwd=".")
            
        err_msg = str(context.exception)
        
        # Verify that the actual secret token is NOT leaked
        self.assertNotIn("ghp_MySecretGitHubToken12345", err_msg)
        
        # Verify that it has been replaced with '<token>' placeholder
        self.assertIn("<token>", err_msg)
        self.assertIn("Git command failed", err_msg)

if __name__ == "__main__":
    unittest.main()
