import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";

import androidIcon from "@/assets/platforms/android.svg";
import appleIcon from "@/assets/platforms/apple.svg";
import macosIcon from "@/assets/platforms/macos.svg";
import windowsIcon from "@/assets/platforms/windows.svg";
import linuxIcon from "@/assets/platforms/ubuntu.svg";
import webIcon from "@/assets/platforms/web.svg";
import capacitorIcon from "@/assets/icons/capacitor.svg";
import chromeIcon from "@/assets/icons/chrome.svg";
import electronIcon from "@/assets/icons/electron.svg";
import pwaIcon from "@/assets/icons/pwa.svg";

/* ------------------------------------------------------------------ */
/*  NativeForge — Pricing (Google Workspace style)                    */
/* ------------------------------------------------------------------ */

const SUPPORTED = [
  { icon: androidIcon,  label: "Android" },
  { icon: appleIcon,    label: "iOS" },
  { icon: macosIcon,    label: "macOS" },
  { icon: windowsIcon,  label: "Windows" },
  { icon: linuxIcon,    label: "Linux" },
  { icon: chromeIcon,   label: "TWA" },
  { icon: capacitorIcon,label: "Capacitor" },
  { icon: electronIcon, label: "Electron" },
  { icon: pwaIcon,      label: "PWA" },
];

interface Feature {
  icon: string;
  title: string;
  desc: string;
}

interface Tier {
  name: string;
  price: string;
  strike?: string;
  suffix: string;
  credits: string;
  cta: string;
  ctaHref: string;
  highlight?: boolean;
  intro: string;
  features: Feature[];
}

const TIERS: Tier[] = [
  {
    name: "Free",
    price: "$0",
    suffix: "/mo forever",
    credits: "50 credits / month",
    cta: "Start building free",
    ctaHref: "/auth",
    intro: "Free includes:",
    features: [
      { icon: androidIcon,   title: "Android APK builds",     desc: "Signed Capacitor APKs on shared Linux runners" },
      { icon: chromeIcon,    title: "Trusted Web Activity",    desc: "Wrap your live URL into an Android app" },
      { icon: pwaIcon,       title: "Browser + PWA preview",   desc: "Instant preview before every build" },
      { icon: capacitorIcon, title: "AI plugin wiring",        desc: "1 credit per plugin auto-configured" },
      { icon: webIcon,       title: "Build verification",      desc: "Headless Chromium check prevents blank screens" },
    ],
  },
  {
    name: "Starter",
    price: "$15",
    strike: "$19",
    suffix: "/user/month",
    credits: "500 credits / month · rollover up to 1,000",
    cta: "Start a trial",
    ctaHref: "/auth",
    intro: "All of Free and:",
    features: [
      { icon: appleIcon,   title: "iOS IPA builds",           desc: "Signed IPAs on shared macOS runners" },
      { icon: macosIcon,   title: "macOS shared runners",     desc: "Apple silicon build pool included" },
      { icon: capacitorIcon,title:"Full signing vault",       desc: "Android + iOS keystores & certificates" },
      { icon: webIcon,     title: "Appetize streaming",       desc: "20 min/month of live device preview" },
      { icon: pwaIcon,     title: "Email support",            desc: "Priority replies within 24 hours" },
    ],
  },
  {
    name: "Pro",
    price: "$39",
    strike: "$49",
    suffix: "/user/month",
    credits: "2,000 credits / month · rollover up to 4,000",
    cta: "Start a trial",
    ctaHref: "/auth",
    highlight: true,
    intro: "All of Starter and:",
    features: [
      { icon: windowsIcon, title: "Windows EXE builds",       desc: "Signed NSIS installer on Windows runners" },
      { icon: macosIcon,   title: "macOS DMG builds",         desc: "Notarizable DMG artifacts" },
      { icon: linuxIcon,   title: "Linux AppImage / DEB / RPM", desc: "One build, three package formats" },
      { icon: electronIcon,title: "Full Electron pipeline",   desc: "Every desktop OS covered end-to-end" },
      { icon: capacitorIcon,title:"Priority build queue",     desc: "Skip the shared pool on every runner" },
      { icon: webIcon,     title: "ForgeAI full agent access",desc: "Multi-turn build repair + code edits" },
    ],
  },
  {
    name: "Enterprise",
    price: "Let's talk",
    suffix: "",
    credits: "Unlimited credits · dedicated runners",
    cta: "Contact sales",
    ctaHref: "/#contact",
    intro: "All features mentioned and:",
    features: [
      { icon: linuxIcon,   title: "Dedicated runner pools",   desc: "No shared queues on any OS" },
      { icon: capacitorIcon,title:"Custom AI plugin registry",desc: "Ship your own private plugins" },
      { icon: appleIcon,   title: "SSO — SAML + OIDC",        desc: "Enterprise identity out of the box" },
      { icon: webIcon,     title: "Audit logs & compliance",  desc: "Exportable trail for every build" },
      { icon: electronIcon,title: "White-label builds",       desc: "Ship under your own brand" },
      { icon: pwaIcon,     title: "99.9% uptime SLA",         desc: "Contractual availability guarantee" },
    ],
  },
];

const Pricing = () => {
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white font-sans">
      <Navbar />

      {/* Hero */}
      <section className="pt-32 pb-10 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <h1 className="text-4xl sm:text-5xl font-normal tracking-tight text-white">
            Try NativeForge for 14 days
          </h1>
          <p className="mt-4 text-white/50 max-w-2xl mx-auto">
            One platform to package, sign, and ship every build target — from Android APK to notarized macOS DMG.
          </p>
        </div>
      </section>

      {/* Google-Workspace-style top bar with supported platforms */}
      <section className="px-6">
        <div className="max-w-6xl mx-auto">
          <div className="rounded-2xl bg-[#f1f3f4] text-[#202124] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm">
              <span className="text-[#5f6368]">Supported build targets</span>
            </div>
            <div className="flex items-center gap-5 flex-wrap">
              {SUPPORTED.map((p) => (
                <div key={p.label} className="flex items-center gap-2" title={p.label}>
                  <img src={p.icon} alt={p.label} className="h-6 w-6" />
                  <span className="text-[13px] text-[#3c4043] hidden sm:inline">{p.label}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-[#5f6368]">Annual</span>
              <span className="text-[#1a73e8]">(Save 20% with one-year commitment)</span>
              <div className="relative w-9 h-5 rounded-full bg-[#1a73e8]">
                <div className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-white" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing cards */}
      <section className="px-6 mt-8 pb-24">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {TIERS.map((t) => (
            <div
              key={t.name}
              className={`relative rounded-2xl bg-white text-[#202124] p-8 flex flex-col shadow-sm ${
                t.highlight ? "ring-2 ring-[#1a73e8]" : "ring-1 ring-[#dadce0]"
              }`}
            >
              <h2 className="text-[26px] font-normal text-[#202124]">{t.name}</h2>

              {t.name !== "Enterprise" && t.name !== "Free" && (
                <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#e6f4ea] text-[#137333] px-3 py-1 text-[12px] w-fit">
                  20% off for 12 months
                </div>
              )}

              <div className="mt-4 flex items-baseline gap-2 flex-wrap">
                <span className="text-[32px] font-normal leading-none text-[#202124]">{t.price}</span>
                {t.strike && (
                  <span className="text-[#5f6368] line-through text-[15px]">{t.strike}</span>
                )}
              </div>
              {t.suffix && <div className="mt-1 text-[13px] text-[#5f6368]">{t.suffix}</div>}
              <div className="mt-1 text-[12px] text-[#1a73e8]">{t.credits}</div>

              <Link
                to={t.ctaHref}
                className={`mt-5 text-center text-[14px] font-medium py-2.5 rounded-full transition ${
                  t.highlight
                    ? "bg-[#1a73e8] text-white hover:bg-[#1765cc]"
                    : "border border-[#dadce0] text-[#1a73e8] hover:bg-[#f8f9fa]"
                }`}
              >
                {t.cta}
              </Link>

              <div className="mt-6 text-[14px] font-medium text-[#202124]">{t.intro}</div>

              <ul className="mt-4 space-y-4 flex-1">
                {t.features.map((f) => (
                  <li key={f.title} className="flex items-start gap-3">
                    <div className="shrink-0 w-6 h-6 rounded-md bg-[#f1f3f4] flex items-center justify-center">
                      <img src={f.icon} alt="" className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] text-[#202124] leading-snug">{f.title}</div>
                      <div className="text-[12px] text-[#5f6368] leading-snug mt-0.5">{f.desc}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Fine print */}
        <div className="max-w-3xl mx-auto mt-12 text-center space-y-3">
          <p className="text-white/60 text-[13px] leading-relaxed">
            Extra credits available anytime at{" "}
            <span className="text-white">$0.04 / credit</span> — no expiry. Credits are only consumed when a build actually runs; cancelled builds refund unused credits automatically.
          </p>
          <p className="text-white/40 text-[12px] leading-relaxed flex items-center justify-center gap-2 flex-wrap">
            <img src={appleIcon} alt="" className="w-3.5 h-3.5 opacity-60" />
            iOS and macOS builds require an Apple Developer account ($99/year) purchased separately from Apple.
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Pricing;
