import crypto from "node:crypto";
import type { Config, Context } from "@netlify/functions";
import {
  ALLOWED_SERVICES,
  addDaysIso,
  checkRateLimit,
  getAgendaStore,
  getChileNow,
  getClientIpHash,
  getStudioConfig,
  getWeekdayIso,
  isSameOriginRequest,
  isSlotExpiredAndCleanup,
  isValidIsoDate,
  isValidTime,
  jsonResponse,
  sanitizePhone,
  sanitizeText,
  sha256Hex,
  slotKey,
  timingSafeEqualHex,
  type SlotRecord,
} from "../lib/booking-core.mts";

export default async (req: Request, context: Context) => {
  const store = getAgendaStore();
  const cfg = await getStudioConfig();
  const chileNow = getChileNow();

  if (req.method === "GET") {
    const url = new URL(req.url);
    const requestedDate = url.searchParams.get("date") || chileNow.date;
    const maxDate = addDaysIso(chileNow.date, 30);

    const selectedDate =
      isValidIsoDate(requestedDate) &&
      requestedDate >= chileNow.date &&
      requestedDate <= maxDate
        ? requestedDate
        : chileNow.date;

    const days = [];
    for (let i = 0; i < 14; i++) {
      const d = addDaysIso(chileNow.date, i);
      const wd = getWeekdayIso(d);
      const closedDay = await store.get(`closed_days/${d}`, { type: "json" });
      days.push({
        date: d,
        weekday: wd,
        isClosed: cfg.closedWeekdays.includes(wd) || Boolean(closedDay),
      });
    }

    const selectedWeekday = getWeekdayIso(selectedDate);
    const isSelectedClosedDay =
      cfg.closedWeekdays.includes(selectedWeekday) ||
      Boolean(
        await store.get(`closed_days/${selectedDate}`, { type: "json" })
      );

    const slots = await Promise.all(
      cfg.slots.map(async (time) => {
        if (selectedDate === chileNow.date && time <= chileNow.time) {
          return { time, status: "past" };
        }
        if (isSelectedClosedDay) {
          return { time, status: "blocked" };
        }
        const key = slotKey(selectedDate, time);
        const existing = (await store.get(key, {
          type: "json",
        })) as SlotRecord | null;
        if (await isSlotExpiredAndCleanup(key, existing)) {
          return { time, status: "available" };
        }
        return {
          time,
          status: existing!.status,
        };
      })
    );

    const bankInfoConfigured = Boolean(
      cfg.bankInfo.bankName &&
        cfg.bankInfo.accountNumber &&
        cfg.bankInfo.rut &&
        cfg.bankInfo.holderName
    );

    return jsonResponse({
      today: chileNow.date,
      selectedDate,
      days,
      slots,
      abonoAmount: cfg.abonoAmount,
      holdMinutes: cfg.holdMinutes,
      whatsappPhone: cfg.whatsappPhone,
      bankInfoConfigured,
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
      return jsonResponse({ error: "Solicitud inválida." }, 400);
    }

    if (typeof body.websiteTrap === "string" && body.websiteTrap.trim() !== "") {
      return jsonResponse({ error: "Solicitud rechazada." }, 400);
    }

    const action = typeof body.action === "string" ? body.action : "reserve";

    if (action === "cancel") {
      const date = typeof body.date === "string" ? body.date : "";
      const time = typeof body.time === "string" ? body.time : "";
      const cancelToken =
        typeof body.cancelToken === "string" ? body.cancelToken : "";

      if (!isValidIsoDate(date) || !isValidTime(time) || !cancelToken) {
        return jsonResponse({ error: "Datos de cancelación inválidos." }, 400);
      }

      const key = slotKey(date, time);
      const existing = (await store.get(key, {
        type: "json",
      })) as SlotRecord | null;
      if (
        !existing ||
        existing.status !== "pending_abono" ||
        !existing.cancelTokenHash
      ) {
        return jsonResponse(
          { error: "La pre-reserva ya no está pendiente." },
          404
        );
      }

      const candidateHash = sha256Hex(cancelToken);
      if (!timingSafeEqualHex(candidateHash, existing.cancelTokenHash)) {
        return jsonResponse({ error: "Token de cancelación inválido." }, 403);
      }

      await store.delete(key);
      return jsonResponse({ ok: true });
    }

    // Rate limit por IP para evitar saturación de calendario
    const ipHash = getClientIpHash(req, context);
    const rate = await checkRateLimit(
      `rate/book_${ipHash}`,
      5,
      30 * 60 * 1000
    );
    if (!rate.allowed) {
      return jsonResponse(
        {
          error: `Has realizado varias reservas seguidas. Por seguridad, espera ${Math.ceil(rate.retryAfterSec / 60)} minutos.`,
        },
        429
      );
    }

    const service = sanitizeText(body.service, 80);
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const time = typeof body.time === "string" ? body.time.trim() : "";
    const clientName = sanitizeText(body.clientName, 50);
    const clientPhone = sanitizePhone(body.clientPhone);
    const privacyConsent = body.privacyConsent === true;

    if (!ALLOWED_SERVICES.includes(service as (typeof ALLOWED_SERVICES)[number])) {
      return jsonResponse({ error: "Servicio no reconocido." }, 400);
    }

    const maxDate = addDaysIso(chileNow.date, 30);
    if (!isValidIsoDate(date) || date < chileNow.date || date > maxDate) {
      return jsonResponse(
        { error: "Fecha fuera del rango permitido (próximos 30 días)." },
        400
      );
    }

    if (!isValidTime(time) || !cfg.slots.includes(time)) {
      return jsonResponse({ error: "Horario no válido." }, 400);
    }

    if (date === chileNow.date && time <= chileNow.time) {
      return jsonResponse(
        { error: "Ese horario de hoy ya pasó. Elige otro horario libre." },
        409
      );
    }

    const wd = getWeekdayIso(date);
    const closedDay = await store.get(`closed_days/${date}`, { type: "json" });
    if (cfg.closedWeekdays.includes(wd) || closedDay) {
      return jsonResponse(
        { error: "Ese día el estudio se encuentra cerrado." },
        409
      );
    }

    if (clientName.length < 2) {
      return jsonResponse(
        { error: "Ingresa tu nombre completo (mínimo 2 letras)." },
        400
      );
    }

    if (!clientPhone) {
      return jsonResponse(
        { error: "Ingresa un número de WhatsApp válido (ej. +56 9 1234 5678)." },
        400
      );
    }

    if (!privacyConsent) {
      return jsonResponse(
        { error: "Debes aceptar el aviso de privacidad para reservar." },
        400
      );
    }

    const key = slotKey(date, time);
    const existing = (await store.get(key, {
      type: "json",
    })) as SlotRecord | null;
    await isSlotExpiredAndCleanup(key, existing);

    const id = `AD-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const cancelToken = crypto.randomBytes(16).toString("hex");
    const now = Date.now();
    const expiresAt = now + cfg.holdMinutes * 60 * 1000;

    const record: SlotRecord = {
      id,
      date,
      time,
      service,
      status: "pending_abono",
      clientName,
      clientPhone,
      abonoAmount: cfg.abonoAmount,
      createdAt: now,
      expiresAt,
      cancelTokenHash: sha256Hex(cancelToken),
    };

    const { modified } = await store.setJSON(key, record, { onlyIfNew: true });
    if (!modified) {
      return jsonResponse(
        {
          error:
            "¡Ups! Otra clienta acaba de apartar esa misma hora hace unos segundos. Elige otro horario disponible.",
        },
        409
      );
    }

    return jsonResponse(
      {
        ok: true,
        booking: {
          id,
          date,
          time,
          service,
          clientName,
          abonoAmount: cfg.abonoAmount,
          holdMinutes: cfg.holdMinutes,
          expiresAt,
        },
        cancelToken,
        bankInfo: cfg.bankInfo,
        whatsappPhone: cfg.whatsappPhone,
      },
      201
    );
  }

  return jsonResponse({ error: "Método no permitido." }, 405);
};

export const config: Config = {
  path: "/api/booking",
  method: ["GET", "POST"],
};
