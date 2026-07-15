# Privacy

## Summary

Teams Whiteboard is a client-side meeting app. It does not operate a custom
application server, database, analytics service, or advertising system.

## Data handled by the app

The app may process:

- Teams display name, user ID, and meeting organizer metadata
- Live Share session identifiers and events
- Canvas drawings serialized as PNG data URLs

Canvas content begins as local browser state. The meeting organizer can request
the current canvas from every participant, at which point the snapshot is sent
through Microsoft Live Share and displayed in the organizer dashboard. The
organizer can also send organizer canvas content back to participants.

## Storage and retention

GitHub Pages stores and serves only the static application files. It does not
receive meeting canvas content from this application.

Canvas pixels and collected snapshots are held in browser memory for the active
session. The app does not intentionally provide durable canvas storage.
Microsoft Teams, Live Share, Fluid Framework, GitHub Pages, and the user's
browser may process operational data according to their own policies.

## User expectations

Participants should treat their canvas as private only until the organizer
requests sharing. The interface is intended for meeting exercises where this
collection behavior is understood by everyone involved.

## Contact

Questions can be filed at:
https://github.com/vineeththomasalex/teams-whiteboard-app/issues
