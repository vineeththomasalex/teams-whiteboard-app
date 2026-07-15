import React, { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { app } from "@microsoft/teams-js";
import { LiveShareClient, LiveEvent, LiveState } from "@microsoft/live-share";
import { LiveShareHost } from "@microsoft/teams-js";
import type { IFluidContainer } from "fluid-framework";
import { SharedMap } from "fluid-framework";

const schema = {
  initialObjects: {
    bus: LiveEvent,
    flags: SharedMap,
    phase: LiveState,
  },
} as const;

interface LiveShareContextValue {
  container: IFluidContainer | null;
  bus: LiveEvent | null;
  flags: SharedMap | null;
  phase: LiveState | null;
  loading: boolean;
  error: string | null;
}

const LiveShareContext = createContext<LiveShareContextValue>({
  container: null,
  bus: null,
  flags: null,
  phase: null,
  loading: true,
  error: null,
});

export const useLiveShare = () => {
  const context = useContext(LiveShareContext);
  if (!context) {
    throw new Error("useLiveShare must be used within a LiveShareProvider");
  }
  return context;
};

interface LiveShareProviderProps {
  children: ReactNode;
}

export const LiveShareProvider: React.FC<LiveShareProviderProps> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<IFluidContainer | null>(null);
  const busRef = useRef<LiveEvent | null>(null);
  const flagsRef = useRef<SharedMap | null>(null);
  const phaseRef = useRef<LiveState | null>(null);

  useEffect(() => {
    let mounted = true;

    const initializeLiveShare = async () => {
      try {
        console.log("[LiveShareProvider] ==================== STARTING INITIALIZATION ====================");
        console.log("[LiveShareProvider] Step 1: Initializing Teams SDK...");
        await app.initialize();
        console.log("[LiveShareProvider] ✅ Teams SDK initialized successfully");

        console.log("[LiveShareProvider] Step 2: Creating LiveShareHost...");
        const host = LiveShareHost.create();
        console.log("[LiveShareProvider] ✅ LiveShareHost created:", host);

        console.log("[LiveShareProvider] Step 3: Creating LiveShareClient...");
        const client = new LiveShareClient(host);
        console.log("[LiveShareProvider] ✅ LiveShareClient created:", client);

        console.log("[LiveShareProvider] Step 4: Joining container with schema:", schema);
        const { container } = await client.joinContainer(schema);
        console.log("[LiveShareProvider] ✅ Container joined successfully:", container);

        if (!mounted) {
          console.log("[LiveShareProvider] ⚠️ Component unmounted during initialization, aborting");
          return;
        }

        console.log("[LiveShareProvider] Step 5: Extracting Live Share objects...");
        containerRef.current = container;
        busRef.current = container.initialObjects.bus as LiveEvent;
        flagsRef.current = container.initialObjects.flags as SharedMap;
        phaseRef.current = container.initialObjects.phase as LiveState;

        console.log("[LiveShareProvider] ✅ Live Share objects extracted:");
        console.log("[LiveShareProvider] - bus:", busRef.current);
        console.log("[LiveShareProvider] - flags:", flagsRef.current);
        console.log("[LiveShareProvider] - phase:", phaseRef.current);

        // Initialize Live Share objects
        const bus = busRef.current;
        const flags = flagsRef.current;
        const phase = phaseRef.current;

        console.log("[LiveShareProvider] Step 6: Initializing LiveEvent (bus)...");
        if (bus && typeof bus.initialize === 'function') {
          console.log("[LiveShareProvider] Calling bus.initialize()...");
          await bus.initialize();
          console.log("[LiveShareProvider] ✅ LiveEvent initialized successfully");
        } else {
          console.log("[LiveShareProvider] ⚠️ Bus object missing or no initialize method:", bus);
        }

        console.log("[LiveShareProvider] Step 7: Initializing LiveState...");
        if (phase && typeof phase.initialize === 'function') {
          console.log("[LiveShareProvider] Calling phase.initialize('idle')...");
          await phase.initialize("idle");
          console.log("[LiveShareProvider] ✅ LiveState initialized with 'idle'");
        } else {
          console.log("[LiveShareProvider] ⚠️ Phase object missing or no initialize method:", phase);
        }

        console.log("[LiveShareProvider] Step 8: Setting SharedMap defaults...");
        if (flags) {
          const initialRoundVisible = flags.get("roundVisible");
          const initialEditingEnabled = flags.get("editingEnabled");
          const initialClearAllCounter = flags.get("clearAllCounter");

          console.log("[LiveShareProvider] Current SharedMap values:");
          console.log("[LiveShareProvider] - roundVisible:", initialRoundVisible);
          console.log("[LiveShareProvider] - editingEnabled:", initialEditingEnabled);
          console.log("[LiveShareProvider] - clearAllCounter:", initialClearAllCounter);

          if (initialRoundVisible === undefined) {
            console.log("[LiveShareProvider] Setting roundVisible = false");
            flags.set("roundVisible", false);
          }
          if (initialEditingEnabled === undefined) {
            console.log("[LiveShareProvider] Setting editingEnabled = false");
            flags.set("editingEnabled", false);
          }
          if (initialClearAllCounter === undefined) {
            console.log("[LiveShareProvider] Setting clearAllCounter = 0");
            flags.set("clearAllCounter", 0);
          }

          console.log("[LiveShareProvider] ✅ SharedMap defaults set");
        } else {
          console.log("[LiveShareProvider] ⚠️ Flags object is null/undefined");
        }

        console.log("[LiveShareProvider] ==================== INITIALIZATION COMPLETE ====================");
      } catch (e) {
        console.error("[LiveShareProvider] ❌ INITIALIZATION FAILED:");
        console.error("[LiveShareProvider] Error type:", typeof e);
        console.error("[LiveShareProvider] Error message:", e instanceof Error ? e.message : String(e));
        console.error("[LiveShareProvider] Error stack:", e instanceof Error ? e.stack : 'No stack trace');
        console.error("[LiveShareProvider] Full error object:", e);
        if (mounted) {
          setError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (mounted) {
          console.log("[LiveShareProvider] Setting loading = false");
          setLoading(false);
        }
      }
    };

    initializeLiveShare();

    return () => {
      mounted = false;
    };
  }, []);

  const contextValue: LiveShareContextValue = {
    container: containerRef.current,
    bus: busRef.current,
    flags: flagsRef.current,
    phase: phaseRef.current,
    loading,
    error,
  };

  console.log("[LiveShareProvider] Context value update:");
  console.log("[LiveShareProvider] - container:", contextValue.container);
  console.log("[LiveShareProvider] - bus:", contextValue.bus);
  console.log("[LiveShareProvider] - flags:", contextValue.flags);
  console.log("[LiveShareProvider] - phase:", contextValue.phase);
  console.log("[LiveShareProvider] - loading:", contextValue.loading);
  console.log("[LiveShareProvider] - error:", contextValue.error);

  return (
    <LiveShareContext.Provider value={contextValue}>
      {children}
    </LiveShareContext.Provider>
  );
};