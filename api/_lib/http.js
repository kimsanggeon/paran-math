// 공통 HTTP 도우미 — CORS(세 앱만 허용), JSON 본문, IP
const FIXED_ORIGINS = [
  'https://paran-math.vercel.app',
  'https://paran-check.vercel.app',
  'https://paran-island.vercel.app',
];
const PREVIEW_RE = /^https:\/\/paran-(math|check|island)(-[a-z0-9-]+)?\.vercel\.app$/;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function allowedOrigin(origin) {
  if (!origin) return null;
  const extra = String(process.env.AUTH_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (FIXED_ORIGINS.includes(origin) || extra.includes(origin) || PREVIEW_RE.test(origin) || LOCAL_RE.test(origin)) return origin;
  return null;
}

// true를 돌려주면 요청 처리가 끝난 것(OPTIONS 등)
export function cors(req, res, methods = 'POST, OPTIONS') {
  const origin = allowedOrigin(req.headers?.origin);
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', methods);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(204).end(); return true; }
  return false;
}

export function jsonBody(req) {
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string') { try { return JSON.parse(b); } catch { return {}; } }
  return {};
}

export function clientIp(req) {
  const xf = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

export function bearer(req) {
  const h = String(req.headers?.authorization || '');
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}
