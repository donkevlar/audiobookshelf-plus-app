<div align="center">
  <img alt="Audiobookshelf Plus Logo" src="./static/Logo.png" width="128" />
  <h1>Audiobookshelf Plus Android App</h1>
  <p>
    <a href="https://github.com/donkevlar/audiobookshelf-plus-app/releases/latest">Download Latest APK</a>
    ·
    <a href="https://github.com/donkevlar/audiobookshelf-plus">Audiobookshelf Plus Server</a>
    ·
    <a href="https://github.com/donkevlar/Unraid-Docker-Templates/blob/master/audiobookshelf-plus.xml">Unraid Template</a>
  </p>
</div>

**Audiobookshelf Plus Android** is an enhanced fork of the [Audiobookshelf Mobile App](https://github.com/advplyr/audiobookshelf-app), built specifically as the companion Android & Android Auto app for **[Audiobookshelf Plus Server](https://github.com/donkevlar/audiobookshelf-plus)** while remaining 100% compatible with upstream Audiobookshelf servers.

> [!NOTE]
> **AI-Assisted Development Notice:** The additional features, UI enhancements, Android Auto customizations, and streaming optimizations introduced in this **Audiobookshelf Plus** fork were developed with the assistance of AI coding tools and reviewed/tested by the maintainer. Core app architecture remains based on upstream [Audiobookshelf App](https://github.com/advplyr/audiobookshelf-app).

---

## ✨ What's New in Audiobookshelf Plus Android

- **EPUB3 Read-Along (Streaming & Offline)**
  - Synchronized spoken-text highlighting, embedded & audiobook audio source switching, click-to-seek vs. drag-to-highlight detection with **Play from here**, mobile-optimized bottom player bar, and quick close for the audiobook mini-player
  - Fast `?lite=1` EPUB loading with download progress overlay, resilient manifest loading with retries, always-keep-screen-awake while reading, **Read-Along** library filter, **Read-Along** playback session & **Minutes Read-Along** stats sync, and full offline SMIL/archive audio playback
- **Multi-Profile Switching & Parental PIN**
  - Netflix-style **"Who's listening?"** profile switcher in the side drawer with numeric PIN keypad and Kid Profile lock support
  - Android Auto profile switching while preserving the active user profile across cold launches and network transitions
- **Audible, Personal 5-Star & Server Ratings**
  - Audible star badges & full customer reviews modal (with per-device hide toggle), personal 1–5 star ratings, and server-wide average ratings
  - Filter libraries by **My Rating**, **Server Rating**, or **Audible Rating**, and sort by **Audible Rating** or **Server Rating**
- **Server Branding & Per-User Color Themes**
  - Automatically syncs server title, logo, and 12 built-in color themes (plus custom hex palette), cached locally to prevent startup flash
  - Per-user and admin-global Color Theme picker directly in Settings
- **Customizable Android Auto**
  - Customizable and reorderable Android Auto navigation tabs (`Continue`, `Recent`, `Libraries`, `Downloads`, `Profiles`, `Series`, `Authors`, `Collections`, `Discover`) configurable in Settings
  - Supports custom Home shelves in Android Auto and ensures EPUB3-only downloads do not appear as playable audio downloads
- **Optimized Audiobook Streaming (ExoPlayer)**
  - Audiobook-tuned buffering (`60s` min, `5 min` max, `1.5s` start, `3s` rebuffer, and `60s` RAM back-buffer for instant zero-network rewinds and auto-rewind)
  - Persistent 150 MB cross-session LRU stream cache (reuses M4B `moov` atoms and streamed byte ranges across sessions/restarts), multi-track Direct Play fix, and smart Direct Play recovery on transient cellular drops
- **Smart Download Options & Permissions**
  - Dedicated Download Options modal for selecting Audiobook and/or linked EPUB3 downloads
  - Respects per-user `epub3ReadAlong` server permissions (backward-compatible with upstream servers and offline mode)

---

## 📥 Download & Install (Android)

Pre-built APKs are automatically published on every update via GitHub Actions:

1. Open **[Releases → Latest](https://github.com/donkevlar/audiobookshelf-plus-app/releases/latest)**
2. Download **`audiobookshelf-plus-latest.apk`**
3. Install on your Android device (allow installing unknown apps if prompted)
4. Connect to your **[Audiobookshelf Plus Server](https://github.com/donkevlar/audiobookshelf-plus)** (or any standard Audiobookshelf server)

---

## 🛠️ Building from Source (Android)

Built with **Nuxt 2**, **Capacitor**, and **Kotlin / ExoPlayer**. Requires **Node.js 20**, **Java 21**, and the **Android SDK**.

```sh
npm ci
npm run generate
npx cap sync android
./android/gradlew assembleDebug -p android
```

The built APK will be output to `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Attribution

Audiobookshelf Plus Android is based on [advplyr/audiobookshelf-app](https://github.com/advplyr/audiobookshelf-app) and licensed under GPL-3.0.
