const rawOrigins = process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174,http://localhost:3000';
const allowedOrigins = rawOrigins.split(',').map((o) => o.trim()).filter(Boolean);
const isProduction = process.env.NODE_ENV === 'production';

export function isOriginAllowed(origin?: string): boolean {
  // Allow non-browser requests (mobile apps, Postman, server-to-server)
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  // Allow Vercel / Render preview deployments
  if (origin.endsWith('.vercel.app') || origin.endsWith('.onrender.com')) {
    return true;
  }
  // Allow local/LAN dev origins outside production only
  if (!isProduction && /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)) {
    return true;
  }
  return false;
}
