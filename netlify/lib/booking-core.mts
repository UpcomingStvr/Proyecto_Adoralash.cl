import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import type { Context } from "@netlify/functions";

export const STORE_NAME = "adoralash_agenda";
export const CHILE_TZ = "America/Santiago";
export const PIN_SALT = "adoralash_talca_2026_salt_";
export const DEFAULT_PIN_HASH =
  "1332f31a9b613510157f33a31cb75dea40c5cd04c4be1f1f99c1c85491ce419d";

export const ALLOWED_SERVICES = [
  "Las Clásicas (Pelo a Pelo)",
  "Volumen Tupido",
  "Wispy / Cat Eye",
  "Lifting de Pestañas + Nutrición",
  "Combo: Cejas x Pestañas Punto por Punto",
  "Asesoría Personalizada / Diseño",
  "Cejas + Pestañas Punto por Punto",
  "Cejas + Pestañas Anime Spikes",
] as const;

export interface BankInfo {
  bankName: string;
  accountType: string;
  accountNumber: string;
  rut: string;
  holderName: string;
  email: string;
}

export interface StudioConfig {
  abonoAmount: number;
  holdMinutes: number;
  whatsappPhone: string;
  slots: string[];
  closedWeekdays: number[];
  bankInfo: BankInfo;
}

export interface SlotRecord {
  id: string;
  date: string;
  time: string;
  service: string;
  status: "pending_abono" | "confirmed" | "blocked";
  clientName?: string;
  clientPhone?: string;
  abonoAmount?: number;
  createdAt: number;
  expiresAt?: number;
  confirmedAt?: number;
  cancelTokenHash?: string;
}

export const DEFAULT_CONFIG: StudioConfig = {
  abonoAmount: 5000,
  holdMinutes: 45,
  whatsappPhone: "56956407107",
  slots: ["10:00", "12:00", "14:30", "16:30", "18:30"],
  closedWeekdays: [0],
  bankInfo: {
    bankName: "",
    accountType: "",
    accountNumber: "",
    rut: "",
    holderName: "",
    email: "",
  },
};

export function getAgendaStore() {
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      ...extraHeaders,
    },
  });
}

export function isSameOriginRequest(req: Request): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "none"
  ) {
    return false;
  }
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const reqOrigin = new URL(req.url).origin;
    return origin === reqOrigin;
  } catch {
    return false;
  }
}

export function sanitizeText(val: unknown, maxLen = 80): string {
  if (typeof val !== "string") return "";
  return val
    .replace(/[<>"'`\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function sanitizePhone(val: unknown): string {
  if (typeof val !== "string") return "";
  const digits = val.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return "";
  return digits.startsWith("56") ? `+${digits}` : `+56${digits}`;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTime(timeStr: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr);
}

export function getChileNow(): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CHILE_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value || "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${hour}:${get("minute")}`,
  };
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function getWeekdayIso(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function slotKey(date: string, time: string): string {
  return `slots/${date}/${time.replace(":", "-")}`;
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

export async function getStudioConfig(): Promise<StudioConfig> {
  const store = getAgendaStore();
  const saved = (await store.get("config/studio", {
    type: "json",
  })) as Partial<StudioConfig> | null;
  if (!saved) return { ...DEFAULT_CONFIG, bankInfo: { ...DEFAULT_CONFIG.bankInfo } };
  return {
    abonoAmount:
      typeof saved.abonoAmount === "number" && saved.abonoAmount >= 0
        ? saved.abonoAmount
        : DEFAULT_CONFIG.abonoAmount,
    holdMinutes:
      typeof saved.holdMinutes === "number" &&
      saved.holdMinutes >= 10 &&
      saved.holdMinutes <= 240
        ? saved.holdMinutes
        : DEFAULT_CONFIG.holdMinutes,
    whatsappPhone:
      sanitizeText(saved.whatsappPhone, 20).replace(/\D/g, "") ||
      DEFAULT_CONFIG.whatsappPhone,
    slots:
      Array.isArray(saved.slots) && saved.slots.length > 0
        ? saved.slots.filter((s) => isValidTime(s)).sort()
        : [...DEFAULT_CONFIG.slots],
    closedWeekdays: Array.isArray(saved.closedWeekdays)
      ? saved.closedWeekdays.filter((w) => Number.isInteger(w) && w >= 0 && w <= 6)
      : [...DEFAULT_CONFIG.closedWeekdays],
    bankInfo: {
      bankName: sanitizeText(saved.bankInfo?.bankName, 60),
      accountType: sanitizeText(saved.bankInfo?.accountType, 40),
      accountNumber: sanitizeText(saved.bankInfo?.accountNumber, 40),
      rut: sanitizeText(saved.bankInfo?.rut, 20),
      holderName: sanitizeText(saved.bankInfo?.holderName, 70),
      email: sanitizeText(saved.bankInfo?.email, 80),
    },
  };
}

export async function isSlotExpiredAndCleanup(
  key: string,
  record: SlotRecord | null
): Promise<boolean> {
  if (!record) return true;
  if (
    record.status === "pending_abono" &&
    typeof record.expiresAt === "number" &&
    record.expiresAt <= Date.now()
  ) {
    const store = getAgendaStore();
    await store.delete(key);
    return true;
  }
  return false;
}

export function getClientIpHash(req: Request, context: Context): string {
  const rawIp =
    context.ip ||
    req.headers.get("x-nf-client-connection-ip") ||
    "unknown";
  return sha256Hex(`adoralash_ip_${rawIp}`).slice(0, 24);
}

export async function checkRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const store = getAgendaStore();
  const now = Date.now();
  const data = (await store.get(bucketKey, { type: "json" })) as {
    count: number;
    resetAt: number;
  } | null;

  if (!data || data.resetAt <= now) {
    await store.setJSON(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (data.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((data.resetAt - now) / 1000)),
    };
  }
  await store.setJSON(bucketKey, {
    count: data.count + 1,
    resetAt: data.resetAt,
  });
  return { allowed: true, retryAfterSec: 0 };
}

async function getSessionSecret(): Promise<string> {
  const envSecret = Netlify.env.get("ADMIN_SESSION_SECRET");
  if (envSecret && envSecret.length >= 32) return envSecret;

  const store = getAgendaStore();
  const existing = (await store.get("private/session_secret", {
    type: "json",
  })) as { secret: string } | null;
  if (existing?.secret) return existing.secret;

  const generated = crypto.randomBytes(32).toString("hex");
  await store.setJSON(
    "private/session_secret",
    { secret: generated },
    { onlyIfNew: true }
  );
  const finalSecret = (await store.get("private/session_secret", {
    type: "json",
  })) as { secret: string } | null;
  return finalSecret?.secret || generated;
}

export function getAdminCookieName(req: Request): string {
  return req.url.startsWith("https://")
    ? "__Host-adoralash_admin"
    : "adoralash_admin";
}

export async function createAdminToken(): Promise<string> {
  const secret = await getSessionSecret();
  const payload = Buffer.from(
    JSON.stringify({
      role: "owner",
      exp: Date.now() + 8 * 60 * 60 * 1000,
      jti: crypto.randomBytes(8).toString("hex"),
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export async function verifyAdminSession(
  req: Request,
  context: Context
): Promise<boolean> {
  const cookieName = getAdminCookieName(req);
  const token = context.cookies.get(cookieName);
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;

  const secret = await getSessionSecret();
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  if (!timingSafeEqualHex(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { role?: string; exp?: number };
    return (
      parsed.role === "owner" &&
      typeof parsed.exp === "number" &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}
