<p align="center"><strong>English</strong> · <a href="README_AR.md">العربية</a></p>

<p align="center"><img src="assets/showcase/banner-en.svg" alt="Mihrab for Phone — A Waqf for the sake of Allah for Muslims worldwide" width="100%"></p>

# Mihrab for Phone

Mihrab is a calm, offline-first Android companion for **prayer times, Qibla compass, Quran reading & memorization (Hafs and Warsh), Adhkar, authentic Hadiths, and distraction-free YouTube lessons**, featuring touch navigation, a home-screen widget, modern and traditional themes, and 7 interface languages.

This project is dedicated as a **Waqf (ongoing charity) for the sake of Allah Almighty for Muslims worldwide** — free, ad-free, subscription-free, and requiring no account.

## Download

- [Download Signed APK (`Mihrab-Phone-1.0.4.apk`)](https://github.com/Mohamed2006-Dev/mihrab-phone/releases/download/v1.0.4/Mihrab-Phone-1.0.4.apk)
- [Release Page & SHA-256 Checksums](https://github.com/Mohamed2006-Dev/mihrab-phone/releases/tag/v1.0.4)
- [All Releases](https://github.com/Mohamed2006-Dev/mihrab-phone/releases)

## What's New in [1.0.4](https://github.com/Mohamed2006-Dev/mihrab-phone/releases/tag/v1.0.4)

### Recitation, Memorization & Repeat Scripting
- **Full Recitation Player within Wird Bounds**: Choose start and end points by surah, page, rubʿ, hizb, juz, or ayah, with ±5s seek, speed control, and persistent playback controls.
- **Flexible & Automatic Repetition**: Repeat passages or individual ayahs with configurable pauses, plus automatic ayah-length repetition with an explicit cap.
- **Repeat Command Language & Editor**: Dedicated syntax-highlighted script editor with autocomplete suggestions, saved presets («My Presets»), and a mobile-friendly interactive guide.
- **Upgraded Download Manager & Smaller App Size (~36 MB)**: Displays all 114 surahs individually for Hafs and Warsh with instant search by name or number, filter tabs (`All` / `On this device` / `To download`), and on-demand audio downloads.

### Nabra Assistant
- Interactive assistant for building customizable memorization & revision plans and converting them directly into repeat scripts, with voice dictation support.
- Local prayer-time queries and Tajweed rule lookups (Hafs) powered directly by Mihrab's built-in engines.
- Supports local or OpenAI-compatible external providers with encrypted key storage.

### Prayer Engine, Qibla, Mushaf, Local Sync & Settings
- **Local Prayer-Time Engine & Qibla Compass**: Local solar calculation and regional calibration for accurate prayer times and alerts, plus a smoother sensor-aware Qibla compass.
- **Mushaf & Reading Experience**: Compact mobile toolbars, searchable surah list, improved bookmarking, and refined Hafs & Warsh page layouts.
- **Local Sync & Settings**: Organized pairing UI with optional precise location sharing, section-based mobile settings hub, updated brand icons, lesson channel manager, and 7-language localization (`ar`, `en`, `fr`, `tr`, `id`, `ur`, `bn`).

## Project Structure

```text
mihrab-phone/
├── capacitor.config.json            # Capacitor config and Android package ID (com.mihrab.mobile)
├── package.json                     # Project scripts (prepare:web, cap:sync, locales:check)
├── data/                            # Local reference data (cities, Quran metadata, Hadiths, channels)
├── themes/                          # Modern and traditional visual themes
├── scripts/                         # Web asset preparation (prepare-web-assets.mjs) & locale checks
├── docs/privacy/                    # Multilingual Privacy Policy (GitHub Pages)
├── assets/showcase/                 # Repository banners (Arabic & English)
├── android/                         # Native Android project (Gradle, Capacitor plugins, widget, resources)
│   └── app/src/main/
│       ├── java/com/mihrab/mobile/  # Native plugins (Sync, Compass, Widget, Vault, Speech, LLM)
│       ├── cpp/                     # Native C++ layer for local LLM support
│       └── res/                     # Launcher icons, splash screens, widget layouts, 7-language strings
└── src/
    ├── engines/                     # Core engines (local solar prayer times, Quran, Hadith, sync, performance)
    ├── platform/                    # Mobile platform layer (API bridge, location, network, phone sync)
    └── ui/
        ├── index.html               # Main UI layout and dialogs
        ├── renderer.js              # UI controller and navigation
        ├── quran-reader.js          # Offline Mushaf reader (Hafs & Warsh), bookmarks, and Tajweed
        ├── recitation.js            # Recitation player, repeat DSL editor, and download manager
        ├── recitation-catalog.js    # 114-surah catalog, ayah timings, and release audio URLs
        ├── qibla.js / qibla.css     # Qibla compass dialog and sensor calibration
        ├── nabra-*.js               # Nabra assistant, Wird context, interactive guide, and guardrails
        ├── locales/                 # 7-language translation files (ar, en, fr, tr, id, ur, bn)
        └── assets/                  # App icons, fonts, Mushaf page layouts, and alert audio
```

## Build from Source

Requires Node.js, npm, Android Studio (Android SDK), and JDK 21:

```sh
npm ci
npm run cap:sync
cd android
./gradlew assembleRelease
```

## License & Rights

This project is released under the **[Mihrab Non-Commercial Islamic Waqf License](LICENSE)**:

- **Permitted (Strictly Non-Commercial)**: You may use, study, modify, and redistribute this project **only** for purposes that please Allah Almighty and **strictly non-commercial** purposes, **provided that you include a copy of the official `LICENSE` file from this repository and give clear attribution to the Mihrab project**.
- **Strictly Prohibited**: **Any commercial use is strictly forbidden.** You may not use, bundle, or consume any of its code, assets, data, or files in any commercial or monetized project.
- Third-party libraries, fonts, and external content remain subject to their own respective licenses.
