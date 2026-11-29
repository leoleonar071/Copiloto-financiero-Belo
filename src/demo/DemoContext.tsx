import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { beloClient } from "@/src/services/beloClient";
import { createH01Fixture } from "./fixtures";
import { DemoAction, demoReducer } from "./reducer";
import { DemoState, ScenarioId } from "./types";

interface DemoContextValue {
  state: DemoState;
  dispatch: React.Dispatch<DemoAction>;
  isSyncingLive: boolean;
  refreshLiveContext: () => Promise<void>;
}

const DemoContext = createContext<DemoContextValue | null>(null);

function createDefaultLiveState(scenario: ScenarioId): DemoState {
  const base = createH01Fixture(scenario);
  return demoReducer(base, {
    type: "SET_DATA_SOURCE_MODE",
    mode: "belo_live",
  });
}

export function DemoProvider({
  children,
  initialScenario = "B",
}: {
  children: React.ReactNode;
  initialScenario?: ScenarioId;
}) {
  const [state, dispatch] = useReducer(
    demoReducer,
    initialScenario,
    createDefaultLiveState
  );
  const [isSyncingLive, setIsSyncingLive] = useState(false);
  const activeGoalIdRef = useRef(state.goal.id);
  activeGoalIdRef.current = state.goal.id;

  const refreshLiveContext = useCallback(async () => {
    setIsSyncingLive(true);
    try {
      const liveCtx = await beloClient.fetchLiveContext(activeGoalIdRef.current);
      dispatch({ type: "HYDRATE_LIVE_CONTEXT", payload: liveCtx });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "No pudimos sincronizar con Belo MCP.";
      dispatch({ type: "SET_LIVE_SYNC_ERROR", message: msg });
    } finally {
      setIsSyncingLive(false);
    }
  }, []);

  useEffect(() => {
    if (state.dataSourceMode === "belo_live") {
      void refreshLiveContext();
    }
  }, [state.dataSourceMode, refreshLiveContext]);

  return (
    <DemoContext.Provider
      value={{ state, dispatch, isSyncingLive, refreshLiveContext }}
    >
      {children}
    </DemoContext.Provider>
  );
}

export function useDemo(): DemoContextValue {
  const ctx = useContext(DemoContext);
  if (!ctx) {
    throw new Error("useDemo must be used within DemoProvider");
  }
  return ctx;
}
