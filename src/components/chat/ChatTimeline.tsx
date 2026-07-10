import { useState, useEffect } from "react";
import { Check, Loader2, ChevronDown, ChevronRight, FileCode, Search, Wrench, BookOpen, Zap, Package, Terminal, Crosshair, ScanSearch, Compass, Locate, ListTree } from "lucide-react";
import AiMark from "@/components/ai/AiMark";
import MaterialWavySpinner from "@/components/ai/MaterialWavySpinner";

export interface ChatTimelineStep {
  id: string;
  /** Short verb-led title shown on the row, e.g. "Reading source code" */
  title: string;
  /** Tool name backing this step — used to pick an icon and group related steps */
  tool?: string;
  /** Files touched (paths) — rendered as small file chips */
  files?: string[];
  /** Inline detail/result preview text */
  detail?: string;
  /** Long result text — collapsible */
  result?: string;
  status: "active" | "done" | "error";
  startedAt: number;
  completedAt?: number;
}

// Grounding tools get a distinct crosshair/scan iconography so users can see
// when the AI is *locating* code vs. *editing* it.
const GROUNDING_TOOLS: Record<string, typeof Crosshair> = {
  projectMap: Compass,
  fileOutline: ListTree,
  findSymbol: Crosshair,
  findExports: Locate,
  findImports: Locate,
  findUsages: ScanSearch,
  readLines: FileCode,
  readAround: FileCode,
  searchCode: ScanSearch,
};

const iconForTool = (tool?: string, title?: string) => {
  const t = tool || "";
  if (GROUNDING_TOOLS[t]) return GROUNDING_TOOLS[t];
  const tl = t.toLowerCase();
  const ttl = (title || "").toLowerCase();
  if (tl.includes("insert") || tl.includes("replaceline") || tl.includes("deleteline")) return Wrench;
  if (tl.includes("read") || tl.includes("file") || ttl.includes("read")) return FileCode;
  if (tl.includes("search") || ttl.includes("search")) return Search;
  if (tl.includes("doc") || ttl.includes("doc")) return BookOpen;
  if (tl.includes("write") || tl.includes("edit") || tl.includes("create") || tl.includes("delete")) return Wrench;
  if (tl.includes("plugin") || tl.includes("install")) return Package;
  if (tl.includes("build") || tl.includes("rebuild")) return Terminal;
  return Zap;
};

const fmtElapsed = (start: number, end?: number) => {
  const ms = (end || Date.now()) - start;
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
};

const StepRow = ({ step, isLast }: { step: ChatTimelineStep; isLast: boolean }) => {
  const [expanded, setExpanded] = useState(false);
  const [, force] = useState(0);
  const Icon = iconForTool(step.tool, step.title);
  const isActive = step.status === "active";
  const isDone = step.status === "done";
  const isError = step.status === "error";
  const hasDetail = Boolean(step.detail || step.result || (step.files && step.files.length > 0));

  // Tick a timer while active so elapsed updates
  useEffect(() => {
    if (!isActive) return;
    const t = setInterval(() => force((n) => n + 1), 250);
    return () => clearInterval(t);
  }, [isActive]);

  return (
    <div className="relative">
      {!isLast && <div className="absolute left-[9px] top-[22px] bottom-0 w-px bg-border" />}
      <div className="flex items-start gap-2.5 py-1.5">
        <div className="shrink-0 mt-0.5 z-10 w-[20px] h-[20px] flex items-center justify-center bg-background">
          {isDone ? (
            <Check size={13} className="ai-action-check-draw text-[hsl(var(--success))]" strokeWidth={2.5} />
          ) : isActive ? (
            <Loader2 size={13} className="animate-spin text-primary" strokeWidth={2.5} />
          ) : isError ? (
            <span className="w-2 h-2 rounded-full bg-destructive" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-muted-foreground/30" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <button
            type="button"
            onClick={() => hasDetail && setExpanded((v) => !v)}
            className={`w-full text-left ${hasDetail ? "cursor-pointer" : "cursor-default"}`}
          >
            <div className="flex items-center gap-1.5">
              <Icon size={11} className="text-muted-foreground/60 shrink-0" />
              <span
                className={`text-[12px] leading-tight ${
                  isActive
                    ? "ai-thinking-shimmer font-medium"
                    : isError
                    ? "text-destructive/80"
                    : "text-muted-foreground/80"
                }`}
              >
                {step.title}
              </span>
              <span className="text-[9px] tabular-nums shrink-0 ml-auto text-muted-foreground/40">
                {fmtElapsed(step.startedAt, step.completedAt)}
              </span>
              {hasDetail && (
                expanded ? <ChevronDown size={10} className="text-muted-foreground/40" /> : <ChevronRight size={10} className="text-muted-foreground/40" />
              )}
            </div>
          </button>

          {step.files && step.files.length > 0 && (
            <div className="mt-1 flex items-center gap-1 flex-wrap pl-4">
              {step.files.slice(0, 6).map((f, i) => {
                // Parse "path:line" or "path:startLine-endLine"
                const m = f.match(/^(.+?):(\d+)(?:-(\d+))?$/);
                const path = m ? m[1] : f;
                const line = m ? m[2] : undefined;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      window.dispatchEvent(new CustomEvent("grounding-ref-click", { detail: { path, line: line ? parseInt(line, 10) : undefined } }));
                    }}
                    title={f}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/50 border border-border text-[9.5px] text-muted-foreground/80 hover:text-primary hover:border-primary/40 transition cursor-pointer"
                  >
                    <FileCode size={8} />
                    <span className="truncate max-w-[140px]">{path.split("/").pop()}</span>
                    {line && <span className="text-primary/70 tabular-nums">:{line}</span>}
                  </button>
                );
              })}
              {step.files.length > 6 && (
                <span className="text-[9px] text-muted-foreground/60">+{step.files.length - 6}</span>
              )}
            </div>
          )}

          {/* Grounding summary — first line of result shown inline for quick scan */}
          {!expanded && step.result && GROUNDING_TOOLS[step.tool || ""] && (
            <div className="mt-1 pl-4 text-[10.5px] text-muted-foreground/60 leading-snug line-clamp-2">
              {step.result.split("\n").slice(0, 2).join(" · ").slice(0, 180)}
            </div>
          )}

          {expanded && (step.detail || step.result) && (
            <div className="mt-1.5 ml-4 rounded-md border border-border bg-muted/30 p-2 max-h-[240px] overflow-auto">
              {step.detail && <p className="text-[10.5px] text-muted-foreground/80 whitespace-pre-wrap leading-relaxed">{step.detail}</p>}
              {step.result && (
                <pre className="text-[10px] text-foreground/75 whitespace-pre-wrap font-mono mt-1">
                  {step.result.slice(0, 1200)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ChatTimelineProps {
  steps: ChatTimelineStep[];
  caption?: string | null;
}

const ChatTimeline = ({ steps, caption }: ChatTimelineProps) => {
  if (steps.length === 0 && !caption) return null;
  return (
    <div className="my-2">
      {caption && (
        <div className="flex items-center gap-2 px-1 py-1.5">
          <MaterialWavySpinner size="sm">
            <AiMark size={10} />
          </MaterialWavySpinner>
          <span className="ai-thinking-shimmer text-[12px] font-medium">{caption}</span>
        </div>
      )}
      {steps.length > 0 && (
        <div className="rounded-lg border border-border bg-card/40 px-3 py-2 mt-1">
          {steps.map((s, i) => (
            <StepRow key={s.id} step={s} isLast={i === steps.length - 1} />
          ))}
        </div>
      )}
    </div>
  );
};

export default ChatTimeline;