"use client";

import { createContext, useContext, useEffect, useRef, ReactNode } from "react";
import { useStore } from "zustand/react";
import { authStore, AuthState } from "@/stores/auth-store";

const AuthStoreContext = createContext<typeof authStore | null>(null);

export function AuthStoreProvider({ children }: { children: ReactNode }) {
  const hasHydrated = useStore(authStore, (state) => state.hasHydrated);
  const isAuthenticated = useStore(authStore, (state) => state.isAuthenticated);
  const restoreAttempted = useRef(false);

  useEffect(() => {
    if (!hasHydrated || restoreAttempted.current) return;
    restoreAttempted.current = true;
    if (isAuthenticated) {
      void authStore.getState().fetchUser();
    }
  }, [hasHydrated, isAuthenticated]);

  return (
    <AuthStoreContext.Provider value={authStore}>
      {children}
    </AuthStoreContext.Provider>
  );
}

export function useAuthStore<T = AuthState>(
  selector?: (state: AuthState) => T,
): T {
  const store = useContext(AuthStoreContext);
  if (!store) {
    throw new Error("Missing AuthStoreProvider in tree");
  }
  return useStore(store, selector || ((state) => state as T));
}
