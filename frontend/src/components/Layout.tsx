import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { 
  LayoutDashboard, 
  FolderGit, 
  Settings, 
  LogOut, 
  Terminal, 
  Server, 
  User as UserIcon,
  ChevronRight,
  X,
  KeyRound,
  ShieldCheck
} from "lucide-react";
import { useAuthStore } from "../store/authStore";
import { api } from "../utils/api";

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { user, logout, updateUserTokens } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [showTokenModal, setShowTokenModal] = useState(false);
  const [githubToken, setGithubToken] = useState("");
  const [vercelToken, setVercelToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleSaveTokens = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);

    const payload: any = {};
    if (githubToken.trim()) payload.github_token = githubToken.trim();
    if (vercelToken.trim()) payload.vercel_token = vercelToken.trim();

    if (Object.keys(payload).length === 0) {
      setError("Please enter a token value to update.");
      setSaving(false);
      return;
    }

    try {
      const updatedUser = await api.put("/api/auth/tokens", payload);
      updateUserTokens(updatedUser.has_github_token, updatedUser.has_vercel_token);
      setSuccess(true);
      setGithubToken("");
      setVercelToken("");
      setTimeout(() => {
        setSuccess(false);
        setShowTokenModal(false);
      }, 1500);
    } catch (err: any) {
      setError(err.message || "Failed to update API credentials");
    } finally {
      setSaving(false);
    }
  };

  const navItems = [
    { path: "/", label: "Dashboard", icon: LayoutDashboard },
    { path: "/projects", label: "Projects", icon: FolderGit },
  ];

  const currentPath = location.pathname;

  return (
    <div className="min-h-screen bg-background text-textPrimary flex relative overflow-hidden font-sans">
      {/* Sidebar */}
      <aside className="w-64 border-r border-borderColor bg-surface/75 backdrop-blur-md flex flex-col z-10 shrink-0">
        {/* Brand Logo */}
        <div className="h-16 px-6 border-b border-borderColor flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center glow-accent">
            <Server className="w-4 h-4 text-background" />
          </div>
          <div>
            <h1 className="font-semibold tracking-tight text-sm">Vercel Deployer</h1>
            <span className="text-[10px] text-accent font-mono uppercase tracking-widest">by Colakin</span>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 py-6 space-y-1">
          {navItems.map((item) => {
            const isActive = currentPath === item.path || 
              (item.path !== "/" && currentPath.startsWith(item.path));
            const Icon = item.icon;
            
            return (
              <Link key={item.path} to={item.path}>
                <motion.div
                  whileHover={{ scale: 1.02, x: 4 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 400, damping: 25 }}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-colors relative group ${
                    isActive 
                      ? "bg-accentSoft text-accent border border-accent/20" 
                      : "text-textMuted hover:text-textPrimary hover:bg-white/5 border border-transparent"
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? "text-accent" : "text-textMuted group-hover:text-textPrimary"}`} />
                  <span className="font-medium">{item.label}</span>
                  {isActive && (
                    <motion.div
                      layoutId="activeIndicator"
                      className="absolute right-2 w-1.5 h-1.5 rounded-full bg-accent"
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
                </motion.div>
              </Link>
            );
          })}
          
          <motion.div
            whileHover={{ scale: 1.02, x: 4 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowTokenModal(true)}
            className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm text-textMuted hover:text-textPrimary hover:bg-white/5 border border-transparent cursor-pointer transition-colors"
          >
            <Settings className="w-4 h-4 text-textMuted" />
            <span className="font-medium">API Credentials</span>
          </motion.div>
        </nav>

        {/* User Card & Logout */}
        <div className="p-4 border-t border-borderColor bg-surface/40 flex flex-col gap-3">
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-full bg-borderColor flex items-center justify-center border border-white/5">
              <UserIcon className="w-4 h-4 text-textMuted" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate">{user?.username || "Developer"}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`w-1.5 h-1.5 rounded-full ${user?.has_github_token && user?.has_vercel_token ? "bg-success" : "bg-warning"}`} />
                <span className="text-[10px] text-textMuted truncate">
                  {user?.has_github_token && user?.has_vercel_token ? "Tokens Connected" : "Missing Configuration"}
                </span>
              </div>
            </div>
          </div>
          
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-error/90 hover:text-error hover:bg-error/10 border border-transparent hover:border-error/20 transition-all"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </motion.button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10 overflow-y-auto">
        {/* Topbar header */}
        <header className="h-16 border-b border-borderColor px-8 flex items-center justify-between bg-surface/30 backdrop-blur-md sticky top-0">
          <div className="flex items-center gap-2 text-xs text-textMuted">
            <span className="hover:text-textPrimary cursor-pointer">Platform</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-textPrimary capitalize font-semibold">{currentPath === "/" ? "Dashboard" : currentPath.split("/")[1]}</span>
          </div>

          {/* Optional integrations status banner */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-xs bg-surfaceSecondary px-3 py-1.5 rounded-full border border-borderColor">
              <Terminal className="w-3.5 h-3.5 text-accent" />
              <span className="text-textMuted">Status: <strong className="text-success font-medium">Ready</strong></span>
            </div>
          </div>
        </header>

        {/* Dynamic routing contents wrapper with page transitions */}
        <main className="flex-1 p-8 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.22, ease: "easeInOut" }}
              className="max-w-7xl mx-auto h-full flex flex-col"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Credentials Modal */}
      <AnimatePresence>
        {showTokenModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="glass-card border border-borderColor rounded-2xl max-w-md w-full p-6 space-y-4 relative shadow-2xl glow-accent"
            >
              <button
                onClick={() => setShowTokenModal(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-white/5 text-textMuted hover:text-textPrimary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 border-b border-borderColor pb-3 mb-2">
                <div className="p-2 bg-accentSoft rounded-lg text-accent border border-accent/25">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Developer API Credentials</h3>
                  <p className="text-[10px] text-textMuted font-mono">user account keys</p>
                </div>
              </div>

              {error && (
                <div className="p-3 bg-error/15 border border-error/25 text-error text-xs rounded-lg font-mono">
                  {error}
                </div>
              )}

              {success && (
                <div className="p-3 bg-success/15 border border-success/25 text-success text-xs rounded-lg flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-success" />
                  <span>Tokens updated successfully!</span>
                </div>
              )}

              <form onSubmit={handleSaveTokens} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-mono tracking-wider text-textMuted">GitHub Access Token</label>
                  <input
                    type="password"
                    value={githubToken}
                    onChange={(e) => setGithubToken(e.target.value)}
                    placeholder={user?.has_github_token ? "•••••••••••••••• (Connected)" : "ghp_..."}
                    className="w-full bg-surface border border-borderColor rounded-xl px-3 py-2 text-xs font-mono text-textPrimary placeholder:text-textMuted/40 focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-mono tracking-wider text-textMuted">Vercel API Token</label>
                  <input
                    type="password"
                    value={vercelToken}
                    onChange={(e) => setVercelToken(e.target.value)}
                    placeholder={user?.has_vercel_token ? "•••••••••••••••• (Connected)" : "enter token..."}
                    className="w-full bg-surface border border-borderColor rounded-xl px-3 py-2 text-xs font-mono text-textPrimary placeholder:text-textMuted/40 focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowTokenModal(false)}
                    className="px-4 py-2 rounded-lg bg-surfaceSecondary hover:bg-white/5 border border-borderColor text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-accent text-background font-semibold hover:opacity-90 transition-opacity text-xs disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save Keys"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
