import { describe, expect, it } from 'vitest';
import { CATEGORY_LIST } from '../categories';
import { computeTimeline } from '../motion';
import { parseProjectFile, validateImportedProject } from '../projectImport';
import { DistillProject } from '../types';

const starter = () => CATEGORY_LIST[0].createStarterProject();
const beat = (change: object = {}) => ({ script: 'Hello there.', primitive: 'KineticStamp', ...change });

function accept(raw: unknown): DistillProject {
  const result = validateImportedProject(raw);
  if (!result.ok) throw new Error(result.error);
  return result.project;
}

describe('validateImportedProject', () => {
  it.each(CATEGORY_LIST.map((c) => [c.id, c] as const))('returns the %s starter unchanged', (_, c) => {
    const project = c.createStarterProject();
    expect(accept(JSON.parse(JSON.stringify(project)))).toEqual(project);
  });

  it('keeps voices, styles, and text the user cleared', () => {
    const project: DistillProject = {
      ...starter(),
      title: '',
      aspect: '9:16',
      language: 'es',
      motionStyle: { steppedMotion: true, paperGrain: false, defaultTransition: 'cut' },
      thumbnail: { topLine: '', accentLine: ' X ', variant: 'center-stamp' },
    };
    Object.assign(project.brand, { iconDataUrl: 'data:image/png;base64,QQ==', showCaptions: false });
    Object.assign(project.beats[0], {
      script: '',
      transition: 'wipe-push',
      audioUrl: 'data:audio/mpeg;base64,QQ==',
      audioDurationMs: 1200,
      audioProvider: 'edge',
      audioVoice: 'en-US-AvaNeural',
      words: [{ word: 'Hi', startMs: 0, endMs: 300 }],
    });
    expect(accept(JSON.parse(JSON.stringify(project)))).toEqual(project);
  });

  it.each([
    ['a package.json', { name: 'app', version: '1.0.0' }, /not a DistillStudio project/],
    ['a list', [1, 2], /not a DistillStudio project/],
    ['null', null, /not a DistillStudio project/],
    ['beats that are not a list', { beats: 'x' }, /not a DistillStudio project/],
    ['no beats', { beats: [] }, /no beats/],
    ['too many beats', { beats: Array(101).fill(beat()) }, /101 beats.*limit is 100/],
    ['an empty beat', { beats: [beat(), {}] }, /Beat 2.*script is missing/],
    ['a beat that is not an object', { beats: [null] }, /Beat 1 is damaged/],
    ['a missing visual', { beats: [beat({ primitive: undefined })] }, /Beat 1 uses a visual/],
    ['an unknown visual', { beats: [beat({ primitive: 'toString' })] }, /"toString"/],
  ])('explains why it rejects %s', (_, raw, message) => {
    const result = validateImportedProject(raw);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(message) });
  });

  it('fills in everything optional', () => {
    const project = accept({ beats: [beat(), beat()] });
    expect(project).toMatchObject({
      id: 'imported-project',
      title: 'Imported Video',
      category: 'psychology',
      stylePack: 'editorial-paper',
      fps: 30,
      aspect: '16:9',
      brand: { nameLeft: 'Distill', showCaptions: true },
      thumbnail: { variant: 'bold-left' },
      shorts: [],
    });
    expect(project).not.toHaveProperty('language');
    expect(project.beats.map((b) => [b.id, b.chapter])).toEqual([
      ['beat-1', 'Beat 1'],
      ['beat-2', 'Beat 2'],
    ]);
    expect(project.beats[0]).toMatchObject({
      words: [],
      actions: [],
      props: {},
      camera: [{ atMs: 0, zoom: 1 }],
    });
  });

  it('repairs values that would break the studio', () => {
    const project = accept({
      id: '../../etc/x',
      category: 'constructor',
      stylePack: 7,
      language: 'xx',
      fps: 0,
      aspect: '4:3',
      brand: { nameLeft: {}, iconDataUrl: 'https://evil.example/a.png' },
      thumbnail: [],
      motionStyle: { defaultTransition: 'spin' },
      shorts: [{ beatIds: ['a', 'gone', 5] }, { beatIds: ['gone'] }, 'x'],
      beats: [
        beat({
          id: 'a',
          pauseAfterMs: 1e12,
          audioDurationMs: Infinity,
          audioUrl: 'https://evil.example/a.mp3',
          words: [{ word: 'Hi', startMs: 0, endMs: 9 }, { word: 5 }, null],
          camera: [{ atWord: 'Hello', x: 'left', zoom: 0 }, 'x'],
          actions: [{ atWord: 'there', type: 'explode', sfx: 'boom' }, { label: 'no word' }],
          transition: 'spin',
        }),
        beat({
          id: 'a',
          primitive: 'LiveChart',
          props: { points: [null, { label: 'A', value: '1,200' }, { label: {}, value: 2 }, { value: 'x' }] },
        }),
        beat({ primitive: 'UIMockup', props: { lines: ['ok', { a: 1 }, 5] } }),
        beat({ primitive: 'NodeFlow', props: { nodes: 'x' } }),
      ],
    });
    expect(project).toMatchObject({
      id: '-etc-x',
      category: 'psychology',
      stylePack: 'editorial-paper',
      fps: 12,
      aspect: '16:9',
      brand: { nameLeft: 'Distill' },
      motionStyle: { steppedMotion: true, paperGrain: true, defaultTransition: 'auto' },
      shorts: [{ id: 'short-1', beatIds: ['a'] }],
    });
    expect(project.brand).not.toHaveProperty('iconDataUrl');
    const [first, chart, terminal, flow] = project.beats;
    expect(first).toMatchObject({
      pauseAfterMs: 60_000,
      words: [{ word: 'Hi' }],
      camera: [{ atWord: 'Hello', x: 0, zoom: 0.2 }],
      actions: [{ atWord: 'there', type: 'callout' }],
    });
    for (const key of ['audioUrl', 'audioDurationMs', 'transition']) expect(first).not.toHaveProperty(key);
    expect(chart.id).toBe('a-2');
    expect(chart.props.points).toEqual([{ label: 'A', value: 1200 }, { value: 2 }]);
    expect(terminal.props.lines).toEqual(['ok', '5']);
    expect(flow.props.nodes).toEqual([]);
    expect(Number.isFinite(computeTimeline(project.beats, project.fps).totalMs)).toBe(true);
  });

  it('cleans custom SVG markup', () => {
    const svgCode = '<svg onload="x()"><path d="M0 0"/><script>x()</script></svg>';
    const project = accept({ beats: [beat({ primitive: 'CustomSVG', props: { svgCode } })] });
    expect(project.beats[0].props.svgCode).toBe('<svg><path d="M0 0"/></svg>');
  });
});

describe('parseProjectFile', () => {
  it('opens an exported file, and explains a damaged one', () => {
    const json = JSON.stringify(starter(), null, 2);
    expect(parseProjectFile(json).ok).toBe(true);
    for (const text of ['', 'hello', json.slice(0, 300)]) {
      expect(parseProjectFile(text)).toMatchObject({ ok: false, error: expect.stringMatching(/not valid JSON/) });
    }
  });
});
