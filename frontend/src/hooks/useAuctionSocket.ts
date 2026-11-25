import { useCallback, useEffect, useRef, useState } from "react";
import { api, resolveWsUrl } from "../services/api";
import { AuctionState } from "../types";

export function useAuctionSocket(tournamentId: string | number | undefined) {
  const [state, setState] = useState<AuctionState | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef<number>(0);

  const fetchStateSnapshot = useCallback(async () => {
    if (!tournamentId) return;
    try {
      const res = await api.get<AuctionState>(`/auction/${tournamentId}/state/`);
      setState(res.data);
      setError(null);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Could not load auction state.");
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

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
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (isUnmounted) return;
        setConnected(false);
        const delay = Math.min(10000, 1000 * Math.pow(1.6, retryCountRef.current));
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

    // Keep-alive heartbeat every 25s
    const pingInterval = window.setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);

    return () => {
      isUnmounted = true;
      window.clearInterval(pingInterval);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [tournamentId, fetchStateSnapshot]);

  return {
    state,
    setState,
    connected,
    loading,
    error,
    refreshState: fetchStateSnapshot,
  };
}
