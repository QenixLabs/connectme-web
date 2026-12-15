// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isNative: false,
  addAppListener: vi.fn(),
  exitApp: vi.fn(),
  openBrowser: vi.fn(),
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
  },
}));

vi.mock("@capacitor/browser", () => ({
  Browser: { open: mocks.openBrowser },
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
      (_event: string, callback: (event: { canGoBack: boolean }) => void) => {
        handleBack = callback;
        return Promise.resolve({
          remove: vi.fn().mockResolvedValue(undefined),
        });
      },
    );
    mocks.isNative = true;
    mocks.exitApp.mockResolvedValue(undefined);

    render(<NativeAppExperience />);
    await waitFor(() => expect(handleBack).toBeDefined());

    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    await act(async () => handleBack?.({ canGoBack: true }));
    expect(back).toHaveBeenCalledOnce();

    await act(async () => handleBack?.({ canGoBack: false }));
    expect(mocks.exitApp).toHaveBeenCalledOnce();
  });

  it("opens external new-tab links in the system browser but leaves Google auth embedded", () => {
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

    const googleAuth = document.createElement("a");
    googleAuth.href = "https://accounts.google.com/signin";
    googleAuth.target = "_blank";
    document.body.append(googleAuth);
    fireEvent.click(googleAuth);
    expect(mocks.openBrowser).toHaveBeenCalledOnce();
    external.remove();
    googleAuth.remove();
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
