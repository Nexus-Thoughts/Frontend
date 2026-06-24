import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { Server, Lock, User, Eye, EyeOff } from "lucide-react";
import { motion } from "framer-motion";

export const Login: React.FC = () => {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const { login, register, isLoading, error, clearError } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (!username || !password) {
      setLocalError("Please fill in all fields");
      return;
    }

    try {
      if (isRegister) {
        await register(username, password);
        // Automatically log in after registration
        await login(username, password);
      } else {
        await login(username, password);
      }
      navigate("/");
    } catch (err: any) {
      // Error is stored in the state, so we handle it there
    }
  };

  const toggleMode = () => {
    setIsRegister(!isRegister);
    setUsername("");
    setPassword("");
    setLocalError(null);
    clearError();
  };

  const displayError = localError || error;

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 relative z-10">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", duration: 0.6 }}
        className="w-full max-w-md glass-card rounded-2xl p-8 shadow-2xl relative overflow-hidden border border-borderColor glow-accent"
      >
        {/* Brand Banner */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-accent flex items-center justify-center mb-4 shadow-lg glow-accent">
            <Server className="w-6 h-6 text-background animate-pulse" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-textPrimary">
            {isRegister ? "Create Developer Account" : "Welcome back to Vercel Deployer"}
          </h2>
          <span className="text-[10px] text-accent font-mono uppercase tracking-widest mt-1">by Colakin</span>
          <p className="text-xs text-textMuted mt-1.5 text-center">
            {isRegister 
              ? "Start deploying your source code to the cloud in seconds." 
              : "Manage your repositories, environments, and deployments."}
          </p>
        </div>

        {displayError && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mb-6 p-3.5 bg-error/10 border border-error/20 text-error rounded-xl text-xs font-mono"
          >
            {displayError}
          </motion.div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Username Input */}
          <div className="space-y-1.5">
            <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">Username</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-textMuted/60 pointer-events-none">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="developer"
                className="w-full pl-10 pr-4 py-2.5 bg-surfaceSecondary/50 border border-borderColor rounded-xl text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none transition-colors"
              />
            </div>
          </div>

          {/* Password Input */}
          <div className="space-y-1.5">
            <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">Password</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-textMuted/60 pointer-events-none">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 bg-surfaceSecondary/50 border border-borderColor rounded-xl text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-textMuted/60 hover:text-textPrimary transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Submit button */}
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 bg-accent text-background font-bold rounded-xl text-sm hover:opacity-90 transition-opacity flex items-center justify-center shadow-lg disabled:opacity-50 mt-2 cursor-pointer"
          >
            {isLoading 
              ? (isRegister ? "Creating account..." : "Signing in...") 
              : (isRegister ? "Register Account" : "Sign In")}
          </motion.button>
        </form>

        {/* Toggle Mode */}
        <div className="mt-8 text-center text-xs text-textMuted border-t border-borderColor/50 pt-5">
          {isRegister ? (
            <span>
              Already have an account?{" "}
              <button onClick={toggleMode} className="text-accent font-semibold hover:underline">
                Sign In
              </button>
            </span>
          ) : (
            <span>
              New to Vercel Deployer?{" "}
              <button onClick={toggleMode} className="text-accent font-semibold hover:underline">
                Create an Account
              </button>
            </span>
          )}
        </div>
      </motion.div>
    </div>
  );
};
