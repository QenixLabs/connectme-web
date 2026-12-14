import { loadEnvConfig } from "@next/env";
import type { CapacitorConfig } from "@capacitor/cli";

loadEnvConfig(process.cwd());

const configuredAppUrl =
  process.env.CAPACITOR_SERVER_URL || process.env.NEXT_PUBLIC_SITE_URL;

if (!configuredAppUrl) {
  throw new Error(
    "Set CAPACITOR_SERVER_URL or NEXT_PUBLIC_SITE_URL to the hosted app's HTTPS URL",
  );
}

let appUrl: URL;
try {
  appUrl = new URL(configuredAppUrl);
} catch {
  throw new Error("The Capacitor app URL must be a valid HTTPS URL");
}

if (appUrl.protocol !== "https:" || appUrl.username || appUrl.password) {
  throw new Error("The Capacitor app URL must be a valid HTTPS URL");
}

const allowNavigation = [appUrl.hostname, "accounts.google.com"];
const apiUrl =
  process.env.CAPACITOR_API_URL || process.env.NEXT_PUBLIC_API_URL;
if (apiUrl) {
  try {
    const apiHostname = new URL(apiUrl).hostname.toLowerCase();
    const isLoopback =
      apiHostname === "localhost" ||
      apiHostname.endsWith(".localhost") ||
      apiHostname === "127.0.0.1" ||
      apiHostname === "[::1]";
    if (!isLoopback) allowNavigation.push(apiHostname);
  } catch {
    throw new Error("CAPACITOR_API_URL or NEXT_PUBLIC_API_URL must be a valid URL");
  }
}

const config: CapacitorConfig = {
  appId: process.env.CAPACITOR_APP_ID || "com.morporfiil.app",
  appName: "Morporfiil",
  webDir: "www",
  server: {
    cleartext: false,
    allowNavigation,
  },
};

export default config;
