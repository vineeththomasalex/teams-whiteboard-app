import React, { useEffect, useRef, useState } from "react";
import { meeting } from "@microsoft/teams-js";
import { isCurrentUserMeetingOrganizer } from "../utils/teams-utils";
import { useLiveShare } from "./LiveShareContext";

/**
 * HostActionsButton
 * - Uses shared Live Share context
 * - Enabled only for the meeting organizer
 * - Shows dropdown with host actions; broadcasts via LiveEvent + SharedMap + LiveState
 */
export const HostActionsButton: React.FC = () => {
  // UI
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // AuthZ
  const [isHost, setIsHost] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState(true);

  // Live Share from context
  const { bus, flags, phase, loading: liveShareLoading, error } = useLiveShare();

  // ---- one-time init --------------------------------------------------------
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const hostDetected = await isCurrentUserMeetingOrganizer();
        if (mounted) setIsHost(hostDetected);
      } catch (e) {
        console.error("[HostActionsButton] ❌ AUTH INIT FAILED:", e);
        // If init fails, keep button disabled
      } finally {
        if (mounted) {
          console.log("[HostActionsButton] Setting authLoading = false");
          setAuthLoading(false);
        }
      }
    })();

    // Close menu on outside click / ESC
    const onDocClick = (e: MouseEvent) => {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);

    return () => {
      mounted = false;
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // ---- broadcasting helpers -------------------------------------------------
  async function broadcastAction(
    type: "clear-all" | "share-all" | "enable-editing" | "start-stage-page" | "send-content-to-all",
    payload?: Record<string, unknown>
  ) {
    console.log(`[HostActionsButton] ==================== BROADCASTING ACTION: ${type} ====================`);

    if (!bus || !flags || !phase) {
      console.error("[HostActionsButton] ❌ Live Share objects not available!");
      console.error("[HostActionsButton] - bus:", bus);
      console.error("[HostActionsButton] - flags:", flags);
      console.error("[HostActionsButton] - phase:", phase);
      return;
    }

    console.log(`[HostActionsButton] ✅ Live Share objects available, proceeding with broadcast`);
    console.log(`[HostActionsButton] Action type: ${type}`);
    console.log(`[HostActionsButton] Payload:`, payload);

    try {
      // 1) Send an event so listeners can react immediately
      const eventData = { type, ...payload, ts: Date.now() };
      console.log(`[HostActionsButton] Step 1: Sending LiveEvent with data:`, eventData);

      const sendResult = await bus.send(eventData);
      console.log(`[HostActionsButton] ✅ LiveEvent sent successfully:`, sendResult);

      // 2) Update SharedMap + LiveState for durable flags
      console.log(`[HostActionsButton] Step 2: Updating SharedMap and LiveState...`);

      const currentTimestamp = Date.now();

      switch (type) {
        case "clear-all":
          console.log(`[HostActionsButton] Processing clear-all action...`);
          flags.set("lastAction", "clear-all");
          flags.set("lastActionAt", currentTimestamp);
          const newCounter = (Number(flags.get("clearAllCounter")) || 0) + 1;
          console.log(`[HostActionsButton] Setting clearAllCounter to:`, newCounter);
          flags.set("clearAllCounter", newCounter);
          if (phase.set) {
            console.log(`[HostActionsButton] Setting phase to 'idle'`);
            await phase.set("idle");
          }
          break;

        case "share-all":
          console.log(`[HostActionsButton] Processing share-all action...`);
          flags.set("roundVisible", true);
          flags.set("lastAction", "share-all");
          flags.set("lastActionAt", currentTimestamp);
          if (phase.set) {
            console.log(`[HostActionsButton] Setting phase to 'visible'`);
            await phase.set("visible");
          }
          break;

        case "enable-editing":
          console.log(`[HostActionsButton] Processing enable-editing action...`);
          flags.set("editingEnabled", true);
          flags.set("lastAction", "enable-editing");
          flags.set("lastActionAt", currentTimestamp);
          if (phase.set) {
            console.log(`[HostActionsButton] Setting phase to 'editing'`);
            await phase.set("editing");
          }
          break;

        case "start-stage-page":
          console.log(`[HostActionsButton] Processing start-stage-page action...`);
          flags.set("stagePageActive", true);
          flags.set("lastAction", "start-stage-page");
          flags.set("lastActionAt", currentTimestamp);
          if (phase.set) {
            console.log(`[HostActionsButton] Setting phase to 'stage'`);
            await phase.set("stage");
          }
          break;

        case "send-content-to-all":
          console.log(`[HostActionsButton] Processing send-content-to-all action...`);
          flags.set("sendContentToAll", true);
          flags.set("lastAction", "send-content-to-all");
          flags.set("lastActionAt", currentTimestamp);
          const sendCounter = (Number(flags.get("sendContentCounter")) || 0) + 1;
          console.log(`[HostActionsButton] Setting sendContentCounter to:`, sendCounter);
          flags.set("sendContentCounter", sendCounter);
          break;
      }

      console.log(`[HostActionsButton] ✅ SharedMap and LiveState updated`);
      console.log(`[HostActionsButton] Final SharedMap state:`);
      console.log(`[HostActionsButton] - roundVisible:`, flags.get("roundVisible"));
      console.log(`[HostActionsButton] - editingEnabled:`, flags.get("editingEnabled"));
      console.log(`[HostActionsButton] - lastAction:`, flags.get("lastAction"));
      console.log(`[HostActionsButton] - lastActionAt:`, flags.get("lastActionAt"));
      console.log(`[HostActionsButton] - clearAllCounter:`, flags.get("clearAllCounter"));

      console.log(`[HostActionsButton] ==================== BROADCAST COMPLETE ====================`);
    } catch (error) {
      console.error(`[HostActionsButton] ❌ BROADCAST FAILED for action ${type}:`);
      console.error(`[HostActionsButton] Error type:`, typeof error);
      console.error(`[HostActionsButton] Error message:`, error instanceof Error ? error.message : String(error));
      console.error(`[HostActionsButton] Error stack:`, error instanceof Error ? error.stack : 'No stack trace');
      console.error(`[HostActionsButton] Full error object:`, error);
    }
  }

  // ---- handlers for menu items ---------------------------------------------
  const onSendContentToAll = () => broadcastAction("send-content-to-all");
  const onStartStagePage = async () => {
    try {
      console.log("[HostActionsButton] Starting stage page...");

      // First broadcast the action to Live Share
      await broadcastAction("start-stage-page", { active: true });

      // Share content to meeting stage using Teams SDK
      console.log("[HostActionsButton] Sharing content to meeting stage...");
      const stagePageUrl = `${window.location.origin}${window.location.pathname}?page=stage`;
      console.log("[HostActionsButton] Stage page URL:", stagePageUrl);

      meeting.shareAppContentToStage((error: any, result: any) => {
        if (error) {
          console.error("[HostActionsButton] Error sharing to stage:", error);
        } else {
          console.log("[HostActionsButton] Successfully shared to stage:", result);
        }
      }, stagePageUrl);

    } catch (error) {
      console.error("[HostActionsButton] Error in onStartStagePage:", error);
    }
  };

  // ---- render ---------------------------------------------------------------
  const loading = liveShareLoading || authLoading;

  if (loading) {
    return (
      <button className="px-3 py-2 rounded-lg bg-gray-100 text-gray-400 cursor-not-allowed" disabled>
        Host Actions
      </button>
    );
  }

  if (error) {
    return (
      <button className="px-3 py-2 rounded-lg bg-red-100 text-red-400 cursor-not-allowed" disabled>
        Live Share Error
      </button>
    );
  }

  // Only render the button if user is a host
  if (!isHost) {
    return null;
  }

  return (
    <div className="relative inline-block" ref={menuRef}>
      <button
        type="button"
        onClick={() => setMenuOpen((s) => !s)}
        className="px-4 py-2 rounded-lg font-medium transition-colors bg-indigo-600 hover:bg-indigo-700 text-white"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
      >
        Host Actions
        <span className="ml-2 inline-block align-middle">▾</span>
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Host actions"
          className="absolute right-0 mt-2 w-56 rounded-xl border border-gray-200 bg-white shadow-lg overflow-hidden z-50"
        >
          <button
            role="menuitem"
            onClick={() => { setMenuOpen(false); onSendContentToAll(); }}
            className="w-full text-left px-4 py-2 hover:bg-gray-50"
          >
            Send Content to All Canvases
          </button>
          <button
            role="menuitem"
            onClick={() => { setMenuOpen(false); onStartStagePage(); }}
            className="w-full text-left px-4 py-2 hover:bg-gray-50"
          >
            Start Stage Page
          </button>
        </div>
      )}
    </div>
  );
};
