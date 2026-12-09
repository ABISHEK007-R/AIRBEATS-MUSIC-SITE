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

## Repository Hygiene
- All temporary AI experiments, trial code, and scratchpad tasks live strictly inside `experiments/` (ignored by Git).
- Never commit `.env` files, Oracle wallets, `.expo/`, `node_modules/`, or `target/`. Use `.env.example` templates.
