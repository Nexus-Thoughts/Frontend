import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../utils/api";
import { 
  FolderPlus, 
  UploadCloud, 
  FolderOpen, 
  Settings2,
  KeyRound, 
  ChevronRight,
  Sparkles,
  Terminal,
  HelpCircle,
  Plus,
  Trash2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface EnvVarItem {
  key: string;
  value: string;
}

export const NewProject: React.FC = () => {
  const navigate = useNavigate();

  // Project state
  const [name, setName] = useState("");
  const [deployMethod, setDeployMethod] = useState<"zip" | "folder">("zip");
  
  // Method A: Zip upload
  const [zipFile, setZipFile] = useState<File | null>(null);

  // Method B: Local Folder path
  const [folderPath, setFolderPath] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [detectedFramework, setDetectedFramework] = useState<any>(null);

  // Configuration settings (advanced options)
  const [framework, setFramework] = useState("static");
  const [buildCommand, setBuildCommand] = useState("");
  const [installCommand, setInstallCommand] = useState("");
  const [outputDir, setOutputDir] = useState("");
  
  // Environment variables
  const [envVars, setEnvVars] = useState<EnvVarItem[]>([]);

  // Credentials Overrides
  const [githubToken, setGithubToken] = useState("");
  const [vercelToken, setVercelToken] = useState("");
  const [vercelTeamId, setVercelTeamId] = useState("");
  
  // Global form states
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Handle local folder path framework auto-detection
  const handleDetectFramework = async () => {
    if (!folderPath) return;
    setDetecting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("folder_path", folderPath);
      const result = await api.post("/api/projects/detect-framework", formData);
      setDetectedFramework(result);
      setFramework(result.framework);
      setBuildCommand(result.build_command || "");
      setInstallCommand(result.install_command || "");
      setOutputDir(result.output_directory || ".");
    } catch (err: any) {
      setError(err.message || "Failed to analyze directory framework. Check path format.");
    } finally {
      setDetecting(false);
    }
  };

  const handleAddEnvRow = () => {
    setEnvVars([...envVars, { key: "", value: "" }]);
  };

  const handleRemoveEnvRow = (index: number) => {
    const updated = [...envVars];
    updated.splice(index, 1);
    setEnvVars(updated);
  };

  const handleEnvKeyChange = (index: number, keyVal: string) => {
    const updated = [...envVars];
    updated[index].key = keyVal.toUpperCase().replace(/[^A-Z0-9_]/g, "");
    setEnvVars(updated);
  };

  const handleEnvValueChange = (index: number, valueVal: string) => {
    const updated = [...envVars];
    updated[index].value = valueVal;
    setEnvVars(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Basic Validations
    if (!name.trim()) {
      setError("Please provide a project name.");
      return;
    }
    if (deployMethod === "zip" && !zipFile) {
      setError("Please upload a ZIP file containing the source code.");
      return;
    }
    if (deployMethod === "folder" && !folderPath.trim()) {
      setError("Please provide the absolute path of the local directory.");
      return;
    }

    setSubmitting(true);

    try {
      // 1. Create Project Entry with credential overrides
      const project = await api.post("/api/projects", {
        name,
        framework,
        github_token: githubToken.trim() || null,
        vercel_token: vercelToken.trim() || null,
        vercel_team_id: vercelTeamId.trim() || null
      });

      // 2. Save Env Vars if configured
      if (envVars.length > 0) {
        const envPayload: Record<string, string> = {};
        envVars.forEach((ev) => {
          if (ev.key.trim()) {
            envPayload[ev.key.trim()] = ev.value;
          }
        });
        if (Object.keys(envPayload).length > 0) {
          await api.post(`/api/projects/${project.id}/env`, { env_vars: envPayload });
        }
      }

      // 3. Trigger deployment
      let deployResult;
      const commitMessage = `Deployment of ${name}`;

      if (deployMethod === "zip") {
        const zipFormData = new FormData();
        zipFormData.append("file", zipFile!);
        zipFormData.append("commit_message", commitMessage);
        
        deployResult = await api.post(`/api/projects/${project.id}/deploy-zip`, zipFormData);
      } else {
        const folderFormData = new FormData();
        folderFormData.append("folder_path", folderPath);
        folderFormData.append("commit_message", commitMessage);
        
        deployResult = await api.post(`/api/projects/${project.id}/deploy-folder`, folderFormData);
      }

      if (deployResult.success) {
        // Redirect to detail page with live log streaming active!
        navigate(`/projects/${project.id}?deployId=${deployResult.deployment_id}`);
      } else {
        throw new Error("Failed to queue deployment.");
      }

    } catch (err: any) {
      setError(err.message || "Failed to initialize and deploy project.");
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-textPrimary">New Deployment</h2>
        <p className="text-xs text-textMuted mt-1">Configure and link your local repository or ZIP to Vercel & GitHub.</p>
      </div>

      {error && (
        <div className="p-3.5 bg-error/10 border border-error/20 text-error rounded-xl text-xs font-mono">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Step 1: Base Details */}
        <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-accentSoft text-accent flex items-center justify-center font-mono text-[10px]">1</span>
            Project Details
          </h3>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">Project Name</label>
              <input
                type="text"
                placeholder="my-awesome-app"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Step 2: Deployment Source */}
        <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-accentSoft text-accent flex items-center justify-center font-mono text-[10px]">2</span>
            Deploy Source Method
          </h3>

          {/* Toggle Tab */}
          <div className="flex gap-4 p-1.5 bg-surfaceSecondary border border-borderColor rounded-xl mb-6">
            <button
              type="button"
              onClick={() => setDeployMethod("zip")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                deployMethod === "zip" 
                  ? "bg-accent text-background" 
                  : "text-textMuted hover:text-textPrimary hover:bg-white/5"
              }`}
            >
              <UploadCloud className="w-4 h-4" />
              Upload ZIP Archive
            </button>
            <button
              type="button"
              onClick={() => setDeployMethod("folder")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                deployMethod === "folder" 
                  ? "bg-accent text-background" 
                  : "text-textMuted hover:text-textPrimary hover:bg-white/5"
              }`}
            >
              <FolderOpen className="w-4 h-4" />
              Provide Local Folder Path
            </button>
          </div>

          <AnimatePresence mode="wait">
            {deployMethod === "zip" ? (
              <motion.div
                key="zip"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.15 }}
                className="space-y-4"
              >
                <div className="border border-dashed border-borderColor hover:border-accent/40 rounded-xl p-8 flex flex-col items-center justify-center bg-surfaceSecondary/20 transition-colors relative cursor-pointer">
                  <input
                    type="file"
                    accept=".zip"
                    onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <UploadCloud className="w-10 h-10 text-textMuted mb-3 group-hover:text-accent" />
                  {zipFile ? (
                    <div className="text-center">
                      <p className="text-sm font-semibold text-accent">{zipFile.name}</p>
                      <p className="text-xs text-textMuted mt-1 font-mono">{(zipFile.size / (1024 * 1024)).toFixed(2)} MB</p>
                    </div>
                  ) : (
                    <div className="text-center">
                      <p className="text-sm font-semibold text-textPrimary">Drag & drop your zip archive here</p>
                      <p className="text-xs text-textMuted mt-1">or click to browse local files (max 50MB)</p>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="folder"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.15 }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">Local Folder Path</label>
                  <div className="flex gap-3">
                    <input
                      type="text"
                      placeholder="C:\Projects\my-react-app"
                      value={folderPath}
                      onChange={(e) => setFolderPath(e.target.value)}
                      className="flex-1 bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
                    />
                    <button
                      type="button"
                      disabled={detecting || !folderPath}
                      onClick={handleDetectFramework}
                      className="px-4 py-2.5 rounded-xl bg-accentSoft border border-accent/20 text-accent font-semibold hover:bg-accent hover:text-background transition-colors text-xs disabled:opacity-50"
                    >
                      {detecting ? "Analyzing..." : "Detect Framework"}
                    </button>
                  </div>
                </div>

                {detectedFramework && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-4 bg-accentSoft border border-accent/20 rounded-xl flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <Sparkles className="w-5 h-5 text-accent animate-pulse" />
                      <div>
                        <p className="text-xs font-semibold text-textPrimary">Auto-detected Framework Configuration</p>
                        <p className="text-[10px] text-textMuted font-mono mt-0.5 uppercase">
                          Framework: {detectedFramework.framework} | Output: {detectedFramework.output_directory}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-success font-mono font-semibold bg-success/10 border border-success/20 px-2 py-0.5 rounded">
                      Detection Verified
                    </span>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 3: Advanced Options (Build Settings) */}
        <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-accentSoft text-accent flex items-center justify-center font-mono text-[10px]">3</span>
            Build & Output Configuration (Overrides)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">Framework Preset</label>
              <select
                value={framework}
                onChange={(e) => setFramework(e.target.value)}
                className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary focus:border-accent focus:outline-none"
              >
                <option value="static">Static HTML</option>
                <option value="react">React (Vite / CRA)</option>
                <option value="nextjs">Next.js</option>
                <option value="vue">Vue</option>
                <option value="angular">Angular</option>
                <option value="nodejs">NodeJS Server</option>
                <option value="python">Python Flask / FastAPI</option>
                <option value="flutter">Flutter Web</option>
              </select>
            </div>
            
            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">Output Directory</label>
              <input
                type="text"
                placeholder="dist"
                value={outputDir}
                onChange={(e) => setOutputDir(e.target.value)}
                className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">Build Command</label>
              <input
                type="text"
                placeholder="npm run build"
                value={buildCommand}
                onChange={(e) => setBuildCommand(e.target.value)}
                className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">Install Command</label>
              <input
                type="text"
                placeholder="npm install"
                value={installCommand}
                onChange={(e) => setInstallCommand(e.target.value)}
                className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
              />
            </div>
          </div>
        </div>

        {/* Step 4: Environment Variables */}
        <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent">
          <div className="flex items-center justify-between mb-4 border-b border-borderColor pb-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-accentSoft text-accent flex items-center justify-center font-mono text-[10px]">4</span>
              Environment Variables
            </h3>
            <button
              type="button"
              onClick={handleAddEnvRow}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accentSoft border border-accent/20 text-accent hover:bg-accent hover:text-background transition-colors text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Key-Value
            </button>
          </div>

          {envVars.length === 0 ? (
            <div className="py-6 text-center border border-dashed border-borderColor rounded-lg text-xs text-textMuted bg-surfaceSecondary/20">
              No custom environment variables configured.
            </div>
          ) : (
            <div className="space-y-3">
              {envVars.map((v, index) => (
                <div key={index} className="flex items-center gap-3">
                  <input
                    type="text"
                    placeholder="API_URL"
                    value={v.key}
                    onChange={(e) => handleEnvKeyChange(index, e.target.value)}
                    className="flex-1 bg-surfaceSecondary/50 border border-borderColor rounded-lg px-3 py-2 text-xs font-mono text-accent uppercase focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="https://api.myproject.com"
                    value={v.value}
                    onChange={(e) => handleEnvValueChange(index, e.target.value)}
                    className="flex-[1.5] bg-surfaceSecondary/50 border border-borderColor rounded-lg px-3 py-2 text-xs font-mono text-textPrimary focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveEnvRow(index)}
                    className="p-2 border border-transparent hover:border-error/20 text-textMuted hover:text-error hover:bg-error/10 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Step 5: API Credentials Overrides */}
        <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-accentSoft text-accent flex items-center justify-center font-mono text-[10px]">5</span>
            API Credentials (Overrides)
          </h3>
          <p className="text-xs text-textMuted mb-5 leading-relaxed">
            Optional: Provide unique keys if you want to deploy this project under a different GitHub account or Vercel team. If empty, the global developer profile keys will be used.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-accent" />
                GitHub Access Token
              </label>
              <input
                type="password"
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxx"
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-accent" />
                Vercel API Key
              </label>
              <input
                type="password"
                placeholder="vk_xxxxxxxxxxxxxxxxxxxxxxxx"
                value={vercelToken}
                onChange={(e) => setVercelToken(e.target.value)}
                className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">
                Vercel Team ID (Optional)
              </label>
              <input
                type="text"
                placeholder="team_xxxxxxxxxxxxxxxxxxxxxxxx"
                value={vercelTeamId}
                onChange={(e) => setVercelTeamId(e.target.value)}
                className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
              />
            </div>
          </div>
        </div>

        {/* Submit bar */}
        <div className="flex justify-end pt-4 border-t border-borderColor">
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-accent text-background font-bold hover:opacity-90 transition-opacity text-sm shadow-xl glow-accent disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Deploying Pipeline..." : "Build and Deploy"}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
