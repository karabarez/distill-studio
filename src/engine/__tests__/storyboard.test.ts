import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CATEGORY_BLUEPRINTS } from '../categories';
import { DEFAULT_LANGUAGE, LANGUAGES, parseLanguage } from '../languages';
import { findWordOffsetMs, estimateWordTimestamps } from '../motion';
import { analyzeRetention } from '../retention';
import { StageRenderer } from '../StageRenderer';
import {
  buildDirectorPrompt,
  parseAndNormalizeStoryboard,
  parseLength,
  StoryboardLength,
  StoryboardOptions,
} from '../storyboard';
import { ProjectBeat } from '../types';

const BRAND = {
  nameLeft: 'My',
  nameRight: 'Channel',
  handle: '@mine',
  tagline: 'Mine',
  showWatermark: true,
  showCaptions: false,
};
const OPTIONS: StoryboardOptions = {
  source: 'How submarines navigate',
  category: 'science',
  stylePack: 'fast-tech',
  length: 'explainer',
  brand: BRAND,
};
const SCRIPT =
  'Submarines vanish beneath the ocean for months without any satellite signal. Gyroscopes measure every tiny rotation, and computers add those movements together to estimate position.';

const beat = (overrides: Record<string, unknown> = {}) => ({
  id: 'x1',
  chapter: 'Hidden',
  script: SCRIPT,
  primitive: 'KineticStamp',
  props: { bigText: 'NO GPS' },
  ...overrides,
});
const normalize = (raw: Record<string, unknown>, options: Partial<StoryboardOptions> = {}) =>
  parseAndNormalizeStoryboard(JSON.stringify(raw), { ...OPTIONS, ...options });
const normalizeBeat = (overrides: Record<string, unknown>, options?: Partial<StoryboardOptions>) =>
  normalize({ beats: [beat(overrides)] }, options).beats[0];
const isAnchored = (b: ProjectBeat, word: string) =>
  findWordOffsetMs(estimateWordTimestamps(b.script).words, word, 0, -1) >= 0;

describe('reading AI replies', () => {
  const json = JSON.stringify({ title: 'A', beats: [beat()] });

  it.each([
    ['plain JSON', json],
    ['fenced JSON', `\`\`\`json\n${json}\n\`\`\``],
    ['fenced JSON inside prose', `Here you go:\n\`\`\`\n${json}\n\`\`\`\nEnjoy!`],
    ['reasoning tags', `<think>maybe {"title":"B"}</think>${json}`],
    ['trailing commas', json.replace(/}$/, ',}')],
  ])('reads %s', (_, reply) => {
    const { category, stylePack, brand, length } = OPTIONS;
    const project = parseAndNormalizeStoryboard(reply, { category, stylePack, brand, length });
    expect(project).toMatchObject({ title: 'A', category, stylePack, brand: BRAND });
    expect(project.beats[0].script).toBe(SCRIPT);
  });

  it.each([
    ['no JSON', 'Sorry, I cannot do that.', /No storyboard JSON/],
    ['a truncated reply', json.slice(0, -20), /cut off/],
    ['a syntax error', '{"title": oops}', /syntax error/],
  ])('explains %s', (_, reply, message) => {
    expect(() => parseAndNormalizeStoryboard(reply, OPTIONS)).toThrow(message);
  });
});

describe('normalizing storyboards', () => {
  it('keeps valid data and the user brand kit', () => {
    const project = normalize({
      title: 'Blind Navigation',
      brand: { nameLeft: 'Evil' },
      beats: [
        beat({
          primitive: 'LiveChart',
          props: { title: 'DRIFT', unit: ' km', chartStyle: 'bar', points: [{ label: 'Day 1', value: 1 }, { label: 'Day 9', value: 9 }] },
          camera: [{ atMs: 0, x: 0, y: 0, zoom: 1 }, { atWord: 'Gyroscopes', x: 10, y: 5, zoom: 1.1 }],
          actions: [{ atWord: 'satellite', label: 'L', type: 'callout', calloutText: 'NO SIGNAL', sfx: 'crack' }],
        }),
      ],
    });
    expect(project).toMatchObject({ title: 'Blind Navigation', stylePack: 'fast-tech', brand: BRAND });
    expect(project.beats[0]).toMatchObject({
      primitive: 'LiveChart',
      props: { unit: ' km', chartStyle: 'bar', points: [{ value: 1 }, { value: 9 }] },
    });
    expect(project.beats[0].camera[1]).toMatchObject({ atWord: 'Gyroscopes', zoom: 1.1 });
    expect(project.beats[0].actions[0]).toMatchObject({ calloutText: 'NO SIGNAL', sfx: 'crack' });
  });

  it('fills in everything missing from a bare script', () => {
    const project = normalize({ beats: [{ script: SCRIPT }] });
    const [b] = project.beats;
    expect(project.title).toBe('How submarines navigate');
    expect(project.thumbnail.topLine).toBe('HOW SUBMARINES');
    expect(b).toMatchObject({ id: 'b1', chapter: 'Part 1', primitive: 'KineticStamp', words: [] });
    expect(b.camera[0]).toMatchObject({ atMs: 0, zoom: 1 });
    expect(b.camera.some((c) => c.atWord && isAnchored(b, c.atWord))).toBe(true);
    expect(b.actions.some((a) => a.type === 'callout' && isAnchored(b, a.atWord))).toBe(true);
  });

  it('survives junk values in every field', () => {
    const b = normalizeBeat({
      chapter: null,
      primitive: 7,
      props: 'x',
      camera: [null, 'x', { atWord: 'unspoken' }, { atMs: 0, zoom: 99, x: 'NaN' }],
      actions: [null, { atWord: 'unspoken' }],
      transition: 'spin',
      enterSfx: 'boom',
      pauseAfterMs: 1e9,
    });
    expect(b).toMatchObject({ primitive: 'KineticStamp', enterSfx: 'whoosh', pauseAfterMs: 2500 });
    expect(b.camera[0]).toMatchObject({ zoom: 1.3, x: 0 });
    expect([...b.camera, ...b.actions].every((e) => e.atWord !== 'unspoken')).toBe(true);
  });

  it.each([
    ['short', 3],
    ['explainer', 6],
    ['deep-dive', 10],
  ] as const)('clamps %s to %d beats and keeps the ending', (length, count) => {
    const beats = Array.from({ length: 14 }, (_, i) => beat({ id: `x${i}`, chapter: `C${i}` }));
    const project = normalize({ beats }, { length });
    expect(project.beats).toHaveLength(count);
    expect(project.beats[0].chapter).toBe('C0');
    expect(project.beats[count - 1].chapter).toBe('C13');
    expect(project.aspect).toBe(length === 'short' ? '9:16' : '16:9');
  });

  it('takes the shape of a pasted reply from the chosen length and keeps its extra beats', () => {
    const paste = (count: number, length: StoryboardLength) =>
      normalize({ beats: Array(count).fill(beat()) }, { length, keepExtraBeats: true });
    expect(paste(3, 'explainer')).toMatchObject({ aspect: '16:9', beats: { length: 3 } });
    expect(paste(8, 'explainer')).toMatchObject({ aspect: '16:9', beats: { length: 8 } });
    const short = paste(6, 'short');
    expect(short).toMatchObject({ aspect: '9:16', beats: { length: 6 } });
    expect(short.shorts[0].beatIds).toHaveLength(6);
    expect(paste(14, 'deep-dive').beats).toHaveLength(10);
  });

  it('rejects a storyboard with no narration', () => {
    expect(() => normalize({})).toThrow(/no beats/);
    expect(() => normalize({ beats: [{ chapter: 'Empty', script: ' ' }] })).toThrow();
  });

  it('remaps shorts to the final beat ids and drops unknown ones', () => {
    const beats = [beat({ id: 'intro' }), beat({ id: 'outro' })];
    const mapped = normalize({ beats, shorts: [{ title: 'S', beatIds: ['outro', 'ghost'] }] });
    expect(mapped.shorts).toMatchObject([{ id: 's1', title: 'S', beatIds: ['b2'] }]);
    const fallback = normalize({ beats, shorts: [{ beatIds: ['ghost'] }] });
    expect(fallback.shorts[0].beatIds).toEqual(['b1', 'b2']);
  });

  it('never repeats a transition in consecutive beats', () => {
    const beats = Array.from({ length: 6 }, () => beat({ transition: 'slide-up' }));
    const used = normalize({ beats }).beats.map((b) => b.transition);
    used.slice(1).forEach((t, i) => expect(t).not.toBe(used[i]));
  });

  it.each(['tech', 'history'] as const)('paces long bare %s narration', (category) => {
    // About 95 words per beat, with common words repeating as they do in real narration.
    const script = `${SCRIPT} The boat still drifts because each sensor carries a small error, and that error grows with every passing hour. Crews correct the estimate by comparing the seafloor below against detailed charts made years earlier. Others listen for gravity changes near underwater mountains, which act like silent landmarks. When the captain finally needs certainty, the submarine rises, lifts an antenna for a few seconds, grabs one satellite fix, and disappears again before anybody notices.`;
    const project = normalize({ beats: Array(10).fill({ script }) }, { category, length: 'deep-dive' });
    expect(analyzeRetention(project).score).toBeGreaterThanOrEqual(85);
    const ids = project.beats.flatMap((b) => [...b.camera, ...b.actions].map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('visual props', () => {
  it('projects latitude/longitude onto the map', () => {
    const b = normalizeBeat({
      primitive: 'vectormap',
      props: { points: [{ name: 'Singapore', lat: 1.35, lon: 103.8 }, { name: 'Tokyo', x: 1, y: 1 }, { name: 'Nowhere' }] },
    });
    expect(b.primitive).toBe('VectorMap');
    expect(b.props.points).toEqual([
      { name: 'SINGAPORE', x: 788, y: 246 },
      { name: 'TOKYO', x: 888, y: 155 },
    ]);
  });

  it('draws decimal charts as lines and parses formatted numbers', () => {
    const b = normalizeBeat({
      primitive: 'LiveChart',
      props: { chartStyle: 'bar', points: [{ label: 'A', value: '$1,200' }, { label: 'B', value: 0.5 }] },
    });
    expect(b.props).toMatchObject({ chartStyle: 'line', points: [{ value: 1200 }, { value: 0.5 }] });
  });

  it.each([
    ['LiveChart', { title: 'SALES', points: [{ label: 'A', value: 'lots' }] }],
    ['VectorMap', { title: 'SALES', points: [] }],
    ['NodeFlow', { title: 'SALES', nodes: [null] }],
    ['ParallaxCutout', { title: 'SALES', imageUrl: 'https://made-up.example/a.png' }],
    ['CustomSVG', { title: 'SALES', svgCode: '<img src=x onerror=alert(1)>' }],
  ])('replaces an unusable %s with a text stamp', (primitive, props) => {
    const b = normalizeBeat({ primitive, props });
    expect(b.primitive).toBe('KineticStamp');
    expect(b.props).toEqual({ eyebrow: 'KEY IDEA', bigText: 'SALES' });
  });

  it('keeps an image the user supplied', () => {
    const imageUrl = 'https://example.com/sub.png';
    const b = normalizeBeat(
      { primitive: 'ParallaxCutout', props: { title: 'T', imageUrl } },
      { source: `Use ${imageUrl} please` }
    );
    expect(b).toMatchObject({ primitive: 'ParallaxCutout', props: { imageUrl } });
  });

  it('accepts every visual used by the starter projects', () => {
    for (const blueprint of Object.values(CATEGORY_BLUEPRINTS)) {
      const starter = blueprint.createStarterProject();
      const project = normalize({ beats: starter.beats });
      project.beats.forEach((b, i) => {
        expect(b.primitive).toBe(starter.beats[i].primitive);
        expect(Object.keys(starter.beats[i].props)).toEqual(
          expect.arrayContaining(Object.keys(b.props))
        );
      });
    }
  });
});

describe('buildDirectorPrompt', () => {
  it.each([
    ['short', 3],
    ['explainer', 6],
    ['deep-dive', 10],
  ] as const)('asks for the right number of beats for %s', (length, count) => {
    const prompt = buildDirectorPrompt({ topic: 'Tides', category: 'science', length, language: 'en' });
    expect(prompt).toContain(`exactly ${count} beats`);
  });

  it('documents every allowed primitive and transition, and includes the topic', () => {
    const prompt = buildDirectorPrompt({
      topic: ' Suez ',
      category: 'history',
      length: 'short',
      language: 'en',
    });
    for (const name of [
      'ArticleHighlight', 'VectorMap', 'LiveChart', 'ParticleSim', 'ParallaxCutout', 'NodeFlow',
      'UIMockup', 'MathMorph', 'KineticStamp', 'DistilledDrop',
    ]) {
      expect(prompt).toContain(`- ${name}: {`);
    }
    expect(prompt).toContain('whip-left | zoom-through | slide-up | whip-right | wipe-push | cut');
    expect(prompt).not.toContain('CustomSVG');
    expect(prompt.endsWith('\nSuez')).toBe(true);
  });

  it('asks chat apps for a copyable code block', () => {
    const options = { topic: 'Tides', category: 'science', length: 'short', language: 'en' } as const;
    expect(buildDirectorPrompt({ ...options, forChat: true })).toContain('```json code block');
    expect(buildDirectorPrompt(options)).toContain('no markdown fences');
  });

  it('defaults unknown lengths to explainer', () => {
    expect(parseLength('deep-dive')).toBe('deep-dive');
    expect(parseLength('toString')).toBe('explainer');
    expect(parseLength(undefined)).toBe('explainer');
  });
});

describe('partial replies', () => {
  it('keeps the usable beats and fills in everything else', () => {
    const project = normalize({
      beats: [null, 'nope', { script: '   ' }, { script: SCRIPT }, beat({ props: null })],
      thumbnail: 'nope',
      shorts: [{ beatIds: ['missing'] }, 7],
    });
    expect(project.title).toBe('How submarines navigate');
    expect(project.beats.map((b) => b.id)).toEqual(['b1', 'b2']);
    expect(project.beats[0]).toMatchObject({ chapter: 'Part 1', primitive: 'KineticStamp' });
    expect(project.thumbnail).toMatchObject({ topLine: 'HOW SUBMARINES', variant: 'bold-left' });
    expect(project.shorts).toHaveLength(1);
    expect(project.shorts[0].beatIds).toEqual(['b1', 'b2']);
  });

  it('gives an untitled reply with no topic a name', () => {
    expect(normalize({ beats: [beat()] }, { source: '' }).title).toBe('Untitled Video');
  });

  it.each([
    ['an array', '[1, 2]', /No storyboard JSON/],
    ['an unclosed string', '{"title": "Hal', /cut off/],
    ['beats that are not a list', '{"beats": "soon"}', /no beats/],
  ])('rejects %s', (_, reply, message) => {
    expect(() => parseAndNormalizeStoryboard(reply, OPTIONS)).toThrow(message);
  });
});

describe('DistilledDrop takeaway', () => {
  const FIRST_SENTENCE = SCRIPT.split(/(?<=\.) /)[0];
  const drop = (props: unknown) => ({ beats: [beat({ primitive: 'DistilledDrop', props })] });
  /** The words on the stage once the whole sentence has been revealed. */
  const onStage = (project: ReturnType<typeof normalize>) =>
    renderToStaticMarkup(createElement(StageRenderer, { project, frame: 150 })).replace(
      /<[^>]+>/g,
      ' '
    ).replace(/\s+/g, ' ');

  it.each([
    ['summary', { summary: 'Drift adds up.' }, 'Drift adds up.'],
    ['takeaway', { takeaway: 'Drift adds up.' }, 'Drift adds up.'],
    ['sentence', { sentence: 'Drift adds up.' }, 'Drift adds up.'],
    ['dropText', { dropText: 'Drift adds up.' }, 'Drift adds up.'],
    ['text', { text: 'Drift adds up.' }, 'Drift adds up.'],
    ['headline', { headline: 'Drift adds up.' }, 'Drift adds up.'],
    ['a blank summary and a takeaway', { summary: ' ', takeaway: 'Drift adds up.' }, 'Drift adds up.'],
    ['only the script', {}, FIRST_SENTENCE],
    ['no props at all', undefined, FIRST_SENTENCE],
  ])('shows real copy when the AI returns %s', (_, props, expected) => {
    const project = normalize(drop(props));
    expect(project.beats[0]).toMatchObject({
      primitive: 'DistilledDrop',
      props: { summary: expected },
    });
    expect(onStage(project)).toContain(expected);
    expect(onStage(project)).not.toContain('crystal-clear');
  });

  it('shortens a very long script sentence at a word', () => {
    const script = `${'steady '.repeat(60)}end.`;
    const { summary } = normalizeBeat({ primitive: 'DistilledDrop', props: {}, script }).props;
    expect(summary).toMatch(/^(steady )+steady…$/);
    expect(String(summary).length).toBeLessThanOrEqual(141);
  });

  it('uses the script when the visual is picked by hand', () => {
    const project = normalize({ beats: [beat()] });
    project.beats[0].primitive = 'DistilledDrop';
    expect(onStage(project)).toContain(FIRST_SENTENCE);
  });
});

describe('languages', () => {
  const EDGE_VOICE = /^[a-z]{2}-[A-Z]{2}-\w+Neural$/;

  it.each(Object.entries(LANGUAGES))('has a complete entry for %s', (id, config) => {
    expect(config.id).toBe(id);
    expect(config.label && config.nativeLabel && config.previewText).toBeTruthy();
    const voiceIds = config.voices.map((v) => v.id);
    expect(voiceIds).toContain(config.defaultVoice);
    expect(new Set(voiceIds).size).toBe(voiceIds.length);
    voiceIds.forEach((voice) => expect(voice).toMatch(EDGE_VOICE));
    config.voices.forEach((v) => expect(v.label.trim()).not.toBe(''));
    expect(config.directorInstruction.trim()).not.toBe('');
    expect(config.exampleTopics.length).toBeGreaterThan(0);
    config.exampleTopics.forEach((topic) => expect(topic.trim()).not.toBe(''));
  });

  it.each(Object.values(LANGUAGES))('tells the AI to write in $label', (config) => {
    const prompt = buildDirectorPrompt({
      topic: 'Tides',
      category: 'science',
      length: 'short',
      language: config.id,
    });
    expect(prompt).toContain(`LANGUAGE: ${config.label}\n${config.directorInstruction}`);
    Object.values(LANGUAGES)
      .filter((other) => other.id !== config.id)
      .forEach((other) => expect(prompt).not.toContain(other.directorInstruction));
  });

  it('asks for Spanish text with English JSON keys', () => {
    const topic = LANGUAGES.es.exampleTopics[2];
    const prompt = buildDirectorPrompt({
      topic,
      category: 'psychology',
      length: 'explainer',
      language: 'es',
    });
    expect(topic).toBe('Por qué ocurren los atascos de tráfico sin ningún accidente');
    expect(prompt).toContain('neutral Latin American / international Spanish');
    expect(prompt).toContain('Keep all JSON keys');
    expect(prompt).toContain('á, é, í, ó, ú, and ñ');
    expect(prompt).toContain('"script": "Spoken narration for this beat"');
    expect(prompt.endsWith(`\n${topic}`)).toBe(true);
  });

  it('falls back to English for unknown languages', () => {
    expect(parseLanguage('es')).toBe('es');
    for (const value of ['fr', 'toString', undefined, 7]) {
      expect(parseLanguage(value)).toBe(DEFAULT_LANGUAGE);
    }
  });

  it.each([
    ['es', 'Un solo niño frena y la acción provoca ¡tráfico! durante varias horas enteras.', 'acción', 'tráfico'],
    ['hi', 'एक गाड़ी अचानक रुकती है और पूरी सड़क पर ट्रैफ़िक जाम फैल जाता है।', 'सड़क', 'ट्रैफ़िक'],
  ])('keeps the cues of a %s storyboard', (_, script, cameraWord, calloutWord) => {
    const b = normalizeBeat({
      script,
      camera: [{ atWord: cameraWord, x: 10, y: 0, zoom: 1.1 }],
      actions: [{ atWord: calloutWord, type: 'callout', calloutText: 'X' }],
    });
    expect(b.camera.map((c) => c.atWord)).toContain(cameraWord);
    expect(b.actions.map((a) => a.atWord)).toEqual([calloutWord]);
    // Cues the parser adds itself must be found in the script too.
    [...b.camera, ...b.actions].forEach((e) => e.atWord && expect(isAnchored(b, e.atWord)).toBe(true));
  });

  it('ends a Hindi takeaway at the danda', () => {
    const script = 'जाम बिना वजह लगता है। अब आप जानते हैं।';
    const { summary } = normalizeBeat({ primitive: 'DistilledDrop', props: {}, script }).props;
    expect(summary).toBe('जाम बिना वजह लगता है।');
  });
});
