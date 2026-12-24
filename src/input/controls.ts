export type PointerLike = Pick<
  PointerEvent,
  'type' | 'pointerId' | 'pointerType' | 'clientX' | 'clientY' | 'button'
>;

/** 手指會擋住目標，所以觸控時準星往上移 */
export const TOUCH_LIFT = 80;
const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const;

/** 把滑鼠、觸控和按鍵整理成「準星位置、是否扣板機、放開、點擊、投幣」。 */
export class Controls {
  x = 0;
  y = 0;
  trigger = false;
  /** 空白鍵是否按著，打魔王用 */
  key = false;
  private released = false;
  private taps = 0;
  private finger: number | undefined;
  private coins = 0;

  bind(el: HTMLElement): void {
    for (const type of EVENTS) {
      el.addEventListener(type, (e) => {
        if (type === 'pointerdown') {
          e.preventDefault();
          // 拖出視窗外仍收得到放開的通知
          el.setPointerCapture(e.pointerId);
        }
        this.handle(e);
      });
    }
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  handle(e: PointerLike): void {
    if (e.pointerType === 'touch') this.handleTouch(e);
    else this.handleMouse(e);
  }

  /** 暫停或失去焦點時呼叫：必須重新按下才會射擊。 */
  release(): void {
    this.trigger = false;
    this.finger = undefined;
    this.coins = 0;
    this.key = false;
    this.released = false;
    this.taps = 0;
  }

  pressCoin(): void {
    this.coins++;
  }

  takeCoin(): boolean {
    if (this.coins === 0) return false;
    this.coins--;
    return true;
  }

  /** 是否正常放開過板機，取用後歸零。被系統中斷的不算，導彈才不會誤射。 */
  takeReleased(): boolean {
    const { released } = this;
    this.released = false;
    return released;
  }

  takeTaps(): number {
    const { taps } = this;
    this.taps = 0;
    return taps;
  }

  tapKey(down: boolean): void {
    if (down && !this.key) this.taps++;
    this.key = down;
  }

  private handleMouse(e: PointerLike): void {
    if (e.type === 'pointerdown' || e.type === 'pointermove') this.moveTo(e.clientX, e.clientY);
    if (e.type === 'pointerdown' && e.button === 0) {
      this.trigger = true;
      this.taps++;
    } else if (e.type !== 'pointermove' && e.type !== 'pointerdown') this.letGo(e);
  }

  private handleTouch(e: PointerLike): void {
    if (e.type === 'pointerdown') this.taps++;
    if (e.type === 'pointerdown' && this.finger === undefined) {
      this.finger = e.pointerId;
      this.trigger = true;
    }
    if (e.pointerId !== this.finger) return;
    if (e.type === 'pointerdown' || e.type === 'pointermove') {
      this.moveTo(e.clientX, e.clientY - TOUCH_LIFT);
    } else {
      this.finger = undefined;
      this.letGo(e);
    }
  }

  private letGo(e: PointerLike): void {
    if (e.type === 'pointerup' && this.trigger) this.released = true;
    this.trigger = false;
  }

  private moveTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }
}
