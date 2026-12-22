# Known issues

Open problems that need product or architecture decisions. Remove an entry when it is resolved.

## Scale and operations

- `secretSantaExchanges` is read without pagination.
- Production indexes, Auth provider settings, App Check, backups and alerting have not been reviewed.
- TypeScript stays on 6.0 and ESLint on 9 until `eslint-config-next` supports newer ones.
