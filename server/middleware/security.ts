import express from "express";
import crypto from "crypto";
import { BlockList, isIP } from "net";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { appConfig } from "../config";

export interface ApiStat {
  timestamp: string;
  ip: string;
  userAgent: string;
  status: number;
  responseTime: number;
}

export const apiStats = {
  public: {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    recentRequests: [] as ApiStat[]
  },
  premium: {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    recentRequests: [] as ApiStat[]
  },
  bannedIPsCount: 0
};

export const bannedIPs = new Map<string, number>();
const MAX_BANNED_IPS = 10000;
let lastBanCleanup = 0;

function banIp(ip: string, until: number) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') return;
  const now = Date.now();
  if (now - lastBanCleanup >= 60000) {
    for (const [key, expiry] of bannedIPs) if (expiry <= now) bannedIPs.delete(key);
    lastBanCleanup = now;
  }
  if (!bannedIPs.has(ip) && bannedIPs.size >= MAX_BANNED_IPS) bannedIPs.delete(bannedIPs.keys().next().value!);
  bannedIPs.set(ip, until);
  apiStats.bannedIPsCount = bannedIPs.size;
}

// Same visitor-IP rules as Dollar/Web: Render ingress + Cloudflare edge.
// Without this, req.ip can be the rotating edge address, so bans, login
// lockout and rate limits key on a shared edge IP instead of the visitor.
const privateRanges = new BlockList();
for (const [address, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) privateRanges.addSubnet(address, prefix, 'ipv4');
privateRanges.addSubnet('2001:db8::', 32, 'ipv6');
const globalV6 = new BlockList(); globalV6.addSubnet('2000::', 3, 'ipv6');

export function visitorIp(headers: Record<string, unknown> = {}, remote: string = ''): string {
  const clean = (value: unknown): string => {
    if (typeof value !== 'string') return '';
    const ip = value.trim().replace(/^::ffff:(?=\d+\.)/i, '');
    return isIP(ip) ? ip : '';
  };
  const isPrivate = (ip: string): boolean => {
    const version = isIP(ip);
    if (!version) return false;
    return version === 4 ? privateRanges.check(ip, 'ipv4')
      : !globalV6.check(ip, 'ipv6') || privateRanges.check(ip, 'ipv6');
  };
  const peer = clean(remote);
  const edgeHeader = clean(headers['cf-connecting-ip']) || clean(headers['true-client-ip']);
  const forwarded = typeof headers['x-forwarded-for'] === 'string' ? headers['x-forwarded-for'] : '';
  const chain = forwarded.split(',').slice(-10).map(clean).filter(Boolean);
  const publics = chain.filter(ip => !isPrivate(ip));
  const chainVisitor = publics.length >= 2 ? publics[publics.length - 2] : publics[0] || '';
  if (peer && isPrivate(peer)) return edgeHeader || chainVisitor || chain[chain.length - 1] || peer;
  return peer;
}

export const clientIpMiddleware = (req: express.Request, _res: express.Response, next: express.NextFunction) => {
  const ip = visitorIp(req.headers, req.socket?.remoteAddress);
  if (ip) {
    Object.defineProperty(req, 'ip', { value: ip, configurable: true });
    Object.defineProperty(req, 'ips', { value: [ip], configurable: true });
  }
  next();
};

export const ipBanMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const ip = req.ip || req.socket.remoteAddress;
  if (ip && bannedIPs.has(ip)) {
    const banExpiry = bannedIPs.get(ip)!;
    if (Date.now() < banExpiry) {
      res.status(403).json({ success: false, error: "Your IP is temporarily banned due to excessive requests or suspicious activity." });
      return;
    } else {
      bannedIPs.delete(ip);
      apiStats.bannedIPsCount = bannedIPs.size;
    }
  }
  next();
};

export const suspiciousRoutes = ['/.env', '/.git/', '/.aws/', '/wp-admin', '/wp-login.php', '/config.php', '/phpmyadmin'];
export const suspiciousActivityMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (suspiciousRoutes.some(route => req.path.toLowerCase().includes(route))) {
    const ip = req.ip || req.socket.remoteAddress;
    if (ip) {
      banIp(ip, Date.now() + 30 * 24 * 60 * 60 * 1000);
      console.warn(`[Security] Banned IP ${ip} for accessing suspicious route: ${req.path}`);
    }
    res.status(403).json({ success: false, error: "Suspicious activity detected. IP banned." });
    return;
  }
  next();
};

export const userAgentMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const isHealthPath = req.path === '/health' || req.path === '/ping' || req.path === '/keep-alive' || req.path === '/cron-job' ||
    req.path === '/api/health' || req.path === '/api/ping' || req.path === '/api/keep-alive';
  if (req.path.startsWith('/api/') && !isHealthPath) {
    const ua = req.headers['user-agent'];
    if (!ua || ua.trim() === '' || ua.length < 5) {
      res.status(403).json({ success: false, error: "Valid User-Agent header is required." });
      return;
    }
  }
  next();
};

export const timeoutMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (req.path.startsWith('/api/')) {
    // Give broadcast/internal/trigger requests 30s timeout, others 15s
    const timeoutMs = req.path.startsWith('/api/dashboard/web/') ? 60000 : (req.path.includes('/internal') || req.path.includes('/broadcast') || req.path.includes('/trigger') || req.path.includes('/manual')) ? 30000 : 15000;
    res.setTimeout(timeoutMs, () => {
      if (!res.headersSent) {
        res.status(408).json({ success: false, error: `Request Timeout (${timeoutMs / 1000}s limit exceeded)` });
      }
    });
  }
  next();
};

// Helmet configuration
export const helmetMiddleware = helmet({
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginOpenerPolicy: false,
  frameguard: false,
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "blob:", "https://*.google.com", "https://*.gstatic.com", "https://*.facebook.com", "https://*.facebook.net", "https://*.fbcdn.net"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://*.gstatic.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:", "https://*.googleapis.com"],
      imgSrc: ["'self'", "data:", "https://flagcdn.com", "https://hatscripts.github.io", "https://picsum.photos", "https://*.supabase.co", "https://*.google.com", "https://*.gstatic.com", "https://*.facebook.com", "https://*.fbcdn.net"],
      connectSrc: ["'self'", "https://open.er-api.com", "https://t.me", "https://*.supabase.co", "wss:", "ws:", "https://*.google.com", "https://*.gstatic.com", "https://*.googleapis.com", "https://*.facebook.com", "https://*.fbcdn.net", "https://*.messenger.com"],
      frameAncestors: ["'self'", "https://*.facebook.com", "https://*.fbcdn.net", "https://*.messenger.com", "https://*.google.com", "https://*.corp.google.com"],
      workerSrc: ["'self'", "blob:"],
      scriptSrcAttr: ["'unsafe-inline'"],
      upgradeInsecureRequests: null,
    },
  },
});

export const permissionsPolicyMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
};

// Helper functions for Cron & Refresh Authorization
export function extractProvidedCronKey(req: express.Request): string | undefined {
  if (typeof req.headers['x-cron-key'] === 'string') return req.headers['x-cron-key'];
  const auth = req.headers['authorization'];
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) return auth.substring(7);
  return undefined;
}

export function isValidCronSecret(providedKey: unknown): boolean {
  if (typeof providedKey !== 'string' || !providedKey) {
    return false;
  }
  const cleanProvided = providedKey.trim();
  const knownKeys = [
    process.env.CRON_SECRET
  ].filter(Boolean) as string[];

  if (knownKeys.length === 0) {
    return false;
  }

  for (const validKey of knownKeys) {
    if (cleanProvided === validKey) {
      return true;
    }
    try {
      const expectedBuffer = Buffer.from(validKey, 'utf8');
      const providedBuffer = Buffer.from(cleanProvided, 'utf8');
      if (expectedBuffer.length === providedBuffer.length && crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
        return true;
      }
    } catch (e) {}
  }

  return false;
}

// Rate limiters
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: "محاولات كثيرة جداً، يرجى المحاولة لاحقاً" },
  standardHeaders: true,
  legacyHeaders: false,
});

export const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    const isHealthPath = req.path === '/health' || req.path === '/ping' || req.path === '/version' ||
      req.path === '/keep-alive' || req.path === '/cron-job' ||
      req.path === '/api/health' || req.path === '/api/ping' || req.path === '/api/keep-alive';
    if (isHealthPath) return true;
    if (req.path.startsWith('/refresh-') || req.path === '/cleanup-db') {
      const key = extractProvidedCronKey(req);
      return isValidCronSecret(key);
    }
    return false;
  }
});

export const messageRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  message: { error: "لقد تجاوزت الحد المسموح به من الرسائل. يرجى المحاولة لاحقاً." }
});

export const cronParallelLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    const key = extractProvidedCronKey(req);
    return isValidCronSecret(key);
  },
  handler: (req: express.Request, res: express.Response) => {
    const ip = req.ip || req.socket.remoteAddress;
    console.warn(`[Cron-RateLimit] Rate limit exceeded for /api/refresh-parallel from IP: ${ip}`);
    res.status(429).json({ success: false, error: "Too many requests. Please try again later." });
  }
});

export const cronOfficialLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    const key = extractProvidedCronKey(req);
    return isValidCronSecret(key);
  },
  handler: (req: express.Request, res: express.Response) => {
    const ip = req.ip || req.socket.remoteAddress;
    console.warn(`[Cron-RateLimit] Rate limit exceeded for /api/refresh-official from IP: ${ip}`);
    res.status(429).json({ success: false, error: "Too many requests. Please try again later." });
  }
});

export const cronCleanupLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    const key = extractProvidedCronKey(req);
    return isValidCronSecret(key);
  },
  handler: (req: express.Request, res: express.Response) => {
    const ip = req.ip || req.socket.remoteAddress;
    console.warn(`[Cron-RateLimit] Rate limit exceeded for /api/cleanup-db from IP: ${ip}`);
    res.status(429).json({ success: false, error: "Too many requests. Please try again later." });
  }
});

// Developer API lives in Dollar/Web; Worker only proxies its panel stats.
