# Teams Whiteboard App

A Microsoft Teams meeting app where every participant gets a private drawing
canvas and the meeting organizer can collect those canvases into a gallery for
group review.

- App: https://vineeththomasalex.github.io/teams-whiteboard-app/
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Teams setup: [docs/TEAMS_SETUP.md](docs/TEAMS_SETUP.md)

## Meeting experience

1. The organizer opens the app in the meeting side panel.
2. The organizer starts the meeting stage.
3. Every participant draws independently on a private HTML canvas.
4. When the organizer requests submissions, each client sends a PNG snapshot
   through Microsoft Live Share.
5. The organizer dashboard arranges the snapshots in a configurable gallery
   that can be screen-shared for discussion.

Private canvases are isolated by default, but they are not permanently private:
the organizer can explicitly request snapshots or send organizer content back
to participants.

## Features

- Pen, eraser, text, colors, and adjustable tool sizes
- Mouse, touch, middle-click text, and right-drag erasing
- Canvas undo, redo, and clear
- Organizer-only canvas collection and gallery controls
- Live organizer annotations and stage updates
- Static hosting on GitHub Pages; no custom application server

## Technology

- React 18 and TypeScript
- Vite
- Microsoft Teams JavaScript SDK
- Microsoft Live Share and Fluid Framework
- HTML Canvas

Live Share carries meeting events and snapshots. GitHub Pages only serves the
compiled HTML, JavaScript, CSS, icons, configuration page, and Teams manifest.

## Local development

Requirements:

- Node.js 18 or newer
- A Microsoft Teams environment that permits custom app uploads
- [mkcert](https://github.com/FiloSottile/mkcert) for trusted local HTTPS

```powershell
npm install
npm run setup:https
npm run start:https
```

The development app is served at `https://localhost:3000`. Build a sideloadable
Teams package with:

```powershell
npm run package:dev
```

This creates `TeamsWhiteboard-Dev.zip`. See
[docs/TEAMS_SETUP.md](docs/TEAMS_SETUP.md) for the complete Teams workflow.

## Production deployment

The production build is configured for:

```text
https://vineeththomasalex.github.io/teams-whiteboard-app/
```

Deploy the static site and create the production Teams package:

```powershell
npm run deploy
npm run package:prod
```

`npm run deploy` publishes `dist/` to the `gh-pages` branch.
`npm run package:prod` creates `TeamsWhiteboard-Prod.zip`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start an HTTP Vite server for basic browser UI work |
| `npm run setup:https` | Generate trusted localhost certificates with mkcert |
| `npm run start:https` | Start the HTTPS server required by Teams |
| `npm run typecheck` | Run the TypeScript compiler without emitting files |
| `npm run build:dev` | Build with localhost Teams configuration |
| `npm run build:prod` | Build for the GitHub Pages URL |
| `npm run package:dev` | Create the localhost Teams app package |
| `npm run package:prod` | Create the GitHub Pages Teams app package |
| `npm run deploy` | Publish the production build to `gh-pages` |

## Project layout

```text
src/
  components/
    PrivateCanvas.tsx       Participant drawing surface
    PrivateToolbar.tsx      Participant tools
    StagePage.tsx           Organizer dashboard and gallery
    LiveShareContext.tsx    Shared Fluid container setup
  App.tsx                   Teams initialization and surface routing
public/
  manifest*.json            Development and production Teams manifests
  config*.html              Teams tab configuration pages
scripts/
  create-teams-package.ps1  Teams ZIP packaging
  setup-local-https.ps1     Local certificate setup
```

## Important limitations

- Organizer detection uses Teams meeting metadata in the client. Treat this as
  a prototype authorization model, not a server-enforced security boundary.
- Canvas content is held in browser memory and is not intended as durable
  storage.
- The app currently targets Live Share 1.4.2 and Teams JS 2.16.

## Privacy and license

See [PRIVACY.md](PRIVACY.md) for the canvas-sharing behavior and data flow.
See [SECURITY.md](SECURITY.md) for the prototype status and legacy dependency
limitations.
This project is licensed under the [MIT License](LICENSE).
