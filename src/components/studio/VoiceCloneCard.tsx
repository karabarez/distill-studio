'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, Upload } from 'lucide-react';
import { extractVoiceSampleWav, VoiceSample } from '@/engine/audioExtract';
import { DEFAULT_ELEVENLABS_VOICE_ID, useStudioStore } from '@/store/studioStore';

type CloneMode = 'local-clone' | 'elevenlabs';

const FIELD =
  'bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200';

interface VoiceCloneCardProps {
  notify: (message: string) => void;
}

export const VoiceCloneCard: React.FC<VoiceCloneCardProps> = ({ notify }) => {
  const { settings, updateSettings } = useStudioStore();
  const [sample, setSample] = useState<VoiceSample | null>(null);
  const [fileName, setFileName] = useState('');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [working, setWorking] = useState<'extract' | CloneMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latestFile = useRef<File | null>(null);

  // Frees the preview when it is replaced or the card closes.
  useEffect(() => {
    if (!sample) return;
    return () => URL.revokeObjectURL(sample.previewUrl);
  }, [sample]);

  const clonedWith = settings.clonedSamplePath ? 'clone-local' : 'elevenlabs';
  const cloneActive = settings.ttsProvider === clonedWith;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // Lets the same file be picked again
    if (!file) return;
    latestFile.current = file;
    setError(null);
    setSample(null);
    setConsent(false); // Consent covers one recording, not whatever is picked next
    setFileName(file.name);
    setWorking('extract');
    try {
      const next = await extractVoiceSampleWav(file);
      if (latestFile.current === file) setSample(next);
      else URL.revokeObjectURL(next.previewUrl);
    } catch (err) {
      if (latestFile.current === file) {
        setError(err instanceof Error ? err.message : 'Could not read that file.');
      }
    } finally {
      if (latestFile.current === file) setWorking(null);
    }
  };

  const clone = async (mode: CloneMode) => {
    if (!sample) return;
    setWorking(mode);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', sample.wavBlob, 'voice-sample.wav');
      form.append('name', name.trim());
      form.append('mode', mode);
      form.append('consent', String(consent));
      if (mode === 'elevenlabs') form.append('elevenlabsKey', settings.elevenlabsKey);
      const res = await fetch('/api/tts/clone', { method: 'POST', body: form });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) throw new Error(json?.error || `Cloning failed (HTTP ${res.status})`);

      updateSettings(
        json.provider === 'clone-local'
          ? {
              ttsProvider: 'clone-local',
              clonedVoiceName: json.voiceName,
              clonedSamplePath: json.samplePath,
            }
          : {
              ttsProvider: 'elevenlabs',
              elevenlabsVoiceId: json.voiceId,
              clonedVoiceName: json.voiceName,
              clonedSamplePath: undefined,
            }
      );
      const voiced = useStudioStore.getState().project.beats.some((b) => b.audioUrl);
      notify(
        json.warning ??
          `"${json.voiceName}" is now your narration voice.${
            voiced ? ' Click "Apply Voice to All Beats" to update this video.' : ''
          }`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice cloning failed.');
    } finally {
      setWorking(null);
    }
  };

  const reset = () =>
    updateSettings({
      ttsProvider: cloneActive ? 'edge' : settings.ttsProvider,
      elevenlabsVoiceId: DEFAULT_ELEVENLABS_VOICE_ID,
      clonedVoiceName: undefined,
      clonedSamplePath: undefined,
    });

  const canClone = sample !== null && name.trim() !== '' && consent && working === null;

  return (
    <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-2.5">
      <div className="text-xs font-bold text-slate-200">Clone Your Voice (15–30s MP4 / Audio)</div>

      {settings.clonedVoiceName && (
        <div
          data-testid="cloned-voice"
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Cloned Voice: {settings.clonedVoiceName}
              {!cloneActive && ' (not in use)'}
            </span>
          </span>
          <span className="flex gap-3 shrink-0 font-bold">
            {!cloneActive && (
              <button type="button" onClick={() => updateSettings({ ttsProvider: clonedWith })}>
                Use
              </button>
            )}
            <button type="button" onClick={reset} className="text-slate-300 hover:text-white">
              Reset
            </button>
          </span>
        </div>
      )}

      <label className="flex items-center justify-center gap-2 py-2 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-dashed border-slate-700 text-xs text-slate-300 cursor-pointer focus-within:border-amber-500">
        {working === 'extract' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Upload className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="truncate">
          {working === 'extract' ? 'Extracting audio...' : fileName || 'Upload a video or recording'}
        </span>
        <input
          type="file"
          data-testid="clone-file"
          accept="audio/*,video/mp4,.mp4,.mp3,.wav,.m4a"
          onChange={handleFile}
          disabled={working !== null && working !== 'extract'}
          className="sr-only"
        />
      </label>

      {sample ? (
        <>
          <div className="flex items-center gap-2">
            <audio data-testid="clone-preview" controls src={sample.previewUrl} className="h-8 flex-1 min-w-0" />
            <span className="shrink-0 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-[11px] font-mono text-cyan-300">
              {sample.durationSec.toFixed(1)}s clip ready
            </span>
          </div>
          {sample.warning && <p className="text-[11px] text-amber-300">{sample.warning}</p>}
          <input
            aria-label="Voice name"
            data-testid="clone-name"
            placeholder="Voice name"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={FIELD}
          />
          {settings.ttsProvider !== 'elevenlabs' && (
            <input
              type="password"
              autoComplete="off"
              aria-label="ElevenLabs API key"
              placeholder="ElevenLabs API Key (only for ElevenLabs cloning)"
              value={settings.elevenlabsKey}
              onChange={(e) => updateSettings({ elevenlabsKey: e.target.value })}
              className={`${FIELD} font-mono`}
            />
          )}
          <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              data-testid="clone-consent"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 accent-amber-500"
            />
            I confirm this is my own voice or I have permission to clone it.
          </label>
          <button
            type="button"
            disabled={!canClone}
            data-testid="clone-local"
            onClick={() => clone('local-clone')}
            className="py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-bold text-emerald-300 transition disabled:opacity-50"
          >
            {working === 'local-clone' ? 'Saving...' : 'Save & Use Local Clone ($0 Offline)'}
          </button>
          <button
            type="button"
            disabled={!canClone}
            data-testid="clone-elevenlabs"
            onClick={() => clone('elevenlabs')}
            className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition disabled:opacity-50"
          >
            {working === 'elevenlabs' ? 'Cloning...' : 'Clone via ElevenLabs (Vercel + Local)'}
          </button>
        </>
      ) : (
        <p className="text-[11px] text-slate-500">
          Uses the first 30 seconds. Start with your clearest speech, with no music or other voices.
        </p>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-1.5 text-[11px] text-rose-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
        </div>
      )}
    </div>
  );
};
