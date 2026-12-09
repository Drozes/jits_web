"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useVideoProgress, type VideoProgress } from "@jits/shared/hooks/use-video-progress";
import { cn } from "@/lib/utils";
import { getMatchVideoSignedUrlResult } from "@jits/shared/api/queries";
import { NO_MATCH_COPY, isNoMatch, toNoMatchReason } from "@jits/shared/utils";
import { useShowAnalysisLabels } from "@/lib/video/use-show-analysis-labels";

/** What the ADMIN tag tells an admin: athletes see a neutral line in place of this analysis. */
const ADMIN_TAG_TITLE = "Admins only. Athletes don't see this.";

// ---------------------------------------------------------------------------
// Types (mirror BE `get_video_analysis` return shape — see jr_be
// `supabase/migrations/20260313100000_video_rpcs.sql:280-365`).
// ---------------------------------------------------------------------------

interface PositionEntry {
  position?: string;
  timestamp_s?: number;
  duration_s?: number;
}

interface ScoringMoment {
  type?: string;
  description?: string;
  timestamp_s?: number;
  athlete_id?: string;
}

interface Recommendation {
  athlete_id?: string;
  /** The merged analysis writes `suggestion`; older rows `text`. */
  suggestion?: string;
  text?: string;
  category?: string;
}

/** Non-empty trimmed string, else null (the JSONB is model-written). */
function nonEmpty(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** A tip's text: a non-empty `suggestion` first, then `text`; "" when neither. */
export function recommendationText(r: unknown): string {
  if (!r || typeof r !== "object") return "";
  const rec = r as Recommendation;
  return nonEmpty(rec.suggestion) ?? nonEmpty(rec.text) ?? "";
}

interface TechniqueTag {
  id: string;
  technique_name: string;
  category: string | null;
  athlete_id: string | null;
  timestamp_start: number;
  timestamp_end: number | null;
  confidence: number | null;
  source: string;
}

interface VideoAnalysisPayload {
  analysis: {
    id: string;
    video_id: string;
    summary: string | null;
    positions: PositionEntry[] | null;
    scoring_moments: ScoringMoment[] | null;
    recommendations: Recommendation[] | null;
    biomechanical_timeline: Array<Record<string, unknown>> | null;
    model_used: string | null;
    analysis_tier: string | null;
    tokens_used: number | null;
    cost_cents: number | null;
    completed_at: string | null;
    merge_strategy?: string | null;
    source_chunk_count?: number | null;
    dedup_dropped_count?: number | null;
    /** jr_be-0qf: true | false | null (null = unknown / legacy). */
    match_detected?: boolean | null;
    /** Model-written plain text, only when match_detected is false. */
    no_match_reason?: string | null;
  } | null;
  technique_tags: TechniqueTag[];
}

interface VideoAnalysisViewerProps {
  videoId: string;
  /**
   * Optional. When provided, used as the `<video>` element's src. If
   * omitted, the viewer signs the playback path via the shared
   * `getMatchVideoSignedUrlResult` (normalized_path ?? storage_path).
   */
  videoSrc?: string;
  /** Optional title rendered above the player. */
  title?: string;
}

function formatTime(seconds: number | null | undefined): string {
  if (seconds == null || !isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function chunkBgClass(status: string): string {
  switch (status) {
    case "completed":
      return "bg-emerald-500";
    case "analyzing":
      return "bg-amber-400 animate-pulse";
    case "failed":
      return "bg-rose-500";
    case "ready":
    case "uploading":
      return "bg-zinc-400/70";
    default:
      return "bg-zinc-300/60";
  }
}

/**
 * VideoAnalysisViewer
 *
 * Renders a `match_videos` row's playback + analysis. Lifecycle:
 *
 * 1. While `status !== 'analyzed'`, show the live chunk strip driven
 *    by `useVideoProgress` (BE §3.4 + §5). For each completed chunk,
 *    callers can drill into per-chunk analyses (v1: just the strip).
 * 2. Once `status === 'analyzed'`, swap to the merged
 *    `get_video_analysis(videoId)` payload — summary, positions,
 *    scoring moments, technique tags, recommendations.
 *
 * Mirrors the vanilla-JS reference viewer at
 * `jr_be/scripts/test-video/viewer/app.js`. Port focuses on parity for
 * summary + timeline + technique tags; biomechanics is rendered as a
 * raw JSON dump in v1 (the BE has structured shape but the UX design
 * is deferred to feature-011).
 *
 * AI labels (jits-xfvd.18): the summary, position names, scoring moment
 * types and descriptions, technique tags and tips name moves, so only
 * platform admins see the tabs (`useShowAnalysisLabels`, default hidden).
 * Everyone else gets a neutral line and the key moment times.
 */
export function VideoAnalysisViewer({ videoId, videoSrc, title }: VideoAnalysisViewerProps) {
  const supabase = useMemo(() => createClient(), []);
  const progress = useVideoProgress(supabase, videoId);
  const showLabels = useShowAnalysisLabels(supabase);

  const [analysis, setAnalysis] = useState<VideoAnalysisPayload | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [resolvedVideoSrc, setResolvedVideoSrc] = useState<string | null>(videoSrc ?? null);

  // Resolve the playback URL if the caller didn't pass one.
  useEffect(() => {
    if (videoSrc) {
      setResolvedVideoSrc(videoSrc);
      return;
    }
    let cancelled = false;
    (async () => {
      // Shared wrapper signs normalized_path ?? storage_path (jits-8t0m): the
      // normalized MP4 is the only playable copy of a WebM upload on Safari.
      const res = await getMatchVideoSignedUrlResult(supabase, videoId, 60 * 60); // 1h
      if (!cancelled && res.ok && res.data) setResolvedVideoSrc(res.data);
    })();
    return () => { cancelled = true; };
  }, [supabase, videoId, videoSrc]);

  // Fetch the merged analysis once status flips to 'analyzed', or on mount
  // if we landed here after the merge already completed.
  const status = progress.data?.status;
  useEffect(() => {
    if (status !== "analyzed") return;
    let cancelled = false;
    setAnalysisLoading(true);
    setAnalysisError(null);
    (async () => {
      const { data, error } = await supabase.rpc("get_video_analysis", { p_video_id: videoId });
      if (cancelled) return;
      if (error) {
        setAnalysisError(error.message ?? "Failed to load analysis");
      } else {
        setAnalysis(data as unknown as VideoAnalysisPayload);
      }
      setAnalysisLoading(false);
    })();
    return () => { cancelled = true; };
  }, [supabase, videoId, status]);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">{title ?? "Match analysis"}</CardTitle>
        {progress.data && (
          <Badge variant={status === "analyzed" ? "default" : "secondary"}>
            {status ?? "loading"}
          </Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* Player */}
        <div className="aspect-video w-full overflow-hidden rounded-md bg-black">
          {resolvedVideoSrc ? (
            <video
              src={resolvedVideoSrc}
              controls
              playsInline
              preload="metadata"
              className="h-full w-full"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-zinc-400">
              Loading video…
            </div>
          )}
        </div>

        {/* Progress / chunk strip */}
        <ChunkStrip progress={progress.data} loading={progress.loading} showLabels={showLabels} />

        {/* Latest error message — if any */}
        {progress.data?.latest_error_message && (
          <div className="rounded-md border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-600">
            <strong className="font-semibold">Last error:</strong>{" "}
            {progress.data.latest_error_message}
          </div>
        )}

        {/* Merged analysis tabs */}
        {status === "analyzed" && (
          <AnalysisTabs payload={analysis} loading={analysisLoading} error={analysisError} showLabels={showLabels} />
        )}

        {/* Pre-analyzed state hint */}
        {status && status !== "analyzed" && !progress.loading && (
          <p className="text-xs text-muted-foreground">
            Analysis in progress. The merged report will appear here automatically once all chunks finish.
          </p>
        )}

        <RefreshFooter onClick={progress.refresh} rpcMissing={progress.rpcMissing} />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ChunkStrip({
  progress,
  loading,
  showLabels,
}: {
  progress: VideoProgress | null;
  loading: boolean;
  /** Admins and founders only: the analysis tier is an internal detail (spec jr_be 017 B2). */
  showLabels: boolean;
}) {
  if (loading && !progress) {
    return <div className="h-6 w-full animate-pulse rounded bg-muted" />;
  }
  if (!progress) return null;
  if (!progress.chunk_count || progress.chunks.length === 0) {
    // Pre-slicer state — show a single placeholder bar.
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <div className="h-2 flex-1 rounded bg-muted" />
        <span>waiting for slicer…</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-2 w-full overflow-hidden rounded">
        {progress.chunks.map((c) => (
          <div
            key={c.chunk_id}
            title={`#${c.idx}  ${formatTime(c.start_s)}-${formatTime(c.end_s)}  [${c.status}]`}
            className={cn("h-full flex-1 border-r border-background last:border-r-0", chunkBgClass(c.status))}
          />
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground">
        <span>
          {progress.chunks_completed}/{progress.chunk_count ?? "?"} chunks done
          {progress.failed_chunk_count > 0 ? ` • ${progress.failed_chunk_count} failed` : ""}
        </span>
        {showLabels && progress.requested_tier ? <span>{progress.requested_tier}</span> : null}
      </div>
    </div>
  );
}

function RefreshFooter({ onClick, rpcMissing }: { onClick: () => void; rpcMissing: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
      <span>
        {rpcMissing ? "Realtime-only (RPC pending)" : "Live"}
      </span>
      <Button variant="ghost" size="sm" onClick={onClick}>
        Refresh
      </Button>
    </div>
  );
}

function AnalysisTabs({
  payload,
  loading,
  error,
  showLabels,
}: {
  payload: VideoAnalysisPayload | null;
  loading: boolean;
  error: string | null;
  showLabels: boolean;
}) {
  if (error) {
    return (
      <p className="rounded border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
        {error}
      </p>
    );
  }
  if (loading || !payload) {
    return <div className="h-32 w-full animate-pulse rounded bg-muted" />;
  }
  const analysis = payload.analysis;
  if (!analysis) {
    return <p className="text-sm text-muted-foreground">No analysis available yet.</p>;
  }

  if (isNoMatch(analysis)) {
    return (
      <NoMatchState
        reason={toNoMatchReason(false, analysis.no_match_reason)}
        tips={(Array.isArray(analysis.recommendations) ? analysis.recommendations : [])
          .map(recommendationText)
          .filter((t) => t !== "")}
      />
    );
  }

  const positions = analysis.positions ?? [];
  const moments = analysis.scoring_moments ?? [];
  const recs = (Array.isArray(analysis.recommendations) ? analysis.recommendations : []).filter(
    (r) => recommendationText(r) !== "",
  );
  const tags = payload.technique_tags ?? [];

  if (!showLabels) return <NeutralAnalysis moments={moments} />;

  return (
    <Tabs defaultValue="summary" className="w-full">
      {/* Owner request 2026-12-09: AI insight shown only because the viewer is an admin or founder says so. */}
      <Badge variant="outline" data-testid="analysis-admin-tag" title={ADMIN_TAG_TITLE} aria-label={ADMIN_TAG_TITLE} className="mb-2 font-mono uppercase tracking-wider">
        ADMIN
      </Badge>
      <TabsList>
        <TabsTrigger value="summary">Summary</TabsTrigger>
        <TabsTrigger value="timeline">Timeline ({positions.length})</TabsTrigger>
        <TabsTrigger value="techniques">Techniques ({tags.length})</TabsTrigger>
        <TabsTrigger value="recommendations">Tips ({recs.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="summary" className="space-y-3 pt-3">
        {analysis.summary
          ? analysis.summary.split(/\n\n+/).map((p, i) => (
              <p key={i} className="text-sm leading-relaxed">{p.trim()}</p>
            ))
          : <p className="text-sm text-muted-foreground">No summary.</p>}
        <div className="flex flex-wrap gap-1 pt-2">
          {analysis.model_used && <Badge variant="outline">model: {analysis.model_used}</Badge>}
          {analysis.analysis_tier && <Badge variant="outline">tier: {analysis.analysis_tier}</Badge>}
          {analysis.merge_strategy && <Badge variant="outline">{analysis.merge_strategy}</Badge>}
          {analysis.source_chunk_count != null && (
            <Badge variant="outline">{analysis.source_chunk_count} chunks</Badge>
          )}
          {analysis.dedup_dropped_count != null && analysis.dedup_dropped_count > 0 && (
            <Badge variant="outline">dedup: -{analysis.dedup_dropped_count}</Badge>
          )}
          {analysis.tokens_used != null && (
            <Badge variant="outline">{analysis.tokens_used.toLocaleString()} tokens</Badge>
          )}
        </div>
      </TabsContent>

      <TabsContent value="timeline" className="space-y-3 pt-3">
        <PositionBar positions={positions} moments={moments} />
        <ul className="space-y-1.5">
          {moments.map((m, i) => (
            <li key={i} className="flex items-baseline gap-2 text-sm">
              <span className="w-12 font-mono text-xs text-muted-foreground">
                {formatTime(m.timestamp_s)}
              </span>
              <span className="font-medium">{m.type ?? "event"}</span>
              <span className="text-muted-foreground">{m.description}</span>
            </li>
          ))}
          {moments.length === 0 && (
            <li className="text-sm text-muted-foreground">No scoring moments recorded.</li>
          )}
        </ul>
      </TabsContent>

      <TabsContent value="techniques" className="pt-3">
        {tags.length === 0 ? (
          <p className="text-sm text-muted-foreground">No technique tags.</p>
        ) : (
          <ul className="space-y-1.5">
            {tags.map((t) => (
              <li key={t.id} className="flex items-baseline gap-2 text-sm">
                <span className="w-16 font-mono text-xs text-muted-foreground">
                  {formatTime(t.timestamp_start)}
                  {t.timestamp_end != null ? `-${formatTime(t.timestamp_end)}` : ""}
                </span>
                <Badge variant="outline">{t.category ?? "tag"}</Badge>
                <span className="font-medium">{t.technique_name}</span>
                {t.confidence != null && (
                  <span className="ml-auto text-xs text-muted-foreground">
                    {Math.round(t.confidence * 100)}%
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </TabsContent>

      <TabsContent value="recommendations" className="space-y-2 pt-3">
        {recs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recommendations.</p>
        ) : (
          recs.map((r, i) => (
            <div key={i} className="rounded border border-border bg-muted/40 p-2 text-sm">
              {r.category && <Badge className="mb-1" variant="outline">{r.category}</Badge>}
              <p>{recommendationText(r)}</p>
            </div>
          ))
        )}
      </TabsContent>
    </Tabs>
  );
}

/**
 * The non-admin view of a finished analysis (jits-xfvd.18): no AI wording,
 * just that it is done and when the key moments happen.
 */
function NeutralAnalysis({ moments }: { moments: ScoringMoment[] }) {
  const times = moments
    .map((m) => m.timestamp_s)
    .filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t >= 0)
    .sort((a, b) => a - b);
  return (
    <div data-testid="analysis-neutral" className="space-y-2">
      <p className="text-sm">Analysis complete.</p>
      {times.length > 0 && (
        <ul data-testid="analysis-moment-times" aria-label="Key moments" className="flex flex-wrap gap-2">
          {times.map((t, i) => (
            <li key={i} className="font-mono text-xs tabular-nums text-muted-foreground">
              {formatTime(t)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The video shows no jiu-jitsu (jr_be-0qf): say so plainly, with the model's
 * reason as plain text and any camera / setup tips, instead of empty
 * timeline, technique and scoring tabs. Neutral, not an error.
 */
function NoMatchState({ reason, tips }: { reason: string | null; tips: string[] }) {
  return (
    <div data-testid="analysis-no-match" className="space-y-2 rounded-md border border-border bg-muted/40 p-4">
      <p className="font-heading text-sm font-semibold">{NO_MATCH_COPY.title}</p>
      <p data-testid="analysis-no-match-reason" className="text-sm text-muted-foreground">
        {reason ?? NO_MATCH_COPY.fallbackReason}
      </p>
      <p className="text-xs text-muted-foreground">{NO_MATCH_COPY.explainer}</p>
      {tips.length > 0 && (
        <div data-testid="analysis-no-match-tips" className="space-y-1 pt-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {NO_MATCH_COPY.tipsHeading}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {tips.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function PositionBar({
  positions,
  moments,
}: {
  positions: PositionEntry[];
  moments: ScoringMoment[];
}) {
  if (positions.length === 0) return null;
  const last = positions[positions.length - 1];
  const total = Math.max((last?.timestamp_s ?? 0) + (last?.duration_s ?? 0), 1);
  return (
    <div className="relative h-6 w-full overflow-hidden rounded bg-muted">
      {positions.map((p, i) => {
        const left = ((p.timestamp_s ?? 0) / total) * 100;
        const width = ((p.duration_s ?? 1) / total) * 100;
        return (
          <div
            key={i}
            title={`${p.position ?? "unknown"} (${formatTime(p.timestamp_s)})`}
            className="absolute top-0 h-full bg-primary/70"
            style={{ left: `${left}%`, width: `${width}%`, opacity: 0.4 + (i % 5) * 0.1 }}
          >
            <span className="ml-1 truncate text-[9px] text-white">{p.position}</span>
          </div>
        );
      })}
      {moments.map((m, i) => {
        const left = ((m.timestamp_s ?? 0) / total) * 100;
        return (
          <div
            key={`m${i}`}
            title={`${m.type ?? "event"}: ${m.description ?? ""}`}
            className="absolute top-0 h-full w-0.5 bg-rose-500"
            style={{ left: `${left}%` }}
          />
        );
      })}
    </div>
  );
}
