'use client';

import React, { useMemo } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { analyzeRetention } from '@/engine/retention';
import { DistillProject } from '@/engine/types';

interface RetentionBarProps {
  project: DistillProject;
  onJumpMs: (ms: number, beatId: string) => void;
  onAutoFix: () => void;
}

export const RetentionBar: React.FC<RetentionBarProps> = ({
  project,
  onJumpMs,
  onAutoFix,
}) => {
  const report = useMemo(() => analyzeRetention(project), [project]);
  const totalMs = Math.max(
    1,
    report.segments.length > 0 ? report.segments[report.segments.length - 1].endMs : 1
  );

  const scoreColor =
    report.score >= 85
      ? 'text-emerald-400 bg-emerald-500/15 border-emerald-500/40'
      : report.score >= 65
        ? 'text-amber-300 bg-amber-500/15 border-amber-500/40'
        : 'text-rose-300 bg-rose-500/15 border-rose-500/40';

  return (
    <div className="bg-[#0D111A] border border-slate-800/80 rounded-2xl p-3.5 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Activity className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Retention Pacing Heatmap
          </span>
          <span
            data-testid="retention-score"
            className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full border ${scoreColor}`}
          >
            {report.score}/100
          </span>
          <span className="text-[11px] font-mono text-slate-400 hidden md:inline">
            Avg visual beat: every {report.avgEventIntervalSec}s (target ≤ {report.maxStaticSec}s)
          </span>
        </div>

        {report.issues.length > 0 ? (
          <button
            data-testid="auto-fix"
            onClick={onAutoFix}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition shadow-md shadow-amber-500/20"
          >
            <Sparkles className="w-3.5 h-3.5" />
            1-Click Auto-Fix ({report.issues.length} dead {report.issues.length === 1 ? 'zone' : 'zones'})
          </button>
        ) : (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="w-4 h-4" /> Crisp YouTube pacing!
          </div>
        )}
      </div>

      {/* Color-coded timeline bar */}
      <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-900 border border-slate-800">
        {report.segments.map((seg, i) => {
          const widthPct = Math.max(1.5, ((seg.endMs - seg.startMs) / totalMs) * 100);
          const bg =
            seg.status === 'dead'
              ? 'bg-rose-500 hover:bg-rose-400'
              : seg.status === 'warn'
                ? 'bg-amber-400 hover:bg-amber-300'
                : 'bg-emerald-500/80 hover:bg-emerald-400';
          return (
            <button
              key={i}
              onClick={() => onJumpMs(seg.startMs, seg.beatId)}
              style={{ width: `${widthPct}%` }}
              title={`${(seg.startMs / 1000).toFixed(1)}s – ${(seg.endMs / 1000).toFixed(1)}s (${seg.status})`}
              className={`h-full border-r border-slate-950/60 transition cursor-pointer ${bg}`}
            />
          );
        })}
      </div>

      {/* Warning chips */}
      {report.issues.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {report.issues.slice(0, 3).map((iss) => (
            <button
              key={iss.id}
              onClick={() => onJumpMs(iss.startMs, iss.beatId)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200 hover:bg-rose-500/20 transition"
            >
              <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
              <span className="font-mono text-rose-300">{(iss.startMs / 1000).toFixed(1)}s:</span>
              <span className="truncate max-w-[320px]">{iss.message}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
