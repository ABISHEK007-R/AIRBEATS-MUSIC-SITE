# AirBeats Mobile & Cloud Architecture Guide

## 1. System Topology
- **Mobile Client (`mobile/`)**: React Native + Expo SDK 52, built and distributed via **Expo Application Services (EAS)**.
- **Backend API (`backend/`)**: Java 21 + Spring Boot 3.4.2 REST API deployed via Docker (`backend/Dockerfile`) behind HTTPS.
- **Database**: Oracle Database (19c / 21c / 23ai or OCI Autonomous DB) managed with Flyway (`V1`–`V4`).
- **Web Landing & Admin Console**: Hosted on **Vercel** at [https://airbeats-music-app.vercel.app/](https://airbeats-music-app.vercel.app/) (`/admin` for Web Admin Console), connecting securely to the Spring Boot backend over HTTPS with strict CORS allowlists.

## 2. Background Audio & Lock-Screen Media Controls
- `mobile/app.json` configures:
  - iOS `UIBackgroundModes`: `["audio", "remote-notification"]`
  - Android permissions: `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `WAKE_LOCK`, `POST_NOTIFICATIONS`
- `mobile/index.js` registers `src/services/playbackService.js` with `react-native-track-player` for OS lock-screen controls (`RemotePlay`, `RemotePause`, `RemoteNext`, `RemotePrevious`, `RemoteSeek`, `RemoteDuck`).
- `mobile/src/services/audioManager.js` automatically uses `react-native-track-player` in EAS Development/Production builds and falls back to `expo-av` background audio (`staysActiveInBackground: true`) if opened in Expo Go.

## 3. Bank-Grade Mobile Security
- **Encrypted Token Storage**: `mobile/src/services/secureTokenStorage.js` stores JWT access and refresh tokens exclusively in `expo-secure-store` (iOS Keychain / Android EncryptedSharedPreferences).
- **Single-Flight Token Rotation**: `mobile/src/api/apiClient.js` serializes concurrent `401` refreshes through one `refreshPromise` so Spring Boot's refresh-token reuse detector is never tripped by parallel API calls.
- **Role-Based Dual Views**: `mobile/src/navigation/RootNavigator.jsx` inspects `isAdmin` (`ROLE_ADMIN`) vs standard/premium listener roles (`ROLE_USER`, `ROLE_PREMIUM_USER`) and mounts either `AdminTabs` or `ListenerTabs`.
- **Deep-Linked Password Reset**: `airbeats://reset-password?token=...` routes directly to `ResetPasswordScreen`.

## 4. EAS Build & Deployment Steps
1. Configure `mobile/eas.json` with your production HTTPS backend URL (`EXPO_PUBLIC_API_BASE_URL`).
2. Install dependencies inside `mobile/`:
   ```bash
   npm install
   ```
3. Build a Development Client (required for native `react-native-track-player` lock-screen controls):
   ```bash
   npx eas build --profile development --platform android
   ```
4. Build Production Store Binaries:
   ```bash
   npx eas build --profile production --platform all
   ```

## 5. Vercel Deployment (`web/`)
1. Connect `ABISHEK007-R/AIRBEATS-MUSIC-SITE` in Vercel and set **Root Directory** to `web`.
2. Vercel reads `web/vercel.json` automatically (`vite build`, `dist` output, SPA fallback rewrite, and strict CSP/HSTS/X-Frame-Options security headers).
3. Configure Environment Variables in Vercel Project Settings:
   - `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1`
   - `VITE_ANDROID_DOWNLOAD_URL=<EAS APK / Play Store URL>`
   - `VITE_IOS_DOWNLOAD_URL=<TestFlight / App Store URL>`
4. Ensure your live Vercel deployment URL (`https://airbeats-music-app.vercel.app`) is included in the Spring Boot backend's `CORS_ALLOWED_ORIGINS`.

## 6. Backend Container Deployment (`backend/`) & Vercel Connection
1. **Oracle Database Prerequisite**: Provision an Oracle Database instance (e.g., Oracle Cloud Always Free Autonomous DB or Oracle XE/Free VM). Flyway runs `V1`–`V4` automatically on startup (`oraclepki` is bundled in `backend/pom.xml` for OCI mTLS wallets).
2. **Deploy `backend/Dockerfile` (`SPRING_PROFILES_ACTIVE=prod`)**:
   - **Render (Blueprint)**: Connect this GitHub repo as a Blueprint using `render.yaml` (`rootDir: backend`, `runtime: docker`, `healthCheckPath: /actuator/health`), then supply the secret env vars (`ORACLE_DB_URL`, `ORACLE_DB_USERNAME`, `ORACLE_DB_PASSWORD`, `JWT_SECRET`, `SPOTIFY_*`, `STRIPE_*`).
   - **Railway / Fly.io / Google Cloud Run**: Point the service root to `backend/`, build `backend/Dockerfile` (exposes `8080`, honors `$PORT`), and configure `/actuator/health` as the health check.
3. **Production CORS & Secrets**:
   - Set `CORS_ALLOWED_ORIGINS=https://airbeats-music-app.vercel.app` (or comma-separated with `http://localhost:5173` if needed).
   - Generate a 64+ byte `JWT_SECRET` (`openssl rand -base64 64`).
   - Set `SEED_DEMO_USERS=false` in production (`true` only for staging tests).
4. **Connect Vercel (`web/`)**:
   - In **Vercel Dashboard → Settings → Environment Variables**, set `VITE_API_BASE_URL=https://<your-backend-host>/api/v1` and trigger **Redeploy**.


