import { describe, expect, it } from 'vitest';
import { SCENES, type SceneId } from '../src/config';
import { DANGER, TUNES } from '../src/config/tunes';
import { barSteps, hertz, loopSteps, notesAt, paceOf, pitch, type Mood, type Note } from '../src/view/score';

const PLACES = Object.keys(SCENES) as SceneId[];
const loop = (id: SceneId, mood: Mood, level = 1): Note[][] => Array.from({ length: loopSteps(TUNES[id]) }, (_, i) => notesAt(TUNES[id], i, mood, level));
const midi = (freq: number) => 69 + 12 * Math.log2(freq / 440);
const count = (steps: Note[][]) => steps.reduce((n, s) => n + s.length, 0);

describe('夜市音樂', () => {
  it('音名換成頻率', () => {
    expect(hertz(pitch('A4'))).toBe(440);
    expect(pitch('C4')).toBe(60);
    expect(pitch('A#5')).toBe(82);
    expect(() => pitch('H4')).toThrow();
  });

  it.each(PLACES)('%s：十六小節，每小節的格數都對', (id) => {
    const t = TUNES[id];
    expect(t.melody).toHaveLength(16);
    expect(t.chords).toHaveLength(16);
    for (const row of t.melody) expect(row.split(' '), row).toHaveLength(t.beats * 2);
    for (const row of [t.bass, t.comp, ...Object.values(t.drums)]) expect(row, row).toHaveLength(barSteps(t));
  });

  it.each(PLACES)('%s：每個音都在音階裡，也都在聽得舒服的範圍', (id) => {
    const t = TUNES[id];
    for (const [mood, scale] of [['menu', t.scale], ['play', t.scale], ['jackpot', t.scale], ['boss', DANGER.scale]] as const) {
      for (const n of loop(id, mood, 4).flat()) {
        if (n.freq === 0) continue;
        const m = midi(n.freq);
        expect(Math.abs(m - Math.round(m))).toBeLessThan(1e-6);
        expect(scale, `${mood} ${n.voice} ${m}`).toContain((((Math.round(m) - t.root) % 12) + 12) % 12);
        expect(n.freq).toBeGreaterThan(50);
        expect(n.freq).toBeLessThan(3000);
        expect(n.length).toBeGreaterThan(0);
      }
    }
  });

  it.each(PLACES)('%s：每小節第一個旋律音和和弦合得來', (id) => {
    const t = TUNES[id];
    t.melody.forEach((row, bar) => {
      const first = row.split(' ')[0]!;
      const tones = [0, 2, 4, 5, 6].map((n) => t.scale[(t.chords[bar]! + n) % 7]!);
      expect(tones, `第 ${bar + 1} 小節 ${first}`).toContain((pitch(first) - t.root + 120) % 12);
    });
  });

  it.each(PLACES)('%s：連擊越高樂器越多，選單最安靜，大獎最熱鬧', (id) => {
    const [menu, one, two, three, jackpot] = [count(loop(id, 'menu')), count(loop(id, 'play', 1)), count(loop(id, 'play', 2)), count(loop(id, 'play', 3)), count(loop(id, 'jackpot', 1))];
    expect(menu).toBeLessThan(one / 2);
    expect(two).toBeGreaterThan(one);
    expect(three).toBeGreaterThan(two);
    expect(jackpot).toBe(three);
    expect(count(loop(id, 'play', 4))).toBe(three);
  });

  it('魔王快兩成，大獎快一成半', () => {
    expect(paceOf(TUNES.street, 'boss') / paceOf(TUNES.street, 'play')).toBeCloseTo(1.2);
    expect(paceOf(TUNES.street, 'jackpot') / paceOf(TUNES.street, 'play')).toBeCloseTo(1.15);
  });

  it('同一格不會同時發太多聲音，手機才跟得上', () => {
    for (const id of PLACES) for (const mood of ['play', 'boss', 'jackpot'] as const) for (const step of loop(id, mood, 4)) expect(step.length).toBeLessThanOrEqual(12);
  });
});
