import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../utils/api";
import { 
  FolderPlus, 
  Search, 
  ArrowUpRight, 
  Globe, 
  GitBranch, 
  AlertCircle
} from "lucide-react";
import { motion } from "framer-motion";

export const Projects: React.FC = () => {
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get("/api/projects"),
    refetchInterval: 15000
  });

  const filteredProjects = projects.filter((p: any) =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.github_repo_name && p.github_repo_name.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-textPrimary">Projects</h2>
          <p className="text-xs text-textMuted mt-1">Manage, configure, and monitor your cloud deployments.</p>
        </div>
        <button
          onClick={() => navigate("/projects/new")}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-background font-semibold hover:opacity-90 transition-opacity text-sm shadow-lg glow-accent cursor-pointer"
        >
          <FolderPlus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {/* Controls Bar */}
      <div className="relative max-w-md">
        <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-textMuted pointer-events-none">
          <Search className="w-4 h-4" />
        </span>
        <input
          type="text"
          placeholder="Search projects by name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-surface border border-borderColor rounded-xl text-xs text-textPrimary placeholder:text-textMuted/45 focus:border-accent focus:outline-none transition-colors"
        />
      </div>

      {/* Projects Grid */}
      {isLoading ? (
        <div className="py-20 text-center text-xs text-textMuted font-mono">Loading projects directory...</div>
      ) : filteredProjects.length === 0 ? (
        <div className="py-24 text-center border border-dashed border-borderColor rounded-xl bg-surface/10 max-w-4xl mx-auto flex flex-col items-center justify-center">
          <AlertCircle className="w-10 h-10 text-textMuted mb-4" />
          <h3 className="text-base font-bold text-textPrimary">No projects found</h3>
          <p className="text-xs text-textMuted mt-1 max-w-xs mx-auto">
            {search ? "No matches found for your search term." : "Deploy your first project from a ZIP file or local path."}
          </p>
          {!search && (
            <button
              onClick={() => navigate("/projects/new")}
              className="mt-6 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-background font-semibold hover:opacity-90 transition-opacity text-xs"
            >
              <FolderPlus className="w-4 h-4" /> Create Project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((p: any) => (
            <Link key={p.id} to={`/projects/${p.id}`}>
              <motion.div
                whileHover={{ y: -4, scale: 1.01 }}
                className="glass-card hover:bg-surfaceSecondary/40 transition-all rounded-xl p-5 border border-borderColor flex flex-col gap-4 h-full relative overflow-hidden group glow-accent cursor-pointer"
              >
                {/* Upper row: Name & Icon */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-surfaceSecondary flex items-center justify-center border border-borderColor text-textMuted group-hover:text-accent group-hover:border-accent/40 font-mono font-semibold uppercase text-xs transition-colors">
                      {p.framework ? p.framework.slice(0, 3) : "STA"}
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-textPrimary truncate group-hover:text-accent transition-colors max-w-[160px]">{p.name}</h3>
                      <span className="text-[10px] text-textMuted font-mono capitalize mt-0.5 block">{p.framework || "static"}</span>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-textMuted group-hover:text-textPrimary transition-colors" />
                </div>

                {/* GitHub details */}
                {p.github_repo_name ? (
                  <div className="flex items-center gap-2 text-xs text-textMuted bg-surfaceSecondary/50 border border-borderColor/50 rounded-lg px-3 py-2">
                    <GitBranch className="w-3.5 h-3.5 text-accentPurple" />
                    <span className="font-mono truncate flex-1">{p.github_repo_name}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-textMuted/60 italic bg-surfaceSecondary/30 border border-borderColor/30 border-dashed rounded-lg px-3 py-2">
                    No repository connected
                  </div>
                )}

                {/* Footer status / Action */}
                <div className="mt-auto pt-4 border-t border-borderColor/60 flex items-center justify-between text-xs">
                  <span className="text-[10px] text-textMuted font-mono">Created {new Date(p.created_at).toLocaleDateString()}</span>
                  <span className="flex items-center gap-1.5 text-accent font-semibold group-hover:underline">
                    <Globe className="w-3.5 h-3.5" />
                    Configure
                  </span>
                </div>
              </motion.div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
