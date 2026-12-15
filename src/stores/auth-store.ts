import axios from "axios";
import { createStore } from "zustand/vanilla";
import { persist, createJSONStorage } from "zustand/middleware";
import { authApi } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/api/client";
import { unregisterNativePushDevice } from "@/lib/native-push";
import { tokenStorage } from "@/lib/token-storage";

export type UserCapability = "talent" | "recruiter" | "provider";

export interface User {
  _id: string;
  username?: string;
  email: string;
  phone?: string;
  role: "talent" | "recruiter" | "provider" | "admin";
  admin_level?: "super_admin" | "admin";
  admin_permissions?: string[];
  account_capabilities?: UserCapability[];
  is_email_verified: boolean;
  is_phone_verified: boolean;
  verification_tier: number;
  trust_score: number;
  status: string;
  active_plan?: string;
  subscription_status?: string;
  auth_provider?: string;
  google_id?: string | null;
  onboarding_completed?: boolean;
  onboarding_exempted?: boolean;
  provider_onboarding_completed?: boolean;
  provider_profile?: Record<string, unknown> | null;
  has_password?: boolean;
  google_name?: string | null;
  google_picture?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  hasHydrated: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchUser: () => Promise<void>;
  setAccessToken: (token: string | null) => void;
  clearError: () => void;
  setHasHydrated: (v: boolean) => void;
}

function setCookie(name: string, value: string, days: number) {
  if (typeof document === "undefined") return;
  const expires = new Date(Date.now() + days * 86400000).toUTCString();
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "Secure;" : "";
  document.cookie = `${name}=${value};expires=${expires};path=/;SameSite=Strict;${secure}`;
}

function deleteCookie(name: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
}

function isOnboardingComplete(user: User): boolean {
  if (user.role === "provider") {
    return Boolean(user.provider_onboarding_completed);
  }
  return Boolean(user.onboarding_completed || user.onboarding_exempted);
}

function setSessionCookies(user: User) {
  setCookie("auth_session", "1", 7);
  setCookie("user_role", user.role, 7);
  setCookie("onboarding_completed", isOnboardingComplete(user) ? "1" : "0", 7);
  setCookie("user_capabilities", (user.account_capabilities ?? []).join(","), 7);
}

function clearSessionCookies() {
  deleteCookie("auth_session");
  deleteCookie("user_role");
  deleteCookie("onboarding_completed");
  deleteCookie("user_capabilities");
}

export const authStore = createStore<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      hasHydrated: false,

      login: async (identifier: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const { access_token } = await authApi.login(identifier, password);
          tokenStorage.setToken(access_token);
          set({ accessToken: access_token });
          const { user } = await authApi.getCurrentUser();
          setSessionCookies(user);
          set({ user, accessToken: access_token, isAuthenticated: true, isLoading: false });
        } catch (error: unknown) {
          const err = error as { response?: { data?: { message?: string } } };
          const message = err.response?.data?.message || "Login failed";
          set({ error: message, isLoading: false });
          throw new Error(message);
        }
      },

      logout: async () => {
        try {
          await unregisterNativePushDevice();
        } catch (error: unknown) {
          console.error(
            "Could not unregister this device from push notifications:",
            error instanceof Error ? error.message : "unknown error",
          );
        }
        try {
          await authApi.logout();
        } catch {}
        deleteCookie("auth_session");
        deleteCookie("user_role");
        deleteCookie("onboarding_completed");
        deleteCookie("user_capabilities");
        tokenStorage.setToken(null);
        set({ user: null, accessToken: null, isAuthenticated: false, isLoading: false });
      },

      fetchUser: async () => {
        set({ isLoading: true });
        try {
          const { user } = await authApi.getCurrentUser();
          setSessionCookies(user);
          set({ user, isAuthenticated: true, isLoading: false, error: null });
        } catch (error: unknown) {
          if (axios.isAxiosError(error) && error.response?.status === 401) {
            clearSessionCookies();
            tokenStorage.setToken(null);
            set({
              user: null,
              accessToken: null,
              isAuthenticated: false,
              isLoading: false,
              error: null,
            });
            return;
          }

          const message = getApiErrorMessage(
            error,
            "Could not restore your session. Check your connection and try again.",
          );
          console.error("Could not restore the signed-in user:", message);
          set({ isLoading: false, error: message });
        }
      },

      setAccessToken: (token: string | null) => {
        tokenStorage.setToken(token);
        set({ accessToken: token });
      },
      clearError: () => set({ error: null }),
      setHasHydrated: (v: boolean) => set({ hasHydrated: v }),
    }),
    {
      name: "auth-storage",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
      migrate: (persistedState) => {
        const migrated = persistedState as Partial<AuthState>;
        delete migrated.accessToken;
        return migrated;
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated?.(true);
        // Access tokens are short-lived. Keep them in memory only and let the
        // httpOnly cookie + refresh endpoint restore a session after reload.
        tokenStorage.setToken(null);
        if (state) state.accessToken = null;
        if (typeof window !== "undefined") {
          try {
            const raw = window.localStorage.getItem("auth-storage");
            if (raw) {
              const persisted = JSON.parse(raw) as {
                state?: Record<string, unknown>;
              };
              if (persisted.state && "accessToken" in persisted.state) {
                delete persisted.state.accessToken;
                window.localStorage.setItem("auth-storage", JSON.stringify(persisted));
              }
            }
          } catch {
            // Ignore malformed legacy auth state; the normal auth flow will recover.
          }
        }
      },
    },
  ),
);
