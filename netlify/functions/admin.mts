import type { Config, Context } from "@netlify/functions";
import {
  DEFAULT_PIN_HASH,
  PIN_SALT,
  addDaysIso,
  checkRateLimit,
  createAdminToken,
  getAdminCookieName,
  getAgendaStore,
  getChileNow,
  getClientIpHash,
  getStudioConfig,
  isSameOriginRequest,
  isSlotExpiredAndCleanup,
  isValidIsoDate,
  isValidTime,
  jsonResponse,
  sanitizeText,
  sha256Hex,
  slotKey,
  timingSafeEqualHex,
  verifyAdminSession,
  type SlotRecord,
  type StudioConfig,
} from "../lib/booking-core.mts";

export default async (req: Request, context: Context) => {
  const store = getAgendaStore();
  const chileNow = getChileNow();

  if (req.method === "GET") {
    const isAuth = await verifyAdminSession(req, context);
    if (!isAuth) {
      return jsonResponse({ authenticated: false }, 401);
    }

    const url = new URL(req.url);
    const requestedDate = url.searchParams.get("date") || chileNow.date;
    const selectedDate = isValidIsoDate(requestedDate)
      ? requestedDate
      : chileNow.date;

    const cfg = await getStudioConfig();
    const isManualClosed = Boolean(
      await store.get(`closed_days/${selectedDate}`, { type: "json" })
    );

    const daySlots = await Promise.all(
      cfg.slots.map(async (time) => {
        const key = slotKey(selectedDate, time);
        const rec = (await store.get(key, {
          type: "json",
        })) as SlotRecord | null;
        if (await isSlotExpiredAndCleanup(key, rec)) {
          return { time, status: "available" as const };
        }
        return rec!;
      })
    );

    // Listar próximas reservas activas (hoy + 14 días)
    const upcoming: SlotRecord[] = [];
    for (let i = 0; i < 14; i++) {
      const d = addDaysIso(chileNow.date, i);
      const { blobs } = await store.list({ prefix: `slots/${d}/` });
      for (const b of blobs) {
        const rec = (await store.get(b.key, {
          type: "json",
        })) as SlotRecord | null;
        if (!(await isSlotExpiredAndCleanup(b.key, rec)) && rec) {
          if (rec.status === "pending_abono" || rec.status === "confirmed") {
            upcoming.push({
              id: rec.id,
              date: rec.date,
              time: rec.time,
              service: rec.service,
              status: rec.status,
              clientName: rec.clientName,
              clientPhone: rec.clientPhone,
              abonoAmount: rec.abonoAmount,
              createdAt: rec.createdAt,
              expiresAt: rec.expiresAt,
              confirmedAt: rec.confirmedAt,
            });
          }
        }
      }
    }

    upcoming.sort((a, b) =>
      `${a.date}_${a.time}`.localeCompare(`${b.date}_${b.time}`)
    );

    return jsonResponse({
      authenticated: true,
      today: chileNow.date,
      selectedDate,
      isManualClosed,
      daySlots,
      upcoming,
      config: cfg,
    });
  }

  if (req.method === "POST") {
    if (!isSameOriginRequest(req)) {
      return jsonResponse({ error: "Origen no autorizado." }, 403);
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "JSON inválido." }, 400);
    }

    const action = typeof body.action === "string" ? body.action : "";

    if (action === "login") {
      const ipHash = getClientIpHash(req, context);
      const rateKey = `rate/admin_${ipHash}`;
      const rate = await checkRateLimit(rateKey, 5, 15 * 60 * 1000);
      if (!rate.allowed) {
        return jsonResponse(
          {
            error: `Demasiados intentos fallidos. Espera ${Math.ceil(rate.retryAfterSec / 60)} minutos.`,
          },
          429
        );
      }

      const pin = typeof body.pin === "string" ? body.pin.trim() : "";
      if (!pin || pin.length > 40) {
        return jsonResponse({ error: "PIN inválido." }, 400);
      }

      const expectedHash =
        Netlify.env.get("ADMIN_PIN_HASH") || DEFAULT_PIN_HASH;
      const providedHash = sha256Hex(PIN_SALT + pin);

      if (!timingSafeEqualHex(providedHash, expectedHash)) {
        return jsonResponse({ error: "PIN incorrecto." }, 401);
      }

      await store.delete(rateKey);
      const token = await createAdminToken();
      const cookieName = getAdminCookieName(req);
      context.cookies.set({
        name: cookieName,
        value: token,
        httpOnly: true,
        secure: req.url.startsWith("https://"),
        sameSite: "Strict",
        path: "/",
        maxAge: 8 * 60 * 60,
      });

      return jsonResponse({ ok: true });
    }

    if (action === "logout") {
      const cookieName = getAdminCookieName(req);
      context.cookies.delete({ name: cookieName, path: "/" });
      return jsonResponse(
        { ok: true },
        200,
        { "Clear-Site-Data": '"cookies"' }
      );
    }

    // Todas las operaciones siguientes exigen sesión de administradora verificada
    const isAuth = await verifyAdminSession(req, context);
    if (!isAuth) {
      return jsonResponse({ error: "Sesión expirada o no autorizada." }, 401);
    }

    if (action === "confirm") {
      const date = typeof body.date === "string" ? body.date : "";
      const time = typeof body.time === "string" ? body.time : "";
      if (!isValidIsoDate(date) || !isValidTime(time)) {
        return jsonResponse({ error: "Fecha u hora inválida." }, 400);
      }

      const key = slotKey(date, time);
      const rec = (await store.get(key, { type: "json" })) as SlotRecord | null;
      if (!rec) {
        return jsonResponse({ error: "No existe reserva en esa hora." }, 404);
      }

      const updated: SlotRecord = {
        ...rec,
        status: "confirmed",
        confirmedAt: Date.now(),
      };
      delete updated.expiresAt;
      await store.setJSON(key, updated);
      return jsonResponse({ ok: true, booking: updated });
    }

    if (action === "release") {
      const date = typeof body.date === "string" ? body.date : "";
      const time = typeof body.time === "string" ? body.time : "";
      if (!isValidIsoDate(date) || !isValidTime(time)) {
        return jsonResponse({ error: "Fecha u hora inválida." }, 400);
      }
      await store.delete(slotKey(date, time));
      return jsonResponse({ ok: true });
    }

    if (action === "block_slot") {
      const date = typeof body.date === "string" ? body.date : "";
      const time = typeof body.time === "string" ? body.time : "";
      if (!isValidIsoDate(date) || !isValidTime(time)) {
        return jsonResponse({ error: "Fecha u hora inválida." }, 400);
      }
      const key = slotKey(date, time);
      const existing = (await store.get(key, {
        type: "json",
      })) as SlotRecord | null;
      if (!(await isSlotExpiredAndCleanup(key, existing)) && existing) {
        return jsonResponse(
          { error: "Ese horario ya tiene una reserva. Libéralo primero." },
          409
        );
      }
      const blocked: SlotRecord = {
        id: `BLK-${Date.now().toString(36).toUpperCase()}`,
        date,
        time,
        service: "Bloqueado por Estudio",
        status: "blocked",
        createdAt: Date.now(),
      };
      await store.setJSON(key, blocked, { onlyIfNew: true });
      return jsonResponse({ ok: true });
    }

    if (action === "toggle_day") {
      const date = typeof body.date === "string" ? body.date : "";
      const closed = Boolean(body.closed);
      if (!isValidIsoDate(date)) {
        return jsonResponse({ error: "Fecha inválida." }, 400);
      }
      const dayKey = `closed_days/${date}`;
      if (closed) {
        await store.setJSON(dayKey, { date, createdAt: Date.now() });
      } else {
        await store.delete(dayKey);
      }
      return jsonResponse({ ok: true });
    }

    if (action === "save_config") {
      const incoming = (body.config || {}) as Partial<StudioConfig>;
      const current = await getStudioConfig();

      const abonoRaw = Number(incoming.abonoAmount);
      const abonoAmount =
        Number.isFinite(abonoRaw) && abonoRaw >= 0 && abonoRaw <= 200000
          ? Math.round(abonoRaw)
          : current.abonoAmount;

      const holdRaw = Number(incoming.holdMinutes);
      const holdMinutes =
        Number.isFinite(holdRaw) && holdRaw >= 10 && holdRaw <= 240
          ? Math.round(holdRaw)
          : current.holdMinutes;

      const whatsappPhone =
        typeof incoming.whatsappPhone === "string"
          ? incoming.whatsappPhone.replace(/\D/g, "").slice(0, 15) ||
            current.whatsappPhone
          : current.whatsappPhone;

      const slots = Array.isArray(incoming.slots)
        ? Array.from(
            new Set(
              incoming.slots
                .map((s) => (typeof s === "string" ? s.trim() : ""))
                .filter((s) => isValidTime(s))
            )
          ).sort()
        : current.slots;

      if (slots.length === 0) {
        return jsonResponse(
          { error: "Debe existir al menos 1 bloque horario válido (ej. 10:00)." },
          400
        );
      }

      const closedWeekdays = Array.isArray(incoming.closedWeekdays)
        ? incoming.closedWeekdays.filter(
            (w) => Number.isInteger(w) && w >= 0 && w <= 6
          )
        : current.closedWeekdays;

      const bankIn = incoming.bankInfo || current.bankInfo;
      const updatedCfg: StudioConfig = {
        abonoAmount,
        holdMinutes,
        whatsappPhone,
        slots,
        closedWeekdays,
        bankInfo: {
          bankName: sanitizeText(bankIn.bankName, 60),
          accountType: sanitizeText(bankIn.accountType, 40),
          accountNumber: sanitizeText(bankIn.accountNumber, 40),
          rut: sanitizeText(bankIn.rut, 20),
          holderName: sanitizeText(bankIn.holderName, 70),
          email: sanitizeText(bankIn.email, 80),
        },
      };

      await store.setJSON("config/studio", updatedCfg);
      return jsonResponse({ ok: true, config: updatedCfg });
    }

    return jsonResponse({ error: "Acción desconocida." }, 400);
  }

  return jsonResponse({ error: "Método no permitido." }, 405);
};

export const config: Config = {
  path: "/api/admin",
  method: ["GET", "POST"],
};
