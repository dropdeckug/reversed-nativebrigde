import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import NativeBridgeLogo from "@/components/layout/NativeBridgeLogo";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Github, Loader2, Mail, Lock, Eye, EyeOff } from "lucide-react";

const Auth = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(true);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) navigate("/projects");
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) navigate("/projects");
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const signInOAuth = async (provider: "github" | "google") => {
    setOauthLoading(provider);
    await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/projects`,
        scopes: provider === "github" ? "repo" : undefined,
      },
    });
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setLoading(true);

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("Check your email to confirm your account");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err: any) {
      toast.error(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-background">
      {/* Left - Logo area */}
      <div className="hidden lg:flex flex-1 items-center justify-center">
        <NativeBridgeLogo size={280} />
      </div>

      {/* Right - Auth */}
      <div className="flex-1 flex flex-col justify-between px-8 py-8 max-w-[600px]">
        <div />

        <div className="w-full max-w-[440px] mx-auto">
          {/* Mobile logo */}
          <div className="flex justify-center mb-10 lg:hidden">
            <NativeBridgeLogo size={64} />
          </div>

          <h1 className="text-[42px] font-bold text-foreground leading-tight tracking-tight">
            {isSignUp ? "Build now" : "Welcome back"}
          </h1>
          <h2 className="text-[28px] font-bold text-foreground mt-1 mb-8">
            {isSignUp ? "Join today." : "Sign in."}
          </h2>

          <div className="space-y-4">
            {/* Google */}
            <button
              onClick={() => signInOAuth("google")}
              disabled={!!oauthLoading}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-full bg-background border border-border hover:bg-muted/50 transition-colors text-sm font-medium text-foreground"
            >
              {oauthLoading === "google" ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <svg width="18" height="18" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
              )}
              {isSignUp ? "Sign up" : "Sign in"} with Google
            </button>

            {/* GitHub */}
            <button
              onClick={() => signInOAuth("github")}
              disabled={!!oauthLoading}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-full bg-background border border-border hover:bg-muted/50 transition-colors text-sm font-medium text-foreground"
            >
              {oauthLoading === "github" ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Github size={18} />
              )}
              {isSignUp ? "Sign up" : "Sign in"} with GitHub
            </button>

            {/* Divider */}
            <div className="relative my-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-background px-3 text-muted-foreground">OR</span>
              </div>
            </div>

            {/* Email & Password fields — always visible */}
            <form onSubmit={handleEmailAuth} className="space-y-4">
              <div className="relative">
                <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="pl-11 h-12 bg-background border-border rounded-full text-sm"
                />
              </div>
              <div className="relative">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="pl-11 pr-11 h-12 bg-background border-border rounded-full text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-full bg-primary text-primary-foreground font-bold text-sm hover:brightness-110 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : isSignUp ? "Sign up" : "Sign in"}
              </button>
            </form>

            <p className="text-xs text-muted-foreground leading-relaxed">
              By signing up, you agree to the{" "}
              <span className="text-primary">Terms of Service</span> and{" "}
              <span className="text-primary">Privacy Policy</span>.
            </p>
          </div>

          {/* Toggle sign in / sign up */}
          <div className="mt-10 pt-6 border-t border-border">
            <p className="text-foreground font-bold text-base mb-4">
              {isSignUp ? "Already have an account?" : "Don't have an account?"}
            </p>
            <button
              onClick={() => setIsSignUp(!isSignUp)}
              className="w-full px-5 py-3 rounded-full border border-primary text-primary font-bold text-sm hover:bg-primary/10 transition-colors"
            >
              {isSignUp ? "Sign in" : "Sign up"}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap gap-x-4 gap-y-1 justify-center text-xs text-muted-foreground mt-8">
          {["About", "Help Center", "Terms of Service", "Privacy Policy", "Docs"].map((link) => (
            <span key={link} className="hover:underline cursor-pointer">{link}</span>
          ))}
          <span>© 2026 NativeBridge</span>
        </div>
      </div>
    </div>
  );
};

export default Auth;
