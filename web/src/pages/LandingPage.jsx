import React from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Disc3,
  Download,
  Lock,
  Radio,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';

const ANDROID_URL =
  import.meta.env.VITE_ANDROID_DOWNLOAD_URL ||
  'https://expo.dev/artifacts/eas/airbeats-android-preview.apk';
const IOS_URL =
  import.meta.env.VITE_IOS_DOWNLOAD_URL ||
  'https://testflight.apple.com/join/airbeats-ios';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-obsidian text-slate-100">
      <header className="border-b border-slate-800/80 bg-obsidian/90 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Disc3 className="h-7 w-7 text-emeraldBeat" />
            <span className="text-xl font-extrabold tracking-tight">AirBeats</span>
          </div>
          <nav className="flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#features" className="hover:text-white transition">
              Features
            </a>
            <a href="#download" className="hover:text-white transition">
              Download App
            </a>
            <Link
              to="/admin"
              className="rounded-full border border-sky-400/40 bg-sky-400/10 px-4 py-1.5 text-sky-300 hover:bg-sky-400/20 transition font-semibold"
            >
              Admin Console
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-6 py-20 text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-emeraldBeat/30 bg-emeraldBeat/10 px-4 py-1 text-xs font-bold uppercase tracking-wider text-emeraldBeat">
            <Sparkles className="h-3.5 w-3.5" />
            Built for Continuous Mobile Playback
          </div>
          <h1 className="mt-6 text-4xl font-black tracking-tight sm:text-6xl">
            Studio-Grade Music.
            <span className="block text-emeraldBeat">Never Pauses on Lock.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-slate-400 sm:text-lg">
            Powered by React Native, Expo, and native background audio services with
            lock-screen controls—backed by Spring Boot, HS512 JWT security, and Oracle Database.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <a
              href="#download"
              className="inline-flex items-center gap-2 rounded-full bg-emeraldBeat px-7 py-3.5 text-sm font-extrabold text-obsidian hover:brightness-110 transition"
            >
              <Download className="h-4 w-4" />
              Get the Mobile App
            </a>
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-surface px-7 py-3.5 text-sm font-bold text-slate-200 hover:border-slate-500 transition"
            >
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              Open Web Admin Console
            </Link>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-6 py-12">
          <div className="grid gap-6 md:grid-cols-3">
            <FeatureCard
              icon={<Radio className="h-6 w-6 text-emeraldBeat" />}
              title="Background Audio & Lock Screen"
              description="Native foreground media service and OS lock-screen controls keep 320 kbps audio streaming seamlessly when your screen locks."
            />
            <FeatureCard
              icon={<Lock className="h-6 w-6 text-amber-400" />}
              title="Bank-Grade Security"
              description="Hardware-backed Expo SecureStore JWT persistence, BCrypt(12), refresh token rotation, and single-use SHA-256 password resets."
            />
            <FeatureCard
              icon={<Smartphone className="h-6 w-6 text-sky-400" />}
              title="Oracle DB + Stripe Billing"
              description="Normalized Oracle schema, RBAC audio bitrate gating (128 vs 320 kbps), and signed Stripe webhook subscription provisioning."
            />
          </div>
        </section>

        <section id="download" className="mx-auto max-w-6xl px-6 py-16">
          <div className="rounded-3xl border border-slate-800 bg-surface p-8 sm:p-12">
            <div className="text-center">
              <h2 className="text-3xl font-extrabold">Download AirBeats Mobile</h2>
              <p className="mt-2 text-sm text-slate-400">
                Scan a QR code with your phone camera or tap directly to install the latest EAS build.
              </p>
            </div>

            <div className="mt-10 grid gap-8 md:grid-cols-2">
              <DownloadCard
                platform="Android (EAS APK)"
                subtitle="Includes native Foreground Media Service & lock-screen controls"
                url={ANDROID_URL}
                cta="Download Android APK"
              />
              <DownloadCard
                platform="iOS (TestFlight / EAS)"
                subtitle="Includes Background Audio Mode & Apple Control Center sync"
                url={IOS_URL}
                cta="Install on iOS"
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-8 text-center text-xs text-slate-500">
        AirBeats Platform • Spring Boot + Oracle Database + Expo EAS + Vercel
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, description }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-surface p-6">
      <div className="mb-4 inline-flex rounded-xl bg-elevated p-3">{icon}</div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">{description}</p>
    </div>
  );
}

function DownloadCard({ platform, subtitle, url, cta }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-slate-800 bg-elevated p-6 text-center">
      <h3 className="text-lg font-bold">{platform}</h3>
      <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
      <div className="my-6 rounded-2xl bg-white p-4">
        <QRCodeSVG value={url} size={156} />
      </div>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-full bg-emeraldBeat px-6 py-2.5 text-sm font-extrabold text-obsidian hover:brightness-110 transition"
      >
        <Download className="h-4 w-4" />
        {cta}
      </a>
    </div>
  );
}
