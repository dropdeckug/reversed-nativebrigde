import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import NativeBridgeLogo from "@/components/layout/NativeBridgeLogo";
import { useScrollDirection } from "@/hooks/useScrollDirection";

const navLinks = [
  { label: "Overview", to: "/" },
  { label: "Pricing", to: "/pricing" },
  { label: "Docs", to: "/docs" },
  { label: "About", to: "/about" },
];

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const hidden = useScrollDirection();

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 bg-transparent transition-transform duration-300 ${
        hidden && !mobileOpen ? "-translate-y-full" : "translate-y-0"
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <NativeBridgeLogo size={32} />
          <span className="text-foreground text-xl font-bold tracking-tight">NativeBridge</span>
        </Link>

        <div className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              className="text-muted-foreground text-sm font-medium hover:text-foreground transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/auth"
            className="text-primary text-sm font-medium hover:text-primary/80 transition-colors hidden sm:block"
          >
            Sign in
          </Link>
          <Link
            to="/auth"
            className="bg-primary text-primary-foreground text-sm font-bold px-6 py-2.5 rounded-full hover:brightness-110 transition-all hidden sm:block"
          >
            Get started free
          </Link>
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden text-foreground p-2"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden bg-background/95 backdrop-blur-md px-6 pb-6 pt-2 space-y-4">
          {navLinks.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className="block text-muted-foreground text-sm font-medium hover:text-foreground transition-colors"
            >
              {link.label}
            </Link>
          ))}
          <div className="flex flex-col gap-3 pt-2">
            <Link
              to="/auth"
              onClick={() => setMobileOpen(false)}
              className="text-primary text-sm font-medium"
            >
              Sign in
            </Link>
            <Link
              to="/auth"
              onClick={() => setMobileOpen(false)}
              className="bg-primary text-primary-foreground text-sm font-bold px-6 py-2.5 rounded-full text-center hover:brightness-110 transition-all"
            >
              Get started free
            </Link>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
