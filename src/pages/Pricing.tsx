import { Link } from "react-router-dom";
import { Check, Minus } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";

/* ------------------------------------------------------------------ */
/*  NativeForge — Pricing & Credit System                             */
/* ------------------------------------------------------------------ */

const MONO = "'JetBrains Mono', 'Fira Code', ui-monospace, monospace";
const SANS = "'Inter', ui-sans-serif, system-ui, sans-serif";

type Runner = "Linux" | "macOS" | "Windows" | "Headless Chromium";

interface CostItem {
  icon: string;
  name: string;
  runner: Runner;
  credits: number;
  desc: string;
}

const COSTS: CostItem[] = [
  { icon: "🧠", name: "AI Plugin Wiring", runner: "Linux", credits: 2, desc: "AI reads the codebase and injects imports, initializations, and native config for each plugin automatically." },
  { icon: "🤖", name: "Capacitor Android Build", runner: "Linux", credits: 10, desc: "Produces a signed APK through a full Gradle build on a Linux runner." },
  { icon: "", name: "Capacitor iOS Build", runner: "macOS", credits: 25, desc: "Runs on Apple silicon macOS. Xcode archive and export produce an App-Store-ready signed IPA." },
  { icon: "🌐", name: "TWA Android Build", runner: "Linux", credits: 5, desc: "Builds an Android APK from your live URL using Bubblewrap — no source upload needed." },
  { icon: "🪟", name: "Electron Windows Build", runner: "Windows", credits: 15, desc: "Windows runner produces a signed NSIS installer EXE ready for the Store or direct download." },
  { icon: "🖥️", name: "Electron macOS Build", runner: "macOS", credits: 25, desc: "macOS runner produces a notarized, signed DMG that passes Apple Gatekeeper." },
  { icon: "🐧", name: "Electron Linux Build", runner: "Linux", credits: 8, desc: "Produces AppImage, DEB, and RPM that run on every major Linux distribution." },
  { icon: "🔍", name: "Build Verification", runner: "Headless Chromium", credits: 1, desc: "Renders the app in headless Chromium and screenshots it before the native build — prevents blank screens." },
];

const runnerBadge: Record<Runner, string> = {
  Linux: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  macOS: "bg-zinc-400/10 text-zinc-200 border-zinc-400/20",
  Windows: "bg-sky-500/10 text-sky-300 border-sky-500/20",
  "Headless Chromium": "bg-amber-500/10 text-amber-300 border-amber-500/20",
};

/* ------------------------------------------------------------------ */

interface Target { icon: string; label: string; on: boolean; }
interface Infra { icon: string; label: string; note: string; included: boolean; }
interface Feat { label: string; on: boolean; }

interface Tier {
  name: string;
  price: string;
  priceSuffix?: string;
  credits: string;
  desc: string;
  targets: Target[];
  infra: Infra[];
  features: Feat[];
  cta: string;
  ctaStyle: "outline" | "outline-blue" | "gradient" | "gold";
  highlight?: boolean;
}

const TIERS: Tier[] = [
  {
    name: "Free",
    price: "$0",
    priceSuffix: "/mo forever",
    credits: "100 credits / month · no rollover",
    desc: "For solo developers exploring the platform or shipping their first demo app.",
    targets: [
      { icon: "🤖", label: "Android APK", on: true },
      { icon: "🌐", label: "TWA",         on: true },
      { icon: "",  label: "iOS IPA",     on: false },
      { icon: "🖥️", label: "Desktop",     on: false },
    ],
    infra: [
      { icon: "🐧", label: "Linux runners",   note: "shared pool", included: true },
      { icon: "🖥️", label: "macOS runners",   note: "not included", included: false },
      { icon: "🪟", label: "Windows runners", note: "not included", included: false },
    ],
    features: [
      { label: "AI plugin wiring (2 cr / plugin)", on: true },
      { label: "Blank screen prevention", on: true },
      { label: "Android signing vault", on: true },
      { label: "Browser + PWA preview", on: true },
      { label: "Build logs & error diagnosis", on: true },
      { label: "iOS builds", on: false },
      { label: "Desktop Electron builds", on: false },
      { label: "Priority queue", on: false },
      { label: "Credit rollover", on: false },
    ],
    cta: "Start Building Free",
    ctaStyle: "outline",
  },
  {
    name: "Starter",
    price: "$19",
    priceSuffix: "/mo",
    credits: "800 credits / month · rollover up to 1 600",
    desc: "For indie developers shipping real apps to Google Play and the App Store on a lean budget.",
    targets: [
      { icon: "🤖", label: "Android APK", on: true },
      { icon: "",  label: "iOS IPA",     on: true },
      { icon: "🌐", label: "TWA",         on: true },
      { icon: "🖥️", label: "Desktop",     on: false },
    ],
    infra: [
      { icon: "🐧", label: "Linux runners",   note: "shared pool", included: true },
      { icon: "🖥️", label: "macOS runners",   note: "shared pool", included: true },
      { icon: "🪟", label: "Windows runners", note: "not included", included: false },
    ],
    features: [
      { label: "AI plugin wiring", on: true },
      { label: "Android + iOS builds", on: true },
      { label: "Android + iOS signing vault", on: true },
      { label: "Blank screen prevention", on: true },
      { label: "Appetize streaming preview (20 min/mo)", on: true },
      { label: "Credit rollover up to 1 600", on: true },
      { label: "Email support", on: true },
      { label: "Desktop Electron builds", on: false },
      { label: "Priority queue", on: false },
    ],
    cta: "Get Started",
    ctaStyle: "outline-blue",
  },
  {
    name: "Pro",
    price: "$49",
    priceSuffix: "/mo",
    credits: "3 000 credits / month · rollover up to 6 000",
    desc: "Full platform access — every build target, every runtime, every OS. Built for teams shipping across all platforms.",
    targets: [
      { icon: "🤖", label: "Android APK", on: true },
      { icon: "",  label: "iOS IPA",     on: true },
      { icon: "🌐", label: "TWA",         on: true },
      { icon: "🪟", label: "Windows EXE", on: true },
      { icon: "🖥️", label: "macOS DMG",   on: true },
      { icon: "🐧", label: "Linux",       on: true },
    ],
    infra: [
      { icon: "🐧", label: "Linux runners",   note: "priority queue", included: true },
      { icon: "🖥️", label: "macOS runners",   note: "priority queue", included: true },
      { icon: "🪟", label: "Windows runners", note: "priority queue", included: true },
    ],
    features: [
      { label: "AI plugin wiring", on: true },
      { label: "All 6 build targets", on: true },
      { label: "Full signing vault (all platforms)", on: true },
      { label: "Priority build queue", on: true },
      { label: "Appetize preview (120 min/mo)", on: true },
      { label: "Blank screen prevention + headless QA", on: true },
      { label: "ForgeAI chat with full agent access", on: true },
      { label: "Credit rollover up to 6 000", on: true },
      { label: "Priority support", on: true },
    ],
    cta: "Upgrade to Pro",
    ctaStyle: "gradient",
    highlight: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    priceSuffix: "volume pricing",
    credits: "Unlimited credits · dedicated runner pools",
    desc: "Dedicated infrastructure, SLAs, SSO, and a direct line to the engineering team for organizations at scale.",
    targets: [
      { icon: "🤖", label: "Android APK", on: true },
      { icon: "",  label: "iOS IPA",     on: true },
      { icon: "🌐", label: "TWA",         on: true },
      { icon: "🪟", label: "Windows EXE", on: true },
      { icon: "🖥️", label: "macOS DMG",   on: true },
      { icon: "🐧", label: "Linux",       on: true },
    ],
    infra: [
      { icon: "🐧", label: "Linux runners",   note: "dedicated pool", included: true },
      { icon: "🖥️", label: "macOS runners",   note: "dedicated pool", included: true },
      { icon: "🪟", label: "Windows runners", note: "dedicated pool", included: true },
      { icon: "📈", label: "99.9% uptime SLA", note: "contractual",   included: true },
    ],
    features: [
      { label: "Everything in Pro", on: true },
      { label: "Dedicated runner pools · no shared queues", on: true },
      { label: "Custom AI plugin registry", on: true },
      { label: "SSO — SAML + OIDC", on: true },
      { label: "Audit logs + compliance exports", on: true },
      { label: "Lovable MCP connector integration", on: true },
      { label: "White-label builds", on: true },
      { label: "Slack + dedicated support channel", on: true },
      { label: "Custom contract + invoicing", on: true },
    ],
    cta: "Talk to Us",
    ctaStyle: "gold",
  },
];

/* ------------------------------------------------------------------ */

const ctaClass = (style: Tier["ctaStyle"]) => {
  switch (style) {
    case "gradient":
      return "bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:from-blue-400 hover:to-purple-500 border border-white/10";
    case "gold":
      return "bg-amber-400 text-black hover:bg-amber-300 border border-amber-300/40";
    case "outline-blue":
      return "border border-blue-400/40 text-blue-300 hover:bg-blue-500/10";
    default:
      return "border border-white/15 text-white/80 hover:bg-white/5";
  }
};

const cardClass = (t: Tier) =>
  t.highlight
    ? "relative rounded-2xl border border-blue-400/30 bg-gradient-to-b from-blue-500/[0.08] via-white/[0.02] to-purple-600/[0.06] shadow-[0_0_60px_-20px_rgba(96,165,250,0.35)]"
    : "relative rounded-2xl border border-white/10 bg-white/[0.02]";

const Pricing = () => {
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white" style={{ fontFamily: SANS }}>
      <Navbar />

      {/* ---------- Section 1: Header ---------- */}
      <section className="pt-32 pb-16 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] tracking-wide text-white/70" style={{ fontFamily: MONO }}>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-70 animate-ping" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-400" />
            </span>
            NativeForge Credits
          </div>

          <h1 className="mt-6 text-5xl sm:text-6xl font-semibold tracking-tight leading-[1.05]">
            Build Native.
            <br />
            <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-500 bg-clip-text text-transparent">
              Pay For What You Ship.
            </span>
          </h1>

          <p className="mt-6 text-white/60 max-w-2xl mx-auto text-[15px] leading-relaxed">
            Credits power every build, every AI plugin wire, and every runner minute — no hidden fees, no subscriptions that charge while you sleep.
          </p>
        </div>
      </section>

      {/* ---------- Section 2: Credit Cost Explainer ---------- */}
      <section className="px-6">
        <div className="max-w-6xl mx-auto">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-8">
            <div className="text-[12px] text-white/40 mb-6" style={{ fontFamily: MONO }}>
              {`// How credits are spent per operation`}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {COSTS.map((c) => (
                <div
                  key={c.name}
                  className="group rounded-xl border border-white/10 bg-black/40 p-4 hover:border-white/20 hover:bg-black/60 transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-2xl leading-none">{c.icon || "📦"}</span>
                    <div className="text-right">
                      <div className="text-2xl font-semibold tabular-nums" style={{ fontFamily: MONO }}>
                        {c.credits}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-white/40" style={{ fontFamily: MONO }}>
                        credits
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 text-[13.5px] font-medium text-white/90">{c.name}</div>
                  <div className={`mt-2 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] ${runnerBadge[c.runner]}`} style={{ fontFamily: MONO }}>
                    {c.runner}
                  </div>
                  <p className="mt-3 text-[12px] leading-relaxed text-white/55">{c.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Section 3: Pricing Tier Cards ---------- */}
      <section className="px-6 mt-16">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {TIERS.map((t) => (
            <div key={t.name} className={`${cardClass(t)} p-6 flex flex-col transition hover:-translate-y-0.5`}>
              {t.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 px-3 py-1 text-[10px] font-semibold tracking-wider text-white uppercase" style={{ fontFamily: MONO }}>
                  Most popular
                </div>
              )}

              <div className="text-[13px] text-white/50" style={{ fontFamily: MONO }}>{t.name}</div>

              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-semibold tracking-tight">{t.price}</span>
                {t.priceSuffix && <span className="text-white/40 text-sm">{t.priceSuffix}</span>}
              </div>

              <div className="mt-2 text-[12px] text-blue-300/90" style={{ fontFamily: MONO }}>
                {t.credits}
              </div>

              <p className="mt-3 text-[13px] text-white/60 leading-relaxed">{t.desc}</p>

              {/* Build targets */}
              <div className="mt-5">
                <div className="text-[10px] uppercase tracking-wider text-white/40 mb-2" style={{ fontFamily: MONO }}>
                  Build targets
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {t.targets.map((tg) => (
                    <span
                      key={tg.label}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] ${
                        tg.on
                          ? "border-white/15 bg-white/[0.04] text-white/85"
                          : "border-white/5 bg-white/[0.01] text-white/25"
                      }`}
                    >
                      <span>{tg.icon}</span>
                      {tg.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Infra */}
              <div className="mt-4">
                <div className="text-[10px] uppercase tracking-wider text-white/40 mb-2" style={{ fontFamily: MONO }}>
                  Infrastructure
                </div>
                <ul className="space-y-1">
                  {t.infra.map((i) => (
                    <li key={i.label} className={`flex items-center gap-2 text-[12px] ${i.included ? "text-white/80" : "text-white/25"}`}>
                      <span>{i.icon}</span>
                      <span>{i.label}</span>
                      <span className="text-white/40" style={{ fontFamily: MONO }}>· {i.note}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="my-5 h-px bg-white/10" />

              {/* Features */}
              <ul className="space-y-2 flex-1">
                {t.features.map((f) => (
                  <li key={f.label} className="flex items-start gap-2 text-[12.5px]">
                    {f.on ? (
                      <Check size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                    ) : (
                      <Minus size={14} className="mt-0.5 shrink-0 text-white/25" />
                    )}
                    <span className={f.on ? "text-white/80" : "text-white/35 line-through decoration-white/20"}>
                      {f.label}
                    </span>
                  </li>
                ))}
              </ul>

              <Link
                to={t.name === "Enterprise" ? "/#contact" : "/auth"}
                className={`mt-6 text-center text-sm font-medium py-2.5 rounded-lg transition ${ctaClass(t.ctaStyle)}`}
                style={{ fontFamily: MONO }}
              >
                {t.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Section 4: Footer Note ---------- */}
      <section className="px-6 mt-16 pb-24">
        <div className="max-w-3xl mx-auto text-center space-y-4">
          <p className="text-white/70 text-[14px] leading-relaxed">
            Extra credits are available at any time as a top-up at{" "}
            <span className="text-white font-medium" style={{ fontFamily: MONO }}>$0.05 / credit</span> — no expiry.
            Credits are consumed only when a build runs, and cancelled builds refund unused credits automatically.
          </p>
          <p className="text-white/40 text-[12px] leading-relaxed">
            macOS runner costs reflect Apple infrastructure pricing. iOS and macOS desktop builds require an Apple Developer account purchased separately from Apple at $99 / year.
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Pricing;
