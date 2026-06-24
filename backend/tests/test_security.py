import unittest
from backend.utils.security import hash_password, verify_password, encrypt_value, decrypt_value

class TestSecurityUtils(unittest.TestCase):
    def test_password_hashing(self):
        pwd = "super-secret-password-123"
        hashed = hash_password(pwd)
        
        # Salt and hash should be separated by ':'
        self.assertIn(":", hashed)
        
        # Hashed password should be verifiable
        self.assertTrue(verify_password(pwd, hashed))
        
        # Incorrect passwords should fail validation
        self.assertFalse(verify_password("wrong-password", hashed))

    def test_token_encryption_decryption(self):
        sensitive_token = "ghp_1234567890abcdefghijklmnopqrstuvwxyz"
        
        # Encrypt the token
        encrypted = encrypt_value(sensitive_token)
        self.assertNotEqual(sensitive_token, encrypted)
        
        # Decrypt the token and verify it matches original
        decrypted = decrypt_value(encrypted)
        self.assertEqual(sensitive_token, decrypted)
        
        # Decrypting empty strings should return empty
        self.assertEqual(decrypt_value(""), "")
        self.assertEqual(encrypt_value(""), "")

if __name__ == "__main__":
    unittest.main()
