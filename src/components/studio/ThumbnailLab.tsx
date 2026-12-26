'use client';

import React, { useRef } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { computeTimeline, formatDuration } from '@/engine/motion';
import { STYLE_PACKS } from '@/engine/themes';
import { DistillProject, ThumbnailConfig } from '@/engine/types';

interface ThumbnailLabProps {
  project: DistillProject;
  onUpdate: (partial: Partial<ThumbnailConfig>) => void;
}

const HEADLINE_FONT = 'system-ui, -apple-system, sans-serif';
/** Room for headlines before each layout's artwork, on the 1280px canvas */
const HEADLINE_MAX_WIDTH: Record<ThumbnailConfig['variant'], number> = {
  'bold-left': 576, // x 84-660
  'split-evidence': 542,
  'center-stamp': 980,
};

let measureCtx: CanvasRenderingContext2D | null | undefined;

/** The largest size, up to `size`, at which a headline fits in `maxWidth`. */
function fitFontSize(line: string, size: number, weight: number, maxWidth: number): number {
  if (typeof document === 'undefined') return size;
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return size;
  measureCtx.font = `${weight} ${size}px ${HEADLINE_FONT}`;
  const { width } = measureCtx.measureText(line);
  // System fonts get slightly wider, relative to their size, as they shrink.
  return width > maxWidth ? Math.floor((size * maxWidth * 0.97) / width) : size;
}

export const ThumbnailLab: React.FC<ThumbnailLabProps> = ({ project, onUpdate }) => {
  const pack = STYLE_PACKS[project.stylePack] ?? STYLE_PACKS['luminous-dark'];
  const thumb = project.thumbnail;
  const svgRef = useRef<SVGSVGElement>(null);
  const maxWidth = HEADLINE_MAX_WIDTH[thumb.variant];
  const { totalMs } = computeTimeline(project.beats, project.fps);

  const downloadPng = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, 1280, 720);
        const a = document.createElement('a');
        a.download = `${project.id}-thumbnail.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const renderThumbSvg = (refProp?: React.RefObject<SVGSVGElement | null>) => (
    <svg
      ref={refProp}
      viewBox="0 0 1280 720"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 12 }}
    >
      <rect width="1280" height="720" fill={pack.bg} />
      <defs>
        <pattern id="thumbDots" width="32" height="32" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1.5" fill={pack.gridColor} />
        </pattern>
      </defs>
      <rect width="1280" height="720" fill="url(#thumbDots)" />

      {/* Decorative visual metaphor on right / background */}
      {thumb.variant === 'bold-left' && (
        <g>
          <circle cx="990" cy="360" r="220" fill={pack.accent} opacity="0.14" />
          <circle cx="990" cy="360" r="155" fill="none" stroke={pack.accent} strokeWidth="6" strokeDasharray="16 12" />
          <circle cx="990" cy="360" r="95" fill={pack.surface} stroke={pack.accentSecondary} strokeWidth="6" />
          <path d="M990 295 C990 295 950 342 950 368 C950 392 968 410 990 410 C1012 410 1030 392 1030 368 C1030 342 990 295 990 295 Z" fill={pack.accent} />
          <line x1="705" y1="360" x2="757" y2="360" stroke={pack.accentSecondary} strokeWidth="10" strokeLinecap="round" />
          <polygon points="757,342 790,360 757,378" fill={pack.accentSecondary} />
        </g>
      )}

      {thumb.variant === 'split-evidence' && (
        <g>
          <rect x="650" y="90" width="540" height="540" rx="28" fill={pack.surface} stroke={pack.border} strokeWidth="4" />
          <polyline points="710,510 830,430 950,460 1120,210" fill="none" stroke={pack.accent} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="1120" cy="210" r="18" fill={pack.danger} />
          <rect x="710" y="145" width="220" height="22" rx="6" fill={pack.accentSecondary} opacity="0.7" />
          <rect x="710" y="185" width="320" height="16" rx="6" fill={pack.muted} opacity="0.45" />
        </g>
      )}

      {thumb.variant === 'center-stamp' && (
        <g>
          <rect x="110" y="95" width="1060" height="530" rx="34" fill={pack.surface} stroke={pack.accent} strokeWidth="6" />
        </g>
      )}

      {/* Badge */}
      {thumb.badge && (
        <g>
          <rect
            x={thumb.variant === 'center-stamp' ? 500 : 84}
            y={thumb.variant === 'center-stamp' ? 140 : 108}
            width="280"
            height="48"
            rx="24"
            fill={pack.accentSecondary}
          />
          <text
            x={thumb.variant === 'center-stamp' ? 640 : 224}
            y={thumb.variant === 'center-stamp' ? 172 : 140}
            textAnchor="middle"
            fill="#090D16"
            fontSize="24"
            fontWeight="800"
            fontFamily="monospace"
          >
            {thumb.badge.toUpperCase()}
          </text>
        </g>
      )}

      {/* Bold High-CTR Stacked Headlines */}
      <text
        x={thumb.variant === 'center-stamp' ? 640 : 84}
        y={thumb.variant === 'center-stamp' ? 320 : 300}
        textAnchor={thumb.variant === 'center-stamp' ? 'middle' : 'start'}
        fill={pack.text}
        fontSize={fitFontSize(thumb.topLine, 128, 900, maxWidth)}
        fontWeight="900"
        fontFamily={HEADLINE_FONT}
      >
        {thumb.topLine}
      </text>
      <text
        x={thumb.variant === 'center-stamp' ? 640 : 84}
        y={thumb.variant === 'center-stamp' ? 450 : 440}
        textAnchor={thumb.variant === 'center-stamp' ? 'middle' : 'start'}
        fill={pack.accent}
        fontSize={fitFontSize(thumb.accentLine, 136, 900, maxWidth)}
        fontWeight="900"
        fontFamily={HEADLINE_FONT}
      >
        {thumb.accentLine}
      </text>
      {thumb.bottomLine && (
        <text
          x={thumb.variant === 'center-stamp' ? 640 : 84}
          y={thumb.variant === 'center-stamp' ? 555 : 565}
          textAnchor={thumb.variant === 'center-stamp' ? 'middle' : 'start'}
          fill={pack.text}
          fontSize={fitFontSize(thumb.bottomLine, 74, 800, maxWidth)}
          fontWeight="800"
          fontFamily={HEADLINE_FONT}
          opacity="0.92"
        >
          {thumb.bottomLine}
        </text>
      )}
    </svg>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-100">Thumbnail A/B Lab</h3>
          <p className="text-xs text-slate-400">
            Test 3 high-CTR minimalist layouts and verify mobile feed readability.
          </p>
        </div>
        <button
          data-testid="download-thumbnail"
          onClick={downloadPng}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition"
        >
          <Download className="w-3.5 h-3.5" /> PNG (1280×720)
        </button>
      </div>

      {/* Live Master Thumbnail */}
      <div className="border border-slate-700/80 rounded-xl overflow-hidden shadow-xl">
        {renderThumbSvg(svgRef)}
      </div>

      {/* Variant switcher */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { id: 'bold-left', label: 'Bold Left' },
            { id: 'split-evidence', label: 'Split Evidence' },
            { id: 'center-stamp', label: 'Center Stamp' },
          ] as const
        ).map((v) => (
          <button
            key={v.id}
            onClick={() => onUpdate({ variant: v.id })}
            className={`py-2 rounded-lg text-xs font-bold border transition ${
              thumb.variant === v.id
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Text inputs */}
      <div className="grid grid-cols-2 gap-2.5">
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-400">
          Top Line (White)
          <input
            value={thumb.topLine}
            onChange={(e) => onUpdate({ topLine: e.target.value })}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-bold"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-400">
          Accent Word (Hero Color)
          <input
            value={thumb.accentLine}
            onChange={(e) => onUpdate({ accentLine: e.target.value })}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-amber-300 font-bold"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-400">
          Bottom Line (Optional)
          <input
            value={thumb.bottomLine ?? ''}
            onChange={(e) => onUpdate({ bottomLine: e.target.value })}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-400">
          Badge Tag
          <input
            value={thumb.badge ?? ''}
            onChange={(e) => onUpdate({ badge: e.target.value })}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-cyan-300 font-mono"
          />
        </label>
      </div>

      {/* Realistic YouTube Mobile Feed Simulator */}
      <div className="mt-2 p-3.5 rounded-2xl bg-[#0B0E14] border border-slate-800">
        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-slate-400 mb-3">
          <Smartphone className="w-3.5 h-3.5 text-amber-400" /> YOUTUBE MOBILE FEED SIMULATOR (REAL SIZE CHECK)
        </div>
        <div className="max-w-[310px] mx-auto bg-[#0F0F0F] rounded-xl overflow-hidden border border-slate-800">
          <div className="relative">
            {renderThumbSvg()}
            <span
              data-testid="feed-duration"
              className="absolute bottom-1.5 right-1.5 bg-black/85 text-white text-[10px] font-mono px-1.5 py-0.5 rounded"
            >
              {formatDuration(totalMs)}
            </span>
          </div>
          <div className="p-2.5 flex gap-2.5">
            <div className="w-8 h-8 rounded-full bg-amber-500/20 border border-amber-500/50 shrink-0 flex items-center justify-center text-[11px] font-black text-amber-400">
              {project.brand.nameLeft.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white leading-snug line-clamp-2">
                {project.title}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {project.brand.nameLeft}
                {project.brand.nameRight} • 142K views • 2 days ago
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
