# AirBeats — Mobile-First Music Streaming Platform

A secure, Spotify-inspired music streaming platform built with **React Native (Expo)** for continuous background audio & lock-screen controls, **Java 21 + Spring Boot 3 (Spring Security + JWT)**, and **Oracle Database**.

## Architecture Overview

| Layer | Technology | Purpose |
|---|---|---|
| **Mobile App (`mobile/`)** | React Native, Expo, React Native Track Player, Expo Audio, Expo SecureStore | Continuous background playback, lock-screen media controls, push notifications, Encrypted Keychain/SharedPreferences JWT storage, and role-based Listener / Admin views. |
| **Backend API (`backend/`)** | Java 21, Spring Boot 3, Spring Security, JJWT, WebClient, Stripe Java SDK | Stateless HS512 JWT auth, BCrypt(12), refresh token rotation, SHA-256 single-use password reset, Spotify API integration, 128/320 kbps RBAC stream gating, and Stripe webhook verification. |
| **Database (`backend/src/main/resources/db/migration/`)** | Oracle Database (19c/21c/23ai) + Flyway | Normalized tables (`ROLES`, `USERS`, `USER_ROLES`, `SUBSCRIPTION_PLANS`, `USER_SUBSCRIPTIONS`, `TRACKS`, `PLAYLISTS`, `PLAYLIST_TRACKS`, `PAYMENT_TRANSACTIONS`, `REFRESH_TOKENS`, `PASSWORD_RESET_TOKENS`, `SECURITY_AUDIT_LOGS`). |
| **Web Console & Landing (`web/`)** | React 18, Vite, Tailwind CSS, Vercel | Public mobile download landing page with QR codes and `ROLE_ADMIN` Web Admin Console. |
| **Hosting & Delivery** | Expo Application Services (EAS) + Vercel | EAS for iOS/Android native builds & OTA updates; Vercel for web landing page & admin web console. |

## Live Deployments
- **Web Landing Page**: https://airbeats-music-app.vercel.app/
- **Web Admin Console (`ROLE_ADMIN`)**: https://airbeats-music-app.vercel.app/admin
- **GitHub Repository**: https://github.com/ABISHEK007-R/AIRBEATS-MUSIC-SITE

## Security & Authentication Highlights
- **Mobile Token Storage**: Access & refresh tokens stored exclusively in `expo-secure-store` (iOS Keychain / Android EncryptedSharedPreferences).
- **Password & Reset Security**: BCrypt (cost 12), brute-force account lockout (5 attempts / 15 min), and single-use SHA-256 hashed password reset tokens (`PASSWORD_RESET_TOKENS`) with full session revocation on reset.
- **Role-Based Dual Views**:
  - `ROLE_USER` / `ROLE_PREMIUM_USER` → Listener interface (Home, Search, Library, Background Player, Stripe Upgrade).
  - `ROLE_ADMIN` → Dedicated Admin Console (Site metrics, user tier/status management, exclusive track publishing).

## Multi-Device Hotspot Wi-Fi Sync Engine (`mobile/`)

AirBeats includes a Host-Hotspot synchronized playback engine built around decoupled SOLID modules (`mobile/src/sync/`, native Oboe C++, and UDP `CLOCK_MONOTONIC` timestamps) configured in one file ([mobile/src/config/syncConfig.js](mobile/src/config/syncConfig.js)):

- **NativeAudioEngine (`mobile/android/app/src/main/cpp/AirBeatsOboeEngine.cpp`)**: Built inside the existing `mobile/android/` project (no managed Expo plugin needed for Oboe C++). Decodes SHA-256 verified cached audio to PCM ahead of playback, opens a pre-warmed silent Oboe Low-Latency `Shared` stream at device-native sample rate, executes sample-accurate `CLOCK_MONOTONIC` scheduled starts in C++, exposes hardware `getTimestamp()` `(framePosition, monotonicTimeNs)` pairs, and supports +/-0.5% playback-rate resampling (`0.995x–1.005x`). An `expo-av` fallback remains behind `SYNC_CONFIG.fallbackToExpoAv`.
- **ClockSyncService (`UDP Port 47833`)**: Binary NTP-style `(t0, t1, t2, t3)` nanosecond `CLOCK_MONOTONIC` exchanges strictly over UDP (`32` initial burst samples, lowest-25% RTT selection, `rtt > 2x bestRtt` rejection, linear-regression skew tracking in `ppm`, and `1500 ms` refresh cadence). Scheduling gates until confidence unlocks (`std-dev < 2 ms`).
- **DriftController (`250 ms` cadence)**: Evaluates `heardPos - expectedPos` with Median-5 + EMA filtering, `8 ms` / `4 ms` hysteresis deadband, slew-limited PI trim (`0.995x–1.005x`), and `> 40 ms` hard-seek recovery (plus buffering, pause, and app-foreground recovery).
- **Power & Transport**: Acquires `WIFI_MODE_FULL_LOW_LATENCY` / `FULL_HIGH_PERF`, `PARTIAL_WAKE_LOCK`, and `AirBeatsSyncService` foreground service so minimizing preserves sessions while swiping closed (`onTaskRemoved`) tears down cleanly. Enable **5 GHz Hotspot AP** in Android settings when supported to minimize wireless contention.

### Sync Test Mode (Audacity Acoustic Verification)
1. Start a Host session on Phone A, connect Listener phones over the Host's Personal Hotspot Wi-Fi with the 6-digit PIN, and toggle **HUD** ON.
2. Tap **Sync Test Mode** in the telemetry HUD. All phones cache/decode the generated `1 Hz` (`1100 Hz` / `1600 Hz` downbeat) 14 ms sharp click track (`pcm://sync-test-impulse`).
3. Record all speakers side-by-side with a microphone or external phone camera/recorder for 20+ seconds, import the WAV/audio into **Audacity**, measure horizontal delta between impulse peaks in milliseconds, and fine-tune any per-phone hardware/Bluetooth offset using the **Calibration Slider (-300 to +300 ms, 1 ms step)**.

## Repository Hygiene
- All temporary AI experiments, trial code, and scratchpad tasks live strictly inside `experiments/` (ignored by Git).
- Never commit `.env` files, Oracle wallets, `.expo/`, `node_modules/`, or `target/`. Use `.env.example` templates.
