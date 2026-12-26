import type { Tune } from '../config/tunes';
import { Band } from './band';
import type { Mood } from './score';

/** 音效全部即時合成，不需要音檔。瀏覽器規定要在點擊後才能出聲，所以由 unlock 建立。 */
export type SoundName =
  | 'pistol' | 'gatling' | 'shotgun' | 'lightning' | 'ice' | 'firework' | 'cracker' | 'sky' | 'shock' | 'trainIn' | 'trainOpen' | 'trainOut' | 'aim' | 'launch' | 'impact' | 'boss' | 'tap' | 'broken' | 'mission' | 'lamp' | 'stall' | 'pop' | 'jackpot' | 'gone' | 'empty' | 'hit' | 'kill' | 'bigKill' | 'explode' | 'coin' | 'ammo' | 'weapon' | 'over' | 'record' | 'combo' | 'comboLost' | 'offer' | 'perk' | 'buy' | 'feat' | 'weak' | 'evolve' | 'block' | 'caught' | 'inning' | 'gust' | 'whistle' | 'valve' | 'geyser';

const MIN_GAP: Partial<Record<SoundName, number>> = { hit: 0.045, kill: 0.05, explode: 0.08, empty: 0.25, tap: 0.04, shock: 0.12, cracker: 0.06, weak: 0.06, block: 0.06 };

/** 整體音量，後面還有限幅器，不會破音 */
const LOUDNESS = 0.8;

export class Sound {
  private ctx: AudioContext | undefined;
  private out: GainNode | undefined;
  private noise: AudioBuffer | undefined;
  private last = new Map<SoundName, number>();
  /** 雙人時偏左、偏右的出口 */
  private pans: StereoPannerNode[] = [];
  /** 接下來的聲音從哪一邊出來：-1 左、0 中間、1 右 */
  side = 0;

  private band: Band | undefined;
  private drizzle: GainNode | undefined;

  /** music：靜音之外，音樂可以單獨關掉 */
  constructor(public muted: boolean, public music = true) {}

  unlock(): void {
    try {
      if (!this.ctx) {
        const ctx = new AudioContext();
        const limiter = ctx.createDynamicsCompressor();
        this.out = ctx.createGain();
        this.out.gain.value = this.muted ? 0 : LOUDNESS;
        this.out.connect(limiter).connect(ctx.destination);
        this.pans = [-0.55, 0.55].map((pan) => { const p = new StereoPannerNode(ctx, { pan }); p.connect(this.out!); return p; });
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.ctx = ctx;
        this.band = new Band(ctx, this.out, this.noise);
      }
      // 使用者未允許播放時會拒絕；遊戲照常進行
      void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = undefined;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.out) this.out.gain.value = muted ? 0 : LOUDNESS;
  }

  /** 每一格畫面呼叫：現在該演奏哪一首、什麼氣氛 */
  conduct(tune: Tune, mood: Mood, level: number): void {
    const { band, ctx } = this;
    if (!band || ctx?.state !== 'running') return;
    if (this.muted || !this.music) return band.stop();
    band.play(tune, mood, level);
    band.tick();
  }

  /** 音樂的拍點，給燈光用；沒在演奏是 undefined */
  get pulse(): number | undefined {
    return this.band?.pulse;
  }

  /** 雨聲，0 是停 */
  rain(volume: number): void {
    const { ctx } = this;
    if (!ctx || (!this.drizzle && volume === 0)) return;
    if (!this.drizzle) {
      const src = new AudioBufferSourceNode(ctx, { buffer: this.noise!, loop: true });
      const [low, high] = [new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3200 }), new BiquadFilterNode(ctx, { type: 'highpass', frequency: 700 })];
      this.drizzle = new GainNode(ctx, { gain: 0 });
      src.connect(low).connect(high).connect(this.drizzle).connect(this.out!);
      src.start();
    }
    this.drizzle.gain.setTargetAtTime(volume, ctx.currentTime, 0.6);
  }

  /** 選單和回到這一頁時：曾經出過聲才恢復，不會自己突然響起來 */
  wake(): void {
    if (this.ctx) this.unlock();
  }

  suspend(): void {
    void this.ctx?.suspend().catch(() => undefined);
  }

  play(name: SoundName): void {
    const { ctx } = this;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < (MIN_GAP[name] ?? 0)) return;
    this.last.set(name, now);
    switch (name) {
      case 'pistol': this.hiss(0.09, 2600, 500, 0.35); this.tone('square', 420, 110, 0.07, 0.14); break;
      case 'gatling': this.hiss(0.07, 3600, 900, 0.32); this.tone('sawtooth', 300, 90, 0.06, 0.16); break;
      case 'shotgun': this.hiss(0.2, 1900, 160, 0.6); this.tone('sawtooth', 190, 45, 0.14, 0.26); break;
      case 'lightning': this.hiss(0.12, 9000, 2600, 0.22); this.tone('sawtooth', 1700, 180, 0.13, 0.12); this.tone('square', 900, 1500, 0.06, 0.06, 0.04); break;
      case 'ice': this.hiss(0.14, 9000, 4200, 0.2); [1568, 2093, 2637].forEach((f, i) => this.tone('sine', f, f * 0.96, 0.16, 0.09, i * 0.035)); break;
      case 'firework': this.hiss(0.32, 5200, 500, 0.42); this.tone('sine', 520, 1500, 0.1, 0.12); [1760, 2349, 1976].forEach((f, i) => this.tone('triangle', f, f * 0.7, 0.14, 0.07, 0.08 + i * 0.04)); break;
      case 'cracker': this.hiss(0.16, 4200, 300, 0.6); this.tone('square', 260, 70, 0.08, 0.2); break;
      case 'sky': [523, 587, 784, 880, 1175].forEach((f, i) => this.tone('sine', f, f, 0.5, 0.13, i * 0.13)); break;
      case 'shock': this.hiss(0.1, 8000, 3000, 0.16); this.tone('sawtooth', 240, 1400, 0.1, 0.09); break;
      case 'trainIn': this.hiss(1.5, 260, 900, 0.32); this.tone('sawtooth', 70, 52, 1.4, 0.12); break;
      case 'trainOpen': [784, 659, 523].forEach((f, i) => this.tone('sine', f, f, 0.3, 0.14, i * 0.17)); break;
      case 'trainOut': this.hiss(1.6, 800, 220, 0.3); this.tone('sawtooth', 52, 96, 1.5, 0.12); break;
      case 'aim': [440, 587, 740, 880].forEach((f, i) => this.tone('square', f, f, 0.12, 0.12, i * 0.08)); break;
      case 'launch': this.hiss(0.85, 300, 3200, 0.5); this.tone('sawtooth', 110, 420, 0.8, 0.18); break;
      case 'impact': this.hiss(1.1, 1400, 40, 1); this.tone('sine', 170, 26, 0.9, 0.9); break;
      case 'boss': [147, 139, 131, 98].forEach((f, i) => this.tone('sawtooth', f, f, 0.26, 0.22, i * 0.2)); break;
      case 'tap': this.tone('square', 320, 640, 0.06, 0.13); this.hiss(0.05, 2400, 900, 0.2); break;
      case 'broken': this.hiss(0.6, 1500, 80, 0.8); [659, 784, 988, 1319].forEach((f, i) => this.tone('square', f, f, 0.16, 0.12, i * 0.08)); break;
      case 'mission': [784, 988, 1175, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.22, i * 0.08)); break;
      case 'lamp': [523, 784, 1047].forEach((f, i) => this.tone('sine', f, f, 0.3, 0.24, i * 0.1)); break;
      case 'stall': [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => this.tone('square', f, f, 0.12, 0.11, i * 0.12)); break;
      case 'pop': this.hiss(0.06, 5200, 1400, 0.5); this.tone('sine', 900, 260, 0.06, 0.24); break;
      case 'jackpot': [523, 659, 784, 1047, 1319, 1047, 1319, 1568, 2093].forEach((f, i) => { this.tone('square', f, f, 0.2, 0.1, i * 0.1); this.tone('triangle', f / 2, f / 2, 0.2, 0.2, i * 0.1); }); break;
      case 'gone': [440, 392, 330].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.2, i * 0.13)); break;
      case 'empty': this.tone('square', 190, 150, 0.05, 0.1); break;
      case 'hit': this.tone('triangle', 240, 120, 0.06, 0.22); break;
      case 'weak': this.tone('triangle', 240, 120, 0.06, 0.16); this.tone('sine', 1480, 2093, 0.09, 0.16); break;
      case 'evolve': [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { this.tone('sawtooth', f, f, 0.16, 0.11, i * 0.07); this.tone('sine', f * 2, f * 2, 0.2, 0.08, i * 0.07); }); break;
      case 'block': this.hiss(0.05, 1500, 500, 0.3); this.tone('triangle', 170, 120, 0.08, 0.3); break;
      case 'caught': [196, 185].forEach((f, i) => this.tone('sawtooth', f, f * 0.94, 0.24, 0.16, i * 0.16)); break;
      case 'inning': [349, 440, 523, 698, 523, 698].forEach((f, i) => { this.tone('square', f, f, i === 5 ? 0.4 : 0.13, 0.075, i * 0.12 + (i > 3 ? 0.08 : 0)); this.tone('sine', f * 2, f * 2, 0.13, 0.08, i * 0.12 + (i > 3 ? 0.08 : 0)); }); break;
      case 'gust': this.hiss(2.6, 260, 2600, 0.34); this.tone('sine', 210, 520, 2.2, 0.05, 0.3); break;
      case 'whistle': for (const at of [0, 0.42]) for (const f of [587, 740, 880]) this.tone('triangle', f, f * 1.03, at ? 0.7 : 0.3, 0.09, at); this.hiss(0.9, 5200, 3000, 0.12); break;
      case 'valve': this.tone('square', 1175, 880, 0.08, 0.12); this.tone('triangle', 2350, 1760, 0.16, 0.12); break;
      case 'geyser': this.hiss(1, 700, 5200, 0.6); this.tone('sine', 90, 240, 0.5, 0.35); break;
      case 'kill': this.tone('sine', 520, 980, 0.09, 0.2); this.hiss(0.06, 1200, 400, 0.12); break;
      case 'bigKill': [660, 880, 1175].forEach((f, i) => this.tone('triangle', f, f, 0.12, 0.2, i * 0.06)); break;
      case 'explode': this.hiss(0.55, 900, 60, 0.9); this.tone('sine', 130, 34, 0.45, 0.7); break;
      case 'coin': this.tone('square', 988, 988, 0.07, 0.12); this.tone('square', 1319, 1319, 0.22, 0.12, 0.07); break;
      case 'ammo': [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.1, 0.2, i * 0.05)); break;
      case 'weapon': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone('sawtooth', f, f, 0.14, 0.13, i * 0.07)); break;
      case 'combo': [784, 1047, 1397].forEach((f, i) => this.tone('square', f, f * 1.02, 0.09, 0.1, i * 0.05)); break;
      case 'comboLost': this.tone('triangle', 330, 165, 0.2, 0.16); break;
      case 'offer': [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.18, i * 0.09)); this.hiss(0.3, 6000, 2400, 0.1); break;
      case 'perk': [784, 1175, 1568].forEach((f, i) => this.tone('square', f, f, 0.12, 0.11, i * 0.07)); break;
      case 'buy': [988, 1319, 1568, 2093].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.2, i * 0.07)); this.hiss(0.2, 7000, 3000, 0.12); break;
      case 'feat': [659, 880, 1109, 1319].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.18, i * 0.08)); break;
      case 'over': [659, 523, 440, 523].forEach((f, i) => this.tone('triangle', f, f, 0.24, 0.2, i * 0.15)); break;
      case 'record': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone('square', f, f, 0.18, 0.1, i * 0.12)); break;
    }
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, volume: number, delay = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    osc.connect(this.fade(t, length, volume));
    osc.start(t);
    osc.stop(t + length);
  }

  private hiss(length: number, from: number, to: number, volume: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    src.connect(filter).connect(this.fade(t, length, volume));
    src.start(t, Math.random() * 0.4, length);
  }

  private fade(t: number, length: number, volume: number): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    gain.connect(this.side ? this.pans[this.side < 0 ? 0 : 1]! : this.out!);
    return gain;
  }
}
