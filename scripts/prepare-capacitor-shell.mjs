import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const templatePath = join(projectRoot, "capacitor", "offline-shell.html");
const outputDirectory = join(projectRoot, "www");
const outputPath = join(outputDirectory, "index.html");
const template = readFileSync(templatePath, "utf8");

mkdirSync(outputDirectory, { recursive: true });
writeFileSync(outputPath, template);
console.log("Prepared the local Capacitor web asset placeholder");
