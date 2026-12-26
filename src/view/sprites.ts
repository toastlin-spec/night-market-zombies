import type { BossKind, SceneId, TargetKind } from '../config';
import { drawOutfit } from './skins';
import sheets from './sprites.json';

/** 角色圖：public/art 底下一個角色一張，幾個姿勢排成一排。怎麼產生的見 scripts/art.py。 */

/** 貼圖的種類：車站的箱子長了腳，山城的箱子裝在礦車上 */
export type ArtKind = TargetKind | 'box' | 'cart';
/** 走路只用前面幾格，後面的是特別的姿勢：捕手舉手套、山豬往前衝 */
const STEPS: Partial<Record<ArtKind, number>> = { catcher: 2, boar: 1 };
/** 每個場景的箱子長得不一樣 */
export const CRATES: Record<SceneId, ArtKind> = { street: 'crate', harbor: 'crate', station: 'box', hill: 'cart', stadium: 'box', typhoon: 'crate', railway: 'box', onsen: 'box' };
interface Sheet { frames: number; size: number; boxes: number[][] }
const SHEETS: Record<string, Sheet> = sheets;

/** 箱子和空投畫在同一張 */
const PROPS: Partial<Record<ArtKind, number>> = { crate: 0, airdrop: 1 };
const LOOKS = new Map<string, number>();
for (const id of Object.keys(SHEETS)) LOOKS.set(id.split('-')[0]!, (LOOKS.get(id.split('-')[0]!) ?? 0) + 1);

export const isProp = (kind: ArtKind) => kind in PROPS;
/** 這種怪有幾種長相 */
export const looksOf = (kind: ArtKind) => (isProp(kind) ? 1 : LOOKS.get(kind)!);
export const framesOf = (kind: ArtKind) => (isProp(kind) ? 1 : STEPS[kind] ?? SHEETS[`${kind}-0`]!.frames);
/** 依 Target.look 挑一種長相 */
export const skinIndex = (kind: ArtKind, look: number) => Math.min(looksOf(kind) - 1, Math.floor(look * looksOf(kind)));
export const characterKey = (kind: ArtKind, skin: number, frame: number) => `${kind}-${skin}-${frame}`;

const urlOf = (id: string) => `${import.meta.env.BASE_URL}art/${id}.webp`;

/** 每一格的貼圖名稱；角色以外的另外取名 */
const NAMES: Record<string, string[]> = {
  'crate-0': [characterKey('crate', 0, 0), characterKey('airdrop', 0, 0)],
  'tea-0': ['boss', 'boss-hurt'],
  'octopus-0': ['octo-body', 'octo-body-hurt'],
  'tako-0': ['tako', 'tako-dim'],
  'dragon-0': ['dragon', 'dragon-hurt'],
  'dragon-body': ['dragon-lit', 'dragon-dim'],
  'pitcher-0': ['pitcher', 'pitcher-hurt'],
  'storm-0': ['storm-eye', 'storm-eye-hurt'],
  'storm-cloud': ['storm-cloud', 'storm-gap'],
  'tree-0': ['tree-back', 'tree-face', 'tree-hurt'],
  'egg-0': ['egg', 'egg-hurt'],
  'egg-shell': ['egg-piece', 'egg-crack'],
};

/** 用 fetch 而不用 <img>：頁面放在沙盒框架裡時，<img> 畫過的畫布可能不准交給顯示卡。網路不穩時再試兩次 */
async function load(url: string, tries = 3): Promise<ImageBitmap> {
  try {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(`${url}：${reply.status}`);
    return await createImageBitmap(await reply.blob());
  } catch (error) {
    if (tries <= 1) throw error;
    await new Promise((done) => setTimeout(done, 400));
    return load(url, tries - 1);
  }
}

/** 載入所有角色圖，拆成一格一張貼圖 */
export async function loadSprites(set: (key: string, canvas: HTMLCanvasElement) => void): Promise<void> {
  await Promise.all(Object.entries(SHEETS).filter(([id]) => id !== 'ally-0').map(async ([id, { frames, size }]) => {
    const img = await load(urlOf(id));
    for (let frame = 0; frame < frames; frame++) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d')!.drawImage(img, frame * size, 0, size, size, 0, 0, size, size);
      set(NAMES[id]?.[frame] ?? `${id}-${frame}`, canvas);
    }
    img.close();
  }));
}

/** 小圖示：從同一張圖裁出一格，剛好框住角色 */
function icon(id: string, frame = 0): string {
  const { frames, size, boxes } = SHEETS[id]!;
  const [x, y, w, h] = boxes[frame]! as [number, number, number, number];
  // 內層的 svg 會裁切，隔壁那一格才不會露出來
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><svg width="${w}" height="${h}" viewBox="${frame * size + x} ${y} ${w} ${h}"><image href="${urlOf(id)}" width="${frames * size}" height="${size}"/></svg></svg>`;
}
/** 這種怪的每一種長相 */
export const lookIcons = (kind: ArtKind) => Array.from({ length: looksOf(kind) }, (_, i) => icon(`${kind}-${i}`));
export const characterIcon = (kind: ArtKind) => (isProp(kind) ? icon('crate-0', PROPS[kind]) : icon(`${kind}-0`));
export const bossIcon = (kind: BossKind) => icon(`${kind}-0`);
/** 隊友頭像：撈魚小弟、地瓜球老闆、雞蛋糕阿姨。戴帽子時框要放大，才裝得下 */
export function allyIcon(i: number, outfit = ''): string {
  const { frames, size, boxes } = SHEETS['ally-0']!;
  const [x, y, w, h] = boxes[i]! as [number, number, number, number];
  const extra = drawOutfit(outfit, i);
  const mid = x + w / 2;
  const half = Math.max(w / 2, extra?.half ?? 0);
  const top = Math.min(y, extra?.top ?? y);
  const view = [mid - half, top, half * 2, y + h - top].map(Math.round);
  return `<svg viewBox="${view.join(' ')}" aria-hidden="true"><svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${i * size + x} ${y} ${w} ${h}"><image href="${urlOf('ally-0')}" width="${frames * size}" height="${size}"/></svg>${extra?.svg ?? ''}</svg>`;
}
