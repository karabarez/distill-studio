# DistillStudio

**Turn a topic into a narrated, animated explainer video. Open source, no API key needed.**

### Made with DistillStudio

<a href="docs/media/made-with-distillstudio.mp4"><img src="docs/media/made-with-distillstudio.webp" width="800" alt="An explainer video: 22 cars circle a ring road, a traffic jam forms with no obstacle, and the 2008 study behind it appears on screen"></a>

*Click for the full 25-second video with sound. This is a DistillStudio MP4 export, only compressed to load faster. Claude wrote the storyboard, and the voice is a free built-in one.*

### How to make a Short

<a href="docs/media/how-to-make-a-short.mp4"><img src="docs/media/how-to-make-a-short.webp" width="800" alt="Making a Short in DistillStudio: type a topic, copy the prompt, paste the AI reply, build it with voices, preview it, and export the MP4"></a>

*Click for the 24-second version; the finished Short at the end has sound. Some steps are sped up, and the AI chat and the wait for the export are cut.*

DistillStudio draws its scenes in code instead of stitching stock clips together: animated maps, charts, article highlights, and simulations, timed to each spoken word. You edit everything in a visual studio in your browser, then export `16:9` videos or `9:16` Shorts. The corner logo is yours to change, and nothing else is stamped on your video.

![The studio: beats and scene types on the left, live preview and pacing heatmap on the right](docs/media/studio.jpg)

---

## What it does

- **Three ways to generate:** use ChatGPT, Claude, or Gemini by copy and paste (no key), one-click Instant AI (needs a server key), or your own key or local Ollama model.
- **10 animated scene types, plus custom SVG:** `ArticleHighlight`, `VectorMap`, `LiveChart`, `ParticleSim`, `NodeFlow`, `UIMockup`, `MathMorph`, `KineticStamp`, `ParallaxCutout`, and `DistilledDrop`, in both `16:9` and `9:16`.
- **Five starting points:** finance and business, AI and tech, science and health, history and geopolitics, and psychology and culture. Each has its own look, pacing, and working demo.
- **Paste evidence, get a visual:** a quote becomes an article highlight, CSV rows become a chart, and a city list (`New York → Suez → Tokyo`) becomes a map.
- **Pacing heatmap with one-click Auto-Fix:** finds slow hooks and long static stretches before you export.
- **Narration and sound:** free Edge-TTS voices, offline Kokoro-82M, or your own ElevenLabs key. You can clone your own voice. Sound effects are generated in code.
- **Four languages:** English, Hinglish, Hindi, and Spanish.
- **Publishing tools:** thumbnail lab with a YouTube feed preview, Shorts slicer with a safe-zone overlay, chapters, and SRT captions.

### Good to know
- **Your project is saved in this browser** as you edit, so a refresh doesn't lose it. Generated audio is too big to store and has to be generated again. For a full backup, download the project JSON in the Export Center.
- **MP4 export runs on your computer**, not on a hosted copy. In-browser export is on the [roadmap](./ROADMAP.md).
- **Free Edge-TTS voices come from Microsoft's online service**, through an unofficial client. They can be slow, limited, or change without notice. Use Kokoro-82M if you need to be independent of that.
- **Check the facts.** AI-written scripts can be wrong, so read yours before you publish.

---

## Quick Start

```bash
git clone https://github.com/rehansheikh/distill-studio.git
cd distill-studio
npm install
npm run dev
```

Open **http://localhost:3000**. All five starter demos work straight away. To export MP4s, also run `npx playwright install chromium` once.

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
| `FREE_TTS_MAX_PER_HOUR` | `60` | Free Edge-TTS narrations per IP address every hour, on hosted sites |

Both counts are kept in memory: a restart or redeploy clears them, and each serverless instance keeps its own. Treat them as courtesy limits and **set a spending limit with your AI provider** as the real cap. If you self-host, put the app behind a reverse proxy that sets `X-Forwarded-For`; without one, visitors can fake their address.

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

DistillStudio deploys cleanly to Vercel's free tier (`NEXT_PUBLIC_RUNTIME_MODE=vercel`) with live browser preview, Web Audio SFX, Thumbnail Lab PNG export, YouTube Chapters/SRT export, free Edge-TTS narration (no key), AI storyboarding (Instant AI, ChatGPT/Claude copy-paste, or BYO key), and BYO-key ElevenLabs narration. Hosted copies ignore the server's own OpenAI, Gemini, Anthropic, and ElevenLabs keys, so visitors can't spend them.

For Instant AI, add `GROQ_API_KEY` or `OPENROUTER_API_KEY` to the project's environment variables, plus `FREE_AI_MAX_PER_DAY` if you want a different limit, then redeploy.

Microsoft may rate-limit Edge-TTS on shared serverless IPs. If that happens, use an ElevenLabs key or run locally. Kokoro-82M is local-only.

---

## Contributing

Bug reports, new scene types, and new languages are all welcome. Good places to start:

- **Add a language:** one entry in `src/engine/languages.ts`, plus its ID in `src/engine/types.ts`.
- **Fix a polish item:** see "v0.2 Polish" in [ROADMAP.md](./ROADMAP.md).
- **Share a video you made:** open an issue with the link.

Read [CONTRIBUTING.md](./CONTRIBUTING.md) before you open a pull request. Found a security problem? [Report it privately](./SECURITY.md).

## Roadmap & License

See [ROADMAP.md](./ROADMAP.md) for v0.2 plans (1-File Community Scene Plugins, Shareable Remix Links, CLI/MCP Bridge).
Licensed under the **MIT License** ([LICENSE](./LICENSE)).
