"use client";

import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";

const CODE_VERIFIER_KEY = "google-mobile-code-verifier";
const PENDING_SIGNUP_TOKEN_KEY = "google-mobile-pending-signup";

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
  window.sessionStorage.removeItem(PENDING_SIGNUP_TOKEN_KEY);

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
  window.sessionStorage.setItem(PENDING_SIGNUP_TOKEN_KEY, token);
}

export function getGoogleMobilePendingSignupToken(): string | null {
  return window.sessionStorage.getItem(PENDING_SIGNUP_TOKEN_KEY);
}

export function clearGoogleMobilePendingSignupToken(): void {
  window.sessionStorage.removeItem(PENDING_SIGNUP_TOKEN_KEY);
}
