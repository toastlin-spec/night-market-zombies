import { Controls, EVENTS, type PointerLike } from './controls';

type Way = readonly [number, number];
interface Keys {
  ways: Record<string, Way>;
  fire: string;
  coin: string;
}
/** 雙人時的鍵盤：1P 在左邊，2P 在右邊 */
const KEYS: readonly Keys[] = [
  { ways: { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] }, fire: 'Space', coin: 'KeyC' },
  { ways: { ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] }, fire: 'Enter', coin: 'Slash' },
];
/** 用鍵盤移動準星：每秒走畫面高的幾倍；剛按下時慢，warm 秒後全速 */
const STEER = { speed: 1.25, slow: 0.35, warm: 0.3 };

/** 一台裝置的操作：單人全部給 1P；雙人把手指、滑鼠和鍵盤分給兩個人。 */
export class Desk {
  readonly players: readonly Controls[] = [new Controls(), new Controls()];
  private duo = false;
  /** 按著的手指是誰的 */
  private readonly owners = new Map<number, Controls>();
  /** 兩個人各按著哪些方向鍵、按了多久 */
  private readonly held = KEYS.map(() => ({ ways: new Set<string>(), time: 0 }));

  bind(el: HTMLElement): void {
    for (const type of EVENTS) {
      el.addEventListener(type, (e) => {
        if (type === 'pointerdown') {
          e.preventDefault();
          // 拖出視窗外仍收得到放開的通知
          el.setPointerCapture(e.pointerId);
        }
        this.handle(e, innerWidth);
      });
    }
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** 開始一局：準星放在各自砲台的上方 */
  begin(duo: boolean, width: number, height: number): void {
    this.duo = duo;
    this.release();
    this.players.forEach((c, i) => {
      c.x = width * (duo ? 0.25 + i * 0.5 : 0.5);
      c.y = height * 0.45;
    });
  }

  release(): void {
    this.owners.clear();
    for (const h of this.held) { h.ways.clear(); h.time = 0; }
    for (const c of this.players) c.release();
  }

  handle(e: PointerLike, width: number): void {
    const [one, two] = this.players as [Controls, Controls];
    if (!this.duo) return one.handle(e);
    if (e.pointerType !== 'touch') return two.handle(e);
    if (e.type === 'pointerdown') this.owners.set(e.pointerId, e.clientX < width / 2 ? one : two);
    this.owners.get(e.pointerId)?.handle(e);
    if (e.type !== 'pointerdown' && e.type !== 'pointermove') this.owners.delete(e.pointerId);
  }

  /** 雙人用的按鍵；回傳這個鍵有沒有用到。repeat 是按著不放時系統重複送出的 */
  key(code: string, down: boolean, repeat = false): boolean {
    if (!this.duo) return false;
    const who = KEYS.findIndex((k) => code in k.ways || code === k.fire || code === k.coin);
    const keys = KEYS[who];
    if (!keys) return false;
    const [player, { ways }] = [this.players[who]!, this.held[who]!];
    if (code === keys.fire) player.fireKey(down);
    else if (code === keys.coin) { if (down && !repeat) player.pressCoin(); }
    else if (down) ways.add(code);
    else ways.delete(code);
    return true;
  }

  /** 過了 dt 秒，移動鍵盤控制的準星 */
  steer(dt: number, width: number, height: number): void {
    this.held.forEach((h, i) => {
      const [dx, dy] = [...h.ways].reduce(([x, y], code) => { const [a, b] = KEYS[i]!.ways[code]!; return [x + a, y + b]; }, [0, 0] as [number, number]);
      const length = Math.hypot(dx, dy);
      if (length === 0) { h.time = 0; return; }
      const pace = STEER.slow + (1 - STEER.slow) * Math.min(1, h.time / STEER.warm);
      const step = (STEER.speed * height * pace * dt) / length;
      h.time += dt;
      const c = this.players[i]!;
      c.x = Math.min(width, Math.max(0, c.x + dx * step));
      c.y = Math.min(height, Math.max(0, c.y + dy * step));
    });
  }
}
