/**
 * ADORA LASHES - CLIENT SCRIPT SEGURO
 * Incluye: Navegación, Modo Glam Nocturno, Asesor de Visagismo,
 * Timeline de Retoques y Agenda en Vivo Tipo Bupa con Abono Previo.
 */
'use strict';

document.addEventListener('DOMContentLoaded', () => {
  let waPhone = '56956407107';

  // Limpiar rastros previos si existieron de versiones anteriores
  try {
    localStorage.removeItem('adoralash_saved_main_html');
    localStorage.removeItem('adoralash_saved_ver');
    localStorage.removeItem('adoralash_saved_avatar');
    localStorage.removeItem('adoralash_theme_colors');
    localStorage.removeItem('adoralash_backup_html');
  } catch (e) {}

  // Carga dinámica de configuración
  fetch('config.json')
    .then(r => r.ok ? r.json() : null)
    .then(cfg => {
      if (!cfg) return;
      if (cfg.announcement) {
        const t = document.querySelector('.top-announcement span');
        if (t) t.textContent = cfg.announcement;
      }
      if (cfg.whatsappPhone) {
        waPhone = cfg.whatsappPhone.replace(/\D/g, '') || '56956407107';
      }
    }).catch(() => {});

  const sendWa = (txt) => {
    const cleanPhone = waPhone.replace(/\D/g, '') || '56956407107';
    const url = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(txt)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Botones WhatsApp centralizados
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.wa-btn');
    if (!btn) return;
    e.preventDefault();
    const act = btn.getAttribute('data-wa-action');
    const srv = btn.getAttribute('data-service') || '';
    if (act === 'catalog') sendWa('¡Hola Adora Lashes! 🎀✨ Quisiera solicitar el catálogo completo y disponibilidad en Talca.');
    else if (act === 'service') sendWa(`¡Hola Adora Lashes! 🎀✨ Quisiera consultar detalles y agendar para: *${srv}*.`);
    else sendWa('¡Hola Adora Lashes! 🎀✨ Quisiera hacer una consulta.');
  });

  // Menú móvil
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const navMenu = document.getElementById('navMenu');
  if (mobileBtn && navMenu) {
    mobileBtn.addEventListener('click', () => {
      const open = navMenu.classList.toggle('open');
      mobileBtn.classList.toggle('active', open);
      mobileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    navMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
      navMenu.classList.remove('open');
      mobileBtn.classList.remove('active');
      mobileBtn.setAttribute('aria-expanded', 'false');
    }));
  }

  // Modo Glam Nocturno (Dark Mode Chic)
  const themeToggle = document.getElementById('themeToggleBtn');
  try {
    if (localStorage.getItem('adoralash_dark_mode') === 'true') {
      document.documentElement.classList.add('dark-glam');
      if (themeToggle) themeToggle.textContent = '☀️';
    }
  } catch (e) {}
  themeToggle?.addEventListener('click', () => {
    const active = document.documentElement.classList.toggle('dark-glam');
    if (themeToggle) themeToggle.textContent = active ? '☀️' : '🌙';
    try {
      localStorage.setItem('adoralash_dark_mode', active ? 'true' : 'false');
    } catch (e) {}
  });

  // Asesor Interactivo de Visagismo según Forma de Ojo
  const eyeData = {
    encapotado: {
      title: 'Efecto Wispy en Curva D',
      badge: 'Ideal Párpado Encapotado',
      desc: 'Para párpado caído o encapotado, la curvatura D combinada con espigas Wispy proyecta la fibra por encima del pliegue natural, abriendo la mirada de inmediato y disimulando la pesadez del párpado.',
      service: 'Wispy / Cat Eye'
    },
    redondo: {
      title: 'Efecto Cat Eye (Ojo de Gato)',
      badge: 'Ideal Ojos Redondos',
      desc: 'El diseño ascendente con longitud progresiva hacia la esquina exterior alarga visualmente el ojo, estilizándolo con un acabado delineado felino sumamente femenino.',
      service: 'Wispy / Cat Eye'
    },
    pequeno: {
      title: 'Volumen Tupido Aterciopelado',
      badge: 'Ideal Ojos Pequeños / Almendrados',
      desc: 'Aporta tridimensionalidad, profundidad y un efecto máscara intenso que hace ver los ojos más grandes, despiertos y fotogénicos.',
      service: 'Volumen Tupido'
    },
    rectas: {
      title: 'Lifting de Pestañas + Nutrición de Keratina',
      badge: 'Ideal Pestañas Rectas hacia abajo',
      desc: 'Eleva tu propia pestaña natural desde la raíz en 90°, fijando una curvatura permanente con tinte y nutrición profunda sin necesidad de extensiones.',
      service: 'Lifting de Pestañas + Nutrición'
    }
  };

  document.querySelectorAll('.advisor-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.advisor-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const eye = btn.getAttribute('data-eye');
      const info = eyeData[eye];
      if (!info) return;

      const t = document.getElementById('advisorResultTitle');
      const b = document.getElementById('advisorResultBadge');
      const d = document.getElementById('advisorResultDesc');
      const adopt = document.getElementById('advisorAdoptBtn');
      if (t) t.textContent = info.title;
      if (b) b.textContent = info.badge;
      if (d) d.textContent = info.desc;
      if (adopt) adopt.setAttribute('data-service', info.service);
    });
  });

  document.getElementById('advisorAdoptBtn')?.addEventListener('click', (e) => {
    const srv = e.currentTarget.getAttribute('data-service') || 'Las Clásicas (Pelo a Pelo)';
    bupaService = srv;
    const matchBtn = document.querySelector(`.bupa-choice-btn[data-service="${srv}"]`);
    if (matchBtn) {
      document.querySelectorAll('.bupa-choice-btn').forEach(b => b.classList.remove('selected'));
      matchBtn.classList.add('selected');
    }
    goToStep(2);
    document.getElementById('agendar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Línea de Tiempo Interactiva de Retoques
  document.querySelectorAll('.timeline-tab-btn').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.timeline-tab-btn').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const num = tab.getAttribute('data-tab');
      document.querySelectorAll('.timeline-pane').forEach(p => p.classList.remove('active'));
      const activePane = document.getElementById(`timelineDay${num}`);
      if (activePane) activePane.classList.add('active');
    });
  });

  // =========================================================================
  // AGENDAMIENTO TIPO BUPA EN 3 PASOS + ABONO PREVIO (SIN LAPSOS RÍGIDOS)
  // =========================================================================
  let bupaService = 'Las Clásicas (Pelo a Pelo)';
  let selectedDate = '';
  let selectedTime = '';
  let abonoAmount = 5000;
  let holdMinutes = 45;
  let activeCancelToken = '';
  let lastBookingSummary = null;
  let isSubmitting = false;

  const progressFill = document.getElementById('progressFill');
  const pill1 = document.getElementById('pillStep1');
  const pill2 = document.getElementById('pillStep2');
  const pill3 = document.getElementById('pillStep3');
  const pane1 = document.getElementById('paneStep1');
  const pane2 = document.getElementById('paneStep2');
  const pane3 = document.getElementById('paneStep3');
  const pane4 = document.getElementById('paneStep4');

  const formatClp = (amount) =>
    `$${Number(amount || 0).toLocaleString('es-CL')} CLP`;

  const formatReadableDate = (isoDate) => {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat('es-CL', {
      timeZone: 'America/Santiago',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(dt);
  };

  const renderDaysStrip = (days) => {
    const grid = document.getElementById('bupaDaysGrid');
    if (!grid) return;
    grid.replaceChildren();

    const wdNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    days.forEach((day) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bupa-day-btn';
      btn.setAttribute('role', 'radio');
      const isSel = day.date === selectedDate;
      btn.setAttribute('aria-checked', isSel ? 'true' : 'false');
      if (isSel) btn.classList.add('selected');
      if (day.isClosed) btn.disabled = true;

      const [, m, d] = day.date.split('-');
      const wdSpan = document.createElement('span');
      wdSpan.className = 'day-wd';
      wdSpan.textContent = wdNames[day.weekday] || '';

      const numSpan = document.createElement('span');
      numSpan.className = 'day-num';
      numSpan.textContent = `${Number(d)}/${Number(m)}`;

      const tagSpan = document.createElement('span');
      tagSpan.className = 'day-tag';
      tagSpan.textContent = day.isClosed ? 'Cerrado' : 'Ver horas';

      btn.append(wdSpan, numSpan, tagSpan);
      btn.addEventListener('click', () => {
        if (day.isClosed) return;
        selectedTime = '';
        loadAvailability(day.date);
      });
      grid.appendChild(btn);
    });
  };

  const renderSlotsGrid = (slots) => {
    const grid = document.getElementById('bupaSlotsGrid');
    const go3 = document.getElementById('bupaGoTo3');
    const readable = document.getElementById('selectedDateReadable');
    if (readable) readable.textContent = formatReadableDate(selectedDate);
    if (!grid) return;
    grid.replaceChildren();

    let availableCount = 0;
    slots.forEach((slot) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bupa-slot-btn';
      btn.setAttribute('role', 'radio');
      const isFree = slot.status === 'available';
      if (isFree) availableCount++;

      if (!isFree) btn.disabled = true;
      const isSel = isFree && slot.time === selectedTime;
      btn.setAttribute('aria-checked', isSel ? 'true' : 'false');
      if (isSel) btn.classList.add('selected');

      const tLabel = document.createElement('span');
      tLabel.textContent = slot.time;

      const subLabel = document.createElement('small');
      if (slot.status === 'available') subLabel.textContent = 'Disponible';
      else if (slot.status === 'pending_abono') subLabel.textContent = 'En abono';
      else if (slot.status === 'confirmed') subLabel.textContent = 'Reservada';
      else if (slot.status === 'past') subLabel.textContent = 'Pasada';
      else subLabel.textContent = 'No disp.';

      btn.append(tLabel, subLabel);
      btn.addEventListener('click', () => {
        if (!isFree) return;
        selectedTime = slot.time;
        grid.querySelectorAll('.bupa-slot-btn').forEach((b) => {
          b.classList.remove('selected');
          b.setAttribute('aria-checked', 'false');
        });
        btn.classList.add('selected');
        btn.setAttribute('aria-checked', 'true');
        if (go3) go3.disabled = false;
      });
      grid.appendChild(btn);
    });

    if (go3) go3.disabled = !selectedTime;
    const s2fb = document.getElementById('step2Feedback');
    if (s2fb) {
      s2fb.textContent =
        availableCount === 0
          ? 'No quedan horas libres este día. Prueba otro día en el calendario.'
          : '';
      s2fb.className = availableCount === 0 ? 'form-feedback error' : 'form-feedback';
    }
  };

  const loadAvailability = async (targetDate = '') => {
    const s2fb = document.getElementById('step2Feedback');
    const slotsGrid = document.getElementById('bupaSlotsGrid');
    if (slotsGrid) {
      slotsGrid.replaceChildren();
      const loading = document.createElement('p');
      loading.style.gridColumn = '1 / -1';
      loading.style.fontSize = '0.84rem';
      loading.style.color = 'var(--muted)';
      loading.textContent = 'Consultando horarios en vivo...';
      slotsGrid.appendChild(loading);
    }

    try {
      const q = targetDate ? `?date=${encodeURIComponent(targetDate)}` : '';
      const res = await fetch(`/api/booking${q}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      selectedDate = data.selectedDate;
      abonoAmount = typeof data.abonoAmount === 'number' ? data.abonoAmount : 5000;
      holdMinutes = typeof data.holdMinutes === 'number' ? data.holdMinutes : 45;
      if (data.whatsappPhone) waPhone = data.whatsappPhone;

      // Si el primer día abierto no es hoy o el día actual está cerrado, auto-seleccionar primer día abierto
      if (!targetDate && Array.isArray(data.days)) {
        const curDay = data.days.find((d) => d.date === selectedDate);
        if (curDay?.isClosed) {
          const firstOpen = data.days.find((d) => !d.isClosed);
          if (firstOpen && firstOpen.date !== selectedDate) {
            return loadAvailability(firstOpen.date);
          }
        }
      }

      renderDaysStrip(data.days || []);
      renderSlotsGrid(data.slots || []);
    } catch (err) {
      if (s2fb) {
        s2fb.textContent =
          'La agenda en vivo se activa al publicar en Netlify. También puedes consultar directo en WhatsApp.';
        s2fb.className = 'form-feedback error';
      }
      if (slotsGrid) slotsGrid.replaceChildren();
    }
  };

  const goToStep = (step) => {
    if (pane1) pane1.hidden = step !== 1;
    if (pane2) pane2.hidden = step !== 2;
    if (pane3) pane3.hidden = step !== 3;
    if (pane4) pane4.hidden = step !== 4;

    const pills = [
      { el: pill1, n: 1 },
      { el: pill2, n: 2 },
      { el: pill3, n: 3 },
    ];
    pills.forEach(({ el, n }) => {
      if (!el) return;
      el.classList.toggle('active', step >= n);
      if (step === n) el.setAttribute('aria-current', 'step');
      else el.removeAttribute('aria-current');
    });

    if (progressFill) {
      const pct = step === 1 ? '33%' : step === 2 ? '66%' : '100%';
      progressFill.style.width = pct;
    }

    if (step === 1) {
      document.getElementById('step1Heading')?.focus();
    } else if (step === 2) {
      const lbl = document.getElementById('step2ServiceLabel');
      if (lbl) lbl.textContent = bupaService;
      loadAvailability(selectedDate);
      document.getElementById('step2Heading')?.focus();
    } else if (step === 3) {
      const sumSrv = document.getElementById('summaryServiceText');
      const sumSlot = document.getElementById('summarySlotText');
      const sumAbono = document.getElementById('summaryAbonoText');
      const sumHold = document.getElementById('summaryHoldText');
      if (sumSrv) sumSrv.textContent = bupaService;
      if (sumSlot) sumSlot.textContent = `${formatReadableDate(selectedDate)} • ${selectedTime}`;
      if (sumAbono) sumAbono.textContent = formatClp(abonoAmount);
      if (sumHold) sumHold.textContent = `${holdMinutes} minutos`;
      document.getElementById('step3Heading')?.focus();
    } else if (step === 4) {
      document.getElementById('step4Heading')?.focus();
    }
  };

  // Paso 1: Selección de Técnica en 1 Clic
  document.querySelectorAll('.bupa-choice-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.bupa-choice-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      bupaService = btn.getAttribute('data-service') || bupaService;
      selectedTime = '';
      setTimeout(() => goToStep(2), 160);
    });
  });

  document.getElementById('bupaBackTo1')?.addEventListener('click', () => goToStep(1));
  document.getElementById('bupaGoTo3')?.addEventListener('click', () => {
    if (!selectedDate || !selectedTime) return;
    goToStep(3);
  });
  document.getElementById('bupaBackTo2')?.addEventListener('click', () => goToStep(2));

  // Validación contextual en Paso 3 (blur para validar, input para limpiar error)
  const clean = (s) => (s || '').replace(/[<>"'&]/g, '').trim();
  const feedback = document.getElementById('formFeedback');
  const notify = (txt, cls) => {
    if (feedback) {
      feedback.textContent = txt;
      feedback.className = `form-feedback ${cls}`;
    }
  };

  const nameField = document.getElementById('clientName');
  const phoneField = document.getElementById('clientPhone');
  const consentField = document.getElementById('privacyConsent');

  const validateName = () => {
    const val = clean(nameField?.value);
    const ok = val.length >= 2;
    nameField?.setAttribute('aria-invalid', ok ? 'false' : 'true');
    return ok;
  };
  const validatePhone = () => {
    const digits = (phoneField?.value || '').replace(/\D/g, '');
    const ok = digits.length >= 8 && digits.length <= 15;
    phoneField?.setAttribute('aria-invalid', ok ? 'false' : 'true');
    return ok;
  };

  nameField?.addEventListener('blur', () => {
    if (nameField.value) validateName();
  });
  nameField?.addEventListener('input', () => {
    nameField.setAttribute('aria-invalid', 'false');
    notify('', '');
  });
  phoneField?.addEventListener('blur', () => {
    if (phoneField.value) validatePhone();
  });
  phoneField?.addEventListener('input', () => {
    phoneField.setAttribute('aria-invalid', 'false');
    notify('', '');
  });

  const renderBankDetails = (bankInfo) => {
    const list = document.getElementById('bankFieldsList');
    const copyBtn = document.getElementById('copyBankBtn');
    if (!list) return;
    list.replaceChildren();

    const rows = [
      ['Banco', bankInfo?.bankName],
      ['Tipo de cuenta', bankInfo?.accountType],
      ['N° de cuenta', bankInfo?.accountNumber],
      ['RUT', bankInfo?.rut],
      ['Titular', bankInfo?.holderName],
      ['Correo comprobante', bankInfo?.email],
    ].filter(([, v]) => typeof v === 'string' && v.trim() !== '');

    if (rows.length === 0) {
      const p = document.createElement('p');
      p.style.fontSize = '0.84rem';
      p.style.color = 'var(--muted)';
      p.textContent =
        'Solicita los datos de transferencia directamente en el botón de WhatsApp de abajo para completar tu abono.';
      list.appendChild(p);
      if (copyBtn) copyBtn.hidden = true;
      return;
    }

    if (copyBtn) copyBtn.hidden = false;
    rows.forEach(([label, val]) => {
      const row = document.createElement('div');
      row.className = 'bank-field-row';
      const lblEl = document.createElement('span');
      lblEl.textContent = label;
      const valEl = document.createElement('strong');
      valEl.textContent = val;
      row.append(lblEl, valEl);
      list.appendChild(row);
    });
  };

  // Paso 3 Submit -> Reserva Atómica en Servidor y Pantalla de Abono
  const bookingForm = document.getElementById('bupaBookingForm');
  const submitBtn = document.getElementById('bupaSubmitBooking');

  bookingForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (document.getElementById('websiteTrap')?.value.trim() !== '' || isSubmitting) return;

    if (!validateName()) {
      notify('Ingresa tu nombre completo (mínimo 2 letras).', 'error');
      nameField?.focus();
      return;
    }
    if (!validatePhone()) {
      notify('Ingresa un número de WhatsApp válido (ej. +56 9 8765 4321).', 'error');
      phoneField?.focus();
      return;
    }
    if (!consentField?.checked) {
      notify('Por favor, acepta el aviso de privacidad para continuar.', 'error');
      consentField?.focus();
      return;
    }

    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;
    notify('Apartando tu hora de forma segura...', 'success');

    try {
      const res = await fetch('/api/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reserve',
          service: bupaService,
          date: selectedDate,
          time: selectedTime,
          clientName: clean(nameField.value),
          clientPhone: phoneField.value.trim(),
          privacyConsent: true,
          websiteTrap: document.getElementById('websiteTrap')?.value || '',
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        notify(data.error || 'No se pudo apartar la hora. Intenta nuevamente.', 'error');
        if (res.status === 409) {
          selectedTime = '';
          setTimeout(() => goToStep(2), 1400);
        }
        return;
      }

      activeCancelToken = data.cancelToken || '';
      lastBookingSummary = {
        ...data.booking,
        bankInfo: data.bankInfo || {},
      };

      const setTxt = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
      };
      setTxt('resCodeText', data.booking.id);
      setTxt('resHoldText', `${data.booking.holdMinutes} minutos`);
      setTxt('resServiceText', data.booking.service);
      setTxt('resDateText', formatReadableDate(data.booking.date));
      setTxt('resTimeText', data.booking.time);
      setTxt('resAbonoText', formatClp(data.booking.abonoAmount));

      renderBankDetails(data.bankInfo);
      if (bookingForm) bookingForm.reset();
      notify('', '');
      goToStep(4);
    } catch (err) {
      notify('Error de conexión con la agenda. Intenta de nuevo o escríbenos al WhatsApp.', 'error');
    } finally {
      isSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // Paso 4: Copiar datos bancarios, Enviar comprobante por WhatsApp o Cancelar pre-reserva
  document.getElementById('copyBankBtn')?.addEventListener('click', async () => {
    const b = lastBookingSummary?.bankInfo;
    if (!b) return;
    const text = [
      b.holderName,
      b.rut,
      b.bankName,
      b.accountType,
      b.accountNumber,
      b.email,
    ]
      .filter(Boolean)
      .join('\n');
    const cfb = document.getElementById('copyFeedback');
    try {
      await navigator.clipboard.writeText(text);
      if (cfb) {
        cfb.textContent = '✅ Datos copiados. Pégalos en tu app bancaria.';
        cfb.className = 'form-feedback success';
      }
    } catch {
      if (cfb) {
        cfb.textContent = 'No se pudo copiar automáticamente; copia los datos manualmente.';
        cfb.className = 'form-feedback error';
      }
    }
  });

  document.getElementById('sendReceiptWaBtn')?.addEventListener('click', () => {
    if (!lastBookingSummary) return;
    const msg = `¡Hola Adora Lashes! 🎀✨ Acabo de apartar mi hora y te envío el comprobante del abono (${formatClp(lastBookingSummary.abonoAmount)}):\n\n• Código: *${lastBookingSummary.id}*\n• Nombre: *${lastBookingSummary.clientName}*\n• Técnica: *${lastBookingSummary.service}*\n• Fecha y Hora: *${formatReadableDate(lastBookingSummary.date)} a las ${lastBookingSummary.time}*\n\n¡Adjunto el comprobante de transferencia para confirmar mi cupo! 💕`;
    sendWa(msg);
  });

  document.getElementById('cancelHoldBtn')?.addEventListener('click', async () => {
    if (!lastBookingSummary || !activeCancelToken) return;
    if (!confirm('¿Deseas cancelar tu pre-reserva y liberar esta hora para otra clienta?')) return;
    try {
      const res = await fetch('/api/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancel',
          date: lastBookingSummary.date,
          time: lastBookingSummary.time,
          cancelToken: activeCancelToken,
        }),
      });
      if (res.ok) {
        activeCancelToken = '';
        lastBookingSummary = null;
        selectedTime = '';
        alert('✅ Hora liberada correctamente.');
        goToStep(2);
      } else {
        alert('No se pudo liberar la hora desde aquí (puede que ya haya expirado o sido confirmada).');
      }
    } catch {
      alert('Error de conexión al intentar liberar la hora.');
    }
  });

  document.getElementById('newBookingBtn')?.addEventListener('click', () => {
    activeCancelToken = '';
    lastBookingSummary = null;
    selectedTime = '';
    goToStep(1);
  });
});
