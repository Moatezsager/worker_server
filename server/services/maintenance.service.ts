import { db, supabase, supabaseKey } from "../db";
import { lastBroadcastState } from "./social.service";
import { cleanupOldBroadcastLogs } from "./broadcastLog.service";
import { clearDbCache, cleanupOldData } from "./db.service";
import { DeviceLogEntry } from "../types";

import { addLog } from "../utils/logger";

export let userLogs: DeviceLogEntry[] = [];
const MAX_USER_LOGS = 200;
let lastMemoryAlertAt = 0;

export function getUserLogs(): DeviceLogEntry[] {
  return userLogs;
}

export function setUserLogs(logs: DeviceLogEntry[]): void {
  userLogs = Array.isArray(logs) ? logs.slice(-MAX_USER_LOGS) : [];
}

export function clearUserLogs(): void {
  userLogs = [];
}

export function getMemoryHealth() {
  const mem = process.memoryUsage();
  const heapUsedMb = Math.round(mem.heapUsed / 1024 / 1024);
  const heapTotalMb = Math.round(mem.heapTotal / 1024 / 1024);
  const rssMb = Math.round(mem.rss / 1024 / 1024);
  const pressure: 'normal' | 'elevated' | 'critical' =
    rssMb >= 420 || heapUsedMb >= 360 ? 'critical'
      : rssMb >= 340 || heapUsedMb >= 280 ? 'elevated'
      : 'normal';
  return { heapUsedMb, heapTotalMb, rssMb, pressure };
}

export const monitorMemory = () => {
  const { heapUsedMb, rssMb, pressure } = getMemoryHealth();

  console.log(`[Watchdog] Memory Check: Heap=${heapUsedMb}MB, RSS=${rssMb}MB (${pressure})`);

  if (pressure !== 'normal' && Date.now() - lastMemoryAlertAt >= 15 * 60 * 1000) {
    lastMemoryAlertAt = Date.now();
    addLog('warn', 'مراقبة الذاكرة', `ارتفاع استهلاك الذاكرة على Render (RSS=${rssMb}MB, Heap=${heapUsedMb}MB)`, {
      stage: 'memory', heapUsedMb, rssMb, pressure
    });
  }

  // If memory is getting high (Render free tier is 512MB), clear internal caches
  if (heapUsedMb > 360 || rssMb > 420) {
    console.warn(`[Watchdog] HIGH MEMORY DETECTED (${heapUsedMb}MB / RSS ${rssMb}MB). Triggering emergency cache cleanup...`);
    clearDbCache();
    
    // Suggest GC to V8 if exposed
    if (global && typeof (global as any).gc === 'function') {
      try { (global as any).gc(); } catch (e) {}
    }
  }
};

export const cleanupUserLogs = () => {
  const twentyFourHoursAgo = Date.now() - (24 * 60 * 60 * 1000);
  const initialCount = userLogs.length;
  userLogs = userLogs.filter(log => new Date(log.timestamp).getTime() > twentyFourHoursAgo).slice(-MAX_USER_LOGS);
  if (userLogs.length !== initialCount) {
    console.log(`[Cleanup] Removed ${initialCount - userLogs.length} old user logs.`);
  }
};

export const cleanupLocalDatabase = () => {
  try {
    console.log("[Local DB] Running scheduled cleanup and VACUUM...");
    
    // Delete analytics older than 60 days
    const analyticsResult = db.prepare(`
      DELETE FROM analytics_events 
      WHERE created_at < datetime('now', '-60 days')
    `).run();
    if (analyticsResult.changes > 0) {
      console.log(`[Local DB] Deleted ${analyticsResult.changes} old analytics events.`);
    }

    // Delete messages older than 60 days
    const messagesResult = db.prepare(`
      DELETE FROM messages 
      WHERE created_at < datetime('now', '-60 days')
    `).run();
    if (messagesResult.changes > 0) {
      console.log(`[Local DB] Deleted ${messagesResult.changes} old messages.`);
    }

    // Delete broadcast logs older than 45 days
    cleanupOldBroadcastLogs().catch(err => {
      console.error("[Local DB] Error cleaning up broadcast logs:", err);
    });

    // Run VACUUM to reclaim space
    db.exec('VACUUM');
    console.log("[Local DB] VACUUM completed successfully.");
    
  } catch (error) {
    console.error("[Local DB] Error during cleanup:", error);
  }
};

export async function loadBroadcastStateFromStorageAndSupabase() {
  try {
    // 1. Fetch from Supabase (if available)
    let supabaseRows: any[] = [];
    if (supabase && supabaseKey && !supabaseKey.includes('dummy')) {
      try {
        const { data, error } = await supabase.from('broadcast_state').select('term_id, last_price, last_broadcast_time');
        if (!error && data) {
          supabaseRows = data;
        } else if (error && error.message.includes('relation "broadcast_state" does not exist')) {
          console.warn("[BroadcastState] Supabase table 'broadcast_state' does not exist yet.");
        }
      } catch (err) {
        console.error("[BroadcastState] Supabase load error:", err);
      }
    }
    
    // 2. Populate memory directly from Supabase (source of truth) and mirror into local SQLite cache
    if (supabaseRows.length > 0) {
      for (const row of supabaseRows) {
        lastBroadcastState[row.term_id] = { price: row.last_price, time: row.last_broadcast_time };
      }
      try {
        const insertStmt = db.prepare(`
          INSERT INTO broadcast_state (term_id, last_price, last_broadcast_time)
          VALUES (?, ?, ?)
          ON CONFLICT(term_id) DO UPDATE SET
            last_price = excluded.last_price,
            last_broadcast_time = excluded.last_broadcast_time
          WHERE excluded.last_broadcast_time >= broadcast_state.last_broadcast_time
        `);
        db.transaction(() => {
          for (const row of supabaseRows) {
            insertStmt.run(row.term_id, row.last_price, row.last_broadcast_time);
          }
        })();
      } catch (dbErr) {
        console.warn("[BroadcastState] SQLite merge warning:", dbErr);
      }
    }
    
    // 3. Fallback: Load any additional records from SQLite into memory if not already present
    try {
      const finalRows = db.prepare('SELECT term_id, last_price, last_broadcast_time FROM broadcast_state').all() as any[];
      for (const r of finalRows) {
        if (!lastBroadcastState[r.term_id] || r.last_broadcast_time > lastBroadcastState[r.term_id].time) {
          lastBroadcastState[r.term_id] = { price: r.last_price, time: r.last_broadcast_time };
        }
      }
      console.log(`[BroadcastState] Loaded ${Object.keys(lastBroadcastState).length} state records into memory.`);
    } catch (e) {
      console.log(`[BroadcastState] Loaded ${Object.keys(lastBroadcastState).length} state records from Supabase.`);
    }
  } catch (err) {
    console.error("[BroadcastState] Error loading state:", err);
  }
}
