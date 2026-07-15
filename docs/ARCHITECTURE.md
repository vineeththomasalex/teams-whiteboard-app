# Architecture

## Purpose

The app supports a meeting exercise where participants work privately and the
organizer decides when to collect and reveal the results.

## Teams surfaces

The React entry point selects a surface using the `page` query parameter:

| URL | Surface | Purpose |
| --- | --- | --- |
| `/` | Meeting side panel | Organizer dashboard, gallery, and controls |
| `/?page=stage` | Meeting stage | One private canvas per participant |

The organizer launches the stage URL with
`meeting.shareAppContentToStage()`. Every participant loads the same page, but
the drawing pixels remain in that participant's browser until sharing is
requested.

## Live Share container

`LiveShareContext.tsx` joins a Fluid container with three initial objects:

| Object | Type | Purpose |
| --- | --- | --- |
| `bus` | `LiveEvent` | Immediate commands, drawing updates, and canvas snapshots |
| `flags` | `SharedMap` | Durable meeting flags and action counters |
| `phase` | `LiveState` | Coarse workflow state such as idle, visible, or editing |

The app has no custom API or database. Teams Live Share provides the meeting
session and GitHub Pages serves static files.

## Canvas exchange

Participant drawing uses a local HTML Canvas. When the organizer sends a
`shareCanvas` event, every client serializes its current canvas as a PNG data
URL and replies with a `canvasData` event containing:

- PNG image data
- Original canvas dimensions
- Participant display name and Teams user ID
- Timestamp

The organizer stores the received snapshots in a local `Map`, draws them into a
configurable grid, and can screen-share that dashboard.

## Main events

| Event | Direction | Purpose |
| --- | --- | --- |
| `shareCanvas` | Organizer to participants | Request current private canvas snapshots |
| `canvasData` | Participant to organizer | Return a PNG snapshot |
| `hostDrawStart`, `hostDrawMove`, `hostDrawEnd` | Organizer to viewers | Replay organizer annotations |
| `hostClearCanvas` | Organizer to viewers | Clear annotations or the full review canvas |
| `hostZoomPan` | Organizer to viewers | Synchronize the review viewport |
| `send-content-to-all` | Organizer broadcast | Request organizer canvas publication |
| `host-canvas-content` | Organizer to participants | Replace participant canvases with organizer content |

## Privacy boundary

Canvas pixels start as local browser state. They leave the participant's browser
only when a Live Share action requests a snapshot. The app does not upload
canvas data to GitHub Pages and does not operate a separate storage service.

This is still a collaborative meeting app: participants should expect the
organizer to be able to request and display their current canvas.

## Key implementation files

- `src/App.tsx`: Teams initialization, identity lookup, and route selection
- `src/components/LiveShareContext.tsx`: Fluid/Live Share session setup
- `src/components/PrivateCanvas.tsx`: participant drawing and snapshot exchange
- `src/components/PrivateToolbar.tsx`: drawing controls
- `src/components/StagePage.tsx`: organizer gallery and shared review canvas
- `src/components/HostActionsButton.tsx`: organizer broadcast actions
