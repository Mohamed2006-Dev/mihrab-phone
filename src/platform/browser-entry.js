import {registerPlugin} from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';
import { App } from '@capacitor/app';
import { StatusBar } from '@capacitor/status-bar';
/**
 * نقطة انطلاق المتصفح والهاتف الموحدة (Browser & Mobile Bundle Entry Point).
 *
 * يدمج جميع الموارد المرجعية والمحركات في حزمة JavaScript موحدة تعمل في:
 * 1. بيئة متصفح الويب (Chrome / Edge / Firefox / Safari).
 * 2. تطبيق الهاتف عبر Capacitor WebView على Android و iOS.
 */

import countriesData from '../../data/geography/countries.json';
import saCitiesData from '../../data/geography/SA.json';
import maCitiesData from '../../data/geography/MA.json';
import egCitiesData from '../../data/geography/EG.json';
import aeCitiesData from '../../data/geography/AE.json';
import citiesData from '../../data/cities.json';
import quranMetaHafs from '../../data/quran-meta-hafs.json';
import quranMetaWarsh from '../../data/quran-meta-warsh.json';
import quranMetadata from '../../data/quran-metadata.json';
import seedHadithsData from '../../data/seed-hadiths.json';
import hadithSharhData from '../../data/local-hadith-sharh.json';
import youtubeContextsData from '../../data/youtube-contexts.json';
import projectPublicInfoData from '../../data/personal-data.json';

import themeEmerald from '../../themes/emerald-sanctuary.json';
import themeSapphire from '../../themes/royal-sapphire.json';
import themeSand from '../../themes/andalusian-sand.json';
import themeCopper from '../../themes/copper-courtyard.json';
import themeDusk from '../../themes/dusk-atelier.json';
import themeClassic from '../../themes/classic-monochrome.json';
import themeAmber from '../../themes/amber-gold.json';

import { registerMemoryFile } from './browser-shims.js';
import { CAPABILITIES } from './capabilities.js';
import { policy, allowed, categoryFor, CATEGORIES } from './mobile-network.js';
import MobileStorage from './mobile-storage.js';
import MobileAudio from './mobile-audio.js';
import MobileNotifications from './mobile-notifications.js';
import MobileEvents from './mobile-events.js';
import MobileLocalSync from './local-sync-phone.js';
import { MihrabMobileApi, setupMihrabMobileApi } from './mobile-api.js';

// تسجيل الملفات المرجعية في نظام الملفات الافتراضي بالذاكرة
registerMemoryFile('data/geography/countries.json', countriesData);
registerMemoryFile('data/geography/SA.json', saCitiesData);
registerMemoryFile('data/geography/MA.json', maCitiesData);
registerMemoryFile('data/geography/EG.json', egCitiesData);
registerMemoryFile('data/geography/AE.json', aeCitiesData);
registerMemoryFile('data/cities.json', citiesData);
registerMemoryFile('data/quran-meta-hafs.json', quranMetaHafs);
registerMemoryFile('data/quran-meta-warsh.json', quranMetaWarsh);
registerMemoryFile('data/quran-metadata.json', quranMetadata);
registerMemoryFile('data/seed-hadiths.json', seedHadithsData);
registerMemoryFile('data/local-hadith-sharh.json', hadithSharhData);
registerMemoryFile('data/youtube-contexts.json', youtubeContextsData);
registerMemoryFile('data/personal-data.json', projectPublicInfoData);

registerMemoryFile('themes/emerald-sanctuary.json', themeEmerald);
registerMemoryFile('themes/royal-sapphire.json', themeSapphire);
registerMemoryFile('themes/andalusian-sand.json', themeSand);

// تثبيت البيانات المرجعية في النطاق العالمي
if (typeof window !== 'undefined') {
  window.__MIHRAB_GEOGRAPHY_COUNTRIES__ = countriesData;
  window.__MIHRAB_GEOGRAPHY_CITIES__ = {
    SA: saCitiesData,
    MA: maCitiesData,
    EG: egCitiesData,
    AE: aeCitiesData,
  };
  window.__MIHRAB_CITIES__ = citiesData;
  window.__MIHRAB_QURAN_META__ = {
    hafs: quranMetaHafs,
    warsh: quranMetaWarsh,
  };
  window.__MIHRAB_QURAN_METADATA__ = quranMetadata;
  window.__MIHRAB_SEED_HADITHS__ = seedHadithsData;
  window.__MIHRAB_HADITH_SHARH__ = hadithSharhData;
  window.__MIHRAB_YOUTUBE_CONTEXTS__ = youtubeContextsData;
  window.__MIHRAB_PROJECT_INFO__ = projectPublicInfoData;
  window.__MIHRAB_THEMES__ = {
    'emerald-sanctuary': themeEmerald,
    'royal-sapphire': themeSapphire,
    'andalusian-sand': themeSand,
    'copper-courtyard': themeCopper,
    'dusk-atelier': themeDusk,
    'classic-monochrome': themeClassic,
    'amber-gold': themeAmber,
  };

  window.MihrabNative={Geolocation,Preferences,LocalNotifications,App,DeviceInfo:registerPlugin('MihrabDevice'),Speech:registerPlugin('MihrabSpeech')};
  window.MihrabCapabilities = CAPABILITIES;
  window.MihrabNetwork = { policy, allowed, categoryFor, CATEGORIES };
  window.MobileStorage = MobileStorage;
  window.MobileAudio = MobileAudio;
  window.MobileNotifications = MobileNotifications;
  window.MobileEvents = MobileEvents;

  // تهيئة وتثبيت واجهة mihrabApi فوراً
  const api = setupMihrabMobileApi();
  window.mihrabApi = api;

  if(window.Capacitor?.isNativePlatform()){
    const syncNative=registerPlugin('MihrabLocalSync');
    const sync=new MobileLocalSync(api,syncNative);
    const tick=()=>sync.tick({automatic:true}).catch(error=>console.warn('[Mihrab local sync]',error.name));
    window.MihrabLocalSync={
      syncStatus:()=>sync.status(),syncPair:(raw,direction,groups)=>sync.pair(raw,direction,groups),
      syncFinish:()=>sync.finish(),syncCancel:()=>sync.cancel(),syncUnlink:id=>sync.unlink(id),syncDropLocation:id=>sync.dropLocation(id),
      onSyncConflicts:callback=>api.events.on("app:sync-conflicts",callback),
      onSyncCompatibilityChanged:callback=>api.events.on("app:sync-compatibility-changed",callback),
      onSyncLinkRevoked:callback=>api.events.on("app:sync-link-revoked",callback),
      syncNow:(options)=>sync.tick(options),syncConfigure:(id,direction,groups)=>sync.configure(id,direction,groups),syncSetAutomatic:enabled=>sync.setAutoSync(enabled),syncCameraPermission:()=>syncNative.cameraPermission(),
    };
    window.MihrabBoot?.whenReady.then(tick);
    App.addListener('resume',tick);
    window.addEventListener('online',tick);
    api.events.on('app:region-updated',tick);
    setInterval(()=>{if(!document.hidden)tick();},30000);
    setInterval(()=>{
      const panel=document.getElementById('data-settings-section-panel-sync');
      if(!document.hidden && panel && !panel.hidden && document.getElementById('tab-settings')?.classList.contains('active'))
        sync.tick({statusOnly:true}).catch(error=>console.warn('[Mihrab local sync]',error.name));
    },6000);
    window.MihrabNative.DeviceInfo.addListener('networkStatus',value=>window.dispatchEvent(new Event(value.connected?'online':'offline')));
    App.addListener('resume',()=>api.syncSystemPermissions().then(()=>api.refreshDeviceLocation()).then(()=>api.prayerAutomation.tick(api.getAppNow(),{retry:true})).then(()=>api.rescheduleNotifications()).catch(error=>api.events.emit('app:notification-error',{message:error.message})));
    App.addListener('appUrlOpen',({url})=>{if(url==='mihrab://prayers')document.querySelector('.mobile-bottom-nav [data-tab="tab-prayers"]')?.click();});
    App.addListener('backButton',()=>{
      const trSheet = document.getElementById('quran-reader-translation-sheet');
      if (trSheet?.open) { trSheet.close(); return; }
      const idxSheet = document.getElementById('quran-reader-index-sheet');
      if (idxSheet?.open) { idxSheet.close(); return; }
      const readerConfirmation = document.getElementById('quran-reader-exit-confirmation');
      if (readerConfirmation?.open) { readerConfirmation.close(); return; }
      const quranReader = document.getElementById('quran-reader-dialog');
      if (quranReader?.open) {
        document.getElementById('quran-reader-exit').click();
        return;
      }
      const overlay=document.querySelector('dialog[open],:popover-open');
      if(overlay){if(overlay.matches('dialog'))overlay.close();else overlay.hidePopover();return;}
      const adhkarBack = document.getElementById('adhkar-back');
      if (document.getElementById('tab-adhkar')?.classList.contains('active') && adhkarBack && !adhkarBack.hidden) {
        adhkarBack.click();
        return;
      }
      const settingsTab = document.getElementById('tab-settings');
      if (settingsTab?.classList.contains('active') && settingsTab.dataset.view === 'section') {
        settingsTab.querySelector('.phone-settings-back')?.click();
        return;
      }
      if(!document.getElementById('tab-prayers')?.classList.contains('active'))document.querySelector('.mobile-bottom-nav [data-tab="tab-prayers"]')?.click();
      else App.minimizeApp();
    });

    // Native Google Play In-App Update floating pill (no extra Settings tab needed).
    const initMobilePlayUpdate = () => {
      const device = window.MihrabNative?.DeviceInfo;
      if (!device?.checkPlayUpdate) return;
      let pill = null;
      let actionBtn = null;
      let labelSpan = null;
      let currentPhase = 'idle';
      let dismissedPhase = null;

      const ensurePill = () => {
        if (pill) return;
        pill = document.createElement('div');
        pill.id = 'mobile-update-pill';
        pill.className = 'mobile-update-pill';
        pill.hidden = true;
        pill.setAttribute('role', 'status');

        actionBtn = document.createElement('button');
        actionBtn.type = 'button';
        actionBtn.className = 'mobile-update-pill-action';
        actionBtn.innerHTML =
          '<svg class="mobile-update-pill-icon" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';
        labelSpan = document.createElement('span');
        actionBtn.append(labelSpan);
        actionBtn.addEventListener('click', () => {
          if (currentPhase === 'downloaded') {
            device.completePlayUpdate?.().catch(() => {});
          } else if (currentPhase === 'available') {
            device.startPlayUpdate?.().catch(() => {});
          }
        });

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'mobile-update-pill-close';
        closeBtn.setAttribute('aria-label', 'إخفاء إشعار التحديث');
        closeBtn.innerHTML =
          '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
        closeBtn.addEventListener('click', () => {
          dismissedPhase = currentPhase;
          pill.hidden = true;
        });

        pill.append(actionBtn, closeBtn);
        document.body.append(pill);
      };

      const renderPhase = (status) => {
        const phase = status?.phase || 'idle';
        currentPhase = phase;
        if (phase === 'idle') {
          if (pill) pill.hidden = true;
          return;
        }
        if (dismissedPhase && dismissedPhase === phase) return;
        ensurePill();
        pill.dataset.phase = phase;
        if (phase === 'downloaded') {
          labelSpan.textContent = 'تحديث وإعادة التشغيل';
          pill.hidden = false;
        } else if (phase === 'downloading') {
          labelSpan.textContent = 'جارٍ تنزيل التحديث ' + Math.round(status.percent || 0) + '%';
          pill.hidden = false;
        } else if (phase === 'available') {
          labelSpan.textContent = 'تحديث جديد متاح';
          pill.hidden = false;
        }
      };

      device.addListener?.('playUpdateStatus', renderPhase);
      const check = () => device.checkPlayUpdate().then(renderPhase).catch(() => {});
      window.MihrabBoot?.whenReady.then(() => setTimeout(check, 2500));
      App.addListener('resume', check);
    };

    // Native Google Play In-App Review for frequent users (calm timing, 90-day cooldown).
    const initMobileInAppReview = () => {
      const device = window.MihrabNative?.DeviceInfo;
      if (!device?.requestInAppReview) return;
      const STORAGE_KEY = 'mihrab.reviewTracker.v1';
      const COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;
      let tracker = { opens: 0, days: [], lastPromptAt: 0 };
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (saved && typeof saved === 'object') {
          tracker = {
            opens: Number(saved.opens) || 0,
            days: Array.isArray(saved.days) ? saved.days.filter(Boolean).slice(-30) : [],
            lastPromptAt: Number(saved.lastPromptAt) || 0,
          };
        }
      } catch (_) {}

      const today = new Date().toISOString().slice(0, 10);
      tracker.opens += 1;
      if (!tracker.days.includes(today)) {
        tracker.days.push(today);
        if (tracker.days.length > 30) tracker.days = tracker.days.slice(-30);
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(tracker));
      } catch (_) {}

      const eligible =
        tracker.opens >= 5 &&
        tracker.days.length >= 3 &&
        (!tracker.lastPromptAt || Date.now() - tracker.lastPromptAt >= COOLDOWN_MS);
      if (!eligible) return;

      window.MihrabBoot?.whenReady.then(() => {
        setTimeout(() => {
          if (document.hidden) return;
          if (!document.getElementById('tab-prayers')?.classList.contains('active')) return;
          if (document.querySelector('dialog[open]')) return;
          tracker.lastPromptAt = Date.now();
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(tracker));
          } catch (_) {}
          device.requestInAppReview().catch(() => {});
        }, 5000);
      });
    };

    initMobilePlayUpdate();
    initMobileInAppReview();
  }
  console.log('✅ [MihrabMobile] Platform bridge window.mihrabApi initialized successfully.');
}

export { MihrabMobileApi, setupMihrabMobileApi };

// Full-screen app: the Android status bar stays hidden everywhere (it covered dialogs and headers).
// Android can bring it back after resume or a system dialog, so hide it again then and refresh the safe areas.
function bindReadingStatusBar() {
  if (window.Capacitor?.getPlatform() !== 'android') return;
  let update = Promise.resolve();
  const refreshInsets = async () => {
    try {
      const info = await window.MihrabNative?.DeviceInfo?.getInfo?.();
      if (!info) return;
      document.documentElement.style.setProperty('--safe-top', (info.safeTop || 0) + 'px');
      document.documentElement.style.setProperty('--safe-bottom', (info.safeBottom || 0) + 'px');
    } catch (error) { console.warn(error); }
  };
  const hide = () => {
    update = update.then(() => StatusBar.hide()).then(() => new Promise(r => setTimeout(r, 250))).then(refreshInsets).catch(console.warn);
  };
  hide();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') hide(); });
  window.addEventListener('focus', hide);
}
if (document.readyState === 'loading')
  document.addEventListener('DOMContentLoaded', bindReadingStatusBar, { once: true });
else bindReadingStatusBar();
