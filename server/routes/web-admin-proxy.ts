import type { Request, Response } from "express";

/**
 * Visitor-data sections live in Web (messages, analytics, Push, broadcast log).
 * The Worker dashboard reaches them only through this explicit allowlist,
 * forwarded to Web's secret-guarded /api/internal/admin/* door.
 * Push sending stays in Web; Worker only displays and requests.
 */
const ALLOWLIST: Array<{ method: string; pattern: RegExp }> = [
  { method: "GET", pattern: /^messages$/ },
  { method: "PUT", pattern: /^messages\/\d+\/status$/ },
  { method: "DELETE", pattern: /^messages\/\d+$/ },
  { method: "GET", pattern: /^analytics$/ },
  { method: "GET", pattern: /^tracking\/logs$/ },
  { method: "POST", pattern: /^tracking\/toggle$/ },
  { method: "POST", pattern: /^tracking\/clear$/ },
  { method: "GET", pattern: /^push\/status$/ },
  { method: "POST", pattern: /^push\/send$/ },
  { method: "GET", pattern: /^broadcast-log$/ },
  { method: "GET", pattern: /^broadcast-log\/summary$/ },
  { method: "GET", pattern: /^records\/(parallel|official)\/[A-Za-z][A-Za-z0-9_]{0,39}$/ },
  { method: "PUT", pattern: /^records\/(parallel|official)\/[A-Za-z0-9-]{1,64}$/ },
  { method: "DELETE", pattern: /^records\/(parallel|official)\/[A-Za-z0-9-]{1,64}$/ },
  { method: "GET", pattern: /^recent-changes$/ },
  { method: "DELETE", pattern: /^recent-changes$/ },
  { method: "GET", pattern: /^error-logs$/ },
  { method: "DELETE", pattern: /^error-logs$/ },
  // Weekly harvest, extraction/manual save, bot status/tests/settings, API policy.
  // Full config, refresh and broadcast paths stay out of the proxy on purpose.
  { method: "GET", pattern: /^weekly-harvest\/data$/ },
  { method: "POST", pattern: /^weekly-harvest\/image$/ },
  { method: "POST", pattern: /^weekly-harvest\/send-telegram$/ },
  { method: "POST", pattern: /^extract$/ },
  { method: "POST", pattern: /^fetch-essale$/ },
  { method: "POST", pattern: /^rates$/ },
  { method: "GET", pattern: /^telegram\/bot-status$/ },
  { method: "POST", pattern: /^telegram\/test-contact$/ },
  { method: "POST", pattern: /^telegram\/test-error-alert$/ },
  { method: "POST", pattern: /^telegram\/bot-config$/ },
  { method: "GET", pattern: /^api-stats$/ },
  { method: "POST", pattern: /^api-config$/ },
  // Overview, central bank, Web report and advanced tools.
  { method: "GET", pattern: /^stats$/ },
  { method: "POST", pattern: /^refresh$/ },
  { method: "POST", pattern: /^cleanup$/ },
  { method: "GET", pattern: /^cbl-status$/ },
  { method: "POST", pattern: /^cbl-toggle$/ },
  { method: "POST", pattern: /^refresh-official$/ },
  { method: "POST", pattern: /^telegram\/official-broadcast$/ },
  { method: "GET", pattern: /^system-report$/ },
  { method: "GET", pattern: /^diagnostics$/ },
  { method: "POST", pattern: /^clear-ram$/ },
  { method: "POST", pattern: /^clear-queue$/ },
  { method: "GET", pattern: /^live-feed$/ },
  { method: "POST", pattern: /^manual-extract$/ },
];

export function isWebAdminPathAllowed(method: string, path: string): boolean {
  return ALLOWLIST.some(entry => entry.method === method && entry.pattern.test(path));
}

/**
 * Slow Web sections get a longer proxy budget. Push status/send first
 * read every subscription from Supabase (up to ~12s there), so the old
 * flat 15s could 502 a campaign that had actually started — the owner
 * then retried into a confusing 409/429.
 */
export function webAdminProxyTimeoutMs(path: string): number {
  // stats joins the slow list: Web's snapshot read has no upstream
  // deadline of its own, so the flat 15s could cut a working request
  // and leave the panel showing a stale online count as if live.
  return /^(weekly-harvest\/(send-telegram|image)$|telegram\/test-|telegram\/official-broadcast$|extract$|fetch-essale$|rates$|manual-extract$|refresh-official$|cleanup$|diagnostics$|system-report$|stats$|push\/(send|status)$)/.test(path) ? 50000 : 15000;
}

export async function webAdminProxyHandler(req: Request, res: Response): Promise<void> {
  const path = String(req.params[0] || "").replace(/^\/+|\/+$/g, "");
  if (!isWebAdminPathAllowed(req.method, path)) {
    res.status(404).json({ success: false, error: "هذا المسار غير متاح من لوحة Worker." });
    return;
  }

  const webUrl = (process.env.WEB_SERVER_URL || "").trim().replace(/\/+$/, "");
  const secret = (process.env.WORKER_INTERNAL_SECRET || "").trim();
  if (!webUrl || !secret) {
    res.status(503).json({
      success: false,
      error: "رابط موقع الزوار غير مضبوط في Worker (WEB_SERVER_URL أو السر الداخلي مفقود)، فتعذر جلب بيانات الزوار.",
    });
    return;
  }

  let target: URL;
  try {
    target = new URL(`${webUrl}/api/internal/admin/${path}`);
    if (!["https:", "http:"].includes(target.protocol) || target.username || target.password) throw new Error("invalid");
  } catch {
    res.status(503).json({ success: false, error: "عنوان موقع الزوار المضبوط في Worker غير صالح." });
    return;
  }
  // Only scalar query values cross the proxy; nested/array values would
  // stringify into garbage ("[object Object]") upstream.
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(req.query)) {
    if (typeof value === 'string') query.append(key, value);
    else if (Array.isArray(value)) value.forEach(item => { if (typeof item === 'string') query.append(key, item); });
  }
  if (query.toString()) target.search = query.toString();

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers: {
        "Content-Type": "application/json",
        "x-worker-secret": secret,
        "User-Agent": "Dollar-Price-Worker/1.0",
      },
      body: req.method === "GET" || req.method === "DELETE" ? undefined : JSON.stringify(req.body || {}),
      // Never follow a redirect with the internal secret attached.
      redirect: "error",
      signal: AbortSignal.timeout(webAdminProxyTimeoutMs(path)),
    });
    const text = await upstream.text();
    if (text.length > 12 * 1024 * 1024) {
      res.status(502).json({ success: false, error: "رد موقع الزوار أكبر من الحد المسموح." });
      return;
    }
    res.status(upstream.status);
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(text);
  } catch {
    res.status(502).json({ success: false, error: "تعذر الوصول إلى موقع الزوار حالياً. أعد المحاولة بعد قليل." });
  }
}
