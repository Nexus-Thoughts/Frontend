import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../utils/api";
import { 
  Server, 
  CheckCircle2, 
  XCircle, 
  FolderPlus, 
  ArrowUpRight, 
  Activity,
  History,
  AlertTriangle
} from "lucide-react";
import { motion } from "framer-motion";

export const Dashboard: React.FC = () => {
  // Fetch projects
  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get("/api/projects"),
    refetchInterval: 10000 // Refetch every 10s
  });

  // Fetch recent deployments (aggregated from all projects)
  const { data: deployments = [], isLoading: loadingDeployments } = useQuery({
    queryKey: ["all-deployments"],
    queryFn: async () => {
      // Fetch deployments for each project and aggregate
      const allDeploys: any[] = [];
      for (const p of projects) {
        try {
          const projectDeploys = await api.get(`/api/deployments/project/${p.id}`);
          // Add project name to each deployment
          projectDeploys.forEach((d: any) => {
            d.project_name = p.name;
          });
          allDeploys.push(...projectDeploys);
        } catch (e) {
          // Ignore project fetch errors
        }
      }
      // Sort by created_at desc
      return allDeploys.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5);
    },
    enabled: projects.length > 0,
    refetchInterval: 5000 // Refetch every 5s
  });

  // Calculate statistics
  const totalProjects = projects.length;
  
  // Total deployments calculation
  // Fetch deployments count from all projects
  const { data: stats = { total: 0, success: 0, failed: 0, active: 0 } } = useQuery({
    queryKey: ["stats"],
    queryFn: async () => {
      let total = 0;
      let success = 0;
      let failed = 0;
      for (const p of projects) {
        try {
          const projectDeploys = await api.get(`/api/deployments/project/${p.id}`);
          total += projectDeploys.length;
          success += projectDeploys.filter((d: any) => d.status === "Ready").length;
          failed += projectDeploys.filter((d: any) => d.status === "Failed").length;
        } catch (e) {}
      }
      return { total, success, failed, active: projects.length };
    },
    enabled: projects.length > 0
  });

  // Container animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Ready": return "text-success bg-success/10 border-success/20";
      case "Failed": return "text-error bg-error/10 border-error/20";
      case "Queued": return "text-warning bg-warning/10 border-warning/20 pulse-state";
      default: return "text-accent bg-accentSoft border-accent/20 pulse-state";
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-textPrimary">Dashboard</h2>
          <p className="text-xs text-textMuted mt-1">Real-time overview of your deployments, builds, and projects.</p>
        </div>
        <Link to="/projects?new=true">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-background font-semibold hover:opacity-90 transition-opacity text-sm shadow-lg glow-accent cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            Deploy Project
          </motion.button>
        </Link>
      </div>

      {/* Stats Grid */}
      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 md:grid-cols-4 gap-5"
      >
        {/* Stat 1 */}
        <motion.div variants={itemVariants} className="bg-surface border border-borderColor rounded-xl p-5 flex items-center gap-4 glow-accent">
          <div className="p-3 bg-white/5 rounded-lg border border-white/5 text-accent">
            <Server className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono tracking-wider text-textMuted">Active Projects</span>
            <h3 className="text-2xl font-bold mt-0.5">{totalProjects}</h3>
          </div>
        </motion.div>

        {/* Stat 2 */}
        <motion.div variants={itemVariants} className="bg-surface border border-borderColor rounded-xl p-5 flex items-center gap-4 glow-accent">
          <div className="p-3 bg-white/5 rounded-lg border border-white/5 text-accentPurple">
            <History className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono tracking-wider text-textMuted">Total Builds</span>
            <h3 className="text-2xl font-bold mt-0.5">{stats.total}</h3>
          </div>
        </motion.div>

        {/* Stat 3 */}
        <motion.div variants={itemVariants} className="bg-surface border border-borderColor rounded-xl p-5 flex items-center gap-4 glow-accent">
          <div className="p-3 bg-white/5 rounded-lg border border-white/5 text-success">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono tracking-wider text-textMuted">Successful Builds</span>
            <h3 className="text-2xl font-bold mt-0.5">{stats.success}</h3>
          </div>
        </motion.div>

        {/* Stat 4 */}
        <motion.div variants={itemVariants} className="bg-surface border border-borderColor rounded-xl p-5 flex items-center gap-4 glow-accent">
          <div className="p-3 bg-white/5 rounded-lg border border-white/5 text-error">
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono tracking-wider text-textMuted">Failed Builds</span>
            <h3 className="text-2xl font-bold mt-0.5">{stats.failed}</h3>
          </div>
        </motion.div>
      </motion.div>

      {/* Main Dashboard Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Side: Recent Projects list */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent">
            <div className="flex items-center justify-between mb-5 border-b border-borderColor pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold">My Projects</h3>
              </div>
              <Link to="/projects" className="text-xs text-accent hover:underline flex items-center gap-0.5">
                View all projects <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loadingProjects ? (
              <div className="py-12 text-center text-xs text-textMuted font-mono">Loading projects list...</div>
            ) : projects.length === 0 ? (
              <div className="py-16 text-center border border-dashed border-borderColor rounded-lg bg-surface/30">
                <AlertTriangle className="w-8 h-8 text-warning mx-auto mb-3" />
                <h4 className="text-sm font-semibold text-textPrimary">No projects found</h4>
                <p className="text-xs text-textMuted mt-1">Upload a ZIP file or provide a local directory path to get started.</p>
                <Link to="/projects?new=true" className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accentSoft border border-accent/20 text-accent hover:bg-accent hover:text-background transition-colors text-xs font-semibold">
                  <FolderPlus className="w-3.5 h-3.5" /> Deploy project
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-borderColor">
                {projects.slice(0, 4).map((p: any) => (
                  <Link key={p.id} to={`/projects/${p.id}`}>
                    <motion.div 
                      whileHover={{ x: 4, backgroundColor: "rgba(255,255,255,0.015)" }}
                      className="py-4 flex items-center justify-between group transition-colors px-2 rounded-lg"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-surfaceSecondary flex items-center justify-center border border-borderColor text-textMuted group-hover:text-accent group-hover:border-accent/40 transition-colors font-mono uppercase text-xs">
                          {p.framework ? p.framework.slice(0, 3) : "STA"}
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-textPrimary group-hover:text-accent transition-colors">{p.name}</h4>
                          <p className="text-xs text-textMuted mt-0.5 font-mono">{p.github_repo_name || "No repo linked"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] text-textMuted font-mono">Created {new Date(p.created_at).toLocaleDateString()}</span>
                        <ArrowUpRight className="w-4 h-4 text-textMuted opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </motion.div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Recent Deployments Activity */}
        <div className="space-y-6">
          <div className="bg-surface border border-borderColor rounded-xl p-6 glow-accent flex flex-col h-full">
            <div className="flex items-center justify-between mb-5 border-b border-borderColor pb-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-accentPurple" />
                <h3 className="text-sm font-semibold">Recent Deployments</h3>
              </div>
            </div>

            {loadingDeployments ? (
              <div className="py-12 text-center text-xs text-textMuted font-mono">Loading activity...</div>
            ) : deployments.length === 0 ? (
              <div className="py-16 text-center border border-dashed border-borderColor rounded-lg text-xs text-textMuted bg-surface/30 flex-1 flex flex-col items-center justify-center">
                No recent deployments logged.
              </div>
            ) : (
              <div className="space-y-4 flex-1">
                {deployments.map((d: any) => (
                  <Link key={d.id} to={`/projects/${d.project_id}?deployId=${d.id}`}>
                    <motion.div 
                      whileHover={{ x: 2 }}
                      className="p-3.5 bg-surfaceSecondary/50 border border-borderColor rounded-xl flex flex-col gap-2 hover:border-borderColor/80 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-textPrimary truncate max-w-[150px]">{d.project_name}</span>
                        <span className={`text-[9px] uppercase font-mono px-2 py-0.5 rounded border ${getStatusColor(d.status)}`}>
                          {d.status}
                        </span>
                      </div>
                      
                      <div className="flex items-center justify-between text-[10px] text-textMuted font-mono">
                        <span className="truncate max-w-[160px]">{d.commit_message || "Initial Deploy"}</span>
                        <span>{new Date(d.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                      </div>
                    </motion.div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
