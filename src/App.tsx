import { useState, useEffect, useRef } from "react";
import { app, meeting } from "@microsoft/teams-js";
import { inTeams } from "./utils/teams-utils";
import { PrivateWhiteboardApp } from "./components/PrivateWhiteboardApp";
import { LoadingSpinner } from "./components/LoadingSpinner";
import { ErrorDisplay } from "./components/ErrorDisplay";
import { StagePage } from "./components/StagePage";
import { LiveShareProvider } from "./components/LiveShareContext";

// --- Types (hoisted) ---
interface UserIdentityInfo {
  displayName?: string;
  userPrincipalName?: string;
  id?: string;
  loginHint?: string;
  userObjectId?: string;
  aadObjectId?: string;
}

interface MeetingInfo {
  title?: string;
  organizer?: { displayName?: string; userPrincipalName?: string; id?: string };
  isOrganizer?: boolean;
  host?: { displayName?: string; userPrincipalName?: string; id?: string };
}

// --- Module-level hint (fast path) ---
const QUERY_IN_TEAMS = inTeams();

export default function App() {
  const initializeStartedRef = useRef(false);
  const [initialized, setInitialized] = useState(false);
  const [isTeams, setIsTeams] = useState<boolean>(QUERY_IN_TEAMS);
  const [initError, setInitError] = useState<Error | null>(null);
  const [userInfo, setUserInfo] = useState<UserIdentityInfo | null>(null);
  const [meetingInfo, setMeetingInfo] = useState<MeetingInfo | null>(null);
  const [isInMeetingSurface, setIsInMeetingSurface] = useState(false);

  // Simple routing based on URL parameters
  const getCurrentPage = () => {
    const urlParams = new URLSearchParams(window.location.search);
    const page = urlParams.get('page');
    return page || 'main';
  };

  const [currentPage, setCurrentPage] = useState(getCurrentPage());

  // Listen for URL changes (for stage page navigation)
  useEffect(() => {
    const handlePopState = () => {
      setCurrentPage(getCurrentPage());
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (initializeStartedRef.current) return;
    initializeStartedRef.current = true;

    (async () => {
      try {
        console.log("App: Attempting Teams SDK initialize");
        await app.initialize();
        setIsTeams(true);

        // Context (works in any Teams surface)
        const context = await app.getContext();
        const user = (context as any)?.user || {};
        const meetCtx = (context as any)?.meeting || {};
        const frameCtx: string | undefined = (context as any)?.page?.frameContext;

        // Are we actually in a meeting surface?
        const meetingSurfaces = new Set(["meetingStage", "meetingSidePanel", "meetingChatTab", "meetingDetailsTab"]);
        const inMeetingSurface =
          (frameCtx && meetingSurfaces.has(frameCtx)) ||
          // fallback if SDK variant uses array:
          Array.isArray((context as any)?.page?.contexts) &&
          ((context as any).page.contexts as string[]).some(c => meetingSurfaces.has(c));

        setIsInMeetingSurface(Boolean(inMeetingSurface));

        // Build identity
        const identity: UserIdentityInfo = {
          displayName: user.displayName,
          userPrincipalName: user.userPrincipalName || user.loginHint,
          loginHint: user.loginHint,
          id: user.id,
          userObjectId: user.id || user.userObjectId || user.aadObjectId,
          aadObjectId: user.aadObjectId || user.id,
        };
        if (!identity.displayName && identity.userPrincipalName) {
          const local = identity.userPrincipalName.split("@")[0];
          identity.displayName = local.replace(/\./g, " ");
        }
        // Dev overrides via query string (optional)
        const params = new URLSearchParams(window.location.search);
        if (!identity.displayName && params.get("user")) identity.displayName = params.get("user") || undefined;
        if (!identity.userPrincipalName && params.get("upn")) identity.userPrincipalName = params.get("upn") || undefined;
        setUserInfo(identity);

        // Try to get richer meeting details only if in a meeting surface
        let meetingResolved = false;
        if (inMeetingSurface && meeting?.getMeetingDetails) {
          await new Promise<void>(resolve => {
            meeting.getMeetingDetails((error, details) => {
              if (error) {
                console.info("App: meeting.getMeetingDetails not available here:", error);
                return resolve();
              }
              const organizer = (details as any)?.organizer || {};
              const title = (details as any)?.title || meetCtx?.meetingTitle;
              const matchingId = Boolean(
                identity.id &&
                organizer?.id &&
                identity.id === organizer.id
              );
              const matchingUpn = Boolean(
                identity.userPrincipalName &&
                organizer?.userPrincipalName &&
                identity.userPrincipalName.toLowerCase() === organizer.userPrincipalName.toLowerCase()
              );
              const isOrganizer = matchingId || matchingUpn;

              setMeetingInfo({
                title,
                organizer: {
                  displayName: organizer?.displayName,
                  userPrincipalName: organizer?.userPrincipalName,
                  id: organizer?.id,
                },
                host: {
                  displayName: organizer?.displayName,
                  userPrincipalName: organizer?.userPrincipalName,
                  id: organizer?.id,
                },
                isOrganizer,
              });
              meetingResolved = true;
              resolve();
            });
          });
        }

        // Fallback: use title from context if details not resolved
        if (!meetingResolved && meetCtx?.meetingTitle) {
          setMeetingInfo(mi => mi || { title: meetCtx.meetingTitle });
        }

        // Finish init
        app.notifyAppLoaded();
        app.notifySuccess();
        setInitialized(true);
        console.log("App: Teams client SDK initialized successfully");
      } catch (err) {
        console.warn("App: Teams initialize failed; assuming non-Teams host.", err);
        setIsTeams(false);
        if (QUERY_IN_TEAMS) setInitError(err as Error);
      }
    })();
  }, []);

  // Loading / error states
  if (isTeams && !initialized && !initError) return <LoadingSpinner message="Initializing Teams app..." />;
  if (initError) return <ErrorDisplay error={initError} />;

  // App ready
  const appReady = (isTeams && initialized) || !isTeams;

  // Render stage page if requested - NOW SHOWS PRIVATE WHITEBOARD
  if (currentPage === 'stage') {
    return (
      <div className="app-container">
        {appReady ? (
          <PrivateWhiteboardApp
            userInfo={userInfo || (!isTeams ? { displayName: 'Local Browser' } : { displayName: 'Unknown User' })}
            meetingInfo={meetingInfo}
          />
        ) : (
          <LoadingSpinner message="Loading..." />
        )}
      </div>
    );
  }

  // Main/Side Panel view - NOW SHOWS COLLABORATIVE STAGE
  return (
    <LiveShareProvider>
      <StagePage />
    </LiveShareProvider>
  )
}
