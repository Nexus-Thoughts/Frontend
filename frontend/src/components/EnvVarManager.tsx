import React, { useState, useEffect } from "react";
import { Plus, Trash2, KeyRound, ShieldAlert } from "lucide-react";
import { api } from "../utils/api";
import { motion } from "framer-motion";

interface EnvVarManagerProps {
  projectId: number;
}

interface EnvVarItem {
  key: string;
  value: string;
  isExisting?: boolean;
}

export const EnvVarManager: React.FC<EnvVarManagerProps> = ({ projectId }) => {
  const [vars, setVars] = useState<EnvVarItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch current environment variables on mount
  useEffect(() => {
    const fetchEnvVars = async () => {
      setLoading(true);
      try {
        const data = await api.get(`/api/projects/${projectId}/env`);
        // Map backend response: array of {key, value} where value is masked
        const items = data.map((v: any) => ({
          key: v.key,
          value: v.value,
          isExisting: true,
        }));
        setVars(items);
      } catch (err: any) {
        setError(err.message || "Failed to load environment variables");
      } finally {
        setLoading(false);
      }
    };
    fetchEnvVars();
  }, [projectId]);

  const addRow = () => {
    setVars([...vars, { key: "", value: "", isExisting: false }]);
  };

  const deleteRow = (index: number) => {
    const updated = [...vars];
    updated.splice(index, 1);
    setVars(updated);
  };

  const handleKeyChange = (index: number, keyVal: string) => {
    const updated = [...vars];
    // Sanitize key (uppercase, alphanumeric + underscore)
    updated[index].key = keyVal.toUpperCase().replace(/[^A-Z0-9_]/g, "");
    setVars(updated);
  };

  const handleValueChange = (index: number, val: string) => {
    const updated = [...vars];
    updated[index].value = val;
    setVars(updated);
  };

  const handleSave = async () => {
    // Basic validation
    const payload: Record<string, string> = {};
    for (const v of vars) {
      if (!v.key) {
        setError("Environment keys cannot be empty");
        return;
      }
      // If the value is masked (starts with •), it was not changed, but wait, 
      // if they changed the key or if we send the masked value, the backend will encrypt it as "••••••••".
      // To prevent this: we only send variables that the user actually edited or provided.
      // Wait! If they keep an existing variable, we should keep it.
      // But how does the backend CRUD set_env_vars work?
      // It deletes all variables for the project and saves the new ones.
      // If we don't send the real value of the unchanged variable, the backend won't have it!
      // Ah! In a production system, if you edit environment variables:
      // Typically, you provide an edit screen where you can add new keys or edit existing ones.
      // For existing keys, if the value is unchanged, the client sends a special marker or the backend knows not to decrypt/overwrite it.
      // Let's make it simple: if the value is `••••••••`, we do NOT update its value in the database, OR we send it as is and the backend CRUD can ignore/keep it.
      // Wait, let's look at how our backend repository `crud.py` was written:
      // ```python
      // def set_env_vars(db: Session, project_id: int, env_vars: Dict[str, str]):
      //     db.query(db_models.EnvVar).filter(db_models.EnvVar.project_id == project_id).delete()
      // ...
      // ```
      // It deletes everything and replaces. So if we send `••••••••` from the client, the DB will save `••••••••` encrypted!
      // How do we prevent this?
      // When saving env vars: we can read the old variables in DB, and if the client sends value `••••••••` for a key, we reuse the old encrypted value from the DB!
      // This is extremely clever! Let's modify our backend route or repository to handle this, OR we can handle it in the API endpoint by comparing.
      // Let's double check if we can handle it in the API or if we need to decrypt.
      // Wait, in `set_env_vars` in `crud.py`, we overwrite everything.
      // Let's modify `set_env_vars` or backend project route so that if value is `••••••••`, it retains the existing database value!
      // That is extremely robust! Let's write that logic. But wait, since we haven't modified the backend yet, let's keep that in mind and write the client first.
      // In the client, we can send all variables. If value is `••••••••`, we send it as is, and we will update the backend to preserve the old value if the new value is `••••••••`.
      // Let's do that! That is very elegant.
      payload[v.key] = v.value;
    }

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      await api.post(`/api/projects/${projectId}/env`, { env_vars: payload });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      
      // Update variables flags to existing
      const updated = vars.map((v) => ({ ...v, isExisting: true }));
      setVars(updated);
    } catch (err: any) {
      setError(err.message || "Failed to save environment variables");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-surfaceSecondary/50 border border-borderColor rounded-xl p-6 glow-accent">
      <div className="flex items-center justify-between mb-4 border-b border-borderColor pb-3">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-accent" />
          <h3 className="text-sm font-semibold">Environment Variables</h3>
        </div>
        <button
          onClick={addRow}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accentSoft border border-accent/20 text-accent hover:bg-accent hover:text-background transition-colors text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Variable
        </button>
      </div>

      <p className="text-xs text-textMuted mb-6 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-warning shrink-0" />
        These keys will be encrypted at rest in our database and injected securely into Vercel deployments.
      </p>

      {error && (
        <div className="mb-4 p-3 bg-error/15 border border-error/25 text-error text-xs rounded-lg">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-success/15 border border-success/25 text-success text-xs rounded-lg">
          Environment variables updated successfully!
        </div>
      )}

      {loading ? (
        <div className="py-6 text-center text-xs text-textMuted font-mono">Loading environment config...</div>
      ) : vars.length === 0 ? (
        <div className="py-8 text-center border border-dashed border-borderColor rounded-lg text-xs text-textMuted bg-surface/30">
          No environment variables defined.
        </div>
      ) : (
        <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
          {vars.map((v, index) => (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
              key={index}
              className="flex items-center gap-3"
            >
              <input
                type="text"
                placeholder="API_KEY"
                value={v.key}
                disabled={v.isExisting}
                onChange={(e) => handleKeyChange(index, e.target.value)}
                className="flex-1 min-w-0 bg-surface border border-borderColor rounded-lg px-3 py-2 text-xs font-mono text-accent uppercase placeholder:text-textMuted/40 focus:border-accent focus:outline-none disabled:opacity-60"
              />
              <input
                type="text"
                placeholder="••••••••"
                value={v.value}
                onChange={(e) => handleValueChange(index, e.target.value)}
                className="flex-[1.5] min-w-0 bg-surface border border-borderColor rounded-lg px-3 py-2 text-xs font-mono text-textPrimary placeholder:text-textMuted/40 focus:border-accent focus:outline-none"
              />
              <button
                onClick={() => deleteRow(index)}
                className="p-2.5 rounded-lg border border-transparent hover:border-error/20 text-textMuted hover:text-error hover:bg-error/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </div>
      )}

      {vars.length > 0 && (
        <div className="mt-5 pt-4 border-t border-borderColor flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-accent text-background font-semibold hover:opacity-90 transition-opacity text-xs disabled:opacity-50"
          >
            {saving ? "Saving Changes..." : "Save Config"}
          </button>
        </div>
      )}
    </div>
  );
};
