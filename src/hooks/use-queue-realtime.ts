'use client';

import { useEffect, useRef, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/db/supabase-browser';
import { QUEUE_CHANNEL_NAME } from '@/lib/hospital-config';
import type { QueueBroadcastEvent } from '@/types/hospital';

export type RealtimeConnectionStatus = 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';

interface UseQueueRealtimeOptions {
  roomNo?: string;
  onQueueEvent: (event?: QueueBroadcastEvent) => void;
  enabled?: boolean;
}

export function useQueueRealtime({
  roomNo,
  onQueueEvent,
  enabled = true,
}: UseQueueRealtimeOptions) {
  const [status, setStatus] = useState<RealtimeConnectionStatus>('CONNECTING');
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const callbackRef = useRef(onQueueEvent);
  callbackRef.current = onQueueEvent;

  useEffect(() => {
    if (!enabled) return;

    let isDisposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
    let eventSource: EventSource | null = null;

    const supabase = createSupabaseBrowserClient();
    let supabaseChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

    // 1. Supabase Realtime channel `queue-updates` (cloud / production mode)
    if (supabase) {
      supabaseChannel = supabase
        .channel(QUEUE_CHANNEL_NAME)
        .on('broadcast', { event: 'QUEUE_UPDATED' }, ({ payload }) => {
          const ev = payload as QueueBroadcastEvent;
          if (!roomNo || ev.room_no === roomNo) {
            setLastEventAt(new Date().toISOString());
            callbackRef.current(ev);
          }
        })
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'room_queue_state',
            ...(roomNo ? { filter: `room_no=eq.${roomNo}` } : {}),
          },
          () => {
            setLastEventAt(new Date().toISOString());
            callbackRef.current();
          }
        )
        .subscribe((subStatus) => {
          if (isDisposed) return;
          if (subStatus === 'SUBSCRIBED') {
            setStatus('CONNECTED');
          } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT') {
            setStatus('RECONNECTING');
          }
        });
    }

    // 2. Local SSE Stream with automatic exponential-backoff reconnection (hospital Wi-Fi drop recovery)
    const connectSse = () => {
      if (isDisposed) return;
      const streamUrl = roomNo
        ? `/api/realtime/stream?room_no=${encodeURIComponent(roomNo)}`
        : '/api/realtime/stream';

      eventSource = new EventSource(streamUrl);

      eventSource.addEventListener('connected', () => {
        if (isDisposed) return;
        reconnectAttempt = 0;
        setStatus('CONNECTED');
      });

      eventSource.addEventListener('queue-updates', (msg) => {
        if (isDisposed) return;
        try {
          const parsed = JSON.parse((msg as MessageEvent).data) as QueueBroadcastEvent;
          setLastEventAt(new Date().toISOString());
          callbackRef.current(parsed);
        } catch {
          callbackRef.current();
        }
      });

      eventSource.onerror = () => {
        if (isDisposed) return;
        setStatus('RECONNECTING');
        eventSource?.close();
        eventSource = null;

        const delayMs = Math.min(10_000, 1000 * Math.pow(2, Math.min(reconnectAttempt, 4)));
        reconnectAttempt += 1;
        reconnectTimer = setTimeout(() => {
          if (!isDisposed) {
            connectSse();
            callbackRef.current();
          }
        }, delayMs);
      };
    };

    if (!supabase) {
      connectSse();
    }

    // Safety resilience sync if network briefly blips
    const handleOnline = () => {
      if (!isDisposed) {
        setStatus('CONNECTED');
        callbackRef.current();
      }
    };
    const handleOffline = () => {
      if (!isDisposed) setStatus('DISCONNECTED');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    fallbackPollTimer = setInterval(() => {
      if (!isDisposed && document.visibilityState === 'visible') {
        callbackRef.current();
      }
    }, 15_000);

    return () => {
      isDisposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (fallbackPollTimer) clearInterval(fallbackPollTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (eventSource) eventSource.close();
      if (supabase && supabaseChannel) {
        supabase.removeChannel(supabaseChannel);
      }
    };
  }, [roomNo, enabled]);

  return { status, lastEventAt };
}
