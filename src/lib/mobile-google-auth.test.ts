// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isNative: true,
  platform: "android",
  openBrowser: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => mocks.isNative,
    getPlatform: () => mocks.platform,
  },
}));

vi.mock("@capacitor/browser", () => ({
  Browser: { open: mocks.openBrowser },
}));

import {
  getGoogleMobilePendingSignupToken,
  openGoogleAuthInSystemBrowser,
  setGoogleMobilePendingSignupToken,
} from "@/lib/mobile-google-auth";

describe("mobile Google authentication", () => {
  afterEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    mocks.isNative = true;
    mocks.platform = "android";
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("opens Android OAuth in the system browser with a PKCE challenge", async () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(7);
        return bytes;
      },
      subtle: {
        digest: vi.fn().mockResolvedValue(new Uint8Array(32).fill(9).buffer),
      },
    });
    mocks.openBrowser.mockResolvedValue(undefined);

    await expect(
      openGoogleAuthInSystemBrowser("/api/v1/auth/google?intent=login"),
    ).resolves.toBe(true);

    const [browserOptions] = mocks.openBrowser.mock.calls[0];
    const openedUrl = new URL(browserOptions.url);
    expect(openedUrl.origin).toBe(window.location.origin);
    expect(openedUrl.searchParams.get("client")).toBe("android");
    expect(openedUrl.searchParams.get("code_challenge")).toMatch(
      /^[A-Za-z0-9_-]{43}$/,
    );
    expect(
      window.sessionStorage.getItem("google-mobile-code-verifier"),
    ).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("keeps web Google OAuth on its existing redirect flow", async () => {
    mocks.isNative = false;
    await expect(
      openGoogleAuthInSystemBrowser("/api/v1/auth/google?intent=login"),
    ).resolves.toBe(false);
    expect(mocks.openBrowser).not.toHaveBeenCalled();
  });

  it("clears the verifier if the system browser cannot open", async () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(7);
        return bytes;
      },
      subtle: {
        digest: vi.fn().mockResolvedValue(new Uint8Array(32).fill(9).buffer),
      },
    });
    window.localStorage.setItem("google-mobile-pending-signup", "old-token");
    mocks.openBrowser.mockRejectedValue(new Error("browser unavailable"));

    await expect(
      openGoogleAuthInSystemBrowser("/api/v1/auth/google?intent=login"),
    ).rejects.toThrow("browser unavailable");
    expect(
      window.sessionStorage.getItem("google-mobile-code-verifier"),
    ).toBeNull();
    expect(
      window.localStorage.getItem("google-mobile-pending-signup"),
    ).toBeNull();
  });

  it("persists the pending signup token across WebView session restarts", () => {
    const token = "a".repeat(64);
    setGoogleMobilePendingSignupToken(token);

    window.sessionStorage.clear();

    expect(getGoogleMobilePendingSignupToken()).toBe(token);
  });

  it("discards pending signup tokens after the backend session lifetime", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T12:00:00Z"));
    setGoogleMobilePendingSignupToken("a".repeat(64));
    vi.setSystemTime(new Date("2026-12-16T12:10:01Z"));

    expect(getGoogleMobilePendingSignupToken()).toBeNull();
    expect(
      window.localStorage.getItem("google-mobile-pending-signup"),
    ).toBeNull();
    vi.useRealTimers();
  });
});
