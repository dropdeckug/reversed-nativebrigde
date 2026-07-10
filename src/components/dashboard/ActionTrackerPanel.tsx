import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  X,
  Loader2,
  ChevronDown,
  ChevronRight,
  Clock,
  Terminal,
  FileCode,
  Search,
  Zap,
  Package,
  GitBranch,
  Cpu,
  Wrench,
  Rocket,
  Hammer,
  AlertTriangle,
  Server,
  ShieldCheck,
  KeyRound,
  Settings2,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import AiMark from "@/components/ai/AiMark";
import DiffViewer from "@/components/dashboard/DiffViewer";
import ModelIcon from "@/components/ai/ModelIcon";
import MaterialWavySpinner from "@/components/ai/MaterialWavySpinner";

import type { PhaseGroupData } from "@/hooks/useOrchestratorFeed";
import type { PendingChange } from "@/stores/projectStore";
import { useBuildStore, type CiStep, type AiTimelineEvent } from "@/stores/buildStore";

export interface TrackerAction {
  id: string;
  title: string;
  description?: string;
  status: "running" | "done" | "error" | "pending";
  startedAt: number;
  completedAt?: number;
  result?: string;
  type: "ai" | "build" | "system";
  children?: TrackerAction[];
}

interface ActionTrackerPanelProps {
  actions?: TrackerAction[];
  phaseGroups?: PhaseGroupData[];
  pendingChanges?: PendingChange[];
  ciSteps?: CiStep[];
  aiTimeline?: AiTimelineEvent[];
  isBuildActive?: boolean;
  canBuild?: boolean;
  onBuild?: (opts: { signingMode: "debug" | "release"; platform: "android" | "ios" }) => void;
  /** Short live caption shown above the timeline (max 50 chars). */
  thinkingCaption?: string | null;
  /** Build button label override (e.g. "Phase 1: Setup"). */
  buildButtonLabel?: string;
  /** Currently selected AI model label, e.g. "Gemini 3 Flash". */
  modelLabel?: string;
  /** Full model ID like "google/gemini-3-flash-preview" — used to render the provider SVG. */
  modelId?: string;
}




const PHASE_ICONS: Record<string, typeof Zap> = {
  setup: Package,
  "ai-wiring": Cpu,
  build: Rocket,
};

const changeTypeLabel: Record<PendingChange["type"], string> = {
  plugin_added: "Plugin enabled",
  plugin_removed: "Plugin removed",
  config_changed: "Config updated",
  source_edited: "Source edited",
  appearance_changed: "Appearance updated",
};

const getIcon = (action: TrackerAction | { title: string }) => {
  const t = action.title.toLowerCase();
  if (t.includes("checkout") || t.includes("clone")) return GitBranch;
  if (t.includes("setup-java") || t.includes("jdk") || t.includes("java")) return Cpu;
  if (t.includes("setup-node") || t.includes("node.js") || t.includes("set up node")) return Cpu;
  if (t.includes("cache")) return Package;
  if (t.includes("upload") || t.includes("artifact")) return Rocket;
  if (t.includes("search") || t.includes("scan")) return Search;
  if (t.includes("read") || t.includes("file") || t.includes("inject") || t.includes("edit")) return FileCode;
  if (t.includes("install") || t.includes("dependenc") || t.includes("plugin") || t.includes("npm")) return Package;
  if (t.includes("build") || t.includes("gradle") || t.includes("compil") || t.includes("assemble") || t.includes("bundle")) return Terminal;
  if (t.includes("git") || t.includes("push") || t.includes("repo") || t.includes("github")) return GitBranch;
  if (t.includes("config") || t.includes("wire") || t.includes("sign") || t.includes("patch") || t.includes("capacitor")) return Wrench;
  return Zap;
};

const formatElapsed = (start: number, end?: number) => {
  const ms = (end || Date.now()) - start;
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
};

const formatSeconds = (s?: number) => {
  if (!s) return "";
  if (s < 60) return `${s.toFixed(1)}s`;
  return `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s`;
};

const getCiStepState = (step: CiStep) => {
  const isDone = step.status === "completed" && step.conclusion === "success";
  const isError = step.status === "completed" && step.conclusion === "failure";
  const isActive = step.status === "in_progress";
  return { isDone, isError, isActive };
};

const PendingChangesPanel = ({ pendingChanges }: { pendingChanges: PendingChange[] }) => {
  const [open, setOpen] = useState(false);
  // When there are no pending changes, render nothing — the empty
  // "No changes staged" tile was visual noise.
  if (pendingChanges.length === 0) return null;

  const sorted = pendingChanges.slice().sort((a, b) => b.timestamp - a.timestamp);

  return (
    <>
      <div className="mx-3 mt-3 flex justify-end">
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-card hover:bg-muted/60 transition-colors text-[11px] text-foreground"
        >
          <Hammer size={11} className="text-primary" />
          <span className="font-medium">Changes</span>
          <span className="ml-1 text-[10px] tabular-nums px-1.5 py-px rounded-full bg-primary/15 text-primary font-semibold">
            {pendingChanges.length}
          </span>
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Hammer size={14} className="text-primary" />
              Pending changes
              <span className="ml-1 text-[11px] text-muted-foreground font-normal">
                {pendingChanges.length} to apply on next build
              </span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {sorted.map((change) => (
              <div key={change.id} className="rounded-lg border border-border bg-card/60 px-3 py-2">
                <p className="text-[13px] text-foreground leading-tight">{change.label}</p>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground/80">
                  <span>{changeTypeLabel[change.type]}</span>
                  <span>•</span>
                  <span>
                    {new Date(change.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

/**
 * GitHub Actions Runner timeline — uses the SAME StepNode design as the AI activity
 * timeline (gradient shimmer on active step, vertical connectors, expandable result
 * with log excerpt). Rendered as a collapsible PhaseGroup-style header.
 */
const GitHubRunnerTimeline = ({ ciSteps }: { ciSteps: CiStep[] }) => {
  const [open, setOpen] = useState(true);
  if (ciSteps.length === 0) return null;

  const anyActive = ciSteps.some((s) => s.status === "in_progress");
  const anyError = ciSteps.some((s) => s.status === "completed" && s.conclusion === "failure");
  const allDone = ciSteps.every((s) => s.status === "completed" && s.conclusion === "success");

  // Convert CI steps to the shape StepNode consumes — identical to AI actions.
  const stepActions = ciSteps.map((step) => {
    const { isDone, isError, isActive } = getCiStepState(step);
    const status = isDone ? "done" : isError ? "error" : isActive ? "active" : "pending";
    const startedAt = step.startedAt ? Date.parse(step.startedAt) : Date.now();
    const elapsed =
      step.startedAt && step.completedAt
        ? (Date.parse(step.completedAt) - Date.parse(step.startedAt)) / 1000
        : undefined;
    return {
      id: `ci-${step.number}-${step.name}`,
      title: step.name,
      status,
      startedAt,
      elapsed,
      result: step.logExcerpt,
    };
  });

  const headerStatus = anyError ? "error" : anyActive ? "active" : allDone ? "done" : "pending";
  const headerIcon =
    headerStatus === "done" ? (
      <Check size={16} className="ai-action-check-draw text-[hsl(var(--success))]" strokeWidth={2.5} />
    ) : headerStatus === "active" ? (
      <Loader2 size={16} className="animate-spin text-primary" strokeWidth={2.5} />
    ) : headerStatus === "error" ? (
      <X size={16} className="text-destructive" strokeWidth={2.5} />
    ) : (
      <div className="w-2 h-2 rounded-full bg-muted-foreground/30" />
    );

  return (
    <div className="mx-3 mt-3 rounded-xl border border-border bg-card/40 overflow-hidden">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <button className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted/30 transition-colors">
            <div className="w-6 h-6 flex items-center justify-center">{headerIcon}</div>
            <div className="flex-1 min-w-0 text-left">
              <div className="flex items-center gap-2">
                <Server size={13} className="text-muted-foreground shrink-0" />
                <span
                  className={`text-[13px] font-semibold leading-tight ${
                    headerStatus === "active"
                      ? "ai-action-active"
                      : headerStatus === "error"
                      ? "text-destructive"
                      : headerStatus === "done"
                      ? "text-foreground"
                      : "text-muted-foreground/60"
                  }`}
                >
                  Build Pipeline
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] text-muted-foreground/50 tabular-nums">
                {ciSteps.filter((s) => s.status === "completed" && s.conclusion === "success").length}/{ciSteps.length}
              </span>
              {open ? <ChevronDown size={12} className="text-muted-foreground/40" /> : <ChevronRight size={12} className="text-muted-foreground/40" />}
            </div>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="pl-8 pr-4 pb-2 space-y-0">
            {stepActions.map((action, i) => (
              <StepNode key={action.id} action={action} isLast={i === stepActions.length - 1} />
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
};

const PhaseGroup = ({ group }: { group: PhaseGroupData }) => {
  const [open, setOpen] = useState(group.status === "active" || group.status === "done");
  const Icon = PHASE_ICONS[group.id] || Zap;

  useEffect(() => {
    if (group.status === "active") setOpen(true);
  }, [group.status]);

  const statusIcon = group.status === "done" ? (
    <div className="w-6 h-6 flex items-center justify-center">
      <Check size={16} className="ai-action-check-draw text-[hsl(var(--success))]" strokeWidth={2.5} />
    </div>
  ) : group.status === "active" ? (
    <div className="w-6 h-6 flex items-center justify-center">
      <Loader2 size={16} className="animate-spin text-primary" strokeWidth={2.5} />
    </div>
  ) : group.status === "error" ? (
    <div className="w-6 h-6 flex items-center justify-center">
      <X size={16} className="text-destructive" strokeWidth={2.5} />
    </div>
  ) : (
    <div className="w-6 h-6 flex items-center justify-center">
      <div className="w-2 h-2 rounded-full bg-muted-foreground/30" />
    </div>
  );

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted/30 transition-colors group">
          {statusIcon}
          <div className="flex-1 min-w-0 text-left">
            <div className="flex items-center gap-2">
              <Icon size={13} className="text-muted-foreground shrink-0" />
              <span className={`text-[13px] font-semibold leading-tight ${
                group.status === "active" ? "ai-action-active" :
                group.status === "error" ? "text-destructive" :
                group.status === "done" ? "text-foreground" : "text-muted-foreground/60"
              }`}>
                {group.label}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {group.elapsed != null && group.status === "done" && (
              <span className="text-[10px] text-muted-foreground/50 tabular-nums flex items-center gap-0.5">
                <Clock size={9} />
                {formatSeconds(group.elapsed)}
              </span>
            )}
            {open ? <ChevronDown size={12} className="text-muted-foreground/40" /> : <ChevronRight size={12} className="text-muted-foreground/40" />}
          </div>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="pl-8 pr-4 pb-2 space-y-0">
          {group.actions.map((action, i) => (
            <StepNode key={action.id} action={action} isLast={i === group.actions.length - 1} />
          ))}
          {group.actions.length === 0 && group.status === "pending" && (
            <p className="text-[11px] text-muted-foreground/40 py-1.5 pl-2">Waiting...</p>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};

const StepNode = ({ action, isLast }: { action: { id: string; title: string; status: string; detail?: string; elapsed?: number; startedAt?: number; result?: string }; isLast: boolean }) => {
  const [elapsed, setElapsed] = useState(action.elapsed || 0);
  const [expanded, setExpanded] = useState(false);
  const Icon = getIcon(action);

  useEffect(() => {
    if (action.status !== "active" || !action.startedAt) return;
    const interval = setInterval(() => {
      setElapsed((Date.now() - action.startedAt!) / 1000);
    }, 200);
    return () => clearInterval(interval);
  }, [action.status, action.startedAt]);

  const displayElapsed = action.status === "done" || action.status === "error" ? (action.elapsed || elapsed) : elapsed;
  const isDone = action.status === "done";
  const isActive = action.status === "active";
  const isError = action.status === "error";
  const hasDetail = Boolean(action.detail || action.result);

  return (
    <div className="relative">
      {/* Vertical connector — centered under the 20px icon (icon center = left 10px from start of timeline column) */}
      {!isLast && (
        <div className="absolute left-[9px] top-[22px] bottom-0 w-px bg-border" />
      )}
      <div className="flex items-start gap-2.5 py-1.5">
        <div className="shrink-0 mt-0.5 z-10 w-[20px] h-[20px] flex items-center justify-center">
          {isDone ? (
            <Check size={14} className="ai-action-check-draw text-[hsl(var(--success))]" strokeWidth={2.5} />
          ) : isActive ? (
            <Loader2 size={14} className="animate-spin text-primary" strokeWidth={2.5} />
          ) : isError ? (
            <X size={14} className="text-destructive" strokeWidth={2.5} />
          ) : (
            <div className="w-2 h-2 rounded-full bg-muted-foreground/30" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <button
            type="button"
            onClick={() => hasDetail && setExpanded((prev) => !prev)}
            className={`w-full text-left ${hasDetail ? "cursor-pointer" : "cursor-default"}`}
          >
            <div className="flex items-center gap-1.5">
              <Icon size={11} className="text-muted-foreground/60 shrink-0" />
              <span className={`text-[12px] leading-tight ${
                isActive ? "ai-action-active font-medium" :
                isError ? "text-destructive/80" :
                isDone ? "text-muted-foreground/70" : "text-muted-foreground/40"
              }`}>
                {action.title}
              </span>
              {(isDone || isActive || isError) && displayElapsed > 0 && (
                <span className={`text-[9px] tabular-nums shrink-0 ml-auto ${
                  isActive ? "text-primary" : "text-muted-foreground/40"
                }`}>
                  {displayElapsed.toFixed(1)}s
                </span>
              )}
              {hasDetail && (expanded ? <ChevronDown size={10} className="text-muted-foreground/40" /> : <ChevronRight size={10} className="text-muted-foreground/40" />)}
            </div>
          </button>
          {/* File avatars row — for "Reading N files" / "Read X" titles, show small file chips */}
          {(action.title.toLowerCase().startsWith("reading ") || action.title.toLowerCase().startsWith("read ")) && action.result && (
            <div className="mt-1 flex items-center gap-1 flex-wrap pl-4">
              {action.result.split("\n").filter(l => l.startsWith("### ")).slice(0, 5).map((l, i) => (
                <span key={i} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/40 border border-border text-[9px] text-muted-foreground/80">
                  <FileCode size={8} />
                  <span className="truncate max-w-[120px]">{l.replace("### ", "").split("/").pop()}</span>
                </span>
              ))}
              {action.result.split("\n").filter(l => l.startsWith("### ")).length > 5 && (
                <span className="text-[9px] text-muted-foreground/60">+{action.result.split("\n").filter(l => l.startsWith("### ")).length - 5}</span>
              )}
            </div>
          )}
          {action.detail && isDone && !expanded && (
            <p className="text-[10px] text-muted-foreground/50 mt-0.5 leading-relaxed pl-4">{action.detail}</p>
          )}
          {expanded && hasDetail && (
            <div className="mt-1.5 ml-4 rounded-md border border-border bg-muted/30 p-2">
              {action.detail && <p className="text-[10px] text-muted-foreground/70 whitespace-pre-wrap leading-relaxed">{action.detail}</p>}
              {action.result && <pre className="text-[10px] text-foreground/75 whitespace-pre-wrap font-mono overflow-x-auto mt-1">{action.result}</pre>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const LegacyActionNode = ({ action, isLast }: { action: TrackerAction; isLast: boolean }) => {
  const [expanded, setExpanded] = useState(action.status === "running");
  const Icon = getIcon(action);

  return (
    <div className="relative">
      {!isLast && (
        <div className="absolute left-[11px] top-[28px] bottom-0 w-px" style={{ background: "hsl(var(--border))" }} />
      )}
      <div className="flex gap-3">
        <div className="shrink-0 mt-0.5 z-10">
          {action.status === "running" ? (
            <div className="w-[22px] h-[22px] rounded-full bg-primary/15 flex items-center justify-center">
              <Loader2 size={12} className="animate-spin text-primary" />
            </div>
          ) : action.status === "done" ? (
            <div className="ai-action-tick">
              <Check size={11} className="ai-action-check-draw text-[hsl(var(--success))]" strokeWidth={2.5} />
            </div>
          ) : action.status === "error" ? (
            <div className="w-[22px] h-[22px] rounded-full bg-destructive/15 flex items-center justify-center">
              <X size={11} className="text-destructive" />
            </div>
          ) : (
            <div className="w-[22px] h-[22px] rounded-full bg-muted flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-muted-foreground/30" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0 pb-4">
          <div className="flex items-center gap-2">
            <Icon size={12} className="text-muted-foreground shrink-0" />
            <span className={`text-[13px] font-medium leading-tight ${
              action.status === "running" ? "ai-action-active" :
              action.status === "error" ? "text-destructive" : "text-foreground"
            }`}>
              {action.title}
            </span>
            <span className="text-[10px] text-muted-foreground/50 flex items-center gap-0.5 ml-auto shrink-0">
              <Clock size={9} />
              {formatElapsed(action.startedAt, action.completedAt)}
            </span>
          </div>
          {action.description && (
            <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{action.description}</p>
          )}
          {action.result && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1 mt-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            >
              {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
              Result
            </button>
          )}
          {expanded && action.result && (
            <div className="mt-1.5 p-2 rounded-md bg-muted/40 border border-border text-[11px] font-mono text-foreground/80 whitespace-pre-wrap overflow-x-auto max-h-[200px] overflow-y-auto">
              {action.result}
            </div>
          )}
          {action.children && action.children.length > 0 && (
            <div className="mt-2 space-y-0">
              {action.children.map((child, i) => (
                <LegacyActionNode key={child.id} action={child} isLast={i === action.children!.length - 1} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const AiTimelineRow = ({ evt, isLast }: { evt: AiTimelineEvent; isLast: boolean }) => {
  const [open, setOpen] = useState(false);
  const Icon = evt.op === "read" ? FileCode : evt.op === "search" ? Search : evt.op === "edit" ? Wrench : Cpu;
  const isActive = evt.status === "active";
  const isErr = evt.status === "error";
  const hasDiff = evt.op === "edit" && typeof evt.oldContent === "string" && typeof evt.newContent === "string";

  return (
    <div className="relative">
      {!isLast && <div className="absolute left-[9px] top-[18px] bottom-0 w-px bg-border" />}
      <div className="flex items-start gap-2 py-1">
        <div className="shrink-0 mt-0.5 z-10 w-[18px] h-[18px] flex items-center justify-center">
          {isActive ? (
            <Loader2 size={12} className="animate-spin text-foreground" />
          ) : isErr ? (
            <X size={12} className="text-destructive" />
          ) : (
            <Check size={12} className="ai-action-check-draw text-[hsl(var(--success))]" strokeWidth={2.5} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <button
            type="button"
            onClick={() => hasDiff && setOpen((v) => !v)}
            className={`w-full text-left flex items-center gap-1.5 ${hasDiff ? "cursor-pointer" : "cursor-default"}`}
          >
            <Icon size={10} className="text-muted-foreground/60 shrink-0" />
            <span className={`text-[11px] leading-tight truncate ${isActive ? "ai-action-active font-medium" : isErr ? "text-destructive" : "text-foreground/80"}`}>
              {evt.title}
            </span>
            {hasDiff && (
              open
                ? <ChevronDown size={11} className="text-muted-foreground/60 shrink-0 ml-auto" />
                : <ChevronRight size={11} className="text-muted-foreground/60 shrink-0 ml-auto" />
            )}
          </button>
          {evt.detail && !open && <p className="text-[10px] text-muted-foreground/60 mt-0.5 pl-4 truncate">{evt.detail}</p>}
          {open && hasDiff && (
            <div className="mt-1.5 ml-4 rounded-md border border-border bg-muted/20 overflow-hidden max-h-[320px] overflow-y-auto">
              <DiffViewer oldCode={evt.oldContent!} newCode={evt.newContent!} fileName={evt.path} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const RunningTimer = ({ active }: { active: boolean }) => {
  const [seconds, setSeconds] = useState(0);
  const startRef = useRef<number | null>(null);
  useEffect(() => {
    if (!active) { startRef.current = null; setSeconds(0); return; }
    startRef.current = Date.now();
    const i = setInterval(() => {
      if (startRef.current) setSeconds(Math.floor((Date.now() - startRef.current) / 1000));
    }, 500);
    return () => clearInterval(i);
  }, [active]);
  if (!active) return null;
  return <span className="tabular-nums">{seconds}s</span>;
};

// ─────────── Build-mode selector (Debug / Release) + signing card ───────────
interface ActiveKeystore {
  id: string;
  key_alias: string;
  sha1: string | null;
  sha256: string | null;
  is_active: boolean | null;
}

const BuildModeSelector = ({
  isBuildActive,
  canBuild,
  buttonText,
  onBuild,
}: {
  isBuildActive: boolean;
  canBuild: boolean;
  buttonText: string;
  onBuild?: (opts: { signingMode: "debug" | "release"; platform: "android" | "ios" }) => void;
}) => {
  const [mode, setMode] = useState<"debug" | "release">("debug");
  const storedPlatform = useBuildStore((s) => s.activePlatform);
  const setStoredPlatform = useBuildStore((s) => s.setActivePlatform);
  const [platform, setPlatformLocal] = useState<"android" | "ios">(storedPlatform || "android");
  const [keystore, setKeystore] = useState<ActiveKeystore | null>(null);
  const [iosCertReady, setIosCertReady] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { id: projectId } = useParams<{ id: string }>();

  // Keep global store in sync so runners pick up the right platform.
  useEffect(() => {
    setStoredPlatform(platform);
  }, [platform, setStoredPlatform]);

  useEffect(() => {
    if (mode !== "release" || !projectId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }
      if (platform === "android") {
        const { data } = await supabase
          .from("keystores")
          .select("id, key_alias, sha1, sha256, is_active")
          .eq("user_id", session.user.id)
          .eq("project_id", projectId)
          .eq("is_active", true)
          .maybeSingle();
        if (!cancelled) {
          setKeystore((data as ActiveKeystore | null) || null);
          setIosCertReady(null);
          setLoading(false);
        }
      } else {
        // iOS release requires GitHub Actions secrets on the build repo:
        // IOS_CERT_P12_BASE64, IOS_CERT_PASSWORD, IOS_PROVISIONING_PROFILE_BASE64, IOS_TEAM_ID
        // We can't read GH secrets from the client — surface guidance only.
        if (!cancelled) {
          setIosCertReady(false);
          setKeystore(null);
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [mode, projectId, platform]);

  const goToSigning = () => navigate(`?section=signing`);

  const platformLabel = platform === "ios" ? "iOS" : "Android";
  const releaseLabel = platform === "ios" ? "App Store" : "Release";
  const debugLabel = platform === "ios" ? "Simulator" : "Debug";

  return (
    <div className="space-y-2">
      {/* Platform (Android / iOS) toggle */}
      <div className="inline-flex w-full rounded-md border border-border bg-muted/30 p-0.5 text-[11px] font-medium">
        {(["android", "ios"] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPlatformLocal(p)}
            disabled={isBuildActive}
            className={`flex-1 px-2 py-1 rounded transition-colors capitalize ${
              platform === p
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            } disabled:opacity-50`}
          >
            {p === "ios" ? "iOS" : "Android"}
          </button>
        ))}
      </div>

      {/* Segmented Debug / Release (Simulator / App Store on iOS) toggle */}
      <div className="inline-flex w-full rounded-md border border-border bg-muted/30 p-0.5 text-[11px] font-medium">
        {(["debug", "release"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            disabled={isBuildActive}
            className={`flex-1 px-2 py-1 rounded transition-colors ${
              mode === m
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            } disabled:opacity-50`}
          >
            {m === "debug" ? debugLabel : releaseLabel}
          </button>
        ))}
      </div>

      {/* Release-only signing card */}
      {mode === "release" && (
        <div className="rounded-md border border-border bg-muted/20 p-2.5 text-[11px] space-y-1.5">
          <div className="flex items-center gap-1.5 text-foreground">
            <ShieldCheck size={12} />
            <span className="font-medium">{platformLabel} release signing</span>
          </div>
          {loading ? (
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Loader2 size={11} className="animate-spin" /> Checking credentials…
            </div>
          ) : platform === "android" ? (
            keystore ? (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-foreground/80">
                  <KeyRound size={11} className="text-primary" />
                  <span className="font-mono truncate">{keystore.key_alias}</span>
                </div>
                {keystore.sha1 && (
                  <div className="text-[10px] text-muted-foreground font-mono truncate" title={keystore.sha1}>
                    SHA-1: {keystore.sha1.slice(0, 28)}…
                  </div>
                )}
                <button
                  onClick={goToSigning}
                  className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline"
                >
                  <Settings2 size={10} /> Manage certificates
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <AlertTriangle size={11} />
                  <span>No active keystore for this project.</span>
                </div>
                <button
                  onClick={goToSigning}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-medium transition-colors"
                >
                  <Settings2 size={11} /> Configure signing
                </button>
              </div>
            )
          ) : (
            <div className="space-y-1.5">
              <div className="text-[10px] text-muted-foreground leading-relaxed">
                Release .ipa builds need Apple credentials as GitHub Actions secrets on the build repo:
                <code className="block mt-1 text-[9px] font-mono">
                  IOS_CERT_P12_BASE64 · IOS_CERT_PASSWORD<br/>
                  IOS_PROVISIONING_PROFILE_BASE64 · IOS_TEAM_ID
                </code>
              </div>
              <button
                onClick={goToSigning}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-medium transition-colors"
              >
                <Settings2 size={11} /> iOS signing guide
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          onClick={() => onBuild?.({ signingMode: mode, platform })}
          disabled={!canBuild || isBuildActive}
          className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-border bg-transparent hover:bg-muted/50 transition-colors text-sm font-medium text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isBuildActive ? <Loader2 size={13} className="animate-spin" /> : <Rocket size={13} />}
          <span className={isBuildActive ? "ai-action-active" : ""}>
            {platform === "ios"
              ? (mode === "release" ? "Build iOS App (App Store)" : "Build iOS App (Simulator)")
              : `${buttonText}${mode === "release" ? " (Release)" : ""}`}
          </span>
        </button>
        {!canBuild && (
          <div className="flex items-center gap-1 text-[10px] text-muted-foreground/70">
            <AlertTriangle size={11} />
            Upload source
          </div>
        )}
      </div>
    </div>
  );
};



const ActionTrackerPanel = ({
  actions,
  phaseGroups,
  pendingChanges = [],
  ciSteps = [],
  aiTimeline = [],
  isBuildActive = false,
  canBuild = false,
  onBuild,
  thinkingCaption,
  buildButtonLabel,
  modelLabel,
  modelId,
}: ActionTrackerPanelProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [phaseGroups, actions, ciSteps, aiTimeline, thinkingCaption]);

  const hasGroupedPipeline = useMemo(
    () => Boolean(phaseGroups && phaseGroups.length > 0 && phaseGroups.some((g) => g.actions.length > 0 || g.status !== "pending")),
    [phaseGroups]
  );

  const buttonText = buildButtonLabel || (isBuildActive ? "Build running" : pendingChanges.length > 0 ? `Build ${pendingChanges.length} change${pendingChanges.length === 1 ? "" : "s"}` : "Build project");

  const providerLabel = modelId
    ? modelId.startsWith("openai/")
      ? "OpenAI"
      : modelId.startsWith("google/")
      ? "Google Gemini"
      : modelLabel
    : modelLabel;

  return (
    <div className="h-full flex flex-col bg-transparent">
      {/* Provider + running timer header */}
      {(providerLabel || isBuildActive) && (
        <div className="shrink-0 px-4 pt-3 pb-2 flex items-center gap-2 text-[12px] text-foreground/85">
          {providerLabel && (
            <>
              {modelId ? <ModelIcon modelId={modelId} size={14} /> : <AiMark size={12} className="text-foreground/70" />}
              <span className="font-medium">{providerLabel}</span>
            </>
          )}

          {isBuildActive && (
            <>
              <span className="text-muted-foreground/50">·</span>
              <span className="text-muted-foreground">Running for</span>
              <RunningTimer active={isBuildActive} />
            </>
          )}
        </div>
      )}

      <div className="shrink-0 border-b border-border px-3 py-3 space-y-2">
        <BuildModeSelector
          isBuildActive={isBuildActive}
          canBuild={canBuild}
          buttonText={buttonText}
          onBuild={onBuild}
        />
        {thinkingCaption && (
          <div className="mt-2 flex items-center gap-2 px-1 py-1">
            <MaterialWavySpinner size="sm"><AiMark size={10} /></MaterialWavySpinner>
            <span className="text-[11px] shimmer-text font-medium truncate">{thinkingCaption}</span>
          </div>
        )}
      </div>

      <ScrollArea className="h-full" ref={containerRef}>
        <PendingChangesPanel pendingChanges={pendingChanges} />
        <GitHubRunnerTimeline ciSteps={ciSteps} />

        {aiTimeline.length > 0 && (
          <div className="mx-3 mt-3 rounded-lg border border-border overflow-hidden">
            <div className="px-3 py-2 border-b border-border flex items-center gap-2">
              <Cpu size={12} className="text-foreground" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">AI Activity</span>
            </div>
            <div className="p-2 space-y-1">
              {aiTimeline.slice(-30).map((evt, i, arr) => (
                <AiTimelineRow key={evt.id} evt={evt} isLast={i === arr.length - 1} />
              ))}
            </div>
          </div>
        )}

        {hasGroupedPipeline ? (
          <div className="py-2 mt-2 space-y-0.5">
            {phaseGroups!.map((group) => (
              <PhaseGroup key={group.id} group={group} />
            ))}
          </div>
        ) : actions && actions.length > 0 ? (
          <div className="p-4 space-y-0">
            {actions.map((action, i) => (
              <LegacyActionNode key={action.id} action={action} isLast={i === actions.length - 1} />
            ))}
          </div>
        ) : aiTimeline.length === 0 && (
          <div className="flex flex-col items-center justify-center h-[260px] px-6 text-center">
            <div className="w-10 h-10 rounded-full bg-muted/40 flex items-center justify-center mb-3">
              <Rocket size={18} className="text-muted-foreground/40" />
            </div>
            <p className="text-sm text-foreground">Ready to build</p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              Staged changes, AI activity, and build runner steps will appear here.
            </p>
          </div>
        )}
      </ScrollArea>
    </div>
  );
};

export default ActionTrackerPanel;
