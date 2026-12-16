// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isNative: false,
  addAppListener: vi.fn(),
  exitApp: vi.fn(),
  openBrowser: vi.fn(),
  closeBrowser: vi.fn(),
  getLaunchUrl: vi.fn().mockResolvedValue(undefined),
  exchangeMobileGoogleCode: vi.fn(),
  storeAuth: {
    isAuthenticated: false,
    setAccessToken: vi.fn(),
    fetchUser: vi.fn(),
  },
  toastSuccess: vi.fn(),
  routerReplace: vi.fn(),
  pathname: "/",
  authState: {
    hasHydrated: false,
    isAuthenticated: false,
    user: null as null | {
      role: "talent" | "recruiter" | "provider" | "admin";
      username?: string;
      onboarding_completed?: boolean;
      onboarding_exempted?: boolean;
    },
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.routerReplace }),
  usePathname: () => mocks.pathname,
}));

vi.mock("@/providers/auth-store-provider", () => ({
  useAuthStore: (selector: (state: typeof mocks.authState) => unknown) =>
    selector(mocks.authState),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => mocks.isNative,
    getPlatform: () => (mocks.isNative ? "android" : "web"),
  },
}));

vi.mock("@capacitor/app", () => ({
  App: {
    addListener: mocks.addAppListener,
    exitApp: mocks.exitApp,
    getLaunchUrl: mocks.getLaunchUrl,
  },
}));

vi.mock("@capacitor/browser", () => ({
  Browser: { open: mocks.openBrowser, close: mocks.closeBrowser },
}));

vi.mock("@/lib/api", () => ({
  authApi: { exchangeMobileGoogleCode: mocks.exchangeMobileGoogleCode },
}));

vi.mock("@/stores/auth-store", () => ({
  authStore: { getState: () => mocks.storeAuth },
}));

vi.mock("@capacitor/network", () => ({
  Network: {
    addListener: vi.fn(),
    getStatus: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: vi.fn(),
  },
}));

import {
  NativeAppExperience,
  NetworkStatusBanner,
} from "@/components/native-app-experience";

describe("NativeAppExperience", () => {
  afterEach(() => {
    cleanup();
    mocks.isNative = false;
    mocks.pathname = "/";
    mocks.authState.hasHydrated = false;
    mocks.authState.isAuthenticated = false;
    mocks.authState.user = null;
    mocks.storeAuth.isAuthenticated = false;
    mocks.storeAuth.setAccessToken.mockReset();
    mocks.storeAuth.fetchUser.mockReset();
    mocks.getLaunchUrl.mockResolvedValue(undefined);
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  it("redirects authenticated Capacitor launches from home to the user's workspace", async () => {
    mocks.isNative = true;
    mocks.authState.hasHydrated = true;
    mocks.authState.isAuthenticated = true;
    mocks.authState.user = {
      role: "recruiter",
      onboarding_completed: true,
    };
    mocks.addAppListener.mockImplementation(() =>
      Promise.resolve({ remove: vi.fn().mockResolvedValue(undefined) }),
    );

    render(<NativeAppExperience />);

    await waitFor(() =>
      expect(mocks.routerReplace).toHaveBeenCalledWith(
        "/recruiter/dashboard",
      ),
    );
  });

  it("uses browser history for Android back and exits only at the root", async () => {
    let handleBack: ((event: { canGoBack: boolean }) => void) | undefined;
    mocks.addAppListener.mockImplementation(
      (event: string, callback: (event: { canGoBack: boolean }) => void) => {
        if (event === "backButton") handleBack = callback;
        return Promise.resolve({
          remove: vi.fn().mockResolvedValue(undefined),
        });
      },
    );
    mocks.isNative = true;
    mocks.exitApp.mockResolvedValue(undefined);
    render(<NativeAppExperience />);
    await waitFor(() => expect(mocks.addAppListener).toHaveBeenCalled());

    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    await act(async () => handleBack?.({ canGoBack: true }));
    expect(back).toHaveBeenCalledOnce();

    await act(async () => handleBack?.({ canGoBack: false }));
    expect(mocks.exitApp).toHaveBeenCalledOnce();
  });

  it("opens external new-tab links in the system browser", () => {
    mocks.isNative = true;
    mocks.openBrowser.mockResolvedValue(undefined);
    render(<NativeAppExperience />);

    const external = document.createElement("a");
    external.href = "https://example.com";
    external.target = "_blank";
    document.body.append(external);
    fireEvent.click(external);
    expect(mocks.openBrowser).toHaveBeenCalledWith({
      url: "https://example.com/",
      toolbarColor: "#1A5BDB",
    });

    expect(mocks.openBrowser).toHaveBeenCalledOnce();
    external.remove();
  });

  it("exchanges the Android Google deep-link code and restores the app session", async () => {
    let handleAppUrlOpen: ((event: { url: string }) => void) | undefined;
    mocks.isNative = true;
    mocks.openBrowser.mockResolvedValue(undefined);
    mocks.closeBrowser.mockResolvedValue(undefined);
    mocks.exchangeMobileGoogleCode.mockResolvedValue({
      access_token: "access-token",
      refresh_token: "refresh-token",
    });
    mocks.storeAuth.fetchUser.mockImplementation(async () => {
      mocks.storeAuth.isAuthenticated = true;
    });
    mocks.addAppListener.mockImplementation(
      (event: string, callback: (event: { url: string }) => void) => {
        if (event === "appUrlOpen") handleAppUrlOpen = callback;
        return Promise.resolve({ remove: vi.fn().mockResolvedValue(undefined) });
      },
    );
    window.sessionStorage.setItem("google-mobile-code-verifier", "v".repeat(43));

    render(<NativeAppExperience />);
    await waitFor(() => expect(handleAppUrlOpen).toBeDefined());
    act(() =>
      handleAppUrlOpen?.({
        url: `morporfiil://auth/google?code=${"a".repeat(64)}`,
      }),
    );

    await waitFor(() =>
      expect(mocks.routerReplace).toHaveBeenCalledWith("/auth/callback/google"),
    );
    expect(mocks.exchangeMobileGoogleCode).toHaveBeenCalledWith(
      "a".repeat(64),
      "v".repeat(43),
    );
    expect(mocks.storeAuth.setAccessToken).toHaveBeenCalledWith("access-token");
  });
});

describe("NetworkStatusBanner", () => {
  let originalOnline: boolean;

  afterEach(() => {
    cleanup();
    mocks.isNative = false;
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: originalOnline,
    });
  });

  it("shows an offline warning and announces when the connection returns", () => {
    mocks.isNative = false;
    originalOnline = navigator.onLine;
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: false,
    });

    render(<NetworkStatusBanner />);
    expect(screen.getByRole("status").textContent).toContain(
      "You're offline. Some features won't load until you reconnect.",
    );

    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: true,
    });
    act(() => window.dispatchEvent(new Event("online")));

    expect(screen.queryByRole("status")).toBeNull();
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Connection restored.");
  });
});
