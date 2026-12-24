# amer.lol

Amer's personal site, and the small apps on it. It is a statically exported Next.js 16 site on Firebase
Hosting, with Firebase Auth for accounts and Firestore for synced data.

## Getting started

Requires Node.js 22+. Firebase settings come from `NEXT_PUBLIC_FIREBASE_*` variables in `.env`.

```bash
npm install
npm run dev     # http://localhost:3000, using the live database
npm run build   # static site in out/
```

`npm run dev:local` runs the same site against a throwaway database and sign-in on this computer (needs Java 25+).
Use it to try sign-ups, exchanges and games without touching real data. Everything in it is gone when it stops.

## Project structure

```
app/
  (site)/                  Pages that share the header and footer
    page.tsx               Home: every app as a tile, plus the color picker
    a/[appId]/page.tsx     Every app, statically generated from the registry
    about/  account/
  not-found.tsx            The Lost & Found 404 page
  layout.tsx               Fonts and providers: theme, auth, profile, site color
components/
  apps/                    One folder per app, plus the shared shell and settings panel
  tiles/                   App tiles, their drawings, and the color picker
  auth/                    Auth and profile providers, sign-in dialog, username onboarding
  layout/  not-found/  account/
  ui/                      Base components (Radix)
lib/
  apps/                    Registry, settings schemas, lazy component map, pure app logic
  hooks/                   useAsync, useHydrated
  firebase/                config.ts (app + auth), db.ts (Firestore), user-facing errors
  account/  secret-santa/  whos-in/     Data access for accounts and the shared apps
scripts/                   Firestore rules generation, local emulators and a fix for Windows builds
tests/                     Vitest suites
docs/                      Guides and known issues
```

To add an app, follow [docs/creating-new-apps.md](docs/creating-new-apps.md). Open problems are tracked in
[docs/known-issues.md](docs/known-issues.md).

## Performance notes

- Each app page downloads only its own app.
- The Firestore SDK is not part of the shared bundle. Site-wide code loads it on demand once someone signs
  in, and app chunks import it from `lib/firebase/db`.
- Pages have no entrance animations. Motion is only used by Next Watch's list and the 404 page.

## Data

`firestore.rules` is the source of truth for the data model. Per-user data lives under `users/{uid}` (profile
fields plus one settings subcollection per app). Shared data lives in `secretSantaExchanges` and
`whosInGames`; both open by link, where the id is the invitation, and nobody can list other people's.
`usernames/{lowercase name}` reserves each @username for one account; `saveProfile` keeps it in step. Who's In
guests use Firebase anonymous sign-in, so that provider must stay enabled. Settings validators in the rules
are generated from `lib/apps/settings.ts` with `npm run generate:settings-rules`.

## Checks

```bash
npm run check:foundation  # settings rules, formatting, lint, types, tests, build
npm run test:rules        # Firestore rules against the emulator (needs Java 25+)
npm run format            # apply Prettier
```

CI runs the same checks on pushes and pull requests (`.github/workflows/validate.yml`).

## Deploying

Deploy from an up-to-date `main`. The site and the database rules deploy separately:

```bash
npm run build && npx firebase deploy --only hosting
npx firebase deploy --only firestore:rules
```

When a change needs both, think about the order: people keep using the old site until they refresh. Rules that
allow less go live after the site that copes with them.

## Design

The site is built from the logo: four rounded tiles with big outer corners, small inner ones and thin gaps
(`.tiles` in `app/globals.css`). Each app owns a tile and a drawing, on the home page and atop its own page.

- **Color.** People pick one of five colors (`lib/theme-colors.ts`). It sets a hue on `<html data-accent>`, and
  every color in `app/globals.css` derives from that hue. Use the tokens (`primary`, `deep`, `tint`, `card`…),
  never fixed colors, so a pick repaints everything. `text-primary` is a readable text shade, not the fill.
- **Type.** Headings are Anybody, set wide like the logo's letters. Everything else is Atkinson Hyperlegible Next.
- **Surfaces** are flat. No shadows, blur, gradients or decorative icons.
- **Words** are Amer's: first person, plain and short. No marketing copy.

## License

See [LICENSE](LICENSE).
