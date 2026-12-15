// @vitest-environment jsdom

import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authApi } from "@/lib/api/auth";
import { authStore, type User } from "@/stores/auth-store";
import { AuthStoreProvider } from "@/providers/auth-store-provider";

const originalFetchUser = authStore.getState().fetchUser;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  authStore.setState({
    user: null,
    accessToken: null,
    isAuthenticated: false,
    isLoading: false,
    error: null,
    hasHydrated: true,
    fetchUser: originalFetchUser,
  });
  authStore.persist.clearStorage();
});

describe("AuthStoreProvider", () => {
  it("restores a persisted session after auth state has hydrated", async () => {
    const fetchUser = vi.fn().mockResolvedValue(undefined);
    authStore.setState({
      hasHydrated: false,
      isAuthenticated: true,
      fetchUser,
    });

    render(
      <AuthStoreProvider>
        <div>App</div>
      </AuthStoreProvider>,
    );
    expect(fetchUser).not.toHaveBeenCalled();

    act(() => authStore.setState({ hasHydrated: true }));

    await waitFor(() => expect(fetchUser).toHaveBeenCalledOnce());
  });

  it("keeps a saved session when the user lookup fails temporarily", async () => {
    const user: User = {
      _id: "user-1",
      email: "person@example.com",
      role: "recruiter",
      is_email_verified: true,
      is_phone_verified: true,
      verification_tier: 0,
      trust_score: 0,
      status: "active",
      created_at: "",
      updated_at: "",
    };
    vi.spyOn(authApi, "getCurrentUser").mockRejectedValue(
      new Error("API temporarily unavailable"),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    authStore.setState({ user, isAuthenticated: true });

    await authStore.getState().fetchUser();

    expect(authStore.getState().user).toEqual(user);
    expect(authStore.getState().isAuthenticated).toBe(true);
    expect(authStore.getState().isLoading).toBe(false);
    expect(authStore.getState().error).toContain("API temporarily unavailable");
  });
});
