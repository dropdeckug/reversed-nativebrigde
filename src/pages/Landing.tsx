import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import VideoHero from "@/components/landing/VideoHero";
import Features from "@/components/landing/Features";
import Footer from "@/components/landing/Footer";
import ScrollReveal from "@/components/landing/ScrollReveal";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";

const pricingTiers = [
  { name: "Free", price: "$0", period: "", builds: "3 builds/mo", features: ["Debug APK", "All engines", "Community support"], cta: "Start free", highlight: false },
  { name: "Starter", price: "$9", period: "/mo", builds: "20 builds/mo", features: ["Debug + Release APK", "App signing", "Email support"], cta: "Get started", highlight: false },
  { name: "Pro", price: "$29", period: "/mo", builds: "100 builds/mo", features: ["Priority builds", "Custom plugins", "Priority support"], cta: "Go Pro", highlight: true },
  { name: "Team", price: "$79", period: "/mo", builds: "500 builds/mo", features: ["Team collaboration", "CI/CD integration", "Dedicated support"], cta: "Contact us", highlight: false },
];

const Landing = () => {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <Hero />
      <VideoHero />


      <ScrollReveal>
        <Features />
      </ScrollReveal>

      {/* Pricing preview */}
      <ScrollReveal>
        <section className="py-20 px-6">
          <div className="max-w-7xl mx-auto">
            <h2 className="text-foreground text-3xl sm:text-4xl font-bold text-center mb-3">
              One platform. So much value.
            </h2>
            <p className="text-muted-foreground text-base text-center mb-14 max-w-md mx-auto">
              Start free. Scale as you grow. Only pay for what you use.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {pricingTiers.map((tier) => (
                <div
                  key={tier.name}
                  className={`rounded-xl p-6 flex flex-col ${
                    tier.highlight
                      ? "border-2 border-primary shadow-lg shadow-primary/10 relative"
                      : "border border-border"
                  }`}
                >
                  {tier.highlight && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-xs font-medium px-3 py-1 rounded-full">
                      Popular
                    </div>
                  )}
                  <h3 className="text-foreground text-lg font-medium mb-1">{tier.name}</h3>
                  <div className="mb-4">
                    <span className="text-foreground text-3xl font-bold">{tier.price}</span>
                    <span className="text-muted-foreground text-sm">{tier.period}</span>
                  </div>
                  <p className="text-primary text-sm font-medium mb-4">{tier.builds}</p>
                  <ul className="space-y-2.5 mb-6 flex-1">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <Check size={16} className="text-primary mt-0.5 shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to="/auth"
                    className={`text-center text-sm font-medium py-2.5 rounded-full transition-all ${
                      tier.highlight
                        ? "bg-primary text-primary-foreground hover:brightness-110"
                        : "border border-border text-primary hover:bg-primary/10"
                    }`}
                  >
                    {tier.cta}
                  </Link>
                </div>
              ))}
            </div>

            <div className="text-center mt-10">
              <Link
                to="/pricing"
                className="inline-flex items-center gap-1 text-primary text-sm font-medium hover:underline"
              >
                See full pricing details
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <Footer />
      </ScrollReveal>
    </div>
  );
};

export default Landing;
