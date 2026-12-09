# AirBeats — Music Streaming Platform

A full-stack, Spotify-inspired music streaming application built with **React + Tailwind CSS**, **Java 21 + Spring Boot 3 (Spring Security + JWT)**, and **Oracle Database**.

## Architecture Overview
- `backend/` — Spring Boot REST API, JWT stateless security, RBAC (`USER`, `PREMIUM_USER`, `ADMIN`), Spotify catalog integration, Stripe sandbox billing, and Flyway Oracle DB migrations.
- `frontend/` — React.js + Vite + Tailwind CSS SPA with sidebar navigation, track search, playlist management, persistent bottom audio player, and Vercel deployment config.
- `backend/src/main/resources/db/migration/` — Oracle Database DDL and seed scripts.

## Repository Hygiene
- Temporary AI experiments and scratchpad files belong in `experiments/` (ignored by Git).
- Never commit `.env` files, Oracle wallets, or API secrets. Use `.env.example` templates.
