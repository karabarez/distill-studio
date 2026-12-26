'use client';

import React, { useMemo } from 'react';
import { clamp, easeOutCubic, findWordOffsetMs, interpolate, spring } from '../motion';
import { sanitizeSvg } from '../sanitizeSvg';
import { takeawayText } from '../storyboardPrimitives';
import { StylePack } from '../themes';
import { PrimitiveType, WordTimestamp } from '../types';

export interface PrimitiveRenderContext {
  localFrame: number;
  fps: number;
  durationFrames: number;
  isVertical: boolean;
  pack: StylePack;
  words: WordTimestamp[];
  beatStartMs: number;
  /** The beat's narration, for visuals that can fall back to it */
  script?: string;
  props: Record<string, unknown>;
}

const str = (v: unknown, fallback: string) =>
  typeof v === 'string' && v.trim() ? v : fallback;
const num = (v: unknown, fallback: number) =>
  typeof v === 'number' && !Number.isNaN(v) ? v : fallback;

/* ============================================================================
 * 1. ArticleHighlight (Vox / Johnny Harris textured clipping + marker sweep)
 * ============================================================================ */
const ArticleHighlightPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  props,
}) => {
  const source = str(props.source, 'EDITORIAL REPORT');
  const date = str(props.date, '2026');
  const headline = str(props.headline, 'Key Evidence Headline');
  const body = str(props.body, 'Paste any quote or article excerpt to highlight key phrases.');
  const highlight = str(props.highlight, '');

  const cardPop = spring({ frame: localFrame, fps, damping: 16, stiffness: 160 });
  const sweepProgress = interpolate(localFrame, [Math.round(fps * 0.7), Math.round(fps * 1.6)], [0, 1], {
    easing: easeOutCubic,
  });

  const renderHighlightedBody = () => {
    if (!highlight) return body;
    const idx = body.toLowerCase().indexOf(highlight.toLowerCase());
    if (idx === -1) return body;
    const before = body.slice(0, idx);
    const match = body.slice(idx, idx + highlight.length);
    const after = body.slice(idx + highlight.length);
    return (
      <>
        {before}
        <span
          style={{
            position: 'relative',
            display: 'inline',
            padding: '2px 6px',
            borderRadius: 6,
            backgroundImage: `linear-gradient(90deg, ${pack.highlightBg} 0%, ${pack.highlightBg} ${Math.round(
              sweepProgress * 100
            )}%, transparent ${Math.round(sweepProgress * 100)}%)`,
            fontWeight: 800,
          }}
        >
          {match}
        </span>
        {after}
      </>
    );
  };

  return (
    <div
      style={{
        width: isVertical ? 900 : 1240,
        padding: isVertical ? '48px 44px' : '54px 64px',
        borderRadius: 24,
        backgroundColor: pack.surface,
        border: `2.5px solid ${pack.border}`,
        boxShadow: pack.isLight
          ? '0 24px 60px rgba(22, 24, 29, 0.12), 8px 8px 0 rgba(22, 24, 29, 0.08)'
          : '0 28px 70px rgba(0, 0, 0, 0.55)',
        transform: `scale(${0.92 + 0.08 * cardPop}) rotate(${(1 - cardPop) * -1.4}deg)`,
        opacity: cardPop,
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
      }}
    >
      {/* Masthead strip */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: `2px solid ${pack.border}`,
          paddingBottom: 16,
          fontFamily: pack.monoFont,
          fontSize: isVertical ? 22 : 20,
          fontWeight: 700,
          letterSpacing: '0.14em',
          color: pack.accent,
        }}
      >
        <span>{source}</span>
        <span style={{ color: pack.muted }}>{date}</span>
      </div>

      {/* Editorial headline */}
      <div
        style={{
          fontFamily: pack.displayFont,
          fontSize: isVertical ? 48 : 52,
          fontWeight: 800,
          lineHeight: 1.12,
          letterSpacing: '-0.025em',
          color: pack.text,
        }}
      >
        {headline}
      </div>

      {/* Highlighted excerpt */}
      <div
        style={{
          fontFamily: pack.displayFont,
          fontSize: isVertical ? 34 : 32,
          lineHeight: 1.48,
          color: pack.text,
          opacity: 0.9,
        }}
      >
        {renderHighlightedBody()}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. VectorMap (Johnny Harris / PolyMatter stylized world map + animated arcs)
 * ============================================================================ */
interface MapNode {
  name: string;
  x: number;
  y: number;
}

const VectorMapPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  props,
}) => {
  const title = str(props.title, 'GLOBAL ROUTE MAP');
  const callout = str(props.callout, '');
  const rawPts = Array.isArray(props.points) ? (props.points as MapNode[]) : [];
  const points: MapNode[] =
    rawPts.length >= 2
      ? rawPts
      : [
          { name: 'LONDON', x: 499, y: 108 },
          { name: 'SUEZ', x: 591, y: 173 },
          { name: 'SINGAPORE', x: 788, y: 252 },
        ];

  const routeProgress = interpolate(localFrame, [8, Math.round(fps * 2.4)], [0, 1], {
    easing: easeOutCubic,
  });

  // Stylized clean minimalist continent vector silhouettes (1000x500 viewBox)
  const continents = [
    'M120 95 L255 82 L310 140 L270 210 L215 225 L165 170 Z', // North America
    'M275 245 L355 260 L395 340 L345 430 L300 415 L285 320 Z', // South America
    'M475 85 L590 78 L605 135 L540 152 L480 142 Z', // Europe
    'M480 162 L588 168 L628 245 L580 375 L525 380 L488 265 Z', // Africa
    'M602 82 L880 90 L910 185 L820 245 L705 225 L625 180 Z', // Asia
    'M820 315 L930 310 L950 385 L850 392 Z', // Australia
  ];

  return (
    <div
      style={{
        width: isVertical ? 940 : 1420,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 24,
      }}
    >
      <div
        style={{
          fontFamily: pack.monoFont,
          fontSize: isVertical ? 26 : 22,
          fontWeight: 700,
          letterSpacing: '0.18em',
          color: pack.accent,
        }}
      >
        {title}
      </div>

      <div
        style={{
          width: '100%',
          borderRadius: 26,
          backgroundColor: pack.surface,
          border: `2.5px solid ${pack.border}`,
          padding: 20,
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
        }}
      >
        <svg viewBox="0 0 1000 470" style={{ width: '100%', height: 'auto', display: 'block' }}>
          {/* Latitude/longitude lines */}
          {[90, 180, 270, 360].map((y) => (
            <line
              key={y}
              x1="20"
              y1={y}
              x2="980"
              y2={y}
              stroke={pack.gridColor}
              strokeDasharray="6 8"
            />
          ))}
          {[160, 320, 480, 640, 800].map((x) => (
            <line
              key={x}
              x1={x}
              y1="20"
              x2={x}
              y2="450"
              stroke={pack.gridColor}
              strokeDasharray="6 8"
            />
          ))}

          {/* Continents */}
          {continents.map((d, i) => (
            <path
              key={i}
              d={d}
              fill={pack.surfaceAlt}
              stroke={pack.border}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          ))}

          {/* Animated connecting route arcs */}
          {points.slice(0, -1).map((from, idx) => {
            const to = points[idx + 1];
            const segCount = points.length - 1;
            const segT = clamp(routeProgress * segCount - idx, 0, 1);
            const mx = (from.x + to.x) / 2;
            const my = Math.min(from.y, to.y) - 55;
            const pathD = `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;
            return (
              <g key={idx}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={pack.accentSecondary}
                  strokeWidth="4.5"
                  strokeDasharray="800"
                  strokeDashoffset={800 * (1 - segT)}
                  strokeLinecap="round"
                />
                {segT > 0.05 && segT < 1 && (
                  <circle
                    cx={
                      (1 - segT) * (1 - segT) * from.x +
                      2 * (1 - segT) * segT * mx +
                      segT * segT * to.x
                    }
                    cy={
                      (1 - segT) * (1 - segT) * from.y +
                      2 * (1 - segT) * segT * my +
                      segT * segT * to.y
                    }
                    r="8"
                    fill={pack.accent}
                  />
                )}
              </g>
            );
          })}

          {/* Pin drops */}
          {points.map((pt, idx) => {
            const pinPop = spring({
              frame: Math.max(0, localFrame - idx * 10),
              fps,
              damping: 14,
              stiffness: 180,
            });
            const pulse = 1 + 0.35 * Math.sin(localFrame * 0.14 + idx);
            return (
              <g key={pt.name} opacity={pinPop}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={14 * pulse}
                  fill="none"
                  stroke={pack.accent}
                  strokeWidth="2"
                  opacity={0.5}
                />
                <circle cx={pt.x} cy={pt.y} r="7.5" fill={pack.accent} />
                <rect
                  x={pt.x - 52}
                  y={pt.y + 14}
                  width="104"
                  height="24"
                  rx="6"
                  fill={pack.bg}
                  stroke={pack.border}
                  strokeWidth="1.5"
                />
                <text
                  x={pt.x}
                  y={pt.y + 30}
                  textAnchor="middle"
                  fill={pack.text}
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {pt.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {callout && (
        <div
          style={{
            padding: '12px 28px',
            borderRadius: 999,
            backgroundColor: pack.surfaceAlt,
            border: `2px solid ${pack.accent}`,
            fontFamily: pack.monoFont,
            fontSize: isVertical ? 24 : 21,
            fontWeight: 700,
            color: pack.accent,
          }}
        >
          {callout}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. LiveChart (Animated Line or Bar chart with crisp values)
 * ============================================================================ */
interface ChartPoint {
  label: string;
  value: number;
}

const LiveChartPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  props,
}) => {
  const title = str(props.title, 'DATA TREND');
  const unit = str(props.unit, '');
  const chartStyle = str(props.chartStyle, 'bar');
  const rawPts = Array.isArray(props.points) ? (props.points as ChartPoint[]) : [];
  const points: ChartPoint[] =
    rawPts.length >= 2
      ? rawPts
      : [
          { label: '2021', value: 25 },
          { label: '2022', value: 55 },
          { label: '2023', value: 90 },
          { label: '2024', value: 140 },
        ];

  const maxVal = Math.max(...points.map((p) => Math.abs(p.value)), 1);
  const drawT = interpolate(localFrame, [6, Math.round(fps * 1.8)], [0, 1], {
    easing: easeOutCubic,
  });

  const W = 900;
  const H = 390;
  const padX = 76;
  const padY = 48;

  const coords = points.map((p, i) => ({
    ...p,
    x: padX + (i / Math.max(1, points.length - 1)) * (W - padX * 2),
    y: H - padY - (Math.max(0, p.value) / maxVal) * (H - padY * 2),
  }));

  const polyPath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');

  return (
    <div
      style={{
        width: isVertical ? 920 : 1280,
        padding: isVertical ? '40px 36px' : '44px 56px',
        borderRadius: 28,
        backgroundColor: pack.surface,
        border: `2.5px solid ${pack.border}`,
        boxShadow: '0 24px 60px rgba(0,0,0,0.28)',
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
      }}
    >
      <div
        style={{
          fontFamily: pack.monoFont,
          fontSize: isVertical ? 26 : 22,
          fontWeight: 700,
          letterSpacing: '0.16em',
          color: pack.accent,
        }}
      >
        {title}
      </div>

      {chartStyle === 'line' ? (
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
          {[0.25, 0.5, 0.75, 1].map((r) => {
            const y = H - padY - r * (H - padY * 2);
            return <line key={r} x1={padX} y1={y} x2={W - padX} y2={y} stroke={pack.gridColor} />;
          })}
          <path
            d={polyPath}
            fill="none"
            stroke={pack.accent}
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="1600"
            strokeDashoffset={1600 * (1 - drawT)}
          />
          {coords.map((c, i) => {
            const show = drawT >= i / Math.max(1, coords.length - 1) - 0.05;
            return (
              <g key={c.label} opacity={show ? 1 : 0.15}>
                <circle cx={c.x} cy={c.y} r="9" fill={pack.accent} stroke={pack.surface} strokeWidth="3" />
                <text
                  x={c.x}
                  y={c.y - 18}
                  textAnchor="middle"
                  fill={pack.text}
                  fontSize="20"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  {unit === '$' ? `$${c.value}` : `${c.value}${unit}`}
                </text>
                <text
                  x={c.x}
                  y={H - 12}
                  textAnchor="middle"
                  fill={pack.muted}
                  fontSize="18"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {c.label}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            height: 340,
            gap: 24,
            paddingTop: 32,
          }}
        >
          {points.map((pt, i) => {
            const p = spring({
              frame: Math.max(0, localFrame - i * 6),
              fps,
              damping: 15,
              stiffness: 140,
            });
            const pct = clamp((pt.value / maxVal) * 100, 6, 100) * p;
            const isLast = i === points.length - 1;
            return (
              <div
                key={pt.label}
                style={{
                  flex: 1,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div
                  style={{
                    fontFamily: pack.monoFont,
                    fontSize: isVertical ? 24 : 22,
                    fontWeight: 800,
                    color: isLast ? pack.accent : pack.text,
                  }}
                >
                  {unit === '$' ? `$${Math.round(pt.value * p)}` : `${Math.round(pt.value * p)}${unit}`}
                </div>
                <div
                  style={{
                    width: '72%',
                    height: `${pct}%`,
                    borderRadius: '14px 14px 4px 4px',
                    backgroundColor: isLast ? pack.accent : pack.accentSecondary,
                    boxShadow: isLast ? `0 0 30px ${pack.accent}55` : 'none',
                  }}
                />
                <div
                  style={{
                    fontFamily: pack.monoFont,
                    fontSize: isVertical ? 22 : 19,
                    fontWeight: 700,
                    color: pack.muted,
                  }}
                >
                  {pt.label}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. ParticleSim (Primer-style live deterministic agent simulation)
 * ============================================================================ */
const ParticleSimPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  words,
  beatStartMs,
  props,
}) => {
  const mode = str(props.mode, 'ring-traffic');
  const title = str(props.title, 'LIVE SYSTEM SIMULATION');
  const subtitle = str(props.subtitle, 'DETERMINISTIC AGENT MODEL');
  const agentCount = clamp(num(props.agentCount, 36), 12, 60);
  const triggerWord = str(props.triggerWord, '');

  const triggerMs = triggerWord
    ? findWordOffsetMs(words, triggerWord, beatStartMs, 1800)
    : 1800;
  const triggerF = Math.round((triggerMs / 1000) * fps);
  const postTriggerSec = Math.max(0, (localFrame - triggerF) / fps);
  const tSec = localFrame / fps;

  return (
    <div
      style={{
        width: isVertical ? 920 : 1260,
        padding: isVertical ? '38px 34px' : '40px 52px',
        borderRadius: 28,
        backgroundColor: pack.surface,
        border: `2.5px solid ${pack.border}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 20,
      }}
    >
      <div style={{ textAlign: 'center' }}>
        <div
          style={{
            fontFamily: pack.monoFont,
            fontSize: isVertical ? 26 : 22,
            fontWeight: 700,
            letterSpacing: '0.16em',
            color: pack.accent,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontFamily: pack.monoFont,
            fontSize: 18,
            color: pack.muted,
            marginTop: 6,
          }}
        >
          {subtitle}
        </div>
      </div>

      {mode === 'ring-traffic' ? (
        <svg viewBox="0 0 640 420" style={{ width: '100%', maxHeight: 430 }}>
          {/* Circular highway track */}
          <circle
            cx="320"
            cy="210"
            r="165"
            fill="none"
            stroke={pack.border}
            strokeWidth="36"
          />
          <circle
            cx="320"
            cy="210"
            r="165"
            fill="none"
            stroke={pack.gridColor}
            strokeWidth="2"
            strokeDasharray="10 10"
          />

          {/* Orbiting car agents with backward-propagating red shockwave */}
          {Array.from({ length: agentCount }).map((_, i) => {
            const baseAngle = (i / agentCount) * Math.PI * 2 + tSec * 0.65;
            // Backward-moving phantom jam angle after triggerF
            const waveAngle = (0.3 - postTriggerSec * 0.85) % (Math.PI * 2);
            const rawDiff = Math.atan2(
              Math.sin(baseAngle - waveAngle),
              Math.cos(baseAngle - waveAngle)
            );
            const inJam = postTriggerSec > 0 ? Math.exp(-(rawDiff * rawDiff) / 0.24) : 0;
            const bunchedAngle = baseAngle - inJam * 0.28 * Math.min(1, postTriggerSec * 0.9);
            const x = 320 + Math.cos(bunchedAngle) * 165;
            const y = 210 + Math.sin(bunchedAngle) * 165;
            const braking = inJam > 0.42;

            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={braking ? 9.5 : 7}
                fill={braking ? pack.danger : pack.accentSecondary}
              />
            );
          })}

          {/* Center live readout */}
          <text
            x="320"
            y="202"
            textAnchor="middle"
            fill={postTriggerSec > 0 ? pack.danger : pack.success}
            fontSize="26"
            fontWeight="800"
            fontFamily="monospace"
          >
            {postTriggerSec > 0 ? 'PHANTOM JAM WAVE' : 'SMOOTH FLOW'}
          </text>
          <text
            x="320"
            y="232"
            textAnchor="middle"
            fill={pack.muted}
            fontSize="16"
            fontFamily="monospace"
          >
            {postTriggerSec > 0 ? 'WAVE MOVES BACKWARDS ↺' : '60 MPH STEADY'}
          </text>
        </svg>
      ) : (
        <svg viewBox="0 0 820 380" style={{ width: '100%', maxHeight: 400 }}>
          {/* Fluid flush channels (science / glymphatic wash simulation) */}
          {[75, 190, 305].map((cy) => (
            <line
              key={cy}
              x1="40"
              y1={cy}
              x2="780"
              y2={cy}
              stroke={pack.border}
              strokeWidth="44"
              strokeLinecap="round"
            />
          ))}
          {Array.from({ length: agentCount }).map((_, i) => {
            const lane = i % 3;
            const cy = [75, 190, 305][lane] + Math.sin(i * 4.3 + tSec * 2) * 11;
            const startX = 70 + ((i * 53) % 680);
            const flushSpeed = postTriggerSec > 0 ? 185 : 22;
            const x = ((startX + tSec * flushSpeed) % 740) + 40;
            const isFluid = i % 2 === 0;
            return (
              <circle
                key={i}
                cx={x}
                cy={cy}
                r={isFluid ? 8 : 6}
                fill={isFluid ? pack.accentSecondary : pack.accent}
                opacity={isFluid ? 0.9 : Math.max(0.18, 1 - postTriggerSec * 0.28)}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
};

/* ============================================================================
 * 5. NodeFlow (Animated system / architecture / money flow diagram)
 * ============================================================================ */
interface FlowNodeItem {
  label: string;
  sub: string;
  tone?: 'accent' | 'secondary' | 'success' | 'danger';
}

const NodeFlowPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  props,
}) => {
  const title = str(props.title, 'SYSTEM FLOW');
  const packetLabel = str(props.packetLabel, 'DATA');
  const footnote = str(props.footnote, '');
  const rawNodes = Array.isArray(props.nodes) ? (props.nodes as FlowNodeItem[]) : [];
  const nodes: FlowNodeItem[] =
    rawNodes.length >= 2
      ? rawNodes
      : [
          { label: 'INPUT', sub: 'RAW SIGNAL', tone: 'secondary' },
          { label: 'ENGINE', sub: 'PROCESS', tone: 'accent' },
          { label: 'OUTPUT', sub: 'RESULT', tone: 'success' },
        ];

  const toneColor = (t?: string) =>
    t === 'accent'
      ? pack.accent
      : t === 'success'
        ? pack.success
        : t === 'danger'
          ? pack.danger
          : pack.accentSecondary;

  const pulseT = (localFrame % 45) / 45;

  return (
    <div
      style={{
        width: isVertical ? 900 : 1380,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 36,
      }}
    >
      <div
        style={{
          fontFamily: pack.monoFont,
          fontSize: isVertical ? 26 : 22,
          fontWeight: 700,
          letterSpacing: '0.18em',
          color: pack.accent,
        }}
      >
        {title}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: isVertical ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: isVertical ? 24 : 30,
          width: '100%',
        }}
      >
        {nodes.map((n, idx) => {
          const p = spring({
            frame: Math.max(0, localFrame - idx * 8),
            fps,
            damping: 15,
            stiffness: 170,
          });
          const col = toneColor(n.tone);
          return (
            <React.Fragment key={n.label}>
              <div
                style={{
                  width: isVertical ? 680 : 340,
                  padding: '34px 28px',
                  borderRadius: 24,
                  backgroundColor: pack.surface,
                  border: `3px solid ${col}`,
                  boxShadow: `0 0 40px ${col}26`,
                  opacity: p,
                  transform: `scale(${0.9 + 0.1 * p})`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    fontFamily: pack.displayFont,
                    fontSize: isVertical ? 38 : 32,
                    fontWeight: 800,
                    color: pack.text,
                  }}
                >
                  {n.label}
                </div>
                <div
                  style={{
                    fontFamily: pack.monoFont,
                    fontSize: isVertical ? 22 : 19,
                    fontWeight: 700,
                    color: col,
                  }}
                >
                  {n.sub}
                </div>
              </div>

              {idx < nodes.length - 1 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    width: isVertical ? 60 : 120,
                    height: isVertical ? 70 : 60,
                  }}
                >
                  <div
                    style={{
                      padding: '8px 14px',
                      borderRadius: 999,
                      backgroundColor: pack.accent,
                      color: pack.isLight ? '#FFFFFF' : pack.bg,
                      fontFamily: pack.monoFont,
                      fontSize: 16,
                      fontWeight: 800,
                      transform: isVertical
                        ? `translateY(${(pulseT - 0.5) * 26}px)`
                        : `translateX(${(pulseT - 0.5) * 44}px)`,
                    }}
                  >
                    {packetLabel} {isVertical ? '↓' : '→'}
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {footnote && (
        <div
          style={{
            fontFamily: pack.monoFont,
            fontSize: isVertical ? 22 : 20,
            color: pack.muted,
            letterSpacing: '0.1em',
            textAlign: 'center',
          }}
        >
          {footnote}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 6. UIMockup (Fireship-style live typing terminal / browser window)
 * ============================================================================ */
const UIMockupPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  props,
}) => {
  const windowTitle = str(props.windowTitle, 'terminal — live');
  const prompt = str(props.prompt, '> run model');
  const lines = Array.isArray(props.lines)
    ? (props.lines as string[])
    : ['status: ready', 'latency: 14ms'];
  const highlightLine = num(props.highlightLine, 0);

  const visibleChars = Math.floor(localFrame * 2.4);
  const typedPrompt = prompt.slice(0, visibleChars);
  const afterPrompt = Math.max(0, localFrame - Math.ceil(prompt.length / 2.4));

  return (
    <div
      style={{
        width: isVertical ? 920 : 1260,
        borderRadius: 24,
        backgroundColor: '#0B101B',
        border: `2.5px solid ${pack.accent}`,
        boxShadow: `0 24px 70px rgba(0,0,0,0.45), 0 0 40px ${pack.accent}22`,
        overflow: 'hidden',
      }}
    >
      {/* Window chrome */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '18px 26px',
          backgroundColor: '#131B2C',
          borderBottom: '1.5px solid #24324E',
        }}
      >
        <span style={{ width: 14, height: 14, borderRadius: '50%', backgroundColor: '#F43F5E' }} />
        <span style={{ width: 14, height: 14, borderRadius: '50%', backgroundColor: '#F59E0B' }} />
        <span style={{ width: 14, height: 14, borderRadius: '50%', backgroundColor: '#10B981' }} />
        <span
          style={{
            marginLeft: 14,
            fontFamily: pack.monoFont,
            fontSize: 19,
            color: '#94A3B8',
            fontWeight: 700,
          }}
        >
          {windowTitle}
        </span>
      </div>

      {/* Code / output body */}
      <div
        style={{
          padding: isVertical ? '38px 34px' : '42px 48px',
          fontFamily: pack.monoFont,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        <div style={{ fontSize: isVertical ? 32 : 34, color: '#F8FAFC', fontWeight: 700 }}>
          {typedPrompt}
          <span
            style={{
              display: 'inline-block',
              width: 14,
              height: 30,
              marginLeft: 6,
              backgroundColor: pack.accent,
              opacity: Math.floor(localFrame / (fps * 0.4)) % 2 === 0 ? 1 : 0,
              verticalAlign: 'middle',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 10 }}>
          {lines.map((line, i) => {
            const show = afterPrompt > i * 10;
            const isHi = i === highlightLine;
            return (
              <div
                key={i}
                style={{
                  padding: '14px 22px',
                  borderRadius: 12,
                  backgroundColor: isHi ? `${pack.accent}22` : '#111827',
                  border: `1.5px solid ${isHi ? pack.accent : '#1F2A40'}`,
                  fontSize: isVertical ? 26 : 28,
                  color: isHi ? pack.accent : '#CBD5E1',
                  fontWeight: isHi ? 700 : 500,
                  opacity: show ? 1 : 0,
                  transform: `translateX(${show ? 0 : -16}px)`,
                }}
              >
                {line}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. MathMorph (3Blue1Brown-inspired clean equation & scale transformation)
 * ============================================================================ */
const MathMorphPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  props,
}) => {
  const eyebrow = str(props.eyebrow, 'THE CORE EQUATION');
  const left = str(props.left, 'A');
  const operator = str(props.operator, '×');
  const right = str(props.right, 'B');
  const result = str(props.result, 'C');
  const bottomLeft = str(props.bottomLeft, '');
  const bottomRight = str(props.bottomRight, '');

  const reveal = spring({
    frame: Math.max(0, localFrame - Math.round(fps * 0.9)),
    fps,
    damping: 14,
    stiffness: 170,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 32 }}>
      <div
        style={{
          fontFamily: pack.monoFont,
          fontSize: isVertical ? 26 : 22,
          fontWeight: 700,
          letterSpacing: '0.18em',
          color: pack.accent,
        }}
      >
        {eyebrow}
      </div>

      <div
        style={{
          padding: isVertical ? '48px 44px' : '54px 72px',
          borderRadius: 30,
          backgroundColor: pack.surface,
          border: `3px solid ${pack.accent}`,
          display: 'flex',
          flexDirection: isVertical ? 'column' : 'row',
          alignItems: 'center',
          gap: isVertical ? 20 : 32,
          boxShadow: `0 0 60px ${pack.accent}26`,
        }}
      >
        <span style={{ fontFamily: pack.monoFont, fontSize: isVertical ? 54 : 62, fontWeight: 800, color: pack.accentSecondary }}>
          {left}
        </span>
        <span style={{ fontFamily: pack.monoFont, fontSize: 48, color: pack.muted }}>{operator}</span>
        <span style={{ fontFamily: pack.monoFont, fontSize: isVertical ? 54 : 62, fontWeight: 800, color: pack.accentSecondary }}>
          {right}
        </span>
        <span style={{ fontFamily: pack.monoFont, fontSize: 48, color: pack.muted }}>=</span>
        <span
          style={{
            fontFamily: pack.monoFont,
            fontSize: isVertical ? 58 : 66,
            fontWeight: 800,
            color: pack.accent,
            opacity: 0.25 + 0.75 * reveal,
            transform: `scale(${0.88 + 0.12 * reveal})`,
          }}
        >
          {result}
        </span>
      </div>

      {(bottomLeft || bottomRight) && (
        <div style={{ display: 'flex', gap: 24 }}>
          {bottomLeft && (
            <div
              style={{
                padding: '14px 28px',
                borderRadius: 16,
                backgroundColor: pack.surfaceAlt,
                border: `2px solid ${pack.border}`,
                fontFamily: pack.monoFont,
                fontSize: 22,
                fontWeight: 700,
                color: pack.text,
              }}
            >
              {bottomLeft}
            </div>
          )}
          {bottomRight && (
            <div
              style={{
                padding: '14px 28px',
                borderRadius: 16,
                backgroundColor: `${pack.accent}24`,
                border: `2px solid ${pack.accent}`,
                fontFamily: pack.monoFont,
                fontSize: 22,
                fontWeight: 700,
                color: pack.accent,
              }}
            >
              {bottomRight}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 8. KineticStamp (High-impact big stat / myth stamp)
 * ============================================================================ */
const KineticStampPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  props,
}) => {
  const eyebrow = str(props.eyebrow, 'KEY INSIGHT');
  const bigText = str(props.bigText, '10X FASTER');
  const subText = str(props.subText, '');
  const badge = str(props.badge, '');
  const pop = spring({ frame: localFrame, fps, damping: 14, stiffness: 180 });

  return (
    <div
      style={{
        width: isVertical ? 900 : 1220,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 24,
        transform: `scale(${0.88 + 0.12 * pop})`,
        opacity: pop,
      }}
    >
      <div
        style={{
          fontFamily: pack.monoFont,
          fontSize: isVertical ? 26 : 22,
          fontWeight: 700,
          letterSpacing: '0.2em',
          color: pack.accentSecondary,
        }}
      >
        {eyebrow}
      </div>
      <div
        style={{
          fontFamily: pack.displayFont,
          fontSize: isVertical ? 116 : 134,
          fontWeight: 900,
          lineHeight: 0.98,
          letterSpacing: '-0.04em',
          color: pack.accent,
          textShadow: pack.isLight ? 'none' : `0 0 60px ${pack.accent}44`,
        }}
      >
        {bigText}
      </div>
      {subText && (
        <div
          style={{
            fontFamily: pack.displayFont,
            fontSize: isVertical ? 38 : 36,
            fontWeight: 600,
            color: pack.text,
            maxWidth: 960,
            lineHeight: 1.32,
          }}
        >
          {subText}
        </div>
      )}
      {badge && (
        <div
          style={{
            marginTop: 8,
            padding: '12px 28px',
            borderRadius: 999,
            backgroundColor: pack.surface,
            border: `2px solid ${pack.border}`,
            fontFamily: pack.monoFont,
            fontSize: 22,
            fontWeight: 700,
            color: pack.text,
          }}
        >
          {badge}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 9. ParallaxCutout (2.5D layered dossier / image evidence card)
 * ============================================================================ */
const ParallaxCutoutPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  isVertical,
  pack,
  props,
}) => {
  const title = str(props.title, 'VISUAL EVIDENCE');
  const caption = str(props.caption, 'Layered 2.5D editorial cutout with subtle depth motion.');
  const imageUrl = str(props.imageUrl, '');
  const tag = str(props.tag, 'ARCHIVE FILE');

  const panX = Math.sin(localFrame * 0.03) * 14;

  return (
    <div
      style={{
        width: isVertical ? 880 : 1180,
        borderRadius: 28,
        backgroundColor: pack.surface,
        border: `2.5px solid ${pack.border}`,
        padding: 36,
        boxShadow: '0 28px 70px rgba(0,0,0,0.3)',
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontFamily: pack.monoFont, fontSize: 20, fontWeight: 700, color: pack.accent }}>
          {tag}
        </span>
        <span style={{ fontFamily: pack.displayFont, fontSize: 28, fontWeight: 800, color: pack.text }}>
          {title}
        </span>
      </div>
      <div
        style={{
          height: isVertical ? 460 : 380,
          borderRadius: 18,
          backgroundColor: pack.surfaceAlt,
          border: `1.5px solid ${pack.border}`,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt={title}
            style={{
              width: '108%',
              height: '108%',
              objectFit: 'cover',
              transform: `translateX(${panX}px) scale(1.04)`,
            }}
          />
        ) : (
          <div style={{ fontFamily: pack.monoFont, fontSize: 24, color: pack.muted }}>
            Paste any image URL in Inspector to render 2.5D parallax
          </div>
        )}
      </div>
      <div style={{ fontFamily: pack.displayFont, fontSize: 28, color: pack.text, opacity: 0.9 }}>
        {caption}
      </div>
    </div>
  );
};

/* ============================================================================
 * 10. DistilledDrop (Signature takeaway + word-by-word reveal + CTA)
 * ============================================================================ */
const DistilledDropPrimitive: React.FC<PrimitiveRenderContext> = ({
  localFrame,
  fps,
  isVertical,
  pack,
  script = '',
  props,
}) => {
  const eyebrow = str(props.eyebrow, 'THE DISTILLED TAKEAWAY');
  const summary = str(takeawayText(props, script), 'One crystal-clear sentence your viewer will remember.');
  const ctaLabel = str(props.ctaLabel, 'SUBSCRIBE FOR MORE');

  const dropY = interpolate(localFrame, [0, Math.round(fps * 0.7)], [-90, 0], {
    easing: easeOutCubic,
  });
  const tokens = summary.split(/\s+/);
  const revealed = Math.floor(
    interpolate(localFrame, [Math.round(fps * 0.4), Math.round(fps * 3.0)], [1, tokens.length + 1])
  );

  return (
    <div
      style={{
        width: isVertical ? 900 : 1240,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 28,
        textAlign: 'center',
      }}
    >
      {/* Glowing droplet emblem */}
      <svg
        width="84"
        height="84"
        viewBox="0 0 100 100"
        style={{ transform: `translateY(${dropY}px)` }}
      >
        <path
          d="M50 8 C50 8 18 46 18 65 C18 82 32 94 50 94 C68 94 82 82 82 65 C82 46 50 8 50 8 Z"
          fill={pack.accent}
        />
        <path
          d="M50 48 L55 62 L69 67 L55 72 L50 86 L45 72 L31 67 L45 62 Z"
          fill={pack.isLight ? '#FFFFFF' : pack.bg}
        />
      </svg>

      <div
        style={{
          fontFamily: pack.monoFont,
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: '0.22em',
          color: pack.accent,
        }}
      >
        {eyebrow}
      </div>

      <div
        style={{
          padding: isVertical ? '38px 36px' : '42px 56px',
          borderRadius: 28,
          backgroundColor: pack.surface,
          border: `2.5px solid ${pack.accent}`,
          boxShadow: `0 0 60px ${pack.accent}24`,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          columnGap: 14,
          rowGap: 10,
        }}
      >
        {tokens.map((w, i) => (
          <span
            key={i}
            style={{
              fontFamily: pack.displayFont,
              fontSize: isVertical ? 44 : 48,
              fontWeight: 800,
              lineHeight: 1.24,
              color: i === revealed - 1 ? pack.accent : pack.text,
              opacity: i < revealed ? 1 : 0.16,
            }}
          >
            {w}
          </span>
        ))}
      </div>

      <div
        style={{
          marginTop: 8,
          padding: '16px 38px',
          borderRadius: 999,
          backgroundColor: pack.accent,
          color: pack.isLight ? '#FFFFFF' : pack.bg,
          fontFamily: pack.displayFont,
          fontSize: 24,
          fontWeight: 800,
          letterSpacing: '0.04em',
        }}
      >
        {ctaLabel}
      </div>
    </div>
  );
};

/* ============================================================================
 * 11. CustomSVG (Drop-in custom SVG metaphor slot)
 * ============================================================================ */
const CustomSVGPrimitive: React.FC<PrimitiveRenderContext> = ({ isVertical, pack, props }) => {
  const title = str(props.title, 'CUSTOM VECTOR SCENE');
  const svgCode = str(
    props.svgCode,
    `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><circle cx="100" cy="60" r="42" fill="none" stroke="${pack.accent}" stroke-width="5"/><circle cx="100" cy="60" r="14" fill="${pack.accentSecondary}"/></svg>`
  );
  // Project files can come from anyone, and this component renders on every frame.
  const safeSvg = useMemo(() => sanitizeSvg(svgCode), [svgCode]);

  return (
    <div
      style={{
        width: isVertical ? 880 : 1180,
        padding: 40,
        borderRadius: 28,
        backgroundColor: pack.surface,
        border: `2.5px solid ${pack.border}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 24,
      }}
    >
      <div style={{ fontFamily: pack.monoFont, fontSize: 22, color: pack.accent, fontWeight: 700 }}>
        {title}
      </div>
      <div
        style={{ width: '100%', maxWidth: 640 }}
        dangerouslySetInnerHTML={{ __html: safeSvg }}
      />
    </div>
  );
};

export function renderPrimitive(type: PrimitiveType, ctx: PrimitiveRenderContext) {
  switch (type) {
    case 'ArticleHighlight':
      return <ArticleHighlightPrimitive {...ctx} />;
    case 'VectorMap':
      return <VectorMapPrimitive {...ctx} />;
    case 'LiveChart':
      return <LiveChartPrimitive {...ctx} />;
    case 'ParticleSim':
      return <ParticleSimPrimitive {...ctx} />;
    case 'NodeFlow':
      return <NodeFlowPrimitive {...ctx} />;
    case 'UIMockup':
      return <UIMockupPrimitive {...ctx} />;
    case 'MathMorph':
      return <MathMorphPrimitive {...ctx} />;
    case 'KineticStamp':
      return <KineticStampPrimitive {...ctx} />;
    case 'ParallaxCutout':
      return <ParallaxCutoutPrimitive {...ctx} />;
    case 'DistilledDrop':
      return <DistilledDropPrimitive {...ctx} />;
    case 'CustomSVG':
      return <CustomSVGPrimitive {...ctx} />;
    default:
      return <KineticStampPrimitive {...ctx} />;
  }
}

export const PRIMITIVE_META: { type: PrimitiveType; label: string; badge: string }[] = [
  { type: 'ArticleHighlight', label: 'Article Highlight', badge: 'Vox' },
  { type: 'VectorMap', label: 'Vector World Map', badge: 'Maps' },
  { type: 'LiveChart', label: 'Live Data Chart', badge: 'Data' },
  { type: 'ParticleSim', label: 'Particle Simulation', badge: 'Primer' },
  { type: 'NodeFlow', label: 'System Node Flow', badge: 'Flow' },
  { type: 'UIMockup', label: 'Live Terminal / UI', badge: 'Tech' },
  { type: 'MathMorph', label: 'Equation Morph', badge: 'Math' },
  { type: 'KineticStamp', label: 'Kinetic Stat Stamp', badge: 'Punch' },
  { type: 'ParallaxCutout', label: '2.5D Dossier Cutout', badge: 'Doc' },
  { type: 'DistilledDrop', label: 'Distilled Takeaway', badge: 'Outro' },
  { type: 'CustomSVG', label: 'Custom SVG Slot', badge: 'SVG' },
];
