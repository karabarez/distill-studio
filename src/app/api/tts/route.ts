import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { estimateWordTimestamps } from '@/engine/motion';
import { WordTimestamp } from '@/engine/types';
import { DEFAULT_LANGUAGE, LANGUAGES } from '@/engine/languages';
import { EdgeTtsError, synthesizeEdgeTts } from '@/lib/edgeTts';
import { resolveVoiceSample } from '@/server/voiceSamples';

const execFileAsync = promisify(execFile);

interface LocalEngine {
  name: string;
  args: string[];
  timeoutMs: number;
  /** Text in the worker's error when the engine's packages are missing. */
  missingText: string;
  installHint: string;
}

const kokoroEngine = (voice: string): LocalEngine => ({
  name: 'Kokoro-82M',
  args: ['--provider', 'kokoro', `--voice=${voice}`],
  timeoutMs: 60_000,
  missingText: 'Kokoro-82M not installed',
  installHint: 'Offline Kokoro-82M is not installed. Run `pip install kokoro soundfile numpy`',
});

const chatterboxEngine = (samplePath: string): LocalEngine => ({
  name: 'Chatterbox voice cloning',
  args: ['--provider', 'clone-local', `--sample=${samplePath}`],
  // Loads a multi-gigabyte model for each beat, and can run slower than real time on a CPU.
  timeoutMs: 15 * 60_000,
  missingText: 'Offline voice cloning requires Chatterbox TTS',
  installHint:
    'Offline voice cloning requires Chatterbox TTS. With Python 3.10 or newer, run: pip install chatterbox-tts soundfile numpy (set DISTILL_PYTHON_BIN if that is not your default python3)',
});

async function synthesizeLocally(text: string, engine: LocalEngine) {
  const pythonBin = process.env.DISTILL_PYTHON_BIN || 'python3';
  const workerPath = path.join(process.cwd(), 'workers', 'tts_worker.py');
  try {
    const { stdout } = await execFileAsync(
      pythonBin,
      [workerPath, ...engine.args, `--text=${text}`],
      { maxBuffer: 50 * 1024 * 1024, timeout: engine.timeoutMs }
    );
    return NextResponse.json(JSON.parse(stdout));
  } catch (err) {
    const { code, killed, stderr } = err as { code?: unknown; killed?: boolean; stderr?: string };
    const useEdge = 'or switch Voice Engine to Edge-TTS (free, no Python needed).';
    let error = `${engine.name} failed: ${
      stderr?.trim().split('\n').pop() || (err instanceof Error ? err.message : 'unknown error')
    }`;
    if (code === 'ENOENT') {
      error = `${engine.name} needs Python, but "${pythonBin}" was not found. Install Python 3 or set DISTILL_PYTHON_BIN, ${useEdge}`;
    } else if (stderr?.includes(engine.missingText)) {
      error = `${engine.installHint}, ${useEdge}`;
    } else if (killed) {
      error = `${engine.name} timed out. The first run downloads the model, so try again, ${useEdge}`;
    }
    return NextResponse.json({ error }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = String(body.text || '').trim();
    const provider = String(body.provider || 'edge').toLowerCase();

    if (!text) {
      return NextResponse.json({ error: 'Narration text is empty.' }, { status: 400 });
    }

    // 1. ElevenLabs (Works on both Vercel and Local with BYO key)
    if (provider === 'elevenlabs') {
      const apiKey = String(body.elevenlabsKey || process.env.ELEVENLABS_API_KEY || '').trim();
      const voiceId = String(body.elevenlabsVoiceId || 'pNInz6obpgDQGcFmaJgB').trim();
      if (!apiKey) {
        return NextResponse.json(
          { error: 'Add your ElevenLabs API key in AI / Export settings.' },
          { status: 400 }
        );
      }

      const resp = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_multilingual_v2',
            voice_settings: { stability: 0.48, similarity_boost: 0.78 },
          }),
        }
      );

      if (!resp.ok) {
        const msg = await resp.text();
        return NextResponse.json({ error: `ElevenLabs error: ${msg}` }, { status: resp.status });
      }

      const data = await resp.json();
      const alignment = data.alignment ?? {};
      const chars: string[] = alignment.characters ?? [];
      const starts: number[] = alignment.character_start_times_seconds ?? [];
      const ends: number[] = alignment.character_end_times_seconds ?? [];

      const words: WordTimestamp[] = [];
      let buf = '';
      let curStart: number | null = null;
      let curEnd = 0;
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (/\s/.test(ch)) {
          if (buf && curStart !== null) {
            words.push({ word: buf, startMs: Math.round(curStart * 1000), endMs: Math.round(curEnd * 1000) });
            buf = '';
            curStart = null;
          }
        } else {
          if (curStart === null) curStart = starts[i] ?? 0;
          curEnd = ends[i] ?? curStart;
          buf += ch;
        }
      }
      if (buf && curStart !== null) {
        words.push({ word: buf, startMs: Math.round(curStart * 1000), endMs: Math.round(curEnd * 1000) });
      }

      const durationMs = words.length > 0 ? words[words.length - 1].endMs + 260 : 3000;
      return NextResponse.json({
        audioDataUrl: `data:audio/mpeg;base64,${data.audio_base64}`,
        durationMs,
        words,
      });
    }

    // 2. OpenAI TTS (Works on both Vercel and Local with BYO key)
    if (provider === 'openai') {
      const apiKey = String(body.openaiKey || process.env.OPENAI_API_KEY || '').trim();
      if (!apiKey) {
        return NextResponse.json(
          { error: 'Add your OpenAI API key in AI / Export settings.' },
          { status: 400 }
        );
      }

      const resp = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini-tts',
          voice: 'onyx',
          input: text,
        }),
      });
      if (!resp.ok) {
        const msg = await resp.text();
        return NextResponse.json({ error: `OpenAI TTS error: ${msg}` }, { status: resp.status });
      }
      const arrBuf = await resp.arrayBuffer();
      const b64 = Buffer.from(arrBuf).toString('base64');
      const est = estimateWordTimestamps(text);
      return NextResponse.json({
        audioDataUrl: `data:audio/mpeg;base64,${b64}`,
        durationMs: est.durationMs,
        words: est.words,
      });
    }

    // 3. Edge-TTS (Free, pure Node, works on both Vercel and Local with no key)
    if (provider === 'edge') {
      const voice = String(body.voice || LANGUAGES[DEFAULT_LANGUAGE].defaultVoice).trim();
      const { audio, durationMs, words } = await synthesizeEdgeTts(text, voice);
      return NextResponse.json({
        audioDataUrl: `data:audio/mpeg;base64,${audio.toString('base64')}`,
        durationMs,
        words,
      });
    }

    // 4. Offline engines via the optional Python worker (Local only)
    if (provider === 'kokoro' || provider === 'clone-local') {
      const label = provider === 'kokoro' ? 'Offline Kokoro-82M' : 'Offline voice cloning';
      if (process.env.VERCEL || process.env.NEXT_PUBLIC_RUNTIME_MODE === 'vercel') {
        return NextResponse.json(
          {
            error: `${label} only runs on a local install. Switch Voice Engine to Edge-TTS (free, no key) or ElevenLabs/OpenAI (BYO key), or run locally via \`npm run dev\`.`,
          },
          { status: 400 }
        );
      }
      if (provider === 'kokoro') {
        return await synthesizeLocally(text, kokoroEngine(String(body.voice || '')));
      }
      const samplePath = resolveVoiceSample(String(body.samplePath || ''));
      if (!samplePath) {
        return NextResponse.json(
          { error: 'No saved voice sample found. Add one under Clone Your Voice in AI / Export.' },
          { status: 400 }
        );
      }
      return await synthesizeLocally(text, chatterboxEngine(samplePath));
    }

    return NextResponse.json(
      { error: `Unknown voice engine "${provider}". Use edge, kokoro, clone-local, elevenlabs, or openai.` },
      { status: 400 }
    );
  } catch (err) {
    if (err instanceof EdgeTtsError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'TTS synthesis failed.' },
      { status: 500 }
    );
  }
}
