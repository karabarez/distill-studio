import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../render/route';
import { CROSS_ORIGIN, jsonRequest, stubCleanEnv } from './helpers';

const { runWorker } = vi.hoisted(() => ({ runWorker: vi.fn() }));
vi.mock('node:child_process', async () => {
  const { promisify } = await import('node:util');
  return { execFile: Object.assign(() => {}, { [promisify.custom]: runWorker }) };
});

const PROJECT = { id: 'demo', beats: [] };

describe('POST /api/render', () => {
  let cwd: string;
  beforeEach(() => {
    vi.resetAllMocks();
    stubCleanEnv();
    cwd = mkdtempSync(path.join(os.tmpdir(), 'render-route-'));
    vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(cwd, { recursive: true });
  });

  it('writes a job file and runs the render worker on it', async () => {
    const res = await POST(jsonRequest({ project: PROJECT, aspect: '9:16', beatIds: ['b1'] }));
    const { outputPath } = await res.json();
    expect(res.status).toBe(200);
    expect(outputPath).toMatch(/demo-\w+-short\.mp4$/);
    const manifest = runWorker.mock.calls[0][1][1];
    expect(JSON.parse(readFileSync(manifest, 'utf-8'))).toEqual({
      project: PROJECT,
      aspect: '9:16',
      beatIds: ['b1'],
      outputMp4: outputPath,
    });
  });

  it('refuses requests from other websites', async () => {
    const res = await POST(jsonRequest({ project: PROJECT }, CROSS_ORIGIN));
    expect(res.status).toBe(403);
    expect(runWorker).not.toHaveBeenCalled();
  });

  it('keeps files inside out/, whatever the project id says', async () => {
    for (const id of ['../../escape', '/etc/x', '..\\up', '...']) {
      const res = await POST(jsonRequest({ project: { id, beats: [] } }));
      expect(path.dirname((await res.json()).outputPath)).toBe(path.join(cwd, 'out'));
      expect(path.dirname(runWorker.mock.lastCall![1][1])).toBe(path.join(cwd, 'out'));
    }
  });

  it('renders from the port this server runs on', async () => {
    vi.stubEnv('DISTILL_RENDER_URL', '');
    vi.stubEnv('PORT', '4321');
    await POST(jsonRequest({ project: PROJECT }));
    expect(runWorker.mock.lastCall![2].env.DISTILL_RENDER_URL).toBe('http://127.0.0.1:4321/render');
  });

  it('is local-only, needs a project, and reports worker errors', async () => {
    expect((await POST(jsonRequest({}))).status).toBe(400);
    runWorker.mockRejectedValue(new Error('ffmpeg not found'));
    const failed = await POST(jsonRequest({ project: PROJECT }));
    expect(failed.status).toBe(500);
    expect((await failed.json()).error).toBe('ffmpeg not found');
    runWorker.mockRejectedValue(
      Object.assign(new Error('Command failed: node worker'), { stderr: 'FFmpeg was not found.\n' })
    );
    const explained = await POST(jsonRequest({ project: PROJECT }));
    expect((await explained.json()).error).toBe('FFmpeg was not found.');
    vi.stubEnv('VERCEL', '1');
    expect((await POST(jsonRequest({ project: PROJECT }))).status).toBe(400);
  });
});
