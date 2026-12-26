import type { Tune } from '../config/tunes';
import { barSteps, loopSteps, notesAt, paceOf, type Mood, type Note } from './score';

/** 提早排好多久的聲音：畫面卡一下也不會斷，換氣氛又不會等太久 */
const AHEAD = 0.22;
/** 音樂整體的音量：平均不超過槍聲、最大聲不超過投幣聲，才不會蓋過音效 */
const VOLUME = 0.125;

interface Sing {
  waves: [OscillatorType, number][];
  volume: number;
  attack: number;
  cutoff: number;
  /** 顫音的幅度（音分） */
  vibrato?: number;
  /** 撥弦：一出聲就開始變小 */
  pluck?: boolean;
}
/** waves 的數字是音高差幾音分，兩個差一點點的波形疊起來聲音才厚 */
const LEADS: Record<Tune['lead'], Sing> = {
  square: { waves: [['square', 0], ['triangle', 0]], volume: 0.1, attack: 0.008, cutoff: 2600, pluck: true },
  accordion: { waves: [['sawtooth', -7], ['sawtooth', 7]], volume: 0.1, attack: 0.03, cutoff: 1900 },
  pulse: { waves: [['sawtooth', -4], ['square', 4]], volume: 0.075, attack: 0.005, cutoff: 3000, pluck: true },
  flute: { waves: [['sine', 0], ['triangle', 0]], volume: 0.105, attack: 0.045, cutoff: 4200, vibrato: 14 },
  organ: { waves: [['square', 0], ['sine', 1200], ['triangle', -1200]], volume: 0.062, attack: 0.012, cutoff: 3400 },
  brass: { waves: [['sawtooth', -5], ['sawtooth', 5]], volume: 0.085, attack: 0.018, cutoff: 2300 },
  whistle: { waves: [['sine', 0], ['sine', 3]], volume: 0.085, attack: 0.05, cutoff: 5000, vibrato: 18 },
  pluck: { waves: [['sawtooth', 0], ['triangle', 2]], volume: 0.12, attack: 0.003, cutoff: 1700, pluck: true },
};
const PARTS: Partial<Record<Note['voice'], Sing>> = {
  high: { waves: [['sine', 0]], volume: 0.075, attack: 0.02, cutoff: 6000 },
  bass: { waves: [['triangle', 0], ['sawtooth', 0]], volume: 0.2, attack: 0.006, cutoff: 520, pluck: true },
  comp: { waves: [['triangle', 0]], volume: 0.05, attack: 0.006, cutoff: 2400, pluck: true },
  arp: { waves: [['square', 0]], volume: 0.05, attack: 0.004, cutoff: 3200, pluck: true },
  stab: { waves: [['sawtooth', -8], ['sawtooth', 8]], volume: 0.035, attack: 0.006, cutoff: 1800, pluck: true },
};

/** 樂團：照著譜即時合成，跟著氣氛和連擊換樂器。 */
export class Band {
  private readonly bus: GainNode;
  private tune: Tune | undefined;
  private mood: Mood = 'menu';
  private level = 1;
  private step = 0;
  private next = 0;
  private playing = false;
  /** 已經排好、還沒到的拍點，讓燈光跟著亮 */
  private beats: number[] = [];

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode, private readonly noise: AudioBuffer) {
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(out);
  }

  play(tune: Tune, mood: Mood, level: number): void {
    // 進出魔王是兩首不同的東西，從頭開始；其他時候接著唱
    if (tune !== this.tune || (mood === 'boss') !== (this.mood === 'boss')) this.step = 0;
    if (!this.playing || mood !== this.mood) this.bus.gain.setTargetAtTime(VOLUME * (mood === 'menu' ? 0.7 : 1), this.ctx.currentTime, 0.08);
    [this.tune, this.mood, this.level, this.playing] = [tune, mood, level, true];
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.beats = [];
    this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
  }

  /** 每一格畫面呼叫：把接下來一小段的聲音排好 */
  tick(ahead = AHEAD): void {
    const { tune, ctx } = this;
    if (!tune || !this.playing) return;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + ahead) {
      const length = 1 / paceOf(tune, this.mood) / 4;
      // 搖擺：後半拍晚一點出來
      const late = this.step % 4 === 2 ? tune.swing * 2 * length : 0;
      for (const note of notesAt(tune, this.step, this.mood, this.level)) this.sound(note, this.next + late, note.length * length, tune);
      if (this.step % (tune.beats === 3 ? barSteps(tune) : 4) === 0) this.beats.push(this.next);
      this.next += length;
      this.step = (this.step + 1) % loopSteps(tune);
    }
  }

  /** 離上一個拍點多久：剛到是 1，很快降到 0；沒在演奏是 undefined */
  get pulse(): number | undefined {
    if (!this.playing) return undefined;
    const now = this.ctx.currentTime;
    while (this.beats.length > 1 && this.beats[1]! <= now) this.beats.shift();
    const [beat] = this.beats;
    return beat === undefined || beat > now ? 0 : Math.exp((beat - now) * 4.5);
  }

  private sound(note: Note, t: number, length: number, tune: Tune): void {
    switch (note.voice) {
      case 'kick': return this.drum(t, 0.16, 0.32, 150, 46);
      case 'snare': this.drum(t, 0.07, 0.08, 220, 150); return this.shake(t, 0.13, 0.16, 'bandpass', 1900);
      case 'hat': return this.shake(t, 0.035, 0.05, 'highpass', 8000);
      case 'cymbal': return this.shake(t, 0.16, 0.06, 'highpass', 5200);
      case 'wood': return this.drum(t, 0.045, 0.12, 980, 820);
      case 'gong': for (const [f, v] of [[196, 0.1], [277, 0.06], [415, 0.04], [622, 0.02]] as const) this.drum(t, 1.8, v, f * 1.02, f * 0.97); return;
      default: this.sing(note.voice === 'lead' ? LEADS[tune.lead] : PARTS[note.voice]!, note.freq, t, length);
    }
  }

  private sing({ waves, volume, attack, cutoff, vibrato, pluck }: Sing, freq: number, t: number, length: number): void {
    const { ctx } = this;
    const end = t + length;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + attack);
    if (pluck) gain.gain.exponentialRampToValueAtTime(volume * 0.35, Math.max(t + attack + 0.01, end - 0.02));
    else gain.gain.setValueAtTime(volume, Math.max(t + attack, end - 0.03));
    gain.gain.linearRampToValueAtTime(0.0001, end + 0.04);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    filter.connect(gain).connect(this.bus);
    const stop = end + 0.05;
    const oscs = waves.map(([type, detune]) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(t);
      osc.stop(stop);
      return osc;
    });
    if (!vibrato || length < 0.3) return;
    const [lfo, depth] = [ctx.createOscillator(), ctx.createGain()];
    lfo.frequency.value = 5.4;
    // 長音唱到一半才開始抖
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(vibrato, t + 0.28);
    lfo.connect(depth);
    for (const osc of oscs) depth.connect(osc.detune);
    lfo.start(t);
    lfo.stop(stop);
  }

  private drum(t: number, length: number, volume: number, from: number, to: number): void {
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + Math.min(length, 0.12));
    osc.connect(this.fade(t, length, volume));
    osc.start(t);
    osc.stop(t + length);
  }

  private shake(t: number, length: number, volume: number, type: BiquadFilterType, freq: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    src.connect(filter).connect(this.fade(t, length, volume));
    src.start(t, Math.random() * 0.7, length);
  }

  private fade(t: number, length: number, volume: number): GainNode {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + length);
    gain.connect(this.bus);
    return gain;
  }
}
