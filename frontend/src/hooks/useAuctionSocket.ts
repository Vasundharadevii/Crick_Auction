import { useCallback, useEffect, useRef, useState } from "react";
import { api, resolveWsUrl } from "../services/api";
import { AuctionState } from "../types";

export function useAuctionSocket(tournamentId: string | number | undefined) {
  const [state, setState] = useState<AuctionState | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [remoteSelectedTeamId, setRemoteSelectedTeamId] = useState<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef<number>(0);

  const fetchStateSnapshot = useCallback(async () => {
    if (!tournamentId) return;
    try {
      const res = await api.get<AuctionState>(`/auction/${tournamentId}/state/`, {
        params: { _t: Date.now() },
      });
      setState(res.data);
      setError(null);
    } catch (err: any) {
      const status = err?.response?.status;
      if (!status || status === 502 || status === 503 || status === 504) {
        setError(
          "Live auction server is waking up from idle sleep (usually 20–50 seconds on free hosting). Reconnecting automatically..."
        );
      } else {
        setError(err?.response?.data?.detail || "Could not load auction state.");
      }
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

  const broadcastSelectedTeam = useCallback((teamId: number | null) => {
    setRemoteSelectedTeamId(teamId);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify({ type: "select_team", team_id: teamId }));
      } catch {
        // non-fatal
      }
    }
  }, []);

  const clearRemoteSelectedTeam = useCallback(() => {
    setRemoteSelectedTeamId(null);
  }, []);

  useEffect(() => {
    if (!tournamentId) return;
    fetchStateSnapshot();

    let isUnmounted = false;

    const connect = () => {
      if (isUnmounted) return;
      const wsUrl = resolveWsUrl(tournamentId);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (isUnmounted) return;
        setConnected(true);
        retryCountRef.current = 0;
      };

      ws.onmessage = (event) => {
        if (isUnmounted) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "auction_state" && msg.state) {
            setState(msg.state);
            setLoading(false);
            setError(null);
          } else if (msg.type === "selected_team") {
            setRemoteSelectedTeamId(msg.team_id != null ? Number(msg.team_id) : null);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (isUnmounted) return;
        setConnected(false);
        const delay = Math.min(8000, 1000 * Math.pow(1.5, retryCountRef.current));
        retryCountRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(() => {
          fetchStateSnapshot();
          connect();
        }, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    // Keep-alive heartbeat every 20s
    const pingInterval = window.setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "ping" }));
      }
    }, 20000);

    // Refresh snapshot when browser tab returns to foreground
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchStateSnapshot();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      isUnmounted = true;
      window.clearInterval(pingInterval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [tournamentId, fetchStateSnapshot]);

  // Resilient fallback polling ONLY while WebSocket is disconnected
  useEffect(() => {
    if (!tournamentId || connected) return;
    const pollId = window.setInterval(() => {
      fetchStateSnapshot();
    }, 3000);
    return () => window.clearInterval(pollId);
  }, [tournamentId, connected, fetchStateSnapshot]);

  return {
    state,
    setState,
    connected,
    loading,
    error,
    remoteSelectedTeamId,
    clearRemoteSelectedTeam,
    broadcastSelectedTeam,
    refreshState: fetchStateSnapshot,
  };
}
