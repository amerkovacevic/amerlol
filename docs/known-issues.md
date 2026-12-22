# Known issues

Open problems that need product or architecture decisions. Remove an entry when it is resolved.

## Scale and operations

- `secretSantaExchanges` is read without pagination.
- Production indexes, Auth provider settings, App Check, backups and alerting have not been reviewed.
- The site runs React 18, which Next.js 16 has deprecated. Upgrading to React 19 is a separate change.
