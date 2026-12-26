import { DANGER, FESTIVAL, type Drum, type Tune } from '../config/tunes';

/** 目前的氣氛：選單只有輕輕的旋律，魔王來了換成緊張的，射氣球時全部樂器一起上 */
export type Mood = 'menu' | 'play' | 'boss' | 'jackpot';
export type Voice = 'lead' | 'high' | 'bass' | 'comp' | 'arp' | 'stab' | Drum;
export interface Note {
  voice: Voice;
  /** 頻率；鼓沒有音高，是 0 */
  freq: number;
  /** 響幾格（四分之一拍） */
  length: number;
}

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 音名換成 MIDI 音高，例如 A4 是 69 */
export function pitch(name: string): number {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name) ?? [];
  if (!letter) throw new Error(`看不懂的音名：${name}`);
  return 12 * (Number(octave) + 1) + NAMES[letter]! + (sharp ? 1 : 0);
}
export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** 每秒幾拍 */
export const paceOf = (tune: Tune, mood: Mood) => (tune.bpm / 60) * (mood === 'boss' ? DANGER.faster : mood === 'jackpot' ? FESTIVAL : 1);
export const barSteps = (tune: Tune) => tune.beats * 4;
export const loopSteps = (tune: Tune) => tune.melody.length * barSteps(tune);

/** 第 step 格要出哪些聲音。level 是連擊倍數，越高樂器越多。 */
export function notesAt(tune: Tune, step: number, mood: Mood, level: number): Note[] {
  const out: Note[] = [];
  const add = (voice: Voice, midi: number, length: number) => out.push({ voice, freq: midi ? hertz(midi) : 0, length });
  const bar = barSteps(tune);
  const at = step % bar;
  if (mood === 'boss') {
    if (step % 2 === 0) add('bass', tune.root + DANGER.bass[(step / 2) % DANGER.bass.length]!, 1.6);
    if (at % 8 === 6) for (const n of DANGER.stabs) add('stab', tune.root + 24 + n, 1.4);
    if (at % 4 === 0) add('kick', 0, 1);
    if (at % 8 === 4 || at === bar - 1) add('snare', 0, 1);
    add('hat', 0, 1);
    return out;
  }
  const index = Math.floor(step / bar) % tune.melody.length;
  const degree = (n: number) => { const { scale, root } = tune; return root + scale[n % scale.length]! + 12 * Math.floor(n / scale.length); };
  const chord = tune.chords[index]!;
  const festive = mood === 'jackpot';
  const rich = festive ? 3 : mood === 'menu' ? 0 : level;

  const low = tune.bass[at];
  // 選單只留小節的第一個低音
  if (low && low !== '.' && (mood !== 'menu' || at === 0)) add('bass', degree(chord + (low === '5' ? 4 : low === 'o' ? 7 : 0)), mood === 'menu' ? 6 : 1.8);

  if (step % 2 === 0) {
    const row = tune.melody[index]!.split(' ');
    const name = row[at / 2]!;
    if (name !== '-' && name !== '.') {
      let held = 1;
      while (row[at / 2 + held] === '-') held++;
      add('lead', pitch(name), held * 2);
      // 連擊三倍以上：高八度一起唱
      if (rich >= 3) add('high', pitch(name) + 12, held * 2);
    }
  }
  if (mood === 'menu') return out;

  if (tune.comp[at] === 'x') for (const n of [0, 2, 4]) add('comp', degree(chord + n) + 24, 1.4);
  if (rich >= 2 && step % 2 === 0) add('arp', degree(chord + [0, 2, 4, 7, 4, 2][(step / 2) % 6]!) + 24, 1.4);
  for (const [drum, row] of Object.entries(tune.drums) as [Drum, string][]) if (row[at] === 'x') add(drum, 0, 1);
  if (rich >= 3 && tune.drums.hat?.[at] !== 'x') add('hat', 0, 1);
  // 山城每四小節敲一次鑼
  if (tune.lead === 'flute' && step % (bar * 4) === 0) add('gong', 0, 8);
  return out;
}
