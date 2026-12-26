# DistillStudio

**100% MIT Open-Source Visual Studio for High-Retention Faceless YouTube Explainers & Shorts.**

An open-source alternative to paid motion-graphics SaaS tools (*MotionVid.ai*, *Hera.video*, *Vox.style*) — built on a **pure MIT deterministic React/SVG motion-canvas engine** with zero commercial rendering license restrictions, zero watermarks, and dual **Free Vercel + Local Offline** support.

---

## Why DistillStudio?

Most open-source script-to-video repos are either **stock-clip stitchers** or **CLI-only coding-agent skills**. DistillStudio gives creators a fast, visual browser studio engineered around the pacing and visual-evidence grammar of top-viewed explainers (*Vox, Johnny Harris, PolyMatter, Fireship, Primer, Kurzgesagt*):

- **5 Proven YouTube Category Blueprints:**
  1. **Finance, Business & Case Studies** *(PolyMatter / ColdFusion)*
  2. **AI, Tech & Coding Breakdowns** *(Fireship / ByteByteGo)*
  3. **Science, Health & "What If"** *(Kurzgesagt / Primer)*
  4. **History, Geopolitics & Documentary** *(Johnny Harris / LEMMiNO)*
  5. **Psychology, Culture & Mental Models** *(Vox / Primer)*
- **Infinite 2D Spatial Camera + 10 Responsive Primitives (`16:9` & `9:16`):** `ArticleHighlight`, `VectorMap`, `LiveChart`, `ParticleSim`, `NodeFlow`, `UIMockup`, `MathMorph`, `KineticStamp`, `ParallaxCutout`, `DistilledDrop`, plus `CustomSVG`.
- **Live Retention Pacing Heatmap + 1-Click Auto-Fix:** Audits your timeline for slow hooks and >4s static stretches before you ever export.
- **Paste Real Evidence → Instant Visual:** Paste a news quote/URL → `ArticleHighlight`, CSV rows → `LiveChart`, or city list (`New York → Suez → Tokyo`) → `VectorMap`.
- **Built-In Thumbnail A/B Lab + YouTube Mobile Feed Simulator + Shorts Safe-Zone HUD.**
- **1-Click `9:16` Shorts Slicer:** Reuse long-form beats and voice takes to export native vertical Shorts.
- **100% MIT Procedural Foley & Pluggable TTS:** Pure-TypeScript Web Audio / WAV SFX (`click`, `marker`, `chime`, `crack`, `sub-drop`, `choir-swell`) + Free `Edge-TTS`, **100% offline `Kokoro-82M`**, BYO `ElevenLabs`, and BYO `OpenAI`.

---

## Quick Start (Local Mode — \$0 Forever)

```bash
git clone https://github.com/<your-handle>/distill-studio.git
cd distill-studio
npm install
npm run dev
```

Open **http://localhost:3000** — all 5 starter category demos work immediately in your browser!

### Generate your first video
Click **Generate** in the top bar, type an idea or paste a rough script, and pick a length. There are three ways to generate:

- **Instant AI (Free):** one click, no key for the visitor. It needs a server key (below).
- **Use ChatGPT / Claude (No API Key):** copy the Director Prompt into ChatGPT, Claude, or Gemini, then paste the reply back. Always available and unlimited, and it makes no AI calls from your server.
- **Advanced:** a local [Ollama](https://ollama.com) model for $0, or your own OpenAI, Gemini, or Anthropic key.

Videos can be written and narrated in **English, Hinglish, Hindi, or Spanish**. To add a language, extend `LanguageId` in `src/engine/types.ts` and add its entry to `src/engine/languages.ts`.

To write by hand instead, use **Start Blank** in the Beats tab.

### Turn on Instant AI
Copy `.env.example` to `.env.local` and set `GROQ_API_KEY` or `OPENROUTER_API_KEY`. Groq is used when both are set.

| Variable | Default | Purpose |
|---|---|---|
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | none | Server-only key. Never sent to the browser. |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Groq model |
| `OPENROUTER_MODEL` | `deepseek/deepseek-chat-v3-0324` | OpenRouter model |
| `FREE_AI_ENABLED` | `true` when a key is set | Set to `false` to switch Instant AI off |
| `FREE_AI_MAX_PER_DAY` | `3` | Free videos per IP address every 24 hours |

The daily count is kept in memory: a restart or redeploy clears it, and each serverless instance keeps its own. Treat it as a courtesy limit and **set a spending limit with your AI provider** as the real cap. If you self-host, put the app behind a reverse proxy that sets `X-Forwarded-For`; without one, visitors can fake their address.

For the Advanced tab, `OPENAI_MODEL`, `GEMINI_MODEL`, and `ANTHROPIC_MODEL` choose the models.

### Narration
Free **Edge-TTS** narration (neural voices + exact word timestamps) works out of the box: no Python, no API key. It runs in Node and needs an internet connection, because Microsoft synthesizes the audio.

### Clone your voice
In **AI / Export → Clone Your Voice**, upload a 15–30s MP4 or audio clip. The audio is extracted in your browser. Then pick one:

- **Local clone ($0, offline):** uses [Chatterbox TTS](https://github.com/resemble-ai/chatterbox) (MIT) on your computer. Needs Python 3.10+ and `pip install chatterbox-tts soundfile numpy`; the first run downloads the model. Samples stay in `out/voice-samples/`; delete them there. Chatterbox adds an inaudible watermark to the audio.
- **ElevenLabs:** works on Vercel and locally with a key from an ElevenLabs plan that includes Instant Voice Cloning. The sample is uploaded to your ElevenLabs account.

Only clone your own voice, or one you have permission to use.

### Optional Offline Voice & Native MP4 Rendering
Python is only needed for 100% offline narration (Kokoro-82M or a local voice clone).
```bash
# Optional 100% offline local neural TTS (Kokoro-82M)
pip install kokoro soundfile numpy

# Optional local H.264 + AAC MP4 rendering
npx playwright install chromium
```

MP4 export uses `FFMPEG_PATH` if you set it, then FFmpeg from your `PATH` or Homebrew, then the copy that npm installs with [`ffmpeg-static`](https://github.com/eugeneware/ffmpeg-static). That package is GPL-3.0-or-later and optional; the exporter runs it as a separate program. To leave it out, run `npm uninstall ffmpeg-static` and use your own FFmpeg.

Or run everything in one command with Docker:
```bash
docker compose up --build
```

### Tests
```bash
npm test                  # unit and API tests
npm run test:coverage     # the same, with a coverage report
npx playwright install chromium   # once
npm run test:e2e          # browser tests; every external API is mocked
LIVE_E2E=1 npm run test:e2e -- live-smoke                                   # real network, local
LIVE_E2E=1 BASE_URL=https://your-app.vercel.app npm run test:e2e -- live-smoke   # real network, deployed
```

---

## Deploy Free to Vercel

DistillStudio deploys cleanly to Vercel's free tier (`NEXT_PUBLIC_RUNTIME_MODE=vercel`) with live 60fps browser preview, Web Audio SFX, Thumbnail Lab PNG export, YouTube Chapters/SRT export, free Edge-TTS narration (no key), AI storyboarding (Instant AI, ChatGPT/Claude copy-paste, or BYO key), and BYO-key ElevenLabs/OpenAI TTS.

For Instant AI, add `GROQ_API_KEY` or `OPENROUTER_API_KEY` to the project's environment variables, plus `FREE_AI_MAX_PER_DAY` if you want a different limit, then redeploy.

Microsoft may rate-limit Edge-TTS on shared serverless IPs. If that happens, use an ElevenLabs/OpenAI key or run locally. Kokoro-82M is local-only.

---

## Roadmap & License

See [ROADMAP.md](./ROADMAP.md) for v0.2 plans (1-File Community Scene Plugins, Shareable Remix Links, CLI/MCP Bridge).
Licensed under the **MIT License** ([LICENSE](./LICENSE)).
