import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  X, ArrowRight, Loader2, Github, Upload as UploadIcon, Plus, Trash2,
  Eye, EyeOff, Copy, CheckCircle2, XCircle, ChevronDown, ChevronUp, ScanSearch, Search, LogOut, GitBranch,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { FloatingInput } from "@/components/ui/floating-input";
import { analyzeUploadWithAI, frameworkIconFor, type AIProjectMetadata } from "@/lib/tools/aiProjectAnalyzer";
import AddAppDialog from "@/components/projects/AddAppDialog";
import { useProjectStore } from "@/stores/projectStore";

// framework icons
import reactIcon from "@/assets/frameworks/react.svg";
import vueIcon from "@/assets/frameworks/vue.svg";
import angularIcon from "@/assets/frameworks/angular.svg";
import svelteIcon from "@/assets/frameworks/svelte.svg";
import nextIcon from "@/assets/frameworks/next.svg";
import nuxtIcon from "@/assets/frameworks/nuxt.svg";
import viteIcon from "@/assets/frameworks/vite.svg";
import unknownIcon from "@/assets/frameworks/unknown.svg";

const FRAMEWORK_ICONS: Record<string, string> = {
  react: reactIcon, vue: vueIcon, angular: angularIcon, svelte: svelteIcon,
  next: nextIcon, nuxt: nuxtIcon, vite: viteIcon, unknown: unknownIcon,
};

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

type Step = 1 | 2 | 3 | "done";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

const authProvidersList = ["Email", "Google", "Apple", "GitHub"] as const;

type SlugStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "ok"; slug: string }
  | { state: "taken"; slug: string; suggestion?: string };

export default function CreateProject() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);

  // Step 1
  const [name, setName] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [slugStatus, setSlugStatus] = useState<SlugStatus>({ state: "idle" });

  // Step 2
  const [sourceType, setSourceType] = useState<"git" | "upload">("git");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [repoUrl, setRepoUrl] = useState("");
  const [branch, setBranch] = useState("main");
  const [pat, setPat] = useState("");
  const [cloneDepth, setCloneDepth] = useState(1);
  const [alwaysPull, setAlwaysPull] = useState(true);
  const [buildCommand, setBuildCommand] = useState("");
  const [environment, setEnvironment] = useState<"development" | "staging" | "production">("development");
  const [uploadName, setUploadName] = useState<string | null>(null);
  const [uploadPath, setUploadPath] = useState<string | null>(null);
  const [aiScan, setAiScan] = useState<AIProjectMetadata | null>(null);
  const [scanStage, setScanStage] = useState<"idle" | "cloning" | "scanning">("idle");
  const [scanError, setScanError] = useState<string | null>(null);
  const scanning = scanStage !== "idle";

  // GitHub OAuth state from store
  const { githubAccessToken, githubUser, setGithubAccessToken, setGithubUser } = useProjectStore();
  const [repoSearch, setRepoSearch] = useState("");
  const [repos, setRepos] = useState<any[]>([]);
  const [reposLoading, setReposLoading] = useState(false);
  const [selectedRepo, setSelectedRepo] = useState<any | null>(null);
  const [ghConnecting, setGhConnecting] = useState(false);

  // Step 3
  const [databaseUrl, setDatabaseUrl] = useState("");
  const [storageBucket, setStorageBucket] = useState("");
  const [providers, setProviders] = useState<string[]>(["Email"]);
  const [envVars, setEnvVars] = useState<{ k: string; v: string }[]>([{ k: "", v: "" }]);

  // Result
  const [createdSlug, setCreatedSlug] = useState<string | null>(null);
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [appsCount, setAppsCount] = useState(0);

  // ── Auto-derived slug from name ──
  useEffect(() => {
    if (!slugEdited) setSlug(name ? slugify(name) : "");
  }, [name, slugEdited]);

  // ── Debounced slug availability check ──
  const slugDebounce = useRef<number | null>(null);
  useEffect(() => {
    if (slugDebounce.current) window.clearTimeout(slugDebounce.current);
    if (!slug || slug.length < 2) { setSlugStatus({ state: "idle" }); return; }
    setSlugStatus({ state: "checking" });
    slugDebounce.current = window.setTimeout(async () => {
      try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/check-project-slug?slug=${encodeURIComponent(slug)}`, {
          headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
        });
        const data = await res.json();
        if (data.available) setSlugStatus({ state: "ok", slug: data.slug });
        else setSlugStatus({ state: "taken", slug: data.slug, suggestion: data.suggestion });
      } catch {
        setSlugStatus({ state: "idle" });
      }
    }, 400);
    return () => { if (slugDebounce.current) window.clearTimeout(slugDebounce.current); };
  }, [slug]);

  // Auto-apply unique suggestion when slug is taken so identical project names
  // still produce a unique Project ID (e.g. "myapp" → "myapp-2").
  useEffect(() => {
    if (slugStatus.state === "taken" && slugStatus.suggestion) {
      setSlug(slugStatus.suggestion);
    }
  }, [slugStatus]);

  // ── GitHub OAuth ──
  const DRAFT_KEY = "nb:create-project:draft";
  useEffect(() => {
    // Restore wizard draft after OAuth round-trip
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (typeof d.name === "string") setName(d.name);
        if (typeof d.slug === "string") { setSlug(d.slug); setSlugEdited(true); }
        if (typeof d.description === "string") setDescription(d.description);
        if (d.sourceType === "git" || d.sourceType === "upload") setSourceType(d.sourceType);
        if (d.step === 2) setStep(2);
        sessionStorage.removeItem(DRAFT_KEY);
      }
    } catch { /* ignore */ }

    const handler = async (event: MessageEvent) => {
      if (event.data?.type === "github-oauth-callback" && event.data.code) {
        await exchangeCode(event.data.code);
      }
    };
    window.addEventListener("message", handler);
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (code && !githubAccessToken) {
      exchangeCode(code);
      window.history.replaceState({}, "", window.location.pathname);
    }
    return () => window.removeEventListener("message", handler);
  }, []);

  useEffect(() => {
    if (githubAccessToken && repos.length === 0) fetchRepos();
  }, [githubAccessToken]);

  async function connectGitHub() {
    setGhConnecting(true);
    try {
      // Persist wizard state so we resume here after OAuth redirect
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        name, slug, description, sourceType, step: 2,
      }));
      const redirectUri = window.location.origin + "/auth/github/callback";
      const returnTo = "/project/new";
      const res = await fetch(`${SUPABASE_URL}/functions/v1/github-oauth?action=authorize&redirect_uri=${encodeURIComponent(redirectUri)}&return_to=${encodeURIComponent(returnTo)}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      window.location.href = data.authUrl;
    } catch (e: any) {
      toast.error(e.message || "Failed to start GitHub auth");
      setGhConnecting(false);
    }
  }

  async function exchangeCode(code: string) {
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/github-oauth?action=exchange`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setGithubAccessToken(data.access_token);
      setGithubUser(data.user);
    } catch (e: any) {
      toast.error(e.message || "GitHub auth failed");
    }
  }

  async function fetchRepos() {
    if (!githubAccessToken) return;
    setReposLoading(true);
    try {
      const res = await fetch("https://api.github.com/user/repos?per_page=100&sort=updated", {
        headers: { Authorization: `token ${githubAccessToken}` },
      });
      if (res.status === 401) {
        setGithubAccessToken("");
        setGithubUser(null);
        toast.error("GitHub session expired. Please reconnect.");
        return;
      }
      if (res.ok) setRepos(await res.json());
    } finally { setReposLoading(false); }
  }

  async function pickGitRepo(repo: any) {
    setSelectedRepo(repo);
    setRepoUrl(repo.html_url);
    setBranch(repo.default_branch || "main");
    setScanError(null);
    setAiScan(null);
    setScanStage("cloning");
    try {
      // Clone server-side via edge proxy. Direct browser fetch of
      // api.github.com/.../zipball fails because GitHub 302-redirects to
      // codeload.github.com, which does not send CORS headers.
      const proxyUrl = `${SUPABASE_URL}/functions/v1/github-clone`;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        apikey: SUPABASE_PUBLISHABLE_KEY,
      };
      if (githubAccessToken) headers["x-github-token"] = githubAccessToken;

      const resp = await fetch(proxyUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ repo: repo.full_name, ref: repo.default_branch }),
      });
      if (!resp.ok) {
        let detail = "";
        try { detail = (await resp.json())?.error || ""; } catch { /* ignore */ }
        throw new Error(`Clone failed (${resp.status})${detail ? `: ${detail}` : ""}`);
      }
      const blob = await resp.blob();
      if (!blob.size) throw new Error("Clone returned empty archive");
      const file = new File([blob], `${repo.name}.zip`, { type: "application/zip" });
      console.info(`[clone] ${repo.full_name}@${repo.default_branch} → ${(blob.size / 1024).toFixed(1)} KB`);

      // Save snapshot to storage so the project can be created against it.
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          const path = `${session.user.id}/${Date.now()}-${repo.name}.zip`;
          const { error: uErr } = await supabase.storage.from("project-files").upload(path, file);
          if (!uErr) setUploadPath(path);
        }
      } catch { /* snapshot upload is best-effort */ }

      setScanStage("scanning");
      const meta = await analyzeUploadWithAI(file);
      setAiScan(meta);
      if (meta.buildCommand && !buildCommand) setBuildCommand(meta.buildCommand);
    } catch (e: any) {
      console.error("[clone] failed", e);
      setScanError(e?.message || "Clone failed");
    } finally { setScanStage("idle"); }
  }

  const canNext = useMemo(() => {
    if (step === 1) {
      return name.trim().length >= 2 && slug.length >= 2 && slugStatus.state === "ok";
    }
    if (step === 2) {
      if (sourceType === "git") return repoUrl.startsWith("http");
      return !!uploadName;
    }
    return true;
  }, [step, name, slug, slugStatus.state, sourceType, repoUrl, uploadName]);

  async function handleFile(file: File) {
    setUploadName(file.name);
    setScanError(null);
    setAiScan(null);
    // Upload is local — never show "cloning"; jump straight into scanning.
    setScanStage("scanning");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const path = `${session.user.id}/${Date.now()}-${file.name}`;
        const { error: uErr } = await supabase.storage.from("project-files").upload(path, file);
        if (!uErr) setUploadPath(path);
      }
      // Also load into the in-memory store so the dashboard's Code panel and
      // the post-create snapshot persistence can reuse the same file tree
      // without re-downloading from storage.
      try { await useProjectStore.getState().loadFromZip(file); } catch { /* best-effort */ }
      const meta = await analyzeUploadWithAI(file);
      setAiScan(meta);
      if (meta.buildCommand && !buildCommand) setBuildCommand(meta.buildCommand);
    } catch (e: any) {
      setScanError(e.message || "Scan failed");
    } finally {
      setScanStage("idle");
    }
  }

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    try {
      const env = Object.fromEntries(envVars.filter((e) => e.k).map((e) => [e.k, e.v]));
      const { data, error } = await supabase.functions.invoke("create-project", {
        body: {
          name: name.trim(),
          slug: slug || null,
          description: description.trim() || null,
          source: {
            type: sourceType,
            repoUrl: sourceType === "git" ? repoUrl : null,
            branch: sourceType === "git" ? branch : null,
            pat: sourceType === "git" ? pat : null,
            cloneDepth,
            uploadFilePath: uploadPath,
            buildCommand: buildCommand || aiScan?.buildCommand || null,
            environment,
            alwaysPull,
            scanResult: aiScan,
          },
          config: {
            databaseUrl: databaseUrl || null,
            storageBucket: storageBucket || null,
            authProviders: providers,
            envVars: env,
          },
        },
      });
      if (error) throw error;
      const newProjectId = data.project.id as string;
      setCreatedSlug(data.slug);
      setCreatedProjectId(newProjectId);
      setSecret(data.secret);
      setEndpoint(data.baseEndpoint);

      // Persist source files to project_snapshots so the dashboard's Code panel
      // hydrates immediately instead of landing on an empty "no source" state.
      // Works for both uploads (files already in store from handleFile) and
      // GitHub clones (loaded into store below from uploaded zip).
      try {
        const store = useProjectStore.getState();
        store.setCurrentProject(newProjectId);
        if (store.files.length === 0 && uploadPath) {
          // GitHub clone path — pull the uploaded zip back into memory.
          const { data: blob } = await supabase.storage
            .from("project-files")
            .download(uploadPath);
          if (blob) {
            const f = new File([blob], "source.zip", { type: "application/zip" });
            await store.loadFromZip(f);
          }
        }
        if (store.files.length > 0) {
          await store.persistToCloud(newProjectId);
        }
      } catch (persistErr) {
        console.warn("Post-create snapshot persist failed:", persistErr);
      }

      setStep("done");
    } catch (err: any) {
      toast.error(err.message || "Failed to create project");
    } finally {
      setSubmitting(false);
    }
  }

  const realBaseUrl = `${SUPABASE_URL}/functions/v1/project-api`;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background text-foreground overflow-auto">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_420px] relative">
        {/* LEFT */}
        <div className="flex flex-col p-6 md:p-10 max-w-3xl w-full">
          <button onClick={() => navigate("/projects")} className="self-start flex items-center gap-3 text-muted-foreground hover:text-foreground transition-colors mb-6">
            <X size={20} />
            <span className="text-sm">Create a project</span>
          </button>
          <div className="border-t border-border mb-8" />

          {step === 1 && (
            <StepShell title={<>Project identity<br/><span className="text-muted-foreground/70 font-normal">for your native build</span></>} subtitle="Give your project a name and a unique ID. The ID is used in all API endpoints and cannot easily be changed later.">
              <FloatingInput
                autoFocus
                label="Project name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <FloatingInput
                label="Project ID"
                value={slug}
                onChange={(e) => { setSlug(slugify(e.target.value)); setSlugEdited(true); }}
                className="font-mono"
                trailing={
                  slugStatus.state === "checking" ? <Loader2 size={14} className="animate-spin" /> :
                  slugStatus.state === "ok" ? <CheckCircle2 size={14} className="text-primary" /> :
                  slugStatus.state === "taken" ? <XCircle size={14} className="text-destructive" /> : null
                }
                hint={
                  <>
                    <span className="font-mono break-all">{realBaseUrl}/v1/projects/{slug || "your-project-id"}</span>
                    {slugStatus.state === "ok" && <span className="ml-1 text-primary">· Available</span>}
                    {slugStatus.state === "taken" && slugStatus.suggestion && (
                      <span className="ml-1 text-destructive">
                        · Taken — using <button onClick={() => { setSlug(slugStatus.suggestion!); }} className="underline font-medium">{slugStatus.suggestion}</button>
                      </span>
                    )}
                  </>
                }
              />
              <FloatingInput
                label="Description (optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </StepShell>
          )}

          {step === 2 && (
            <StepShell title={<>Connect your source<br/><span className="text-muted-foreground/70 font-normal">code repository</span></>} subtitle="We'll scan your code with AI to detect framework, build configuration, and any compatibility issues.">
              <div className="flex gap-2 rounded-full bg-card border border-border p-1 w-fit">
                {(["git", "upload"] as const).map((t) => (
                  <button key={t} onClick={() => setSourceType(t)} className={`flex items-center gap-2 px-4 h-8 rounded-full text-sm transition-colors ${sourceType === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                    {t === "git" ? <Github size={14} /> : <UploadIcon size={14} />}
                    {t === "git" ? "Git repository" : "Upload"}
                  </button>
                ))}
              </div>

              {sourceType === "git" ? (
                <>
                  {!githubAccessToken ? (
                    <div className="space-y-3">
                      <button
                        onClick={connectGitHub}
                        disabled={ghConnecting}
                        className="w-full flex items-center justify-center gap-3 h-14 rounded-2xl bg-foreground text-background hover:bg-foreground/90 transition-colors font-medium"
                      >
                        {ghConnecting ? <Loader2 size={18} className="animate-spin" /> : <Github size={18} />}
                        Connect to GitHub
                      </button>
                      <p className="text-xs text-muted-foreground text-center">
                        We open a GitHub authorization window so you can pick a repo. We only request the permissions needed to read & clone your code.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-xl bg-card border border-border px-4 py-2.5">
                        <div className="flex items-center gap-2.5 text-sm">
                          {githubUser?.avatar_url && <img src={githubUser.avatar_url} alt="" className="w-6 h-6 rounded-full" />}
                          <span className="font-medium">{githubUser?.login}</span>
                          <span className="text-muted-foreground text-xs">Connected to GitHub</span>
                        </div>
                        <button onClick={() => { setGithubAccessToken(""); setGithubUser(null); setRepos([]); setSelectedRepo(null); }} className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1">
                          <LogOut size={12} /> Disconnect
                        </button>
                      </div>
                      {!selectedRepo ? (
                        <>
                          <div className="relative">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <Input className="pl-9" placeholder="Search your repositories…" value={repoSearch} onChange={(e) => setRepoSearch(e.target.value)} />
                          </div>
                          <div className="max-h-72 overflow-y-auto rounded-xl border border-border divide-y divide-border/50">
                            {reposLoading && <div className="p-6 flex justify-center"><Loader2 size={18} className="animate-spin text-muted-foreground" /></div>}
                            {!reposLoading && repos
                              .filter((r) => !repoSearch || r.full_name.toLowerCase().includes(repoSearch.toLowerCase()))
                              .slice(0, 50).map((r) => (
                              <button key={r.id} onClick={() => pickGitRepo(r)} className="w-full text-left px-4 py-2.5 hover:bg-muted/60 transition-colors">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium">{r.name}</span>
                                  {r.private && <span className="text-[9px] px-1.5 py-0.5 rounded bg-muted">private</span>}
                                  {r.language && <span className="text-[10px] text-muted-foreground ml-auto">{r.language}</span>}
                                </div>
                                {r.description && <p className="text-xs text-muted-foreground truncate mt-0.5">{r.description}</p>}
                              </button>
                            ))}
                          </div>
                        </>
                      ) : (
                        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-sm font-medium"><Github size={14} /> {selectedRepo.full_name}</div>
                            <button onClick={() => { setSelectedRepo(null); setAiScan(null); setRepoUrl(""); }} className="text-xs text-muted-foreground hover:text-foreground">Change</button>
                          </div>
                          <p className="text-xs text-muted-foreground">Branch: <span className="font-mono">{branch}</span></p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Advanced */}
                  <button
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showAdvanced ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    Advanced (manual repo URL, branch, PAT)
                  </button>
                  {showAdvanced && (
                    <div className="space-y-4 rounded-xl border border-dashed border-border p-4 animate-in fade-in slide-in-from-top-1">
                      <Field label="Repository URL">
                        <Input value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} placeholder="https://github.com/your-org/your-repo" />
                      </Field>
                      <div className="grid grid-cols-2 gap-4">
                        <Field label="Branch"><Input value={branch} onChange={(e) => setBranch(e.target.value)} /></Field>
                        <Field label="Clone depth"><Input type="number" min={1} value={cloneDepth} onChange={(e) => setCloneDepth(parseInt(e.target.value || "1", 10))} /></Field>
                      </div>
                      <Field label="Personal access token (private repos)" hint="Stored encrypted. Only used to clone.">
                        <Input type="password" value={pat} onChange={(e) => setPat(e.target.value)} placeholder="ghp_…" />
                      </Field>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <label className="block">
                    <div className="rounded-2xl border-2 border-dashed border-border bg-card hover:border-primary/40 transition-colors p-10 text-center cursor-pointer">
                      <UploadIcon className="mx-auto mb-3 text-muted-foreground" size={28} />
                      <p className="text-sm">{uploadName ? <span className="font-medium">{uploadName}</span> : "Click to upload a .zip of your project"}</p>
                      <p className="text-xs text-muted-foreground mt-1">AI will analyze it to detect framework, build script and entry point.</p>
                    </div>
                    <input type="file" accept=".zip" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
                  </label>
                </>
              )}

              <ScanResultPanel stage={scanStage} error={scanError} scan={aiScan} />

              <Field label="Build command (optional)" hint="We auto-pick the one that matches your detected framework — override only if needed.">
                <Input
                  value={buildCommand}
                  onChange={(e) => setBuildCommand(e.target.value)}
                  placeholder="npm run build, yarn build, pnpm build, vite build, next build, nuxt build, ng build"
                />
              </Field>
              <Field label="Environment">
                <div className="flex gap-2">
                  {(["development", "staging", "production"] as const).map((e) => (
                    <button key={e} onClick={() => setEnvironment(e)} className={`px-4 h-9 rounded-full text-sm border transition-colors ${environment === e ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                      {e[0].toUpperCase() + e.slice(1)}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-card p-4">
                <div>
                  <p className="text-sm font-medium">Always pull latest on build</p>
                  <p className="text-xs text-muted-foreground mt-0.5">If off, we clone once and reuse that snapshot for every build.</p>
                </div>
                <Switch checked={alwaysPull} onCheckedChange={setAlwaysPull} />
              </div>
            </StepShell>
          )}

          {step === 3 && (
            <StepShell title={<>Project configuration<br/><span className="text-muted-foreground/70 font-normal">data, auth & secrets</span></>} subtitle="Wire up your defaults. You can edit any of this later from project settings.">
              <Field label="Default database URL (optional)">
                <Input value={databaseUrl} onChange={(e) => setDatabaseUrl(e.target.value)} placeholder="postgresql://…" />
              </Field>
              <Field label="Storage bucket name">
                <Input value={storageBucket} onChange={(e) => setStorageBucket(e.target.value)} placeholder="my-app-assets" />
              </Field>
              <Field label="Auth providers">
                <div className="flex flex-wrap gap-2">
                  {authProvidersList.map((p) => {
                    const on = providers.includes(p);
                    return (
                      <button key={p} onClick={() => setProviders((prev) => on ? prev.filter((x) => x !== p) : [...prev, p])} className={`px-4 h-9 rounded-full text-sm border transition-colors ${on ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>{p}</button>
                    );
                  })}
                </div>
              </Field>
              <Field label="Environment variables">
                <div className="space-y-2">
                  {envVars.map((row, i) => (
                    <div key={i} className="flex gap-2">
                      <Input placeholder="KEY" value={row.k} onChange={(e) => setEnvVars((r) => r.map((x, j) => j === i ? { ...x, k: e.target.value } : x))} />
                      <Input placeholder="value" value={row.v} onChange={(e) => setEnvVars((r) => r.map((x, j) => j === i ? { ...x, v: e.target.value } : x))} />
                      <button onClick={() => setEnvVars((r) => r.filter((_, j) => j !== i))} className="h-10 w-10 flex items-center justify-center rounded-full hover:bg-muted text-muted-foreground"><Trash2 size={14} /></button>
                    </div>
                  ))}
                  <button onClick={() => setEnvVars((r) => [...r, { k: "", v: "" }])} className="flex items-center gap-1.5 text-xs text-primary hover:underline"><Plus size={12} /> Add variable</button>
                </div>
              </Field>
            </StepShell>
          )}

          {step === "done" && createdSlug && (
            <StepShell title={<>Project created<br/><span className="text-muted-foreground/70 font-normal">save your secret key</span></>} subtitle="This secret is shown once. Store it somewhere safe — we only keep a hash.">
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 space-y-3">
                <div className="flex items-center gap-2 text-primary"><CheckCircle2 size={18} /><span className="text-sm font-medium">{name}</span></div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Base endpoint</p>
                  <CopyRow value={`${realBaseUrl}${endpoint}`} />
                  <p className="text-[10px] text-muted-foreground/70 mt-1">All requests require <code className="font-mono">Authorization: Bearer &lt;access_token&gt;</code>.</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Project secret key (shown once)</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 font-mono text-xs bg-card border border-border rounded-full px-4 h-10 flex items-center overflow-hidden">
                      {showSecret ? secret : "•".repeat(28)}
                    </div>
                    <button onClick={() => setShowSecret((v) => !v)} className="h-10 w-10 rounded-full border border-border flex items-center justify-center hover:bg-muted">{showSecret ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                    <button onClick={() => { navigator.clipboard.writeText(secret || ""); toast.success("Copied"); }} className="h-10 w-10 rounded-full border border-border flex items-center justify-center hover:bg-muted"><Copy size={14} /></button>
                  </div>
                </div>
              </div>
            </StepShell>
          )}

          {/* Footer */}
          <div className="mt-auto pt-8 flex items-center justify-between">
            {step !== "done" ? (
              <>
                <button onClick={() => setStep((s) => (s === 1 ? 1 : (s as number - 1) as Step))} className="text-sm text-primary hover:underline disabled:opacity-40" disabled={step === 1}>
                  Previous
                </button>
                {step < 3 ? (
                  <Button onClick={() => setStep(((step as number) + 1) as Step)} disabled={!canNext} className="rounded-full h-11 px-7 text-sm">
                    Continue <ArrowRight size={14} className="ml-1.5" />
                  </Button>
                ) : (
                  <Button onClick={submit} disabled={submitting} className="rounded-full h-11 px-7 text-sm">
                    {submitting ? <Loader2 size={14} className="animate-spin mr-1.5" /> : null}
                    Create project
                  </Button>
                )}
              </>
            ) : (
              <Button onClick={() => navigate(`/project/${createdProjectId}`)} disabled={appsCount === 0} className="rounded-full h-11 px-7 text-sm ml-auto">
                Go to dashboard <ArrowRight size={14} className="ml-1.5" />
              </Button>
            )}
          </div>
        </div>

        {/* RIGHT — decorative panel with gradient fade */}
        <ArtworkPanel step={step} />
      </div>

      {step === "done" && createdSlug && createdProjectId && (
        <AddAppDialog
          projectSlug={createdSlug}
          projectId={createdProjectId}
          projectName={name}
          forced={appsCount === 0}
          onAppRegistered={() => setAppsCount((n) => n + 1)}
          onClose={() => navigate(`/project/${createdProjectId}`)}
        />
      )}
    </div>
  );
}

const REASSURANCE_MESSAGES = [
  "A moment…",
  "Reading your project structure",
  "Looking at dependencies",
  "Detecting your framework",
  "Checking build configuration",
  "Almost there",
];

function RotatingMessage({ messages, intervalMs = 1800 }: { messages: string[]; intervalMs?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % messages.length), intervalMs);
    return () => window.clearInterval(id);
  }, [messages, intervalMs]);
  return (
    <span key={i} className="font-medium animate-in fade-in slide-in-from-bottom-1 duration-500">
      {messages[i]}
    </span>
  );
}

function ScanResultPanel({ stage, error, scan }: { stage: "idle" | "cloning" | "scanning"; error: string | null; scan: AIProjectMetadata | null }) {
  const scanning = stage !== "idle";
  if (!scanning && !scan && !error) return null;

  if (scanning) {
    // No card wrapper for the loading state — inline, calm, with rotating reassurance.
    return (
      <div className="space-y-3 animate-in fade-in slide-in-from-top-1">
        <div className="flex items-center gap-2.5 text-sm text-foreground">
          {stage === "cloning" ? (
            <GitBranch size={15} className="text-primary animate-pulse" />
          ) : (
            <ScanSearch size={15} className="text-primary animate-pulse" />
          )}
          {stage === "cloning"
            ? <span className="font-medium">Fetching source…</span>
            : <RotatingMessage messages={REASSURANCE_MESSAGES} />}
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-3/4 rounded-full" />
          <Skeleton className="h-3 w-1/2 rounded-full" />
          <Skeleton className="h-3 w-2/3 rounded-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-3 animate-in fade-in slide-in-from-top-1">
      {error && <p className="text-xs text-destructive">{error}</p>}
      {scan && (
        <>
          <div className="flex items-center gap-3">
            <img src={FRAMEWORK_ICONS[frameworkIconFor(scan.framework)]} alt="" className="w-10 h-10" />
            <div className="flex-1">
              <p className="text-sm font-medium capitalize">{scan.framework}</p>
              <p className="text-xs text-muted-foreground">{scan.engineReason || `Suggested engine: ${scan.suggestedEngine}`}</p>
            </div>
            <span className={`text-[10px] px-2 py-1 rounded-full font-medium ${
              scan.assurance === "high" ? "bg-primary/15 text-primary" :
              scan.assurance === "medium" ? "bg-yellow-500/15 text-yellow-600" :
              "bg-destructive/15 text-destructive"
            }`}>{scan.assurance} confidence</span>
          </div>
          <p className="text-xs text-muted-foreground">{scan.assuranceMessage}</p>
          <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-border">
            {scan.packageManager && <Kv k="Package manager" v={scan.packageManager} />}
            {scan.buildCommand && <Kv k="Build command" v={scan.buildCommand} />}
            {scan.outputDir && <Kv k="Output dir" v={scan.outputDir} />}
            {scan.entryPoint && <Kv k="Entry point" v={scan.entryPoint} />}
          </div>
          {scan.issues && scan.issues.length > 0 && (
            <div className="pt-2 border-t border-border space-y-1">
              {scan.issues.slice(0, 4).map((i, n) => (
                <p key={n} className={`text-[11px] ${i.severity === "error" ? "text-destructive" : i.severity === "warning" ? "text-yellow-600" : "text-muted-foreground"}`}>
                  {i.severity === "error" ? "❌" : i.severity === "warning" ? "⚠️" : "ℹ️"} {i.message}
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-muted-foreground">{k}</p>
      <p className="font-mono text-foreground truncate">{v}</p>
    </div>
  );
}

function StepShell({ title, subtitle, children }: { title: React.ReactNode; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl md:text-4xl font-semibold leading-tight tracking-tight">{title}</h1>
      {subtitle && <p className="text-sm text-muted-foreground max-w-lg">{subtitle}</p>}
      <div className="space-y-5 max-w-lg">{children}</div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs text-muted-foreground">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground/70 font-mono break-all">{hint}</p>}
    </div>
  );
}

function CopyRow({ value }: { value: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 font-mono text-xs bg-card border border-border rounded-full px-4 h-10 flex items-center overflow-hidden whitespace-nowrap">{value}</div>
      <button onClick={() => { navigator.clipboard.writeText(value); toast.success("Copied"); }} className="h-10 w-10 rounded-full border border-border flex items-center justify-center hover:bg-muted"><Copy size={14} /></button>
    </div>
  );
}

function ArtworkPanel({ step }: { step: Step }) {
  return (
    <div className="relative hidden lg:flex items-center justify-center overflow-hidden">
      {/* gradient fade — no hard border */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-card/30 to-card" />
      <div className="absolute inset-0 opacity-60" style={{
        background: "radial-gradient(60% 50% at 70% 30%, hsl(var(--primary)/0.25), transparent 60%), radial-gradient(50% 60% at 30% 80%, hsl(var(--primary)/0.15), transparent 60%)",
      }} />
      <div className="relative grid grid-cols-2 gap-6 p-12">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}
            className="aspect-square w-32 rounded-3xl border border-border/60 bg-gradient-to-br from-card to-background shadow-2xl backdrop-blur-sm"
            style={{
              transform: `rotate(${(i % 2 === 0 ? -1 : 1) * (4 + i * 2)}deg) translateY(${i * 6}px)`,
              boxShadow: "0 30px 60px -20px hsl(var(--primary)/0.35)",
            }}>
            <div className="h-full w-full rounded-3xl bg-gradient-to-br from-primary/30 via-transparent to-primary/10" />
          </div>
        ))}
      </div>
      <div className="absolute bottom-8 left-8 right-8 text-xs text-muted-foreground/70">
        Step {step === "done" ? "✓" : step} of 3
      </div>
    </div>
  );
}
