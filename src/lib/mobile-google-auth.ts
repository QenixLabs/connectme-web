"use client";

import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";

const CODE_VERIFIER_KEY = "google-mobile-code-verifier";
const PENDING_SIGNUP_TOKEN_KEY = "google-mobile-pending-signup";
const PENDING_SIGNUP_TTL_MS = 10 * 60 * 1000;

export type MobileGoogleExchangeResult =
  | {
      pending_signup_token: string;
      role?: "talent" | "recruiter" | "provider";
    }
  | {
      access_token: string;
    };

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function createPkcePair(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const random = crypto.getRandomValues(new Uint8Array(32));
  const verifier = encodeBase64Url(random);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return { verifier, challenge: encodeBase64Url(new Uint8Array(digest)) };
}

export async function openGoogleAuthInSystemBrowser(
  url: string,
): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
    return false;
  }

  const { verifier, challenge } = await createPkcePair();
  const authUrl = new URL(url, window.location.origin);
  authUrl.searchParams.set("client", "android");
  authUrl.searchParams.set("code_challenge", challenge);
  window.sessionStorage.setItem(CODE_VERIFIER_KEY, verifier);
  clearGoogleMobilePendingSignupToken();

  try {
    await Browser.open({ url: authUrl.href, toolbarColor: "#1A5BDB" });
    return true;
  } catch (error) {
    window.sessionStorage.removeItem(CODE_VERIFIER_KEY);
    throw error;
  }
}

export function takeGoogleMobileCodeVerifier(): string | null {
  const verifier = window.sessionStorage.getItem(CODE_VERIFIER_KEY);
  window.sessionStorage.removeItem(CODE_VERIFIER_KEY);
  return verifier;
}

export function setGoogleMobilePendingSignupToken(token: string): void {
  window.localStorage.setItem(
    PENDING_SIGNUP_TOKEN_KEY,
    JSON.stringify({ token, savedAt: Date.now() }),
  );
}

export function getGoogleMobilePendingSignupToken(): string | null {
  const stored = window.localStorage.getItem(PENDING_SIGNUP_TOKEN_KEY);
  if (stored) {
    try {
      const value: unknown = JSON.parse(stored);
      if (
        typeof value === "object" &&
        value !== null &&
        "token" in value &&
        typeof value.token === "string" &&
        /^[a-f0-9]{64}$/.test(value.token) &&
        "savedAt" in value &&
        typeof value.savedAt === "number" &&
        Date.now() >= value.savedAt &&
        Date.now() - value.savedAt < PENDING_SIGNUP_TTL_MS
      ) {
        return value.token;
      }
    } catch {
      // Remove malformed or expired data below.
    }

    window.localStorage.removeItem(PENDING_SIGNUP_TOKEN_KEY);
  }

  // Migrate a token written by an older app version before expiring it.
  const legacyToken = window.sessionStorage.getItem(PENDING_SIGNUP_TOKEN_KEY);
  if (legacyToken) {
    window.sessionStorage.removeItem(PENDING_SIGNUP_TOKEN_KEY);
    setGoogleMobilePendingSignupToken(legacyToken);
    return legacyToken;
  }

  return null;
}

export function clearGoogleMobilePendingSignupToken(): void {
  window.localStorage.removeItem(PENDING_SIGNUP_TOKEN_KEY);
  window.sessionStorage.removeItem(PENDING_SIGNUP_TOKEN_KEY);
}
