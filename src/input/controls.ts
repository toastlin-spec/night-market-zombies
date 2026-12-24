export type PointerLike = Pick<
  PointerEvent,
  'type' | 'pointerId' | 'pointerType' | 'clientX' | 'clientY' | 'button'
>;

/** 手指會擋住目標，所以觸控時準星往上移 */
export const TOUCH_LIFT = 80;
const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const;

/** 把滑鼠和觸控整理成「準星位置、是否扣板機、投幣」。 */
export class Controls {
  x = 0;
  y = 0;
  trigger = false;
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
  }

  pressCoin(): void {
    this.coins++;
  }

  takeCoin(): boolean {
    if (this.coins === 0) return false;
    this.coins--;
    return true;
  }

  private handleMouse(e: PointerLike): void {
    if (e.type === 'pointerdown' || e.type === 'pointermove') this.moveTo(e.clientX, e.clientY);
    if (e.type === 'pointerdown' && e.button === 0) this.trigger = true;
    else if (e.type !== 'pointermove' && e.type !== 'pointerdown') this.trigger = false;
  }

  private handleTouch(e: PointerLike): void {
    if (e.type === 'pointerdown' && this.finger === undefined) {
      this.finger = e.pointerId;
      this.trigger = true;
    }
    if (e.pointerId !== this.finger) return;
    if (e.type === 'pointerdown' || e.type === 'pointermove') {
      this.moveTo(e.clientX, e.clientY - TOUCH_LIFT);
    } else {
      this.finger = undefined;
      this.trigger = false;
    }
  }

  private moveTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }
}
