import React, { useState, useEffect } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, getWebSocketUrl } from "../utils/api";
import { LogViewer } from "../components/LogViewer";
import { EnvVarManager } from "../components/EnvVarManager";
import { 
  GitBranch, 
  Globe, 
  History, 
  Terminal, 
  RotateCw, 
  CheckCircle2, 
  XCircle,
  Clock,
  ArrowLeft,
  Trash2,
  AlertCircle,
  HelpCircle,
  Copy,
  Check,
  KeyRound,
  ShieldCheck
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export const ProjectDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Tabs: "deployments", "env", "settings"
  const [activeTab, setActiveTab] = useState<"deployments" | "env" | "settings">("deployments");
  
  // Selected deployment for logs view
  const [selectedDeployId, setSelectedDeployId] = useState<number | null>(null);
  const [liveLogs, setLiveLogs] = useState<string>("");
  const [liveStatus, setLiveStatus] = useState<string>("Queued");
  const [websocketUrl, setWebsocketUrl] = useState<string | null>(null);
  
  const [urlCopied, setUrlCopied] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  // Fetch project details
  const { data: project, isLoading: loadingProject } = useQuery({
    queryKey: ["project", id],
    queryFn: () => api.get(`/api/projects/${id}`),
    enabled: !!id
  });

  // Local state for settings form overrides
  const [githubTokenOverride, setGithubTokenOverride] = useState("");
  const [vercelTokenOverride, setVercelTokenOverride] = useState("");
  const [vercelTeamIdOverride, setVercelTeamIdOverride] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (project) {
      setGithubTokenOverride(project.has_custom_github_token ? "••••••••" : "");
      setVercelTokenOverride(project.has_custom_vercel_token ? "••••••••" : "");
      setVercelTeamIdOverride(project.vercel_team_id || "");
    }
  }, [project]);

  const updateSettingsMutation = useMutation({
    mutationFn: (updates: { github_token?: string | null; vercel_token?: string | null; vercel_team_id?: string | null }) => 
      api.patch(`/api/projects/${id}`, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      setSaveSuccess(true);
      setSaveError(null);
      setTimeout(() => setSaveSuccess(false), 2000);
    },
    onError: (err: any) => {
      setSaveError(err.message || "Failed to update project settings.");
    }
  });

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = {
      github_token: githubTokenOverride.trim() || null,
      vercel_token: vercelTokenOverride.trim() || null,
      vercel_team_id: vercelTeamIdOverride.trim() || null
    };
    updateSettingsMutation.mutate(payload);
  };

  // Fetch project deployments
  const { data: deployments = [], isLoading: loadingDeployments } = useQuery({
    queryKey: ["deployments", id],
    queryFn: () => api.get(`/api/deployments/project/${id}`),
    enabled: !!id,
    refetchInterval: (query) => {
      // Auto refetch every 3s if any deployment is active (not Ready, Failed, or Canceled)
      const hasActive = query.state.data?.some(
        (d: any) => !["Ready", "Failed", "Canceled"].includes(d.status)
      );
      return hasActive ? 3000 : 20000;
    }
  });

  // Set default deployment selection (the latest deployment, or the one specified in url query params)
  useEffect(() => {
    const queryDeployId = searchParams.get("deployId");
    if (queryDeployId) {
      setSelectedDeployId(Number(queryDeployId));
    } else if (deployments.length > 0 && !selectedDeployId) {
      setSelectedDeployId(deployments[0].id);
    }
  }, [deployments, searchParams]);

  // WebSocket Live Logs Connection
  useEffect(() => {
    if (!selectedDeployId) return;

    // Check if the selected deployment is active. If so, stream live logs.
    const selectedDeploy = deployments.find((d: any) => d.id === selectedDeployId);
    if (!selectedDeploy) return;

    // Reset logs
    setLiveLogs(selectedDeploy.logs || "");
    setLiveStatus(selectedDeploy.status);

    if (["Ready", "Failed", "Canceled"].includes(selectedDeploy.status)) {
      // Completed deployment. Do not connect WebSocket. Just show static logs.
      setWebsocketUrl(null);
      return;
    }

    // Connect WebSocket
    const wsUrl = getWebSocketUrl(`/api/deployments/${selectedDeployId}/logs`);
    setWebsocketUrl(wsUrl);

    const ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.logs) {
        setLiveLogs(data.logs);
      }
      if (data.log) {
        setLiveLogs((prev) => prev + data.log + "\n");
      }
      if (data.status) {
        setLiveStatus(data.status);
      }
      
      // If completed, trigger query client invalidate to update deployments list status
      if (data.status === "Ready" || data.status === "Failed" || data.complete) {
        queryClient.invalidateQueries({ queryKey: ["deployments", id] });
        ws.close();
      }
    };

    ws.onerror = (err) => {
      console.error("WS Log stream error:", err);
    };

    return () => {
      ws.close();
    };
  }, [selectedDeployId, deployments, id, queryClient]);

  // Mutations
  const retryMutation = useMutation({
    mutationFn: (deployId: number) => api.post(`/api/deployments/${deployId}/retry`),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["deployments", id] });
      setSearchParams({ deployId: String(data.deployment_id) });
      setSelectedDeployId(data.deployment_id);
    }
  });

  const rollbackMutation = useMutation({
    mutationFn: (deployId: number) => api.post(`/api/deployments/${deployId}/rollback`),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["deployments", id] });
      setSearchParams({ deployId: String(data.deployment_id) });
      setSelectedDeployId(data.deployment_id);
    }
  });

  const deleteProjectMutation = useMutation({
    mutationFn: () => api.delete(`/api/projects/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      navigate("/projects");
    }
  });

  // Calculate Duration
  const getDuration = (d: any) => {
    if (!d.completed_at) return "Running...";
    const start = new Date(d.created_at).getTime();
    const end = new Date(d.completed_at).getTime();
    const seconds = Math.floor((end - start) / 1000);
    return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  };

  const copyUrlToClipboard = (url: string) => {
    navigator.clipboard.writeText(url);
    setUrlCopied(true);
    setTimeout(() => setUrlCopied(false), 2000);
  };

  if (loadingProject) {
    return <div className="py-20 text-center text-xs text-textMuted font-mono">Loading project configurations...</div>;
  }

  if (!project) {
    return (
      <div className="py-20 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-error mx-auto" />
        <h3 className="text-base font-bold text-textPrimary">Project not found</h3>
        <button onClick={() => navigate("/projects")} className="text-accent underline text-xs">
          Return to projects directory
        </button>
      </div>
    );
  }

  // Visual Stepper for Active Deployment
  const renderPipelineStepper = (status: string) => {
    const steps = [
      { label: "Staged", key: ["Uploading", "Creating Repo", "Pushing Code", "Creating Vercel Project", "Building", "Deploying", "Ready"] },
      { label: "Repository Link", key: ["Pushing Code", "Creating Vercel Project", "Building", "Deploying", "Ready"] },
      { label: "Vercel Build", key: ["Building", "Deploying", "Ready"] },
      { label: "Ready", key: ["Ready"] }
    ];

    const isFailed = status === "Failed";

    return (
      <div className="grid grid-cols-4 gap-4 p-5 bg-surfaceSecondary/50 border border-borderColor rounded-xl my-6">
        {steps.map((s, index) => {
          const isActive = s.key.includes(status);
          const isFinished = status === "Ready" || (isActive && status !== s.label && s.label !== "Ready");
          const stepFailed = isFailed && index === steps.findIndex(st => st.key.includes(status)) - 1;

          let stepClass = "border-borderColor text-textMuted";
          let dotClass = "bg-borderColor";

          if (isFinished) {
            stepClass = "border-success/30 text-success bg-success/5";
            dotClass = "bg-success";
          } else if (isActive) {
            if (isFailed) {
              stepClass = "border-error/30 text-error bg-error/5 shake-effect";
              dotClass = "bg-error";
            } else {
              stepClass = "border-accent/40 text-accent bg-accentSoft pulse-state";
              dotClass = "bg-accent";
            }
          }

          return (
            <div key={index} className={`border rounded-lg p-3 text-center flex flex-col items-center gap-1.5 transition-colors ${stepClass}`}>
              <div className={`w-2.5 h-2.5 rounded-full ${dotClass}`} />
              <span className="text-[10px] font-semibold uppercase tracking-wider">{s.label}</span>
            </div>
          );
        })}
      </div>
    );
  };

  const selectedDeploy = deployments.find((d: any) => d.id === selectedDeployId);

  return (
    <div className="space-y-6">
      {/* Header and Back Link */}
      <div className="flex flex-col gap-4 border-b border-borderColor pb-5">
        <button
          onClick={() => navigate("/projects")}
          className="flex items-center gap-1.5 text-xs text-textMuted hover:text-textPrimary transition-colors w-fit"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Projects
        </button>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-surfaceSecondary flex items-center justify-center border border-borderColor text-accent font-mono uppercase text-sm font-semibold">
              {project.framework ? project.framework.slice(0, 3) : "STA"}
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-textPrimary">{project.name}</h2>
              <div className="flex items-center gap-3 mt-1 text-xs text-textMuted font-mono">
                <span className="capitalize">{project.framework || "static"}</span>
                <span>•</span>
                {project.github_repo_name && (
                  <span className="flex items-center gap-1 truncate max-w-[200px]">
                    <GitBranch className="w-3.5 h-3.5 text-accentPurple" />
                    {project.github_repo_name}
                  </span>
                )}
              </div>
            </div>
          </div>

          {selectedDeploy?.deployment_url && (
            <div className="flex items-center gap-3">
              <a
                href={selectedDeploy.deployment_url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surfaceSecondary hover:bg-white/5 border border-borderColor text-xs font-semibold text-accent transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                Visit Site
              </a>
              <button
                onClick={() => copyUrlToClipboard(selectedDeploy.deployment_url)}
                className="p-2.5 rounded-xl border border-borderColor hover:bg-white/5 text-textMuted hover:text-textPrimary transition-colors"
              >
                {urlCopied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tabs list */}
      <div className="flex gap-4 border-b border-borderColor">
        <button
          onClick={() => setActiveTab("deployments")}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider border-b-2 px-1 transition-all ${
            activeTab === "deployments" ? "border-accent text-accent" : "border-transparent text-textMuted hover:text-textPrimary"
          }`}
        >
          Deployments & Terminal
        </button>
        <button
          onClick={() => setActiveTab("env")}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider border-b-2 px-1 transition-all ${
            activeTab === "env" ? "border-accent text-accent" : "border-transparent text-textMuted hover:text-textPrimary"
          }`}
        >
          Environment Config
        </button>
        <button
          onClick={() => setActiveTab("settings")}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider border-b-2 px-1 transition-all ${
            activeTab === "settings" ? "border-accent text-accent" : "border-transparent text-textMuted hover:text-textPrimary"
          }`}
        >
          Project Settings
        </button>
      </div>

      {/* Tab Contents */}
      <AnimatePresence mode="wait">
        {activeTab === "deployments" && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8"
          >
            {/* Deployments History List (Left Column) */}
            <div className="lg:col-span-1 space-y-4">
              <div className="bg-surface border border-borderColor rounded-xl p-5 glow-accent">
                <div className="flex items-center gap-2 mb-4 pb-2 border-b border-borderColor">
                  <History className="w-4 h-4 text-accentPurple" />
                  <h3 className="text-sm font-semibold">Deployment History</h3>
                </div>

                {loadingDeployments ? (
                  <div className="py-8 text-center text-xs text-textMuted font-mono">Loading history...</div>
                ) : deployments.length === 0 ? (
                  <div className="py-12 text-center text-xs text-textMuted italic">No deployments found.</div>
                ) : (
                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                    {deployments.map((d: any) => {
                      const isSelected = selectedDeployId === d.id;
                      
                      return (
                        <div
                          key={d.id}
                          onClick={() => {
                            setSelectedDeployId(d.id);
                            setSearchParams({ deployId: String(d.id) });
                          }}
                          className={`p-3.5 border rounded-xl flex flex-col gap-2 cursor-pointer transition-all ${
                            isSelected 
                              ? "bg-accentSoft border-accent text-textPrimary shadow-sm" 
                              : "bg-surfaceSecondary/40 border-borderColor text-textMuted hover:border-borderColor/80 hover:text-textPrimary"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold font-mono">Deploy #{d.id}</span>
                            <span className={`text-[9px] uppercase font-mono px-2 py-0.5 rounded border ${
                              d.status === "Ready" ? "bg-success/10 text-success border-success/20" :
                              d.status === "Failed" ? "bg-error/10 text-error border-error/20" :
                              "bg-warning/10 text-warning border-warning/20 pulse-state"
                            }`}>
                              {d.status}
                            </span>
                          </div>

                          <p className="text-[10px] truncate max-w-[200px]">{d.commit_message || "Initial Deploy"}</p>
                          
                          <div className="flex items-center justify-between text-[9px] text-textMuted/70 font-mono mt-1 pt-1.5 border-t border-borderColor/40">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {getDuration(d)}
                            </span>
                            <span>{new Date(d.created_at).toLocaleDateString()}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Build Stepper and logs (Right Column) */}
            <div className="lg:col-span-2 flex flex-col gap-6">
              {selectedDeploy && (
                <>
                  {/* Dynamic Build Stepper (only for currently active deployment) */}
                  {!["Ready", "Failed", "Canceled"].includes(selectedDeploy.status) && 
                    renderPipelineStepper(liveStatus)}

                  {/* Active deployment stats */}
                  <div className="flex items-center justify-between bg-surface border border-borderColor rounded-xl p-4 glow-accent">
                    <div className="flex gap-6 text-xs font-mono">
                      <div>
                        <span className="text-[10px] text-textMuted uppercase block">Build Duration</span>
                        <span className="text-textPrimary mt-0.5 block">{getDuration(selectedDeploy)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-textMuted uppercase block">Branch</span>
                        <span className="text-textPrimary mt-0.5 block">main</span>
                      </div>
                      {selectedDeploy.commit_hash && (
                        <div>
                          <span className="text-[10px] text-textMuted uppercase block">Commit Hash</span>
                          <span className="text-textPrimary mt-0.5 block truncate max-w-[100px]">{selectedDeploy.commit_hash.slice(0, 7)}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => retryMutation.mutate(selectedDeploy.id)}
                        disabled={retryMutation.isPending || !["Ready", "Failed"].includes(selectedDeploy.status)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-surfaceSecondary hover:bg-white/5 border border-borderColor text-xs font-semibold text-textPrimary hover:text-accent disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${retryMutation.isPending ? "animate-spin" : ""}`} />
                        Redeploy
                      </button>

                      {selectedDeploy.status === "Ready" && deployments[0]?.id !== selectedDeploy.id && (
                        <button
                          onClick={() => rollbackMutation.mutate(selectedDeploy.id)}
                          disabled={rollbackMutation.isPending}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-warning/15 hover:bg-warning/20 border border-warning/30 text-xs font-semibold text-warning disabled:opacity-50 transition-all cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          Rollback to this
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Terminal Log Viewer */}
                  <div className="flex-1 h-[450px]">
                    <LogViewer 
                      logs={websocketUrl ? liveLogs : selectedDeploy.logs} 
                      status={websocketUrl ? liveStatus : selectedDeploy.status} 
                    />
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === "env" && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className="max-w-2xl"
          >
            <EnvVarManager projectId={project.id} />
          </motion.div>
        )}

        {activeTab === "settings" && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className="max-w-xl space-y-6"
          >
            {/* Credentials Overrides Settings Form */}
            <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent space-y-4">
              <div className="flex items-center gap-3 border-b border-borderColor pb-3 mb-2">
                <div className="p-2 bg-accentSoft rounded-lg text-accent border border-accent/25">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-textPrimary">Project API Credentials</h3>
                  <p className="text-[10px] text-textMuted font-mono">Custom overrides for this project</p>
                </div>
              </div>

              {saveError && (
                <div className="p-3 bg-error/15 border border-error/25 text-error text-xs rounded-lg font-mono">
                  {saveError}
                </div>
              )}

              {saveSuccess && (
                <div className="p-3 bg-success/15 border border-success/25 text-success text-xs rounded-lg flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-success" />
                  <span>Project credentials updated successfully!</span>
                </div>
              )}

              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono flex items-center gap-1.5">
                    GitHub Access Token
                  </label>
                  <input
                    type="password"
                    placeholder={project.has_custom_github_token ? "••••••••" : "Using global account default"}
                    value={githubTokenOverride}
                    onChange={(e) => setGithubTokenOverride(e.target.value)}
                    className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono flex items-center gap-1.5">
                    Vercel API Key
                  </label>
                  <input
                    type="password"
                    placeholder={project.has_custom_vercel_token ? "••••••••" : "Using global account default"}
                    value={vercelTokenOverride}
                    onChange={(e) => setVercelTokenOverride(e.target.value)}
                    className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider text-textMuted font-mono">
                    Vercel Team ID (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="team_xxxxxxxxxxxxxxxxxxxxxxxx"
                    value={vercelTeamIdOverride}
                    onChange={(e) => setVercelTeamIdOverride(e.target.value)}
                    className="w-full bg-surfaceSecondary/50 border border-borderColor rounded-xl px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none font-mono"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={updateSettingsMutation.isPending}
                    className="px-4 py-2 rounded-lg bg-accent text-background font-semibold text-xs hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                  >
                    {updateSettingsMutation.isPending ? "Saving..." : "Save Settings"}
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent space-y-6">
              <h3 className="text-sm font-semibold border-b border-borderColor pb-3 text-error">Danger Zone</h3>
              
              <div className="p-4 bg-error/5 border border-error/20 rounded-xl space-y-4">
                <p className="text-xs text-textMuted leading-relaxed">
                  Deleting this project will permanently remove its local workspace caches, environment configurations, and deployment history logs. Vercel web services and GitHub repositories will not be automatically deleted.
                </p>

                {deleteConfirm ? (
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => deleteProjectMutation.mutate()}
                      className="px-4 py-2 rounded-lg bg-error text-white font-semibold text-xs hover:opacity-90 transition-opacity"
                    >
                      Yes, delete project
                    </button>
                    <button
                      onClick={() => setDeleteConfirm(false)}
                      className="px-4 py-2 rounded-lg bg-surfaceSecondary border border-borderColor text-textPrimary text-xs font-semibold hover:bg-white/5 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setDeleteConfirm(true)}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-error/15 border border-error/30 hover:bg-error/20 text-error font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Project
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
