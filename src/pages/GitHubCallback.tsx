import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useProjectStore } from "@/stores/projectStore";
import { Loader2 } from "lucide-react";

const SUPABASE_URL = "https://noiioxcxpvfzsqdayjfq.supabase.co";
const OAUTH_FN = `${SUPABASE_URL}/functions/v1/github-oauth`;

const decodeReturnTo = (state: string | null): string => {
  if (!state) return "/projects";
  try {
    const b64 = state.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = JSON.parse(atob(padded));
    if (typeof json?.return_to === "string" && json.return_to.startsWith("/")) {
      return json.return_to;
    }
  } catch { /* ignore */ }
  return "/projects";
};

const GitHubCallback = () => {
  const navigate = useNavigate();
  const { setGithubAccessToken, setGithubUser } = useProjectStore();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const returnTo = decodeReturnTo(state);

    if (!code) {
      setError("No authorization code received.");
      return;
    }

    (async () => {
      try {
        const res = await fetch(`${OAUTH_FN}?action=exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        const data = await res.json();
        if (data.error) {
          setError(data.error);
          return;
        }
        setGithubAccessToken(data.access_token);
        setGithubUser(data.user);
        navigate(returnTo, { replace: true });
      } catch {
        setError("Failed to complete GitHub authorization.");
      }
    })();
  }, []);

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <div className="text-center space-y-3">
          <p className="text-sm text-destructive">{error}</p>
          <button onClick={() => navigate("/projects")} className="text-sm text-primary hover:underline">
            Back to projects
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center h-screen bg-background">
      <div className="text-center space-y-3">
        <Loader2 size={24} className="animate-spin text-primary mx-auto" />
        <p className="text-sm text-muted-foreground">Completing GitHub authorization...</p>
      </div>
    </div>
  );
};

export default GitHubCallback;
