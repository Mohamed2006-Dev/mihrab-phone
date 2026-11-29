(() => {
  'use strict';
  const button = document.getElementById('btn-qibla');
  const dialog = document.getElementById('qibla-dialog');
  const host = dialog.querySelector('[data-qibla-compass]');
  // Compass: the rose (ticks, cardinal letters, Kaaba marker) is one composited layer rotated by -heading;
  // the lubber mark at the top stays fixed. Readings only set a target; a rAF loop eases toward it (shortest arc).
  const ns = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const rose = svgEl('svg', { viewBox: '-120 -120 240 240', class: 'qibla-rose' });
  const ticks = svgEl('g', { class: 'qibla-ticks' });
  for (let d = 0; d < 360; d += 5) {
    const major = d % 30 === 0, rad = (d - 90) * Math.PI / 180, r1 = 104, r2 = major ? 92 : 98;
    ticks.append(svgEl('line', { x1: r1 * Math.cos(rad), y1: r1 * Math.sin(rad), x2: r2 * Math.cos(rad), y2: r2 * Math.sin(rad), class: major ? 'major' : '' }));
  }
  rose.append(svgEl('circle', { r: 112, class: 'qibla-face' }), svgEl('circle', { r: 86, class: 'qibla-inner' }), ticks);
  for (const [d, label] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) {
    const rad = (d - 90) * Math.PI / 180, t = svgEl('text', { x: 74 * Math.cos(rad), y: 74 * Math.sin(rad), class: d ? 'cardinal' : 'cardinal north', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    t.textContent = label; rose.append(t);
  }
  for (let d = 30; d < 360; d += 30) if (d % 90) {
    const rad = (d - 90) * Math.PI / 180, t = svgEl('text', { x: 78 * Math.cos(rad), y: 78 * Math.sin(rad), class: 'degree', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    t.textContent = String(d); rose.append(t);
  }
  const target = svgEl('g', { class: 'qibla-target' });
  target.append(svgEl('path', { d: 'M0 -8 L0 -58', class: 'qibla-beam' }), svgEl('path', { d: 'M-5 -54 L0 -64 L5 -54', class: 'qibla-tip' }));
  const kaaba = svgEl('g', { transform: 'translate(0 -100)', class: 'qibla-kaaba' });
  kaaba.append(svgEl('rect', { x: -9, y: -9, width: 18, height: 18, rx: 2.5 }), svgEl('path', { d: 'M-9 -3.5h18' }));
  target.append(kaaba); rose.append(target);
  const overlay = svgEl('svg', { viewBox: '-120 -120 240 240', class: 'qibla-overlay' });
  overlay.append(svgEl('path', { d: 'M-8 -122 L0 -108 L8 -122 Z', class: 'qibla-lubber' }), svgEl('circle', { r: 30, class: 'qibla-hub' }));
  const readout = svgEl('text', { y: 1, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'qibla-heading' });
  overlay.append(readout);
  host.append(rose, overlay);
  let goal = 0, shown = 0, qiblaBearing = 0, frame = 0, last = 0, lastText = '';
  const wrap = d => ((d % 360) + 540) % 360 - 180;
  const tick = now => {
    const dt = Math.min(64, now - (last || now)); last = now;
    const diff = wrap(goal - shown);
    // Critically damped feel: ~120ms time constant, frame-rate independent.
    shown += Math.abs(diff) < 0.02 ? diff : diff * (1 - Math.exp(-dt / 120));
    rose.style.transform = 'rotate(' + (-shown).toFixed(2) + 'deg)';
    const off = Math.abs(wrap(qiblaBearing - shown));
    host.classList.toggle('aligned', off <= 3);
    const label = Math.round(((shown % 360) + 360) % 360) % 360 + '°';
    if (label !== lastText) { readout.textContent = label; lastText = label; }
    frame = Math.abs(diff) < 0.02 ? 0 : requestAnimationFrame(tick);
    if (!frame) last = 0;
  };
  const steer = heading => { goal = heading; if (!frame) frame = requestAnimationFrame(tick); };
  const status = dialog.querySelector('[data-qibla-status]');
  const accuracy = dialog.querySelector('[data-qibla-accuracy]');
  const calibration = dialog.querySelector('[data-qibla-calibrate]');
  const locate = dialog.querySelector('[data-qibla-locate]');
  const compass = () => window.Capacitor?.Plugins?.MihrabCompass;
  const text = (key, fallback, args = {}) => {
    const locale = window.mihrabLocale;
    return locale?.has('qibla.' + key) ? locale.t('qibla.' + key, args) :
      fallback.replace(/\{(\w+)\}/g, (_, name) => args[name]);
  };
  const number = value => new Intl.NumberFormat(document.documentElement.lang, {
    maximumFractionDigits: 1,
  }).format(value);
  let revision = 0;
  let subscription;
  let gps = false;
  let headingReceived = false;
  async function detach() {
    const old = subscription;
    subscription = null;
    await old?.remove();
    await compass()?.stop();
  }
  async function show(useDevice) {
    const current = ++revision;
    locate.disabled = true;
    calibration.hidden = true;
    accuracy.textContent = '';
    headingReceived = false;
    status.textContent = text('loading', 'جارٍ تحديد اتجاه القبلة…');
    try {
      await detach();
      const location = await window.mihrabApi.getQiblaLocation(useDevice);
      if (current !== revision || !dialog.open) return;
      gps = useDevice;
      const direction = location.bearing;
      const reference = number(direction);
      dialog.querySelector('[data-qibla-bearing]').textContent = text('bearing', 'اتجاه القبلة {degrees}° من الشمال الحقيقي', { degrees: reference });
      dialog.querySelector('[data-qibla-source]').textContent = gps ? text('device', 'موقع الجهاز الحالي') : location.city;
      qiblaBearing = direction;
      target.setAttribute('transform', 'rotate(' + direction + ')');
      const draw = heading => steer(heading);
      draw(0);
      status.textContent = text('map', 'وجّه أعلى الهاتف إلى الشمال الحقيقي لقراءة الاتجاه الثابت.');
      const sensor = compass();
      if (!sensor) return;
      const listener = await sensor.addListener('heading', reading => {
        if (current !== revision || !dialog.open || !Number.isFinite(reading.heading)) return;
        headingReceived = true;
        const known = Number.isFinite(reading.accuracyDegrees) && reading.accuracyDegrees >= 0;
        const levels = [
          text('unreliable', 'غير موثوقة'), text('low', 'منخفضة'),
          text('medium', 'متوسطة'), text('high', 'عالية'),
        ];
        accuracy.textContent = known
          ? text('accuracyDegrees', 'الدقة المقدّرة ±{degrees}°', { degrees: number(reading.accuracyDegrees) })
          : text('accuracyLevel', 'دقة المستشعر {level}، ولا يبلّغ عن هامش بالدرجات.', {
              level: levels[reading.status] ?? text('unknown', 'غير متاحة'),
            });
        calibration.hidden = !(reading.status === 0 || reading.status === 1 || (known && reading.accuracyDegrees > 15));
        if (reading.status === 0) {
          draw(0);
          status.textContent = text('map', 'وجّه أعلى الهاتف إلى الشمال الحقيقي لقراءة الاتجاه الثابت.');
          return;
        }
        draw(reading.heading);
        status.textContent = text('live', 'أدر الهاتف حتى تتجه الإشارة نحو أعلاه.');
      });
      if (current !== revision || !dialog.open) { await listener.remove(); return; }
      subscription = listener;
      const result = await sensor.start({ lat: location.lat, lng: location.lng });
      if (current !== revision || !dialog.open || headingReceived || !result.available) return;
      status.textContent = text('waiting', 'في انتظار قراءة البوصلة. الاتجاه المعروض حاليًا من الشمال الحقيقي.');
    } catch {
      if (current === revision && dialog.open) status.textContent = useDevice
        ? text('locationError', 'تعذّر تحديد موقع الجهاز. يمكنك استخدام الموقع المحفوظ.')
        : text('error', 'تعذّر تحديد اتجاه القبلة.');
    } finally {
      if (current === revision) locate.disabled = false;
    }
  }
  button.onclick = () => { if (!dialog.open) { dialog.showModal(); show(false); } };
  locate.onclick = () => show(true);
  dialog.querySelector('[data-qibla-saved]').onclick = () => show(false);
  dialog.querySelector('[data-qibla-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { revision++; detach().catch(() => {}); });
})();
