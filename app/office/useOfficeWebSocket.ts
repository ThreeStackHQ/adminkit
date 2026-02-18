'use client';

import { useEffect, useRef, useCallback } from 'react';
import { OfficeStatus } from './types';

interface UseOfficeWebSocketOptions {
  onStatusUpdate: (data: OfficeStatus) => void;
  fallbackPoll: () => void;
}

/**
 * Connects to the existing /ws/live WebSocket and subscribes to the 'office' channel.
 * Falls back to polling if WebSocket is unavailable.
 */
export function useOfficeWebSocket({ onStatusUpdate, fallbackPoll }: UseOfficeWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isConnectedRef = useRef(false);
  const fallbackIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      // Get auth token from cookie or localStorage
      const token = document.cookie
        .split('; ')
        .find(c => c.startsWith('token='))
        ?.split('=')[1] ?? '';

      // Connect to backend WebSocket (api.codevier.com), not frontend
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_API_URL || 'http://localhost:3001';
      const backendHost = backendUrl.replace(/^https?:\/\//, '');
      const protocol = backendUrl.startsWith('https') ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${backendHost}/ws/live${token ? `?token=${token}` : ''}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        isConnectedRef.current = true;
        // Subscribe to office channel
        ws.send(JSON.stringify({ type: 'subscribe', channels: ['office'] }));

        // Stop fallback polling
        if (fallbackIntervalRef.current) {
          clearInterval(fallbackIntervalRef.current);
          fallbackIntervalRef.current = null;
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.channel === 'office' && msg.data) {
            const { action, ...statusData } = msg.data;
            if (action === 'status_update') {
              onStatusUpdate(statusData as OfficeStatus);
            }
          }
        } catch {
          // ignore malformed
        }
      };

      ws.onclose = () => {
        isConnectedRef.current = false;
        wsRef.current = null;
        // Start fallback polling
        startFallbackPolling();
        // Reconnect after 3 seconds
        reconnectTimerRef.current = setTimeout(connect, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      // WebSocket not available — use fallback
      startFallbackPolling();
    }
  }, [onStatusUpdate]);

  const startFallbackPolling = useCallback(() => {
    if (fallbackIntervalRef.current) return;
    fallbackIntervalRef.current = setInterval(fallbackPoll, 15000);
  }, [fallbackPoll]);

  useEffect(() => {
    // Initial fetch always
    fallbackPoll();

    // Try WebSocket
    connect();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (fallbackIntervalRef.current) {
        clearInterval(fallbackIntervalRef.current);
      }
    };
  }, [connect, fallbackPoll]);
}
