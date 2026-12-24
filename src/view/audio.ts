/** 音效全部即時合成，不需要音檔。瀏覽器規定要在點擊後才能出聲，所以由 unlock 建立。 */
export type SoundName =
  | 'pistol' | 'gatling' | 'empty' | 'hit' | 'kill' | 'bigKill' | 'explode' | 'coin' | 'ammo' | 'weapon' | 'over' | 'record';

const MIN_GAP: Partial<Record<SoundName, number>> = { hit: 0.045, kill: 0.05, explode: 0.08, empty: 0.25 };

export class Sound {
  private ctx: AudioContext | undefined;
  private out: GainNode | undefined;
  private noise: AudioBuffer | undefined;
  private last = new Map<SoundName, number>();

  constructor(public muted: boolean) {}

  unlock(): void {
    try {
      if (!this.ctx) {
        const ctx = new AudioContext();
        const limiter = ctx.createDynamicsCompressor();
        this.out = ctx.createGain();
        this.out.gain.value = this.muted ? 0 : 0.5;
        this.out.connect(limiter).connect(ctx.destination);
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.ctx = ctx;
      }
      // 使用者未允許播放時會拒絕；遊戲照常進行
      void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = undefined;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.out) this.out.gain.value = muted ? 0 : 0.5;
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
      case 'empty': this.tone('square', 190, 150, 0.05, 0.1); break;
      case 'hit': this.tone('triangle', 240, 120, 0.06, 0.22); break;
      case 'kill': this.tone('sine', 520, 980, 0.09, 0.2); this.hiss(0.06, 1200, 400, 0.12); break;
      case 'bigKill': [660, 880, 1175].forEach((f, i) => this.tone('triangle', f, f, 0.12, 0.2, i * 0.06)); break;
      case 'explode': this.hiss(0.55, 900, 60, 0.9); this.tone('sine', 130, 34, 0.45, 0.7); break;
      case 'coin': this.tone('square', 988, 988, 0.07, 0.12); this.tone('square', 1319, 1319, 0.22, 0.12, 0.07); break;
      case 'ammo': [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.1, 0.2, i * 0.05)); break;
      case 'weapon': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone('sawtooth', f, f, 0.14, 0.13, i * 0.07)); break;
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
    gain.connect(this.out!);
    return gain;
  }
}
