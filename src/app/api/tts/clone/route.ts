import { NextRequest, NextResponse } from 'next/server';
import { checkSameOrigin } from '@/server/originGuard';
import { isHosted } from '@/server/runtime';
import { isWav, saveVoiceSample } from '@/server/voiceSamples';

export const maxDuration = 120;

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_NAME_CHARS = 60;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function cloneWithElevenLabs(wav: File, name: string, apiKey: string) {
  const form = new FormData();
  form.append('name', name);
  form.append('files', wav, 'voice-sample.wav');
  form.append('remove_background_noise', 'true');
  const res = await fetch('https://api.elevenlabs.io/v1/voices/add', {
    method: 'POST',
    headers: { 'xi-api-key': apiKey },
    body: form,
    signal: AbortSignal.timeout(100_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.voice_id) {
    const detail = json?.detail?.message ?? json?.detail?.[0]?.msg ?? `HTTP ${res.status}`;
    return fail(`ElevenLabs could not clone this voice: ${detail}`, 502);
  }
  return NextResponse.json({
    provider: 'elevenlabs',
    voiceId: json.voice_id,
    voiceName: name,
    ...(json.requires_verification
      ? { warning: 'Verify this voice on elevenlabs.io before you generate narration with it.' }
      : {}),
  });
}

/** Clones a voice from a WAV sample, with ElevenLabs or for the local Chatterbox worker. */
export async function POST(req: NextRequest) {
  const crossOrigin = checkSameOrigin(req);
  if (crossOrigin) return crossOrigin;

  try {
    // Turn away oversized uploads before reading them into memory.
    if (Number(req.headers.get('content-length')) > MAX_FILE_BYTES + 64 * 1024) {
      return fail('The voice sample must be 15 MB or smaller.');
    }
    const form = await req.formData().catch(() => null);
    if (!form) return fail('Send the voice sample as multipart/form-data.');

    if (form.get('consent') !== 'true') {
      return fail('Confirm that this is your own voice or that you have permission to clone it.');
    }
    const file = form.get('file');
    if (!(file instanceof File)) return fail('Add a voice sample.');
    if (file.size > MAX_FILE_BYTES) return fail('The voice sample must be 15 MB or smaller.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isWav(bytes)) return fail('The voice sample must be a WAV file.');
    const name = String(form.get('name') ?? '').trim().slice(0, MAX_NAME_CHARS);
    if (!name) return fail('Name this voice.');

    const mode = form.get('mode');
    if (mode === 'elevenlabs') {
      // On a public site the server's key would let every visitor clone voices on it.
      const serverKey = isHosted() ? '' : process.env.ELEVENLABS_API_KEY;
      const apiKey = String(form.get('elevenlabsKey') || serverKey || '').trim();
      if (!apiKey) return fail('Add your ElevenLabs API key to clone with ElevenLabs.');
      return await cloneWithElevenLabs(file, name, apiKey);
    }
    if (mode === 'local-clone') {
      if (isHosted()) {
        return fail(
          'Free offline voice cloning only runs on a local install. On this site, use ElevenLabs Instant Clone with your own key.'
        );
      }
      const saved = await saveVoiceSample(name, bytes);
      return NextResponse.json({ provider: 'clone-local', ...saved, voiceName: name });
    }
    return fail('Unknown clone mode. Use elevenlabs or local-clone.');
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    return fail(
      timedOut
        ? 'ElevenLabs took too long to respond. Try again.'
        : err instanceof Error
          ? err.message
          : 'Voice cloning failed.',
      timedOut ? 504 : 500
    );
  }
}
