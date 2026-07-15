# Teams setup

## Prerequisites

- Node.js 18 or newer
- Permission to upload custom apps in Microsoft Teams
- A Teams meeting where Live Share is available
- mkcert for trusted localhost HTTPS

## Local development package

Install dependencies and generate a local certificate:

```powershell
npm install
npm run setup:https
```

Start the HTTPS server:

```powershell
npm run start:https
```

Verify both pages before opening Teams:

- `https://localhost:3000/`
- `https://localhost:3000/config.html`

Create the Teams package:

```powershell
npm run package:dev
```

Upload `TeamsWhiteboard-Dev.zip` through **Apps > Manage your apps > Upload a
custom app**, then add it to a meeting.

The certificate and private key are generated as `localhost.pem` and
`localhost-key.pem`. They are intentionally ignored by Git and must never be
committed.

## Production package

The production configuration points to:

```text
https://vineeththomasalex.github.io/teams-whiteboard-app/
```

Build and deploy the site:

```powershell
npm run deploy
```

After the first deployment, configure GitHub Pages to serve the root of the
`gh-pages` branch. Then verify:

- `https://vineeththomasalex.github.io/teams-whiteboard-app/`
- `https://vineeththomasalex.github.io/teams-whiteboard-app/config.html`
- `https://vineeththomasalex.github.io/teams-whiteboard-app/manifest.json`

Create the production Teams package:

```powershell
npm run package:prod
```

Upload `TeamsWhiteboard-Prod.zip` to Teams.

## Manifest changes

Development and production manifests live in:

- `public/manifest.json`
- `public/manifest.prod.json`

Before distributing your own deployment:

1. Replace the manifest `id` with a GUID registered for your app.
2. Update developer, privacy, and terms URLs.
3. Update every hosting URL and `validDomains` entry.
4. Increment the manifest version whenever updating an installed Teams app.
5. Rebuild the corresponding Teams package.

## How the meeting flow works

1. Add the app to the meeting.
2. The organizer opens the side panel dashboard.
3. Select **Start Stage** to open private canvases for all participants.
4. Participants draw independently.
5. Select **Share all canvases** to request snapshots.
6. Use the grid and size controls to arrange the returned canvases.
7. Screen-share the organizer dashboard for group review.

## Troubleshooting

### Teams cannot load localhost

- Confirm `npm run start:https` is still running.
- Open `https://localhost:3000` directly and confirm the certificate is trusted.
- Regenerate certificates with `npm run setup:https`.

### Production assets return 404

- Confirm GitHub Pages is serving the `gh-pages` branch.
- Confirm `vite.prod-config.ts` uses `/teams-whiteboard-app/` as its base.
- Re-run `npm run deploy`.

### Teams still uses an older manifest

- Increment the manifest version.
- Run `npm run package:prod` again.
- Remove the old app from the meeting and upload the new ZIP.

### Organizer controls do not appear

- Open the app from a meeting, not a personal or browser-only context.
- Confirm the current Teams user is the meeting organizer.
- Check the browser console for `meeting.getMeetingDetails` errors.
