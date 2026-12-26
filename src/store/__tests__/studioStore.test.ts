import { beforeEach, describe, expect, it } from 'vitest';
import { analyzeRetention } from '@/engine/retention';
import { useStudioStore } from '../studioStore';

describe('studio Zustand store', () => {
  beforeEach(() => {
    useStudioStore.getState().loadCategoryStarter('psychology');
  });

  it('switches category starters cleanly and resets playback frame', () => {
    const store = useStudioStore.getState();
    store.setFrame(120);
    store.loadCategoryStarter('finance');

    const next = useStudioStore.getState();
    expect(next.project.category).toBe('finance');
    expect(next.frame).toBe(0);
    expect(next.activeShortId).toBeNull();
    expect(next.selectedBeatId).toBe(next.project.beats[0].id);
  });

  it('adds, updates, and deletes beats while protecting the last remaining beat', () => {
    const initialCount = useStudioStore.getState().project.beats.length;
    useStudioStore.getState().addBeat('LiveChart');

    let state = useStudioStore.getState();
    expect(state.project.beats.length).toBe(initialCount + 1);
    const addedId = state.selectedBeatId;

    state.updateBeat(addedId, { chapter: 'Custom Beat', transition: 'zoom-through' });
    state = useStudioStore.getState();
    const updated = state.project.beats.find((b) => b.id === addedId);
    expect(updated?.chapter).toBe('Custom Beat');
    expect(updated?.transition).toBe('zoom-through');

    state.deleteBeat(addedId);
    expect(useStudioStore.getState().project.beats.length).toBe(initialCount);
  });

  it('updates motionStyle toggles and binds word actions & camera pushes', () => {
    const beatId = useStudioStore.getState().project.beats[0].id;
    const prevActions = useStudioStore.getState().project.beats[0].actions.length;
    const prevCam = useStudioStore.getState().project.beats[0].camera.length;

    useStudioStore.getState().updateMotionStyle({ steppedMotion: false, paperGrain: false });
    useStudioStore.getState().addWordAction(beatId, 'traffic!', 'marker');
    useStudioStore.getState().addCameraPush(beatId, 'highway');

    const next = useStudioStore.getState();
    expect(next.project.motionStyle?.steppedMotion).toBe(false);
    expect(next.project.motionStyle?.paperGrain).toBe(false);
    expect(next.project.beats[0].actions.length).toBe(prevActions + 1);
    expect(next.project.beats[0].actions.at(-1)?.atWord).toBe('traffic');
    expect(next.project.beats[0].camera.length).toBe(prevCam + 1);
  });
});

describe('shorts slicer', () => {
  const get = useStudioStore.getState;
  beforeEach(() => get().loadCategoryStarter('finance'));

  it('adds a short from the first two beats and switches to vertical', () => {
    const count = get().project.shorts.length;
    get().addShortSlice();
    const added = get().project.shorts.at(-1)!;
    expect(get().project.shorts).toHaveLength(count + 1);
    expect(added.beatIds).toEqual(get().project.beats.slice(0, 2).map((b) => b.id));
    expect(get()).toMatchObject({ activeShortId: added.id, aspect: '9:16', frame: 0 });
  });

  it('updates only the short it is given', () => {
    get().addShortSlice();
    const { shorts } = get().project;
    get().updateShortSlice(shorts.at(-1)!.id, { title: 'Renamed' });
    expect(get().project.shorts).toEqual([
      ...shorts.slice(0, -1),
      { ...shorts.at(-1), title: 'Renamed' },
    ]);
  });

  it('deselects a short only when that short is deleted', () => {
    get().addShortSlice();
    const active = get().activeShortId!;
    get().deleteShortSlice('someone-else');
    expect(get().activeShortId).toBe(active);
    get().deleteShortSlice(active);
    expect(get().activeShortId).toBeNull();
    expect(get().project.shorts.some((s) => s.id === active)).toBe(false);
  });

  it('goes vertical and rewinds when a short is selected, and keeps the aspect after', () => {
    get().setFrame(90);
    expect(get().aspect).toBe('16:9');
    get().setActiveShortId('s1');
    expect(get()).toMatchObject({ activeShortId: 's1', aspect: '9:16', frame: 0 });
    get().setActiveShortId(null);
    expect(get()).toMatchObject({ activeShortId: null, aspect: '9:16' });
  });
});

describe('project edits', () => {
  const get = useStudioStore.getState;
  beforeEach(() => get().loadCategoryStarter('psychology'));

  it('merges title, style, brand, thumbnail, and beat props', () => {
    const before = get().project;
    get().updateTitle('New title');
    get().setStylePack('fast-tech');
    get().updateBrand({ nameLeft: 'Mine' });
    get().updateThumbnail({ badge: 'NEW' });
    get().updateBeatProps(before.beats[0].id, { extra: 1 });
    expect(get().project).toMatchObject({
      title: 'New title',
      stylePack: 'fast-tech',
      brand: { ...before.brand, nameLeft: 'Mine' },
      thumbnail: { ...before.thumbnail, badge: 'NEW' },
    });
    expect(get().project.beats[0].props).toEqual({ ...before.beats[0].props, extra: 1 });
    expect(get().project.beats[1]).toBe(before.beats[1]);
  });

  it('removes one action from one beat', () => {
    const id = get().project.beats[0].id;
    get().addWordAction(id, 'traffic');
    const { actions } = get().project.beats[0];
    get().removeAction(id, actions.at(-1)!.id);
    expect(get().project.beats[0].actions).toEqual(actions.slice(0, -1));
  });

  it('auto-fixes pacing in the open project', () => {
    for (const { id } of get().project.beats) get().updateBeat(id, { camera: [], actions: [] });
    expect(analyzeRetention(get().project).issues).not.toEqual([]);
    get().runAutoFixRetention();
    expect(analyzeRetention(get().project).issues).toEqual([]);
  });

  it('never deletes the last beat', () => {
    get().startBlank();
    get().deleteBeat(get().project.beats[0].id);
    expect(get().project.beats).toHaveLength(1);
  });

  it('starts blank with one empty beat, keeping category, style, and brand', () => {
    get().updateBrand({ nameLeft: 'Mine' });
    get().addShortSlice();
    get().setFrame(50);
    const { category, stylePack, brand } = get().project;
    get().startBlank();
    expect(get().project).toMatchObject({ category, stylePack, brand, shorts: [] });
    expect(get().project.beats).toMatchObject([{ script: '', words: [], actions: [] }]);
    expect(get()).toMatchObject({
      selectedBeatId: get().project.beats[0].id,
      activeShortId: null,
      frame: 0,
    });
  });

  it('opens a project from the start', () => {
    get().setFrame(50);
    get().setActiveShortId('s1');
    const project = { ...get().project, id: 'loaded' };
    get().setProject(project);
    expect(get()).toMatchObject({ project, activeShortId: null, frame: 0 });
  });

  it('merges settings and toggles view options', () => {
    const { settings, showSafeZone } = get();
    get().updateSettings({ ttsProvider: 'kokoro' });
    expect(get().settings).toEqual({ ...settings, ttsProvider: 'kokoro' });
    get().updateSettings(settings);
    get().toggleSafeZone();
    expect(get().showSafeZone).toBe(!showSafeZone);
    get().toggleSafeZone();
  });

  it('keeps accents and vowel signs when a word becomes a cue', () => {
    const { project, addWordAction, addCameraPush } = useStudioStore.getState();
    const { id } = project.beats[0];
    addWordAction(id, '¿tráfico?');
    addCameraPush(id, 'दुनिया।');
    const [beat] = useStudioStore.getState().project.beats;
    expect(beat.actions.at(-1)).toMatchObject({ atWord: 'tráfico', calloutText: 'TRÁFICO' });
    expect(beat.camera.at(-1)?.atWord).toBe('दुनिया');
  });
});
