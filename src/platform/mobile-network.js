/**
 * سياسة الشبكة للهاتف المحمول (Mobile Network Policy).
 *
 * التحقق من إذن الاتصال بالإنترنت العام ولكل فئة (مواقيت، أحاديث، يوتيوب، موقع، أخرى)
 * قبل إرسال أي طلب شبكي.
 */

const CATEGORIES = ['youtube', 'hadith', 'prayer', 'location', 'recitation', 'assistant', 'other'];

function policy(config = {}) {
  const n = config.network || {};
  return {
    enabled: n.enabled !== false,
    showChart: n.showChart !== false,
    categories: Object.fromEntries(
      CATEGORIES.map((k) => [k, n.categories?.[k] !== false])
    ),
  };
}

function allowed(config, category) {
  const p = policy(config);
  const effective = category === 'recitation' ? 'other' : category;
  return p.enabled && p.categories[effective] !== false;
}

function categoryFor(url) {
  try {
    const parsed = new URL(url);
    const h = parsed.hostname.toLowerCase();
    const p = parsed.pathname.toLowerCase();
    if (
      /(^|\.)(youtube\.com|youtu\.be|ytimg\.com|googlevideo\.com|youtube-nocookie\.com|ggpht\.com)$/.test(
        h
      )
    ) {
      return 'youtube';
    }
    if (h === 'hadeethenc.com' || h.endsWith('.hadeethenc.com')) return 'hadith';
    if (h === 'habous.gov.ma' || h.endsWith('.habous.gov.ma') || h === 'api.aladhan.com') {
      return 'prayer';
    }
    if (['ipwho.is', 'ip-api.com', 'freeipapi.com', 'ipapi.co'].includes(h)) return 'location';
    if (
      (h === 'github.com' && p.includes('/mihrab-app/releases/download/') && (p.endsWith('.opus') || p.endsWith('fatiha.json'))) ||
      ((h === 'objects.githubusercontent.com' || h === 'release-assets.githubusercontent.com') && p.endsWith('.opus'))
    ) {
      return 'recitation';
    }
    if (
      ['api.openai.com', 'openrouter.ai', 'generativelanguage.googleapis.com', 'api.groq.com', 'api.deepseek.com', 'api.anthropic.com'].includes(h)
    ) {
      return 'assistant';
    }
    return 'other';
  } catch {
    return 'other';
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CATEGORIES,
    policy,
    allowed,
    categoryFor,
  };
}
if (typeof window !== 'undefined') {
  window.MihrabNetwork = { CATEGORIES, policy, allowed, categoryFor };
}
