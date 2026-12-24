# Known issues

Open problems that need product or architecture decisions. Remove an entry when it is resolved.

## Design

- The home page is a 2×2 of tiles, so a fifth app needs a layout decision. One full-width tile would fit.
- A link to a Secret Santa exchange keeps working after names are drawn, and can't be replaced with a new one.

## Scale and operations

- Production indexes, Auth provider settings, App Check, backups and alerting have not been reviewed.
- `npm audit` reports moderate advisories in what `firebase-tools` depends on. It is a development tool and nothing
  from it ships, so this waits for a new release. `npm audit --omit=dev` must stay clean.
- `scripts/fix-preload-files.mjs` works around a Next.js 16.5 bug on Windows. Remove it once a build here no longer
  prints "Renamed … page preload files".
- TypeScript stays on 6.0 and ESLint on 9 until `eslint-config-next` supports newer ones.
