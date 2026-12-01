#!/usr/bin/env node
/**
 * MPUI catalog validator.
 *
 * Checks index.json and every app manifest (apps/*.yaml) for structural
 * correctness. Run with --check-urls to also probe download URLs.
 *
 * Usage: node scripts/validate.mjs [--check-urls]
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK_URLS = process.argv.includes("--check-urls");

const FILE_FORMATS = new Set([
  "exe", "msi", "msix", "appx", "dmg", "pkg", "deb", "rpm", "appimage", "archive",
]);
const MANAGER_FORMATS = new Set(["winget", "brew", "flatpak", "snap"]);
const PLATFORMS = new Set(["windows", "macos", "linux"]);
const ARCHES = new Set(["x64", "arm64", "universal"]);
const SHA256_RE = /^[a-fA-F0-9]{64}$/;
const ID_RE = /^[a-z0-9][a-z0-9-]*$/;

const errors = [];
const warnings = [];

const err = (where, message) => errors.push(`${where}: ${message}`);
const warn = (where, message) => warnings.push(`${where}: ${message}`);

function validateArtifact(where, artifact) {
  if (!artifact || typeof artifact !== "object") {
    err(where, "artifact must be an object");
    return;
  }
  if (!artifact.version) err(where, "missing version");
  const format = artifact.format;
  if (!FILE_FORMATS.has(format) && !MANAGER_FORMATS.has(format)) {
    err(where, `unknown format "${format}"`);
    return;
  }
  if (MANAGER_FORMATS.has(format)) {
    if (!artifact.packageId) err(where, `format "${format}" requires packageId`);
  } else {
    if (!artifact.url) {
      err(where, `format "${format}" requires url`);
    } else if (!/^https:\/\//.test(artifact.url)) {
      err(where, `url must use https: ${artifact.url}`);
    }
  }
  if (artifact.sha256 !== undefined && !SHA256_RE.test(String(artifact.sha256))) {
    err(where, `sha256 must be 64 hex chars`);
  } else if (artifact.sha256 === undefined && FILE_FORMATS.has(format)) {
    warn(where, "no sha256 checksum (strongly recommended)");
  }
  if (format === "exe" && !artifact.silentArgs) {
    err(where, "exe without silentArgs cannot be installed silently (required)");
  }
}

async function validateManifest(where, manifest, entry) {
  if (manifest.schemaVersion !== 1) err(where, `unknown schemaVersion ${manifest.schemaVersion}`);
  if (!manifest.id || !ID_RE.test(manifest.id)) err(where, `bad id "${manifest.id}"`);
  if (entry && manifest.id !== entry.id) {
    err(where, `manifest id "${manifest.id}" does not match index entry "${entry.id}"`);
  }
  if (!manifest.name) err(where, "missing name");

  const platforms = manifest.platforms ?? {};
  for (const [platform, byArch] of Object.entries(platforms)) {
    if (!PLATFORMS.has(platform)) {
      err(where, `unknown platform "${platform}"`);
      continue;
    }
    for (const [arch, artifact] of Object.entries(byArch ?? {})) {
      if (!ARCHES.has(arch)) {
        err(where, `unknown arch "${arch}"`);
        continue;
      }
      validateArtifact(`${where} > ${platform}/${arch}`, artifact);
    }
  }
  if (Object.keys(platforms).length === 0) {
    err(where, "platforms is empty");
  }
}

async function probeUrls(where, artifact) {
  if (!artifact?.url) return;
  try {
    const response = await fetch(artifact.url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok && response.status !== 403) {
      warn(where, `URL responded ${response.status}`);
    }
  } catch (error) {
    warn(where, `URL unreachable: ${error.message}`);
  }
}

// ---- index.json -----------------------------------------------------------

const indexPath = path.join(ROOT, "index.json");
const index = JSON.parse(await fs.readFile(indexPath, "utf8"));

if (index.schemaVersion !== 1) err("index.json", `unknown schemaVersion ${index.schemaVersion}`);
if (!Array.isArray(index.apps)) err("index.json", "apps must be an array");

const seenIds = new Set();
for (const entry of index.apps ?? []) {
  const where = `index.json > ${entry.id ?? "(missing id)"}`;
  if (!entry.id || !ID_RE.test(entry.id)) err(where, "bad or missing id");
  if (seenIds.has(entry.id)) err(where, "duplicate id");
  seenIds.add(entry.id);
  if (!entry.name) err(where, "missing name");
  if (!entry.manifest) {
    err(where, "missing manifest path");
    continue;
  }
  for (const p of entry.platforms ?? []) {
    if (!PLATFORMS.has(p)) err(where, `unknown platform "${p}"`);
  }

  const manifestPath = path.join(ROOT, entry.manifest);
  try {
    const manifest = parse(await fs.readFile(manifestPath, "utf8"));
    await validateManifest(entry.manifest, manifest, entry);
    if (CHECK_URLS) {
      for (const byArch of Object.values(manifest.platforms ?? {})) {
        for (const artifact of Object.values(byArch ?? {})) {
          await probeUrls(`${entry.manifest} > ${artifact.version}`, artifact);
        }
      }
    }
  } catch (error) {
    if (error.code === "ENOENT") err(where, `manifest file not found: ${entry.manifest}`);
    else err(entry.manifest, error.message);
  }
}

// Orphan manifests on disk that the index does not list.
const appsDir = path.join(ROOT, "apps");
for (const file of await fs.readdir(appsDir)) {
  if (!file.endsWith(".yaml") && !file.endsWith(".yml")) continue;
  const id = file.replace(/\.ya?ml$/, "");
  if (!seenIds.has(id)) warn(`apps/${file}`, "not listed in index.json");
}

// ---- report ---------------------------------------------------------------

for (const message of warnings) console.log(`warn  ${message}`);
for (const message of errors) console.error(`error ${message}`);
console.log(
  `\n${index.apps?.length ?? 0} apps checked — ${errors.length} error(s), ${warnings.length} warning(s)`,
);
process.exit(errors.length > 0 ? 1 : 0);
