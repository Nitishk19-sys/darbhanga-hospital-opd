import { EventEmitter } from 'node:events';
import { createClient } from '@supabase/supabase-js';
import { QUEUE_CHANNEL_NAME } from '@/lib/hospital-config';
import { isSupabaseBackendActive } from '@/lib/auth';
import type { QueueBroadcastEvent } from '@/types/hospital';

declare global {
  var __dbhQueueBus: EventEmitter | undefined;
}

function getLocalQueueBus(): EventEmitter {
  if (!globalThis.__dbhQueueBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalThis.__dbhQueueBus = emitter;
  }
  return globalThis.__dbhQueueBus;
}

export function subscribeLocalQueueEvents(
  listener: (event: QueueBroadcastEvent) => void
): () => void {
  const bus = getLocalQueueBus();
  bus.on(QUEUE_CHANNEL_NAME, listener);
  return () => {
    bus.off(QUEUE_CHANNEL_NAME, listener);
  };
}

/**
 * Broadcasts queue state transitions to all connected clients (/portal/doctor, /track/[ref], /tv/[room])
 * over Supabase Realtime channel `queue-updates` (cloud mode) AND local SSE event bus (standalone mode).
 */
export async function broadcastQueueUpdate(event: QueueBroadcastEvent): Promise<void> {
  // Always emit to local event bus for immediate <50ms SSE subscribers
  getLocalQueueBus().emit(QUEUE_CHANNEL_NAME, event);

  if (isSupabaseBackendActive()) {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } }
      );
      const channel = supabase.channel(QUEUE_CHANNEL_NAME);
      await channel.send({
        type: 'broadcast',
        event: 'QUEUE_UPDATED',
        payload: event,
      });
      await supabase.removeChannel(channel);
    } catch (err) {
      console.error('[Realtime] Supabase broadcast warning:', err);
    }
  }
}
