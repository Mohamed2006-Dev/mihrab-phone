window.mihrabPerformance = {
  selection: 'auto',
  recommended: 'full',
  hardware: null,
  displayRates: null,
  profile: {
    id: 'full',
    title: 'كامل',
    targetFps: 120,
    effects: 'full',
    batchSize: 8,
    images: true,
    paged: false,
    animations: true,
  },
};
window.mihrabFramePacer = {
  get targetFps() { return window.mihrabPerformance?.profile?.targetFps || 60; },
  get minFrameMs() { return this.targetFps >= 90 ? 0 : 1000 / 60; },
};
let lastAppliedNativeTier = null;
function syncNativePerformanceTier(tier) {
  if (!tier || lastAppliedNativeTier === tier) return;
  lastAppliedNativeTier = tier;
  const native = window.MihrabNative?.DeviceInfo;
  if (typeof native?.setPerformanceTier === 'function') {
    native.setPerformanceTier({ tier }).then((info) => {
      if (!info) return;
      window.mihrabPerformance.displayRates = info;
      renderPerformanceTierBadge();
    }).catch(() => {});
  } else {
    renderPerformanceTierBadge();
  }
}
const PERF_SHOWCASE_ICONS = {
  fps: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14 16 10"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>',
  mushaf: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v16a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 1 2 16.5Z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v16a2 2 0 0 1 2-2h5.5A2.5 2.5 0 0 0 22 16.5Z"/></svg>',
  visuals: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 9.5 9.5 3 12l6.5 2.5L12 21l2.5-6.5L21 12l-6.5-2.5Z"/></svg>',
  battery: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2"/><path d="M6 10v4m4-4v4"/></svg>',
};
function renderPerformanceShowcase(selectedTier) {
  const host = document.getElementById('performance-tier-showcase');
  if (!host) return;
  const tier = selectedTier || window.mihrabPerformance?.profile?.id || 'balanced';
  const rates = window.mihrabPerformance?.displayRates;
  const maxRate = Math.round(rates?.maxRefreshRate || 120);
  const fullRate = maxRate >= 90 ? maxRate : 120;
  const specs = {
    eco: {
      title: 'الوضع الاقتصادي',
      tag: 'أقل استهلاك للطاقة',
      summary: 'مصمم للأجهزة الضعيفة أو لتوفير أقصى قدر من البطارية مع إبقاء القراءة والتنقل سريعين ومباشرين.',
      meters: [
        { label: 'السلاسة والاستجابة', value: 74 },
        { label: 'الجمال والمؤثرات', value: 32 },
        { label: 'توفير البطارية', value: 100 },
      ],
      items: [
        { icon: 'fps', title: 'معدل الإطارات', desc: 'تثبيت الشاشة على 60Hz مع أولوية خفيفة للمعالج لتقليل الحرارة والبطارية.' },
        { icon: 'mushaf', title: 'تقليب المصحف والأذكار', desc: 'تتبع سلس لليد عند السحب، وانتقال لحظي بلا مؤثرات مع إطار مصحف مبسّط.' },
        { icon: 'visuals', title: 'المظهر والزخارف', desc: 'واجهة صافية بلا ظلال أو ضبابية أو زخارف خلفية لإزالة أي حمل على معالج الرسوميات.' },
        { icon: 'battery', title: 'الذاكرة والبيانات', desc: 'عرض مقتصد للبطاقات والصور وتقليل التحميل المسبق في الخلفية.' },
      ],
    },
    balanced: {
      title: 'الوضع المتوازن',
      tag: 'سقف 60 FPS · توازن مثالي',
      summary: 'يحفظ جمال محراب وزخارفه وانتقالاته الناعمة مع سقف 60 إطاراً لتجربة ناعمة دون استنزاف البطارية.',
      meters: [
        { label: 'السلاسة والاستجابة', value: 86 },
        { label: 'الجمال والمؤثرات', value: 82 },
        { label: 'توفير البطارية', value: 78 },
      ],
      items: [
        { icon: 'fps', title: 'معدل الإطارات', desc: 'تثبيت مريح على 60 إطار/ثانية يمنع الهدر ويحافظ على ثبات السلاسة.' },
        { icon: 'mushaf', title: 'تقليب المصحف والأذكار', desc: 'تتبع ناعم لليد عند السحب مع ألوان التجويد وتخزين مسبق للصفحات المجاورة.' },
        { icon: 'visuals', title: 'المظهر والزخارف', desc: 'زخرفة الخلفية وظلال البطاقات وحركات الانتقال الناعمة مع تعطيل الضبابية الثقيلة فقط.' },
        { icon: 'battery', title: 'الذاكرة والبيانات', desc: 'تحميل مسبق ذكي للصفحات التالية والسابقة واستهلاك معتدل للطاقة.' },
      ],
    },
    full: {
      title: 'الوضع الكامل',
      tag: (window.mihrabLocale?.fragment('حتى ') ?? 'حتى ') + fullRate + (window.mihrabLocale?.fragment(' Hz · أقصى سلاسة') ?? ' Hz · أقصى سلاسة'),
      summary: 'يطلق كامل قدرات الشاشة والعتاد لأعلى تردد إطارات ممكن مع كامل الجمالية والزجاج الضبابي دون تضحية بالسرعة.',
      meters: [
        { label: 'السلاسة والاستجابة', value: 100 },
        { label: 'الجمال والمؤثرات', value: 100 },
        { label: 'توفير البطارية', value: 55 },
      ],
      items: [
        { icon: 'fps', title: 'معدل الإطارات', desc: (window.mihrabLocale?.fragment('فتح أعلى تردد تدعمه الشاشة (90Hz / ') ?? 'فتح أعلى تردد تدعمه الشاشة (90Hz / ') + fullRate + (window.mihrabLocale?.fragment('Hz) مع أولوية عالية لمحرك العرض.') ?? 'Hz) مع أولوية عالية لمحرك العرض.') },
        { icon: 'mushaf', title: 'تقليب المصحف والأذكار', desc: 'سحب فائق السلاسة يتبع اليد لحظة بلحظة مع ألوان تجويد فورية وتخزين مسبق واسع.' },
        { icon: 'visuals', title: 'المظهر والزخارف', desc: 'كامل الزخارف والظلال الغنية وتأثيرات الزجاج الضبابي والانتقالات الانسيابية.' },
        { icon: 'battery', title: 'الذاكرة والبيانات', desc: 'تجهيز مسبق أوسع للصفحات (حتى 10 صفحات) واستجابة فورية للتنقل.' },
      ],
    },
  }[tier];
  if (!specs) return;
  const fullChip = document.querySelector('[data-tier-fps="full"]');
  if (fullChip) fullChip.textContent = fullRate + ' Hz';
  host.dataset.tier = tier;
  host.innerHTML =
    '<div class="perf-showcase-head">' +
      '<div><strong class="perf-showcase-title">' + specs.title + '</strong>' +
      '<p class="perf-showcase-summary">' + specs.summary + '</p></div>' +
      '<span class="perf-showcase-tag">' + specs.tag + '</span>' +
    '</div>' +
    '<div class="perf-meters">' +
      specs.meters.map(m =>
        '<div class="perf-meter"><div class="perf-meter-label"><span>' + m.label + '</span><span>' + m.value + '%</span></div>' +
        '<div class="perf-meter-track"><span class="perf-meter-fill" style="width:' + m.value + '%"></span></div></div>'
      ).join('') +
    '</div>' +
    '<div class="perf-feature-grid">' +
      specs.items.map(item =>
        '<div class="perf-feature-item"><span class="perf-feature-icon" aria-hidden="true">' + PERF_SHOWCASE_ICONS[item.icon] + '</span>' +
        '<div class="perf-feature-copy"><strong>' + item.title + '</strong><p>' + item.desc + '</p></div></div>'
      ).join('') +
    '</div>';
}
function renderPerformanceTierBadge() {
  const tier = window.mihrabPerformance?.profile?.id || 'balanced';
  const rates = window.mihrabPerformance?.displayRates;
  const applied = Math.round(rates?.appliedRefreshRate || (tier === 'full' ? 120 : 60));
  const maxRate = Math.round(rates?.maxRefreshRate || applied);
  const pill = document.getElementById('performance-active-pill');
  if (pill) {
    pill.textContent = tier === 'eco' ? 'اقتصادي · 60 Hz'
      : tier === 'balanced' ? (window.mihrabLocale?.fragment('متوازن · ') ?? 'متوازن · ') + applied + ' Hz'
        : (window.mihrabLocale?.fragment('كامل · ') ?? 'كامل · ') + applied + ' Hz';
  }
  const line = document.getElementById('performance-fps-line');
  if (line) {
    const tierLabel = tier === 'eco'
      ? 'اقتصادي (أقل استهلاك · 60 Hz)'
      : tier === 'balanced'
        ? (window.mihrabLocale?.fragment('متوازن (سقف ') ?? 'متوازن (سقف ') + applied + ' Hz)'
        : (window.mihrabLocale?.fragment('كامل (أقصى سلاسة · ') ?? 'كامل (أقصى سلاسة · ') + applied + ' Hz' + (maxRate > applied ? ' / ' + maxRate + ' Hz' : '') + ')';
    line.textContent = (window.mihrabLocale?.fragment('المستوى النشط: ') ?? 'المستوى النشط: ') + tierLabel;
  }
  const checked = document.querySelector('[name=performance-level]:checked')?.value || tier;
  renderPerformanceShowcase(checked);
}
let pendingPerformanceLevel = null,
  lastPerformanceDraft = 'auto';
function getPerformanceSelection() {
  return document.getElementById('performance-auto').checked
    ? 'auto'
    : document.querySelector('[name=performance-level]:checked')?.value || 'auto';
}
function setPerformanceChoice(level) {
  document.getElementById('performance-auto').checked = level === 'auto';
  const effective = level === 'auto' ? window.mihrabPerformance.recommended : level;
  for (const input of document.querySelectorAll('[name=performance-level]'))
    input.checked = input.value === effective;
  renderPerformanceShowcase(effective);
}
function applyPerformanceProfile(value) {
  const rates = window.mihrabPerformance?.displayRates || null;
  window.mihrabPerformance = { ...value, displayRates: rates };
  const root = document.documentElement;
  const previous = root.dataset.performance;
  root.dataset.performance = value.profile.id;
  syncNativePerformanceTier(value.profile.id);
  renderPerformanceTierBadge();
  if (previous !== value.profile.id) window.dispatchEvent(new Event('mihrab:performance-profile'));
  lastPerformanceDraft = value.selection;
  setPerformanceChoice(value.selection);
  for (const badge of document.querySelectorAll('[data-performance-recommendation]'))
    badge.hidden = badge.dataset.performanceRecommendation !== value.recommended;
  renderPerformanceHardware(value.hardware);
  if (!value.profile.animations)
    document.querySelectorAll('.scroll-item').forEach((node) => node.classList.add('is-visible'));
}
async function refreshPerformanceView(result) {
  applyPerformanceProfile(result);
  if (lessonFeed) {
    lessonFeed.dispose();
    lessonFeed = null;
  }
  lessonSource = null;
  lessonFilterKey = null;
  try {
    renderYoutubeState(await window.mihrabApi.getYoutubeState());
  } catch (error) {
    document.getElementById('performance-status').textContent =
      (window.mihrabLocale?.fragment('حُفظ المستوى، لكن تعذر تحديث الدروس: ') ?? 'حُفظ المستوى، لكن تعذر تحديث الدروس: ') + error.message;
  }
}
function markPerformanceDraft() {
  const status = document.getElementById('settings-save-status');

  status.textContent = 'لديك تغييرات لم تُحفظ بعد.';
}
function initializePerformance(value) {
  applyPerformanceProfile(value || window.mihrabPerformance);
  monitorAutomaticPerformance();
  const rank = { eco: 0, balanced: 1, full: 2 },
    dialog = document.getElementById('performance-warning-dialog');
  const request = (level) => {
    setPerformanceChoice(level);
    const old =
      lastPerformanceDraft === 'auto' ? window.mihrabPerformance.recommended : lastPerformanceDraft;
    if (
      level !== 'auto' &&
      rank[level] > rank[window.mihrabPerformance.recommended] &&
      rank[level] > rank[old]
    ) {
      pendingPerformanceLevel = level;
      dialog.showModal();
    } else {
      lastPerformanceDraft = level;
      markPerformanceDraft();
    }
  };
  for (const input of document.querySelectorAll('[name=performance-level]'))
    input.addEventListener('change', () => request(input.value));
  document
    .getElementById('performance-auto')
    .addEventListener('change', (event) =>
      request(
        event.target.checked
          ? 'auto'
          : document.querySelector('[name=performance-level]:checked').value,
      ),
    );
  document.getElementById('btn-confirm-performance').addEventListener('click', () => {
    if (pendingPerformanceLevel) {
      lastPerformanceDraft = pendingPerformanceLevel;
      markPerformanceDraft();
    }
    pendingPerformanceLevel = null;
    dialog.close();
  });
  const cancel = () => {
    pendingPerformanceLevel = null;
    setPerformanceChoice(lastPerformanceDraft);
  };
  document.getElementById('btn-cancel-performance').addEventListener('click', () => {
    cancel();
    dialog.close();
  });
  dialog.addEventListener('cancel', cancel);
}

function renderPerformanceHardware(hardware) {
  const t = window.mihrabLocale.t;
  const unavailable = t('performance.unavailable');
  const number = new Intl.NumberFormat(document.documentElement.lang, { maximumFractionDigits: 2 });
  document.getElementById('performance-cpu').textContent =
    t('performance.processor', { value: hardware?.processor || unavailable });
  document.getElementById('performance-memory').textContent =
    t('performance.ram', { value: hardware?.memoryGB ? number.format(hardware.memoryGB) + ' GB' : unavailable });
  document.getElementById('performance-cores').textContent = t('performance.threads', {
    count: hardware?.logicalCores ? number.format(hardware.logicalCores) : unavailable,
    speed: hardware?.cpuMHz ? number.format(hardware.cpuMHz / 1000) + ' GHz' : unavailable,
  });
}
function refreshHardwareLanguage() {
  if (window.mihrabPerformance) renderPerformanceHardware(window.mihrabPerformance.hardware);
}
window.addEventListener('mihrab:interface-language-changed', refreshHardwareLanguage);
window.addEventListener('DOMContentLoaded', () => window.mihrabLocale.ready.then(refreshHardwareLanguage));

function monitorAutomaticPerformance() {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let battery;
  let framePacing;
  let graphics;
  let longTasks = [];
  let timer;
  let revision = 0;

  function update() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (document.hidden) return;
      const current = ++revision;
      try {
        const cutoff = performance.now() - 10000;
        longTasks = longTasks.filter(task => task.startTime > cutoff);
        const total = longTasks.reduce((sum, task) => sum + task.duration, 0);
        const pressure = total >= 700 ? 2 : longTasks.length >= 3 && total >= 300 ? 1 : 0;
        const value = await window.mihrabApi.updatePerformanceSignals({
          reducedMotion: motion.matches, graphics, framePacing, pressure,
          lowBattery: Boolean(battery && !battery.charging && battery.level <= .2),
        });
        if (current !== revision) return;
        const previous = window.mihrabPerformance;
        window.mihrabPerformance = { ...value, displayRates: previous?.displayRates || null };
        document.documentElement.dataset.performance = value.profile.id;
        syncNativePerformanceTier(value.profile.id);
        renderPerformanceTierBadge();
        if (lastPerformanceDraft === 'auto') setPerformanceChoice('auto');
        for (const badge of document.querySelectorAll('[data-performance-recommendation]'))
          badge.hidden = badge.dataset.performanceRecommendation !== value.recommended;
        if (!value.profile.animations)
          document.querySelectorAll('.scroll-item').forEach(node => node.classList.add('is-visible'));
        if (previous.profile.id !== value.profile.id) {
          window.dispatchEvent(new Event('mihrab:performance-profile'));
          if (lessonFeed) lessonFeed.dispose();
          lessonFeed = lessonSource = lessonFilterKey = null;
          const feed = await window.mihrabApi.getYoutubeState();
          if (current === revision) renderYoutubeState(feed);
        }
      } catch (error) { console.warn('Automatic performance update failed', error); }
    }, 150);
  }

  function sampleFrames() {
    const gaps = [];
    let previous;
    function frame(now) {
      if (document.hidden) return;
      if (previous !== undefined) gaps.push(now - previous);
      previous = now;
      if (gaps.length < 90) { requestAnimationFrame(frame); return; }
      const sorted = [...gaps].sort((a, b) => a - b);
      const base = sorted[Math.floor(sorted.length * .2)];
      const missed = gaps.filter(gap => gap > Math.max(22, base * 1.65)).length / gaps.length;
      framePacing = base > 45 || missed >= .35 ? 'poor' : missed >= .15 ? 'mixed' : 'smooth';
      update();
    }
    requestAnimationFrame(frame);
  }

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { failIfMajorPerformanceCaveat: true });
    const extension = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = extension && gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
    graphics = gl ? (/swiftshader|llvmpipe|software|basic render/i.test(renderer || '') ? 'software' : 'available') : 'unavailable';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { graphics = 'unavailable'; }
  motion.addEventListener('change', update);
  navigator.getBattery?.().then(value => {
    battery = value;
    battery.addEventListener('chargingchange', update);
    battery.addEventListener('levelchange', update);
    update();
  }).catch(() => {});
  if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) {
    new PerformanceObserver(list => {
      if (document.hidden) return;
      const now = performance.now();
      longTasks = longTasks.filter(task => task.startTime > now - 10000);
      longTasks.push(...list.getEntries().filter(task => task.duration >= 80));
      update();
    }).observe({ entryTypes: ['longtask'] });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { if (!framePacing) sampleFrames(); update(); }
  });
  window.addEventListener('focus', update);
  if (!document.hidden) sampleFrames();
  setInterval(update, 30000);
  update();
}
