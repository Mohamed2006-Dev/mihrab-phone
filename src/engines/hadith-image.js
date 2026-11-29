const fs = typeof require !== 'undefined' ? require('node:fs') : null;
const path = typeof require !== 'undefined' ? require('node:path') : null;

const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

const detail = (value) =>
  value && !/^(?:-|غير مسجل[ة]?)$/.test(String(value).trim())
    ? String(value)
    : 'غير مذكور في المصدر';

function buildHadithImageHtml(hadith, baseDir = '', suppliedFont = '', suppliedBold = '') {
  const localize = value => globalThis.window?.mihrabLocale?.localize(value) ?? value;
  const language = globalThis.document?.documentElement?.lang || 'ar';
  const label = value => escapeHtml(localize(value));
  if (!hadith?.text?.trim()) throw Error('لا يوجد متن حديث لإنشاء الصورة.');
  if (hadith.text.length > 18000) throw Error('نص الحديث أطول من سعة بطاقة الصورة.');

  let fontData = suppliedFont;
  try {
    if (fs && path && baseDir) {
      const fontFile = path.join(baseDir, 'src/ui/assets/fonts', 'amiri-arabic-400-normal.woff2');
      if (fs.existsSync(fontFile)) {
        fontData = fs.readFileSync(fontFile).toString('base64');
      }
    }
  } catch (_) {}

  const fontFace = fontData
    ? `@font-face{font-family:Amiri;src:url(data:font/woff2;base64,${fontData}) format('woff2');font-weight:400}`
    : `@import url('https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&display=swap');`;

  const field = (label, value) =>
    `<div class="detail"><dt>${escapeHtml(localize(label))}</dt><dd>${escapeHtml(value && !/^(?:-|غير مسجل[ة]?)$/.test(String(value).trim()) ? String(value) : localize('غير مذكور في المصدر'))}</dd></div>`;

  return `<!doctype html><html lang="${escapeHtml(language)}" dir="${['ar','ur'].includes(language) ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
  ${fontFace}
  ${suppliedBold ? `@font-face{font-family:Amiri;src:url(data:font/woff2;base64,${suppliedBold}) format('woff2');font-weight:700}` : ''}
  *{box-sizing:border-box}html,body{margin:0;width:1200px;background:#103a30;font-family:Amiri,serif}body{overflow:hidden}
  .canvas{width:1200px;padding:58px;background:radial-gradient(ellipse at top,#245949,#103a30 65%);position:relative}
  .outer-line{position:absolute;inset:24px;border:1px solid #bba36c88;border-radius:42px;pointer-events:none}
  .frame{position:relative;background:#f8f4e9;border:2px solid #c3aa73;border-radius:32px;padding:50px 58px 38px;color:#183e33;overflow:hidden}
  .frame:before{content:'';position:absolute;inset:13px;border:1px solid #c3aa7355;border-radius:22px;pointer-events:none}
  header{text-align:center;position:relative;padding-bottom:25px}
  .crown{display:flex;justify-content:center;align-items:center;gap:20px;margin:0 auto 6px;color:#aa8a4c}
  .crown svg.sprig{width:112px;height:26px;opacity:.7}.crown svg.sprig:last-child{transform:scaleX(-1)}
  .crown .mihrab{margin:0}.mihrab{width:48px;height:59px;margin:0 auto 8px;color:#aa8a4c}
  .brand{font-size:27px;letter-spacing:1px;color:#406758}.eyebrow{font-size:23px;color:#8b7446;margin:4px 0 0}
  .divider{width:180px;height:1px;background:#bba36c88;margin:18px auto 0;position:relative}.divider:after{content:'';position:absolute;width:8px;height:8px;background:#b49a62;transform:rotate(45deg);left:86px;top:-4px}
  .quote{font-size:${hadith.text.length > 1000 ? 40 : 48}px;line-height:1.95;text-align:center;margin:17px 0 29px;white-space:pre-wrap;overflow-wrap:anywhere;font-weight:400}
  .grade{border:1px solid #bca36799;border-radius:17px;padding:15px 24px;text-align:center;background:#eae7d7;margin:0 0 23px;break-inside:avoid}
  .grade dt{font-size:22px;color:#5d7159}.grade dd{margin:1px 0 0;font-weight:700;font-size:29px;line-height:1.7;color:#244b39;overflow-wrap:anywhere}
  dl{margin:0}.details{display:grid;grid-template-columns:1fr 1fr;gap:12px}.detail{padding:15px 19px;border:1px solid #bba36c55;border-radius:14px;background:#fffdf655;min-width:0}
  .detail:last-child:nth-child(odd){grid-column:1/-1}dt{font-size:21px;color:#85764f}dd{margin:4px 0 0;font-size:25px;line-height:1.65;overflow-wrap:anywhere}
  .reference{margin-top:14px;font-size:19px;color:#65705b;text-align:center;line-height:1.8;overflow-wrap:anywhere}
  footer{display:flex;align-items:center;justify-content:center;gap:15px;border-top:1px solid #bba36c66;padding-top:21px;margin-top:25px;color:#7f775f;font-size:20px}
  footer svg{width:25px;height:25px;color:#aa8a4c}.mark{color:#a18750}
  </style></head><body><main class="canvas"><div class="outer-line"></div><article class="frame">
  <header><div class="crown"><svg class="sprig" viewBox="0 0 112 26" fill="none" aria-hidden="true"><path d="M2 13h25m58 0h25M26 13Q40 13 49 3L56 13 49 23Q40 13 26 13ZM86 13Q72 13 63 3L56 13 63 23Q72 13 86 13ZM33 13Q43 9 49 13Q43 17 33 13ZM79 13Q69 9 63 13Q69 17 79 13Z" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/><circle cx="56" cy="13" r="2" fill="currentColor"/></svg><svg class="mihrab" viewBox="0 0 48 60" fill="none"><path d="M6 57V28c0-12 12-15 18-24 6 9 18 12 18 24v29M2 57h44M15 57V30c0-6 6-9 9-13 3 4 9 7 9 13v27" stroke="currentColor" stroke-width="1.6"/></svg><svg class="sprig" viewBox="0 0 112 26" fill="none" aria-hidden="true"><path d="M2 13h25m58 0h25M26 13Q40 13 49 3L56 13 49 23Q40 13 26 13ZM86 13Q72 13 63 3L56 13 63 23Q72 13 86 13ZM33 13Q43 9 49 13Q43 17 33 13ZM79 13Q69 9 63 13Q69 17 79 13Z" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/><circle cx="56" cy="13" r="2" fill="currentColor"/></svg></div><div class="brand">${label('محراب')}</div><p class="eyebrow">${label('حديث وتذكرة')}</p><div class="divider"></div></header>
  <div class="quote" dir="auto">${escapeHtml(hadith.text)}</div>
  <dl class="grade"><dt>${label('درجة الحديث')}</dt><dd>${escapeHtml(detail(hadith.grade))}</dd></dl>
  <dl class="details">${field('الراوي', hadith.rawi)}${field('التخريج', hadith.book)}${hadith.pageNumber ? field('الصفحة أو الرقم', hadith.pageNumber) : ''}</dl>
  <div class="reference">${label('الناشر والمصدر: موسوعة الأحاديث النبوية — HadeethEnc.com')}</div>
  <footer><span>${label('محراب')}</span><span class="mark">•</span><span>${label('تذكير يطمئنّ به القلب')}</span></footer>
  </article></main></body></html>`;
}

function renderHadithSvg(hadith) {
  const label = value => escapeHtml(globalThis.window?.mihrabLocale?.localize(value) ?? value);
  const text = String(hadith.text || '');
  const quote = escapeHtml(text);
  const lines = text.replace(/\p{M}/gu, '').split(/\r?\n/).reduce(
    (count, line) => count + Math.max(1, Math.ceil(line.length / 39)), 0);
  const quoteHeight = Math.max(325, lines * 44);
  const height = 230 + quoteHeight;
  const grade = escapeHtml(detail(hadith.grade));
  const rawi = escapeHtml(detail(hadith.rawi));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${height}" viewBox="0 0 800 ${height}">
    <rect width="800" height="${height}" fill="#103a30"/>
    <rect x="20" y="20" width="760" height="${height - 40}" rx="20" fill="#f8f4e9" stroke="#c3aa73" stroke-width="3"/>
    <g fill="none" stroke="#aa8a4c" stroke-width="1.4" stroke-linejoin="round">
      <path d="M386 73V55q0-9 14-19 14 10 14 19v18m-21 0V56q0-5 7-11 7 6 7 11v17m-25 0h36"/>
      <path id="sprig" d="M248 59h26q15 0 28-10l10 10-10 10q-13-10-28-10Zm64 0h35"/>
      <use href="#sprig" transform="translate(800) scale(-1 1)"/>
    </g>
    <text x="400" y="103" font-family="Amiri, serif" font-size="24" font-weight="bold" fill="#183e33" text-anchor="middle">${label('محراب')} — ${label('حديث وتذكرة')}</text>
    <foreignObject x="60" y="120" width="680" height="${quoteHeight}">
      <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Amiri, serif; font-size: 24px; line-height: 1.8; color: #183e33; text-align: center; direction: rtl;">
        ${quote}
      </div>
    </foreignObject>
    <text x="400" y="${height - 73}" font-family="Amiri, serif" font-size="20" fill="#5d7159" text-anchor="middle">${label('درجة الحديث')}: ${grade} | ${label('الراوي')}: ${rawi}</text>
    <text x="400" y="${height - 42}" font-family="Amiri, serif" font-size="16" fill="#888" text-anchor="middle">${label('موسوعة الأحاديث النبوية HadeethEnc.com')}</text>
  </svg>`;
}

async function renderHadithImage({ hadith, baseDir }) {
  const svg = renderHadithSvg(hadith);
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return typeof Buffer !== 'undefined' && Buffer.from ? Buffer.from(svg, 'utf8') : dataUri;
}

module.exports = {
  buildHadithImageHtml,
  renderHadithSvg,
  renderHadithImage,
};
