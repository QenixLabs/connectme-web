import nextEnv from "@next/env";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
nextEnv.loadEnvConfig(projectRoot);

const configuredUrl =
  process.env.CAPACITOR_SERVER_URL || process.env.NEXT_PUBLIC_SITE_URL;

if (!configuredUrl) {
  throw new Error(
    "Set CAPACITOR_SERVER_URL or NEXT_PUBLIC_SITE_URL to the hosted app's HTTPS URL",
  );
}

let siteUrl;
try {
  siteUrl = new URL(configuredUrl);
} catch {
  throw new Error("The Capacitor app URL must be a valid HTTPS URL");
}

if (siteUrl.protocol !== "https:" || siteUrl.username || siteUrl.password) {
  throw new Error("The Capacitor app URL must be a valid HTTPS URL");
}

const templatePath = join(projectRoot, "capacitor", "offline-shell.html");
const outputDirectory = join(projectRoot, "www");
const outputPath = join(outputDirectory, "index.html");
const template = readFileSync(templatePath, "utf8");

if (!template.includes("__SITE_URL_JSON__")) {
  throw new Error("The Capacitor offline shell is missing its site URL placeholder");
}

const html = template.replaceAll(
  "__SITE_URL_JSON__",
  JSON.stringify(`${siteUrl.origin}/`),
);

mkdirSync(outputDirectory, { recursive: true });
writeFileSync(outputPath, html);
console.log(`Prepared Capacitor offline screen for ${siteUrl.origin}`);
