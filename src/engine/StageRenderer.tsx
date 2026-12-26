'use client';

import React, { useMemo } from 'react';
import {
  computeTimeline,
  easeInOutCubic,
  easeOutExpo,
  findWordOffsetMs,
  interpolate,
  quantizePrimitiveFrame,
  resolveBeatTransition,
  resolveMotionStyle,
  spring,
} from './motion';
import { renderPrimitive } from './primitives/Primitives';
import { selectBeats } from './renderPlan';
import { STYLE_PACKS } from './themes';
import {
  CameraKeyframe,
  ComputedBeatSpan,
  DistillProject,
  TransitionType,
} from './types';

export { resolveMotionStyle };

interface StageRendererProps {
  project: DistillProject;
  frame: number;
  aspect?: '16:9' | '9:16';
  /** Optional subset of beats when previewing/rendering a Short slice */
  beatIds?: string[];
  showSafeZone?: boolean;
}

/** In 9:16, YouTube, TikTok, and Reels draw their buttons over everything right of this. */
const VERTICAL_SAFE_RIGHT = 946;
const VERTICAL_PADDING = { left: 44, right: 136 };

/** How much to shrink a 9:16 beat so no camera move takes its card under those buttons or off-screen. */
function verticalFit(camera: CameraKeyframe[]): number {
  const most = (pick: (c: CameraKeyframe) => number, atLeast: number) =>
    Math.max(atLeast, ...camera.map(pick));
  const zoom = most((c) => c.zoom, 1);
  // Tilting swings a card's corners sideways. Half a degree covers the paper boil.
  const tilt = ((most((c) => Math.abs(c.rotate ?? 0), 0) + 0.5) * Math.PI) / 180;
  const reach = (padding: number) => zoom * (540 - padding + 500 * Math.sin(tilt));
  const roomRight = VERTICAL_SAFE_RIGHT - 540 - 4 - most((c) => c.x, 0);
  const roomLeft = 540 - 24 - most((c) => -c.x, 0);
  return Math.min(
    1,
    roomRight / reach(VERTICAL_PADDING.right),
    roomLeft / reach(VERTICAL_PADDING.left)
  );
}

function computeCameraTransform(span: ComputedBeatSpan, localMs: number) {
  const camKeyframes = span.beat.camera
    .map((c) => ({
      ms:
        c.atWord !== undefined
          ? findWordOffsetMs(span.words, c.atWord, span.startMs, c.atMs ?? 0)
          : c.atMs ?? 0,
      x: c.x,
      y: c.y,
      zoom: c.zoom,
      rotate: c.rotate ?? 0,
    }))
    .sort((a, b) => a.ms - b.ms);

  let camX = 0;
  let camY = 0;
  let camZoom = 1;
  let camRot = 0;

  if (camKeyframes.length === 1) {
    camX = camKeyframes[0].x;
    camY = camKeyframes[0].y;
    camZoom = camKeyframes[0].zoom;
    camRot = camKeyframes[0].rotate;
  } else if (camKeyframes.length > 1) {
    let segIdx = 0;
    for (let i = 0; i < camKeyframes.length - 1; i++) {
      if (localMs >= camKeyframes[i].ms) segIdx = i;
    }
    const a = camKeyframes[segIdx];
    const b = camKeyframes[Math.min(segIdx + 1, camKeyframes.length - 1)];
    const t =
      a.ms === b.ms
        ? 1
        : interpolate(localMs, [a.ms, Math.min(b.ms, a.ms + 1100)], [0, 1], {
            easing: easeInOutCubic,
          });
    camX = a.x + (b.x - a.x) * t;
    camY = a.y + (b.y - a.y) * t;
    camZoom = a.zoom + (b.zoom - a.zoom) * t;
    camRot = a.rotate + (b.rotate - a.rotate) * t;
  }

  return { camX, camY, camZoom, camRot };
}

/**
 * A small seamless noise tile that the browser draws once and repeats. Filtering the whole
 * stage instead redraws 2 million pixels of noise on every frame.
 */
const GRAIN_TILE_PX = 140;
const grainTile = (baseFrequency: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${GRAIN_TILE_PX}" height="${GRAIN_TILE_PX}"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${baseFrequency}" numOctaves="3" seed="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`
  )}")`;
/** Small shifts, which video encoders can follow, make the grain flicker without large files. */
const GRAIN_SHIFTS = ['0px 0px', '8px 4px', '2px 10px', '10px 2px'];
const LIGHT_GRAIN = grainTile(0.84);
const DARK_GRAIN = grainTile(0.72);

/** Deterministic 6fps organic "paper boil" micro-jitter when steppedMotion is active */
function computePaperBoil(frame: number, fps: number, enabled: boolean, isLight: boolean) {
  if (!enabled) return { bx: 0, by: 0, brot: 0 };
  const tick = Math.floor((frame / Math.max(1, fps)) * 6);
  const s1 = Math.sin(tick * 12.9898) * 43758.5453;
  const s2 = Math.sin(tick * 78.233) * 19341.1234;
  const r1 = s1 - Math.floor(s1) - 0.5;
  const r2 = s2 - Math.floor(s2) - 0.5;
  const scale = isLight ? 1 : 0.65;
  return {
    bx: r1 * 2.2 * scale,
    by: r2 * 2.0 * scale,
    brot: r1 * 0.45 * scale,
  };
}

interface LayerStyle {
  transform: string;
  /** Moves the visual inside the layer, so `clipPath` stays fixed to the stage */
  contentTransform?: string;
  opacity: number;
  clipPath?: string;
}

function getTransitionStyles(
  type: Exclude<TransitionType, 'auto'>,
  rawProgress: number,
  width: number,
  height: number
): {
  outgoing: LayerStyle;
  incoming: LayerStyle;
  parallaxDx: number;
  parallaxDy: number;
  wipeBarX?: number;
} {
  const p = type === 'wipe-push' ? easeInOutCubic(rawProgress) : easeOutExpo(rawProgress);
  const inv = 1 - p;

  switch (type) {
    case 'whip-left':
      return {
        outgoing: {
          transform: `translate(${-width * 1.04 * p}px, 0px) scale(${1 - 0.04 * p}) rotate(${-1.8 * p}deg)`,
          opacity: interpolate(rawProgress, [0.55, 1], [1, 0]),
        },
        incoming: {
          transform: `translate(${width * 1.04 * inv}px, 0px) scale(${0.96 + 0.04 * p}) rotate(${1.8 * inv}deg)`,
          opacity: 1,
        },
        parallaxDx: -width * 0.14 * p,
        parallaxDy: 0,
      };

    case 'whip-right':
      return {
        outgoing: {
          transform: `translate(${width * 1.04 * p}px, 0px) scale(${1 - 0.04 * p}) rotate(${1.8 * p}deg)`,
          opacity: interpolate(rawProgress, [0.55, 1], [1, 0]),
        },
        incoming: {
          transform: `translate(${-width * 1.04 * inv}px, 0px) scale(${0.96 + 0.04 * p}) rotate(${-1.8 * inv}deg)`,
          opacity: 1,
        },
        parallaxDx: width * 0.14 * p,
        parallaxDy: 0,
      };

    case 'zoom-through':
      return {
        outgoing: {
          transform: `scale(${1 + 0.36 * p})`,
          opacity: interpolate(rawProgress, [0, 0.72], [1, 0]),
        },
        incoming: {
          transform: `scale(${0.78 + 0.22 * p})`,
          opacity: interpolate(rawProgress, [0.08, 0.78], [0, 1]),
        },
        parallaxDx: 0,
        parallaxDy: -height * 0.04 * p,
      };

    case 'slide-up':
      return {
        outgoing: {
          transform: `translate(0px, ${-height * 0.94 * p}px) scale(${1 - 0.05 * p})`,
          opacity: interpolate(rawProgress, [0.55, 1], [1, 0]),
        },
        incoming: {
          transform: `translate(0px, ${height * 0.94 * inv}px) scale(${0.96 + 0.04 * p})`,
          opacity: 1,
        },
        parallaxDx: 0,
        parallaxDy: -height * 0.12 * p,
      };

    case 'wipe-push':
      return {
        // Both layers meet exactly at the wipe bar.
        outgoing: {
          transform: 'none',
          contentTransform: `translate(${-width * 0.28 * p}px, 0px) scale(${1 - 0.03 * p})`,
          opacity: interpolate(rawProgress, [0.25, 1], [1, 0.15]),
          clipPath: `inset(0 ${Math.round(p * 1000) / 10}% 0 0)`,
        },
        incoming: {
          transform: 'none',
          contentTransform: `translate(${width * 0.12 * inv}px, 0px)`,
          opacity: 1,
          clipPath: `inset(0 0 0 ${Math.round(inv * 1000) / 10}%)`,
        },
        parallaxDx: -width * 0.1 * p,
        parallaxDy: 0,
        wipeBarX: width * inv,
      };

    case 'cut':
    default:
      return {
        outgoing: { transform: 'none', opacity: 0 },
        incoming: { transform: 'none', opacity: 1 },
        parallaxDx: 0,
        parallaxDy: 0,
      };
  }
}

export const StageRenderer: React.FC<StageRendererProps> = ({
  project,
  frame,
  aspect,
  beatIds,
  showSafeZone = false,
}) => {
  const effectiveAspect = aspect ?? project.aspect;
  const isVertical = effectiveAspect === '9:16';
  const width = isVertical ? 1080 : 1920;
  const height = isVertical ? 1920 : 1080;
  const pack = STYLE_PACKS[project.stylePack] ?? STYLE_PACKS['luminous-dark'];
  const motion = resolveMotionStyle(project);

  const activeBeats = useMemo(
    () => selectBeats(project.beats, beatIds),
    [project.beats, beatIds]
  );

  const timeline = useMemo(
    () => computeTimeline(activeBeats, project.fps),
    [activeBeats, project.fps]
  );

  const clampedFrame = Math.max(0, Math.min(frame, timeline.totalFrames - 1));
  const currentMs = (clampedFrame / project.fps) * 1000;

  const activeSpan =
    timeline.spans.find(
      (s, i) =>
        clampedFrame >= s.startFrame &&
        (i === timeline.spans.length - 1 || clampedFrame < timeline.spans[i + 1].startFrame)
    ) ?? timeline.spans[0];

  if (!activeSpan) return null;

  const localFrame = Math.max(0, clampedFrame - activeSpan.startFrame);
  const localMs = (localFrame / project.fps) * 1000;
  const prevSpan = activeSpan.index > 0 ? timeline.spans[activeSpan.index - 1] : null;

  // Real beat-to-beat continuous camera transition (Anti-PPT: no fading to blank canvas)
  const transitionType =
    prevSpan !== null
      ? resolveBeatTransition(activeSpan.beat, activeSpan.index, motion.defaultTransition)
      : 'cut';
  const transitionFrames =
    prevSpan !== null && transitionType !== 'cut' ? Math.max(8, Math.round(project.fps * 0.42)) : 0;
  const isTransitioning = prevSpan !== null && transitionFrames > 0 && localFrame < transitionFrames;
  const transitionProgress = isTransitioning ? localFrame / transitionFrames : 1;

  const transition = isTransitioning
    ? getTransitionStyles(transitionType, transitionProgress, width, height)
    : null;

  // Incoming beat virtual camera + optional Vox 12fps stepped primitive timing
  const incomingCam = computeCameraTransform(activeSpan, localMs);
  // The video opens with the visual already part-way in: frame 0 is what players show as a poster.
  const incomingPrimFrame = quantizePrimitiveFrame(
    activeSpan.index === 0 ? Math.max(localFrame, Math.round(project.fps * 0.2)) : localFrame,
    project.fps,
    motion.steppedMotion
  );
  const boil = computePaperBoil(clampedFrame, project.fps, motion.steppedMotion, pack.isLight);

  // Only the very first beat springs in, starting visible; subsequent beats enter via continuous transition
  const firstBeatEnter =
    activeSpan.index === 0
      ? 0.85 + 0.15 * spring({ frame: localFrame, fps: project.fps, damping: 18, stiffness: 170 })
      : 1;

  // Outgoing beat coasting camera & primitive frame during overlap transition
  const outgoingLocalFrame = prevSpan
    ? Math.max(0, prevSpan.durationFrames - 1)
    : 0;
  const outgoingLocalMs = (outgoingLocalFrame / project.fps) * 1000;
  const outgoingCam = prevSpan ? computeCameraTransform(prevSpan, outgoingLocalMs) : null;
  const outgoingPrimFrame = prevSpan
    ? quantizePrimitiveFrame(outgoingLocalFrame, project.fps, motion.steppedMotion)
    : 0;

  const grainTick = motion.steppedMotion ? Math.floor((clampedFrame / project.fps) * 6) : 0;
  const incomingFit = isVertical ? verticalFit(activeSpan.beat.camera) : 1;
  const outgoingFit = isVertical && prevSpan ? verticalFit(prevSpan.beat.camera) : 1;
  const contentPadding = isVertical
    ? {
        paddingTop: 120,
        paddingBottom: 260,
        paddingLeft: VERTICAL_PADDING.left,
        paddingRight: VERTICAL_PADDING.right,
      }
    : { paddingTop: 50, paddingBottom: 110 };

  // Active word-anchored callout pill (shows for ~2s when triggered)
  const activeCallout = activeSpan.beat.actions.find((a) => {
    if (a.type !== 'callout' || !a.calloutText) return false;
    const offMs = findWordOffsetMs(activeSpan.words, a.atWord, activeSpan.startMs, -1);
    return offMs >= 0 && localMs >= offMs && localMs <= offMs + 2000;
  });

  // Caption chunking (crisp 4 words on 9:16, 8 words on 16:9)
  const chunkSize = isVertical ? 4 : 8;
  const activeWordIdx = activeSpan.words.findIndex(
    (w, i) =>
      currentMs >= w.startMs - 40 &&
      (i === activeSpan.words.length - 1 || currentMs < activeSpan.words[i + 1].startMs - 40)
  );
  const chunkStart = activeWordIdx >= 0 ? Math.floor(activeWordIdx / chunkSize) * chunkSize : 0;
  const captionWords = activeSpan.words.slice(chunkStart, chunkStart + chunkSize);

  const progressPct = Math.min(100, (clampedFrame / Math.max(1, timeline.totalFrames - 1)) * 100);
  const driftX = (clampedFrame * 0.25 + (transition?.parallaxDx ?? 0)) % 72;
  const driftY = (clampedFrame * 0.15 + (transition?.parallaxDy ?? 0)) % 72;

  const gridBackground =
    pack.gridMode === 'dots'
      ? {
          backgroundImage: `radial-gradient(${pack.gridColor} 1.8px, transparent 1.8px)`,
          backgroundSize: '36px 36px',
        }
      : pack.gridMode === 'map'
        ? {
            backgroundImage: `linear-gradient(${pack.gridColor} 1px, transparent 1px), linear-gradient(90deg, ${pack.gridColor} 1px, transparent 1px)`,
            backgroundSize: '72px 72px',
          }
        : pack.gridMode === 'scan'
          ? {
              backgroundImage: `linear-gradient(${pack.gridColor} 1px, transparent 1px)`,
              backgroundSize: '100% 24px',
            }
          : {
              // Tactile editorial archival paper grid + subtle crosshatch
              backgroundImage: `radial-gradient(${pack.gridColor} 1.25px, transparent 1.25px), linear-gradient(rgba(22, 24, 29, 0.025) 1px, transparent 1px)`,
              backgroundSize: '28px 28px, 100% 56px',
            };

  return (
    <div
      id="distill-stage-root"
      style={{
        width,
        height,
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: pack.bg,
        color: pack.text,
        fontFamily: pack.displayFont,
        userSelect: 'none',
      }}
    >
      {/* Drifting subtle canvas texture linked to beat-transition parallax */}
      <div
        style={{
          position: 'absolute',
          inset: -80,
          ...gridBackground,
          backgroundPosition: `${driftX}px ${driftY}px`,
        }}
      />

      {/* Ambient radial light (dark packs) or warm archival vignette (editorial paper) */}
      {!pack.isLight ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 50% 46%, ${pack.accent}15 0%, transparent 56%)`,
          }}
        />
      ) : (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(ellipse at 50% 45%, rgba(255,253,247,0.42) 0%, rgba(214,200,174,0.22) 100%)',
          }}
        />
      )}

      {/* Top progress bar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          height: 5,
          width: `${progressPct}%`,
          backgroundColor: pack.accent,
          zIndex: 50,
        }}
      />

      {/* Brand watermark */}
      {project.brand.showWatermark && (
        <div
          style={{
            position: 'absolute',
            top: isVertical ? 68 : 34,
            left: isVertical ? 0 : 54,
            right: isVertical ? 0 : undefined,
            display: 'flex',
            justifyContent: isVertical ? 'center' : 'flex-start',
            alignItems: 'center',
            gap: 12,
            zIndex: 35,
            opacity: 0.9,
          }}
        >
          {project.brand.iconDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={project.brand.iconDataUrl}
              alt="logo"
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                objectFit: 'cover',
                border: `2px solid ${pack.accent}66`,
              }}
            />
          ) : (
            <svg width="34" height="34" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="46" fill={pack.surface} stroke={pack.accent} strokeWidth="5" />
              <path
                d="M50 20 C50 20 30 44 30 58 C30 70 39 78 50 78 C61 78 70 70 70 58 C70 44 50 20 50 20 Z"
                fill={pack.accent}
              />
            </svg>
          )}
          <div style={{ fontSize: 24, letterSpacing: '-0.02em' }}>
            <span style={{ fontWeight: 800, color: pack.text }}>{project.brand.nameLeft}</span>
            <span style={{ fontWeight: 800, color: pack.accent }}>{project.brand.nameRight}</span>
          </div>
        </div>
      )}

      {/* Chapter tag (16:9 top-right) */}
      {!isVertical && activeSpan.beat.chapter && (
        <div
          style={{
            position: 'absolute',
            top: 42,
            right: 56,
            fontFamily: pack.monoFont,
            fontSize: 18,
            fontWeight: 700,
            letterSpacing: '0.16em',
            color: pack.muted,
            textTransform: 'uppercase',
            zIndex: 35,
          }}
        >
          {String(activeSpan.index + 1).padStart(2, '0')} / {activeSpan.beat.chapter}
        </div>
      )}

      {/* OUTGOING BEAT LAYER (active during continuous beat-to-beat camera transition) */}
      {isTransitioning && prevSpan && outgoingCam && transition && (
        <div
          data-testid="stage-outgoing"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            transform: transition.outgoing.transform,
            opacity: transition.outgoing.opacity,
            clipPath: transition.outgoing.clipPath,
            transformOrigin: '50% 50%',
            zIndex: 12,
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              ...contentPadding,
              transform: `${transition.outgoing.contentTransform ?? ''} translate(${outgoingCam.camX}px, ${outgoingCam.camY}px) scale(${outgoingCam.camZoom * outgoingFit}) rotate(${outgoingCam.camRot}deg)`,
              transformOrigin: '50% 50%',
            }}
          >
            {renderPrimitive(prevSpan.beat.primitive, {
              localFrame: outgoingPrimFrame,
              fps: project.fps,
              durationFrames: prevSpan.durationFrames,
              isVertical,
              pack,
              words: prevSpan.words,
              beatStartMs: prevSpan.startMs,
              script: prevSpan.beat.script,
              props: prevSpan.beat.props,
            })}
          </div>
        </div>
      )}

      {/* INCOMING / ACTIVE BEAT LAYER */}
      <div
        data-testid="stage-incoming"
        style={{
          position: 'absolute',
          inset: 0,
          transform: transition ? transition.incoming.transform : undefined,
          opacity: transition ? transition.incoming.opacity : firstBeatEnter,
          clipPath: transition?.incoming.clipPath,
          transformOrigin: '50% 50%',
          zIndex: 15,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...contentPadding,
            transform: `${transition?.incoming.contentTransform ?? ''} translate(${incomingCam.camX + boil.bx}px, ${incomingCam.camY + boil.by}px) scale(${
              incomingCam.camZoom * incomingFit * (activeSpan.index === 0 ? 0.96 + 0.04 * firstBeatEnter : 1)
            }) rotate(${incomingCam.camRot + boil.brot}deg)`,
            transformOrigin: '50% 50%',
          }}
        >
          {renderPrimitive(activeSpan.beat.primitive, {
            localFrame: incomingPrimFrame,
            fps: project.fps,
            durationFrames: activeSpan.durationFrames,
            isVertical,
            pack,
            words: activeSpan.words,
            beatStartMs: activeSpan.startMs,
            script: activeSpan.beat.script,
            props: activeSpan.beat.props,
          })}
        </div>
      </div>

      {/* Crisp leading accent edge line during wipe-push transition */}
      {isTransitioning && transition?.wipeBarX !== undefined && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: transition.wipeBarX - 3,
            width: 6,
            backgroundColor: pack.accent,
            boxShadow: `0 0 28px ${pack.accent}`,
            zIndex: 28,
          }}
        />
      )}

      {/* Word-Anchored Dynamic Callout Stamp */}
      {activeCallout && (
        <div
          style={{
            position: 'absolute',
            top: isVertical ? 175 : 118,
            right: isVertical ? 60 : 90,
            padding: '14px 28px',
            borderRadius: 14,
            backgroundColor: pack.accent,
            color: pack.isLight ? '#FFFFFF' : pack.bg,
            fontFamily: pack.monoFont,
            fontSize: isVertical ? 28 : 24,
            fontWeight: 800,
            letterSpacing: '0.1em',
            boxShadow: `0 12px 32px ${pack.accent}55`,
            transform: `rotate(${motion.steppedMotion ? -1.5 + boil.brot : 0}deg)`,
            zIndex: 42,
          }}
        >
          {activeCallout.calloutText}
        </div>
      )}

      {/* Word-Synced Captions */}
      {project.brand.showCaptions && captionWords.length > 0 && activeSpan.beat.primitive !== 'DistilledDrop' && (
        <div
          style={{
            position: 'absolute',
            bottom: isVertical ? 250 : 34,
            left: isVertical ? 1080 - VERTICAL_SAFE_RIGHT : 160,
            right: isVertical ? 1080 - VERTICAL_SAFE_RIGHT : 160,
            display: 'flex',
            justifyContent: 'center',
            zIndex: 45,
          }}
        >
          <div
            style={{
              backgroundColor: pack.isLight ? 'rgba(22, 24, 29, 0.90)' : 'rgba(14, 17, 23, 0.84)',
              border: `1.5px solid ${pack.border}`,
              borderRadius: 18,
              padding: isVertical ? '18px 28px' : '12px 26px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              columnGap: isVertical ? 12 : 10,
              rowGap: 4,
              boxShadow: '0 12px 32px rgba(0,0,0,0.35)',
            }}
          >
            {captionWords.map((w, i) => {
              const isNow = currentMs >= w.startMs - 40 && currentMs <= w.endMs + 100;
              return (
                <span
                  key={`${w.startMs}-${i}`}
                  style={{
                    fontFamily: pack.displayFont,
                    fontSize: isVertical ? 44 : 28,
                    fontWeight: 800,
                    color: isNow ? pack.accent : '#F8FAFC',
                  }}
                >
                  {w.word}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Tactile Paper / Film Grain Overlay (zero external assets, 100% deterministic) */}
      {motion.paperGrain && (
        <div
          id="distill-paper-grain"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            backgroundImage: pack.isLight ? LIGHT_GRAIN : DARK_GRAIN,
            backgroundRepeat: 'repeat',
            backgroundPosition: GRAIN_SHIFTS[grainTick % GRAIN_SHIFTS.length],
            opacity: pack.isLight ? 0.13 : 0.06,
            mixBlendMode: pack.isLight ? 'multiply' : 'overlay',
            zIndex: 55,
          }}
        />
      )}

      {/* Optional YouTube Shorts / TikTok / Reels UI Safe-Zone Overlay */}
      {isVertical && showSafeZone && (
        <div
          data-testid="safe-zone-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 60,
          }}
        >
          {/* Right-side action buttons zone */}
          <div
            style={{
              position: 'absolute',
              right: 24,
              bottom: 240,
              width: 110,
              height: 540,
              borderRadius: 24,
              border: '3px dashed rgba(244, 63, 94, 0.75)',
              backgroundColor: 'rgba(244, 63, 94, 0.14)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-around',
              color: '#FDA4AF',
              fontFamily: pack.monoFont,
              fontSize: 16,
              fontWeight: 700,
            }}
          >
            <span>♥ LIKE</span>
            <span>💬 MSG</span>
            <span>↗ SHARE</span>
            <span>🎵 AUDIO</span>
          </div>
          {/* Bottom title/description zone */}
          <div
            style={{
              position: 'absolute',
              left: 24,
              right: 160,
              bottom: 34,
              height: 185,
              borderRadius: 20,
              border: '3px dashed rgba(244, 63, 94, 0.75)',
              backgroundColor: 'rgba(244, 63, 94, 0.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FDA4AF',
              fontFamily: pack.monoFont,
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            SHORTS / REELS UI OVERLAY ZONE — KEEP CAPTIONS ABOVE
          </div>
        </div>
      )}
    </div>
  );
};
