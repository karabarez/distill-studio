# DistillStudio — Open-Source Roadmap

## v0.1 (Included Today — Pure MIT)
- [x] **Pure MIT Deterministic Motion-Canvas Engine:** Infinite 2D spatial camera (`x, y, zoom, rotate`), spring physics, word-anchored animation triggers, zero Remotion commercial license restrictions.
- [x] **Continuous Beat-to-Beat Camera Transitions ("Anti-PPT" Mode):** 6 overlapping camera transitions (`whip-left`, `whip-right`, `zoom-through`, `slide-up`, `wipe-push`, `cut`, plus `auto` cycling) with camera-linked background parallax instead of flat slide fades.
- [x] **Vox-Style "Motion on Twos" (`12fps` Stepped Mode) + Tactile Paper Grain:** Toggleable 12fps stepped primitive motion over smooth 30fps camera moves, subtle 6fps paper micro-boil, and zero-asset SVG `feTurbulence` paper/film grain.
- [x] **5 High-Performing YouTube Category Blueprints:** Finance/Business, AI/Tech, Science/Health "What If", History/Geopolitics Documentary, and Psychology/Mental Models — each with tailored visual pack, script archetype, pacing profile, SFX, and starter demo.
- [x] **10 Responsive Documentary & Simulation Primitives (`16:9` & `9:16`):** `ArticleHighlight`, `VectorMap`, `LiveChart`, `ParticleSim`, `ParallaxCutout`, `NodeFlow`, `UIMockup`, `MathMorph`, `KineticStamp`, `DistilledDrop / EndScreen` + `CustomSVG`.
- [x] **Live Retention Pacing Heatmap + 1-Click Auto-Fix:** Flags slow first-8s hooks and >4s static stretches directly on the timeline.
- [x] **Paste Real Evidence → Instant Visual:** Paste quote/URL → `ArticleHighlight`, CSV/numbers → `LiveChart`, city route → `VectorMap`.
- [x] **Thumbnail A/B Lab + YouTube Mobile Feed Simulator + Shorts Safe-Zone Overlay.**
- [x] **Local Playwright/FFmpeg H.264 Worker + Pluggable TTS:** Edge-TTS, BYO ElevenLabs, and local offline Kokoro-82M worker + procedural Web Audio foley SFX.
- [x] **Voice Cloning from 15–30s MP4/Audio Sample:** In-browser audio extraction, then free offline cloning with a local Chatterbox TTS (MIT) worker or BYO-key ElevenLabs Instant Voice Clone (hosted + local).
- [x] **Autosave, Strict Imports & Resilient Voices:** Projects survive a refresh, `project.json` files are checked and repaired on import, and a failed voice never stops the rest of a batch.
- [x] **Automated Vitest Engine Test Suite:** Unit tests covering timeline/spring math, word sync, retention analysis & auto-fix, evidence parsers, procedural WAV synthesis, category blueprints, motion style resolution, and studio store mutations.

---

## The Big Bet — Videos That Show Their Receipts
Every number, quote, and label in a DistillStudio video is data, not pixels, so it can be traced, checked, and changed. We promise "traceable", never "guaranteed true": a source can still be wrong or out of context.

- [ ] **Receipts, first version:** Paste your source text and see each claim in the script marked as sourced, disputed, or unsourced. A claim only counts as sourced when plain code, not AI, finds its exact quote in the source.
- [ ] **Sources on screen and in the description:** Show the source while its claim is spoken, and export a source list for the YouTube description.
- [ ] **Shareable receipts page:** One page per video that lists every claim, its quote, and its source, so any viewer can check it.
- [ ] **Living videos:** Edit a fact once, and only the beats that use it get a new voice, visuals, and render.
- [ ] **Playable videos:** Open a link and take control of a simulation, starting with tapping the brakes in the ring-road traffic jam.
- [ ] **Real retention data:** Import a video's audience retention from YouTube Studio and see which beat lost viewers. Today's pacing score is a rule of thumb.

---

## v0.2 — Browser Export, Director Notes & Character Presenter
- [ ] **In-Browser MP4 Export (`mediabunny` + WebCodecs + Audio Muxing):** Encode H.264 MP4 *with mixed TTS narration & Web Audio SFX* directly inside Chrome/Edge on the hosted Vercel app—zero Playwright or FFmpeg install required.
- [ ] **Plain-Language "Director Notes" (Patch + Per-Note Undo):** Type natural-language revision notes (e.g. *"make beat 2 punchier, switch to Zoom Through, and highlight '617 digits'"*) → LLM outputs a minimal Zod-validated JSON patch where every single note can be undone individually without regenerating the whole storyboard.
- [ ] **Per-Beat Recorded Voiceover Upload & In-Browser Mic Recording:** Upload `.mp4`/`.mp3`/`.wav` or record a beat directly, without a full audio editor, with optional `faster-whisper` word alignment.
- [ ] **Optional Character / Mascot Presenter Layer:** Reusable, customizable 2D cutout presenter / channel mascot rig (acting faces, gestures, mouth-shape lip-sync driven by narration timestamps) toggleable per beat so story-driven explainers feel alive while data/map beats stay crisp and uncluttered.
- [ ] **Multi-Model Cost Routing & Receipts:** Route routine script/pacing tasks to fast/cheap open models and visual direction to stronger models, displaying exact per-run token & cost receipts.
- [ ] **1-File Community Scene Plugin Registry:** Drop any single `*.scene.tsx` + Zod schema into `plugins/scenes/` to auto-register custom interactive motion primitives (e.g., Chess Board, Stock Ticker, DNA Helix, Rocket Orbit) with auto-generated Inspector forms.
- [ ] **Expanded Global Languages:** Portuguese (BR), French, and German (via the `languages.ts` registry), plus RTL layout support for Arabic/Urdu (`dir="rtl"` + `Noto Sans Arabic`) and `Intl.Segmenter` word-sync for Japanese/Chinese/Korean.
- [ ] **CLI + MCP Server Bridge (`npx distill-studio`):** Let AI coding agents (Claude Code, Cursor, Antigravity) generate complete category-tuned storyboards and open them directly in the local visual studio for human polish.

### v0.2 Polish (from functional & export QA)
- [ ] **MP4 Export Progress & Cancel:** Stream render progress to the Export Center and let a running export be cancelled.
- [ ] **Edge-TTS Live Latency:** Latency tuning, faster failover, and retry logging.
- [ ] **Callout Stamp Clearance:** Keep callout stamps vertically clear of wide 16:9 primitive cards.
- [ ] **Ellipsis Truncation:** Proper CSS ellipsis on sidebar beat pills and Shorts beat chips.
- [ ] **Uniform Style Pack Cards:** Equal card heights in `GenerateModal`.
- [ ] **Playback & Safe-Zone Accessibility:** Dynamic `aria-label` (`Play` / `Pause`) on the playback toggle, and crisp vector icons in the Shorts Safe-Zone overlay.

---

## v0.3 — Advanced Production Polish & Sharing
- [ ] **Shareable "Remixable" Project Links & Interactive Web Embeds:** Compress `project.json` into a URL hash or GitHub Gist so anyone on the Vercel app can watch, tweak simulations live, and fork a project in 1 click—plus `<iframe>` interactive explainers for Substack/Notion/blogs.
- [ ] **Hybrid Human + TTS Voice Blending:** Record the first 15s hook directly in your browser microphone with automatic loudness matching (`-14 LUFS`) into TTS or full mic alignment via `faster-whisper`.
- [ ] **Live Stock / Wikimedia / OpenStreetMap Asset Search:** One-click attribution-safe archival photos and GeoJSON country cutouts directly inside `ParallaxCutout` and `VectorMap`.
- [ ] **1-Click `.zip` Launch Bundle:** Bundle `16:9` MP4 + `3× 9:16` Shorts + 3 Thumbnail PNGs + Chapters + `.srt` + SEO copy into one download.
