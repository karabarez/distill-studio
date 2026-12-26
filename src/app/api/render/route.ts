import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { checkSameOrigin } from '@/server/originGuard';
import { isHosted } from '@/server/runtime';

const execFileAsync = promisify(execFile);

/** Long videos need longer: a render takes roughly as long as the video plays, or a few times that. */
const TIMEOUT_MS = 30 * 60_000;

export async function POST(req: NextRequest) {
  const crossOrigin = checkSameOrigin(req);
  if (crossOrigin) return crossOrigin;

  if (isHosted()) {
    return NextResponse.json(
      {
        error:
          'Native Playwright + FFmpeg H.264 rendering runs in Local / Docker mode ($0 server bills). Download your project JSON and run `npm run render:local -- out/project.json` locally!',
      },
      { status: 400 }
    );
  }

  try {
    const body = await req.json();
    const { project, aspect = '16:9', beatIds } = body;
    if (!project?.beats) {
      return NextResponse.json({ error: 'Invalid project payload.' }, { status: 400 });
    }

    const outDir = path.join(process.cwd(), 'out');
    await fs.mkdir(outDir, { recursive: true });
    // Imported projects choose their own id, so it must not be able to point outside `out/`.
    const safeId = String(project.id ?? '').replace(/[^\w-]+/g, '-').slice(0, 60);
    const jobId = `${safeId || 'video'}-${Date.now().toString(36)}`;
    const manifestPath = path.join(outDir, `${jobId}.job.json`);
    const outputMp4 = path.join(outDir, `${jobId}-${aspect === '9:16' ? 'short' : '16x9'}.mp4`);

    await fs.writeFile(
      manifestPath,
      JSON.stringify({ project, aspect, beatIds, outputMp4 }, null, 2),
      'utf-8'
    );

    const workerPath = path.join(process.cwd(), 'workers', 'render_mp4.mjs');
    await execFileAsync(process.execPath, [workerPath, manifestPath], {
      // This server may not be on the default port. Next sets PORT to the one it uses.
      env: {
        ...process.env,
        DISTILL_RENDER_URL:
          process.env.DISTILL_RENDER_URL ||
          `http://127.0.0.1:${process.env.PORT || 3000}/render`,
      },
      timeout: TIMEOUT_MS,
      maxBuffer: 10 * 1024 * 1024,
    });

    return NextResponse.json({
      ok: true,
      outputPath: outputMp4,
    });
  } catch (err) {
    return NextResponse.json(
      {
        // The worker prints why it failed to stderr; `message` would start with the whole command.
        error:
          (err as { stderr?: string }).stderr?.trim() ||
          (err instanceof Error
            ? err.message
            : 'Local render failed. Ensure `playwright` and `ffmpeg` are installed locally.'),
      },
      { status: 500 }
    );
  }
}
