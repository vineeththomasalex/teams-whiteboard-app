import { app, meeting } from "@microsoft/teams-js";

/**
 * Utility to check if the app is running in Microsoft Teams
 */
export function inTeams(): boolean {
  return !!new URLSearchParams(window.location.search).get("inTeams");
}

/**
 * Determines whether the current Teams user is the meeting organizer.
 */
export async function isCurrentUserMeetingOrganizer(): Promise<boolean> {
  await app.initialize();
  const context = await app.getContext();
  const currentUser = context.user;

  if (!currentUser || !meeting.getMeetingDetails) {
    return false;
  }

  return new Promise<boolean>((resolve) => {
    meeting.getMeetingDetails((error, details) => {
      if (error || !details) {
        console.warn("Unable to resolve meeting organizer details.", error);
        resolve(false);
        return;
      }

      const organizer = (details as any).organizer ?? {};
      const matchingId = Boolean(currentUser.id && organizer.id && currentUser.id === organizer.id);
      const currentUpn = currentUser.userPrincipalName?.toLowerCase();
      const organizerUpn = organizer.userPrincipalName?.toLowerCase?.();

      resolve(matchingId || Boolean(currentUpn && organizerUpn && currentUpn === organizerUpn));
    });
  });
}