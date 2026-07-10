import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import heroVisual from "@/assets/hero-visual.avif";

const Hero = () => {
  return (
    <section className="relative px-6 overflow-hidden h-screen flex items-center">
      {/* Background bleed of the hero image */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `url(${heroVisual})`,
          backgroundSize: "cover",
          backgroundPosition: "center right",
          opacity: 0.15,
          maskImage: "linear-gradient(to right, transparent 5%, black 40%)",
          WebkitMaskImage: "linear-gradient(to right, transparent 5%, black 40%)",
        }}
      />

      <div className="relative max-w-7xl mx-auto w-full">
        <div className="max-w-xl z-10">
          <h1 className="text-foreground text-4xl sm:text-5xl lg:text-[56px] leading-tight font-bold tracking-tight mb-6">
            Turn your web app into a{" "}
            <span className="gradient-text">native mobile app</span>
          </h1>
          <p className="text-muted-foreground text-lg leading-relaxed mb-8 max-w-md">
            Upload your source code or connect your repo. We handle Capacitor, Ionic, WebView, and TWA builds — so you can ship to Android in minutes, not weeks.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/auth"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground text-sm font-bold px-8 py-3 rounded-full hover:brightness-110 transition-all"
            >
              Get started free
              <ArrowRight size={16} />
            </Link>
            <a
              href="mailto:hello@nativebridge.dev"
              className="inline-flex items-center gap-2 text-primary text-sm font-medium px-8 py-3 rounded-full border border-border hover:bg-muted/50 transition-all"
            >
              Contact us
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
