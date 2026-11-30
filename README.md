# MPUI Catalog

The application catalog for **[MPUI — Multi Platform Universal Installer](https://github.com/MPUI-org/mpui)**.

Every installable app is described by a small YAML **manifest** that tells MPUI
where to download a silent installer for each platform (Windows, macOS, Linux)
and architecture (x64, arm64, universal). MPUI clients fetch this catalog
directly from `raw.githubusercontent.com` — no API server required.

## Endpoints

| What | URL |
| --- | --- |
| Catalog index | `https://raw.githubusercontent.com/MPUI-org/mpui-catalog/main/index.json` |
| App manifest | `https://raw.githubusercontent.com/MPUI-org/mpui-catalog/main/apps/<id>.yaml` |

## Layout

```
index.json          # machine-readable list of all apps
apps/<id>.yaml      # one manifest per app
scripts/validate.mjs  # structural validator (runs in CI)
.github/workflows/   # CI: validates the catalog on every push/PR
```

## Manifest format (schemaVersion 1)

```yaml
schemaVersion: 1
id: 7zip                      # lowercase kebab-case, matches the filename
name: 7-Zip
vendor: Igor Pavlov
description: Free and open-source file archiver with a very high compression ratio.
homepage: https://www.7-zip.org
license: LGPL-2.1-or-later
categories: [utilities, archiving]
tags: [compression, zip]
platforms:
  windows:                    # windows | macos | linux
    x64:                      # x64 | arm64 | universal
      version: "25.01"
      url: https://www.7-zip.org/a/7z2501-x64.exe
      sha256: <64 hex chars>  # optional but strongly recommended
      sizeBytes: 1600000      # optional
      format: exe             # see table below
      silentArgs: /S          # required for exe
```

### Artifact formats

| Format | Kind | Required fields | Installed by |
| --- | --- | --- | --- |
| `exe` | file | `url`, `silentArgs` | running the exe with `silentArgs` |
| `msi` | file | `url` | `msiexec /i … /qn /norestart` |
| `msix` / `appx` | file | `url` | `Add-AppxPackage` |
| `dmg` | file | `url` | mount + copy `.app` to `/Applications` |
| `pkg` | file | `url` | `installer -pkg … -target /` |
| `deb` | file | `url` | `apt-get install` (fallback `dpkg -i`) |
| `rpm` | file | `url` | `dnf install` (fallback `rpm -Uvh`) |
| `appimage` | file | `url` | copied to `~/.local/bin` + desktop entry |
| `archive` | file | `url` | reserved for extracted archives |
| `winget` | manager | `packageId` | `winget install --id … --silent` |
| `brew` | manager | `packageId` | `brew install --cask …` (falls back to formula) |
| `flatpak` | manager | `packageId` | `flatpak install flathub …` |
| `snap` | manager | `packageId` | `snap install …` |

## Versioning notes

- `version` is used for cache keys and update checks. Use a concrete version
  when the download URL is versioned (e.g. `7z2501-x64.exe`).
- Rolling download endpoints (e.g. Mozilla's `firefox-latest-ssl`, VS Code's
  `sha/download?build=stable`) may use `version: latest` / `version: stable`.
  MPUI then never invalidates the cache automatically — use
  `mpui cache prune` or bump the version when a release matters.
- `sha256` enables MPUI's checksum verification. When absent, MPUI still
  caches and installs but cannot verify the download (the validator warns).

## Adding an app

1. Fork this repository.
2. Create `apps/<id>.yaml` following the schema above.
3. Add a matching entry to `index.json`.
4. Run `npm install && npm run validate` locally (add `--check-urls` to probe
   the download URLs).
5. Open a pull request. CI re-runs the validator.

Please only add apps that can be installed **silently** (no GUI prompts) and
prefer official download sources. For exe installers, always document
`silentArgs`.

## Validation

```bash
npm install
npm run validate       # structural checks
npm run check-urls     # structural checks + HEAD requests to every URL
```

## License

Catalog data (manifests and index): [MIT](LICENSE).
App names and trademarks belong to their respective owners; this catalog only
links to official download sources.
