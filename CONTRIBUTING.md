# Contributing to the MPUI catalog

Thanks for helping grow the catalog!

## Ground rules

- **Official sources only.** Every `url` must point at the software vendor's
  own download infrastructure (or its GitHub releases). No third-party mirrors.
- **Silent installs only.** If an installer cannot run unattended, it does not
  belong in the catalog (yet). For `exe`, `silentArgs` is mandatory.
- **Checksums when possible.** Add `sha256` whenever the vendor publishes one.
  The validator warns when it is missing.
- **One app per manifest.** File name must match the app id:
  `apps/<id>.yaml` with `id: <id>` inside.

## Workflow

1. Fork and create a branch.
2. Write/update the manifest(s).
3. Validate before pushing:

   ```bash
   npm install
   npm run validate
   npm run check-urls   # optional but appreciated
   ```

4. Open a pull request with a short description of the app and where you
   verified the silent-install arguments.

## Updating versions

When a new release appears, update the `version` fields and URLs in the
manifest (and the `versions` map in `index.json`). If the URL is a rolling
"latest" endpoint, leave the URL and bump nothing.

## Questions

Open an issue in
[mpui](https://github.com/MPUI-org/mpui/issues) if something about the schema
or MPUI itself is unclear.
