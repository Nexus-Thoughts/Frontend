import { create } from "zustand";
import { api } from "../utils/api";

interface User {
  id: number;
  username: string;
  has_github_token: boolean;
  has_vercel_token: boolean;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
  clearError: () => void;
  updateUserTokens: (hasGithub: boolean, hasVercel: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: localStorage.getItem("auth_token"),
  isAuthenticated: !!localStorage.getItem("auth_token"),
  isLoading: false,
  error: null,

  login: async (username, password) => {
    set({ isLoading: true, error: null });
    try {
      const formData = new FormData();
      formData.append("username", username);
      formData.append("password", password);
      
      const data = await api.post("/api/auth/login", formData);
      localStorage.setItem("auth_token", data.access_token);
      
      set({
        token: data.access_token,
        user: data.user,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (err: any) {
      set({
        error: err.message || "Login failed",
        isLoading: false,
        isAuthenticated: false,
      });
      throw err;
    }
  },

  register: async (username, password) => {
    set({ isLoading: true, error: null });
    try {
      await api.post("/api/auth/register", { username, password });
      set({ isLoading: false });
    } catch (err: any) {
      set({ error: err.message || "Registration failed", isLoading: false });
      throw err;
    }
  },

  logout: () => {
    localStorage.removeItem("auth_token");
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      error: null,
    });
  },

  loadUser: async () => {
    const token = localStorage.getItem("auth_token");
    if (!token) {
      set({ isAuthenticated: false, isLoading: false });
      return;
    }

    set({ isLoading: true, error: null });
    try {
      const user = await api.get("/api/auth/me");
      set({
        user,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (err: any) {
      localStorage.removeItem("auth_token");
      set({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },

  clearError: () => set({ error: null }),

  updateUserTokens: (hasGithub, hasVercel) => {
    set((state) => {
      if (!state.user) return state;
      return {
        user: {
          ...state.user,
          has_github_token: hasGithub,
          has_vercel_token: hasVercel,
        },
      };
    });
  },
}));
