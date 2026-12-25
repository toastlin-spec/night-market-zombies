import type { SpecialWeapon, WeaponKind } from '../config';
import { INK } from './characters';
import { canvas, star } from './paint';

/** 砲台的外觀。普通槍整支換造型；強力武器的槍管不變，才看得出現在拿的是什麼。 */
type Pen = CanvasRenderingContext2D;
type Barrel = [x: number, y: number, w: number, h: number, fill: string];
interface TurretSpec { barrels: Barrel[]; half: number; body: string }
type Weapon = WeaponKind | 'rocket';

/** 槍口朝上，轉軸在 (128, 200)；底座會蓋住 y 大約 116 以下 */
const TURRETS: Record<Weapon, TurretSpec> = {
  pistol: { barrels: [[100, 26, 56, 130, '#27c4c0'], [92, 18, 72, 30, '#7ff0e4']], half: 66, body: '#1f8f9c' },
  gatling: { barrels: [[44, 38, 40, 120, '#ffb52e'], [172, 38, 40, 120, '#ffb52e'], [106, 16, 44, 142, '#ffd95a']], half: 102, body: '#ff5a3c' },
  shotgun: { barrels: [[66, 34, 58, 124, '#ff8f5a'], [132, 34, 58, 124, '#ff8f5a'], [56, 22, 144, 34, '#ffd0a8']], half: 92, body: '#b5432f' },
  lightning: { barrels: [[108, 40, 40, 118, '#e9dcff'], [80, 60, 96, 20, '#a45cff'], [80, 94, 96, 20, '#a45cff']], half: 74, body: '#6a35c9' },
  ice: { barrels: [[96, 30, 64, 128, '#dff6ff'], [84, 22, 88, 34, '#8fe4ff'], [72, 96, 112, 20, '#5ab8ec']], half: 78, body: '#2f7fc0' },
  firework: { barrels: [[88, 24, 80, 134, '#ff5a7c'], [78, 16, 100, 30, '#ffd95a'], [88, 84, 80, 18, '#ffd95a']], half: 82, body: '#b3245a' },
  rocket: { barrels: [[74, 52, 108, 110, '#ff5a3c'], [62, 40, 132, 30, '#ffb52e']], half: 88, body: '#8a2740' },
};

interface Skin {
  body: string;
  pistol: (g: Pen) => void;
  /** 底座：外圈和中間的顏色，以及外圈上的裝飾（原點在圓心） */
  rim: string;
  face: string;
  trim?: (g: Pen) => void;
  /** 底座後面露出來的部分 */
  back?: (g: Pen) => void;
}

const paint = (g: Pen, fill: string | CanvasGradient) => {
  g.fillStyle = fill;
  g.fill();
  g.stroke();
};
const box = (g: Pen, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, r = 10) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  paint(g, fill);
};
const across = (g: Pen, x0: number, x1: number, stops: [number, string][]) => {
  const fill = g.createLinearGradient(x0, 0, x1, 0);
  for (const [at, color] of stops) fill.addColorStop(at, color);
  return fill;
};
const dot = (g: Pen, x: number, y: number, r: number, fill: string) => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
};
/** 沿著外圈平均排開 */
const around = (n: number, r: number, draw: (x: number, y: number, a: number) => void) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    draw(Math.cos(a) * r, Math.sin(a) * r, a);
  }
};
const GOLD: [number, string][] = [[0, '#b8730a'], [0.28, '#ffe27a'], [0.45, '#fffbe0'], [0.62, '#ffc53d'], [1, '#a9650a']];

const SKINS: Record<string, Skin> = {
  'turret-lantern': {
    body: '#8f1d2c', rim: '#e8303c', face: '#5a1020',
    pistol: (g) => {
      box(g, 112, 10, 32, 24, '#ffc53d', 6);
      g.beginPath();
      g.ellipse(128, 82, 58, 56, 0, 0, Math.PI * 2);
      paint(g, across(g, 70, 186, [[0, '#a5141f'], [0.3, '#ff4a3c'], [0.5, '#ffb37a'], [0.7, '#ff4a3c'], [1, '#a5141f']]));
      g.lineWidth = 5;
      g.strokeStyle = '#8f1420';
      for (const rx of [20, 42]) { g.beginPath(); g.ellipse(128, 82, rx, 55, 0, 0, Math.PI * 2); g.stroke(); }
      g.lineWidth = 10;
      g.strokeStyle = INK;
      box(g, 94, 22, 68, 18, '#ffc53d', 6);
      box(g, 94, 124, 68, 18, '#ffc53d', 6);
    },
    trim: (g) => around(12, 101, (x, y) => dot(g, x, y, 6, '#ffc53d')),
  },
  'turret-tea': {
    body: '#7a4a2a', rim: '#c98a52', face: '#4a2a18',
    pistol: (g) => {
      box(g, 112, 4, 32, 60, '#ff6f91', 6);
      g.beginPath();
      g.moveTo(78, 44);
      g.lineTo(178, 44);
      g.lineTo(164, 156);
      g.lineTo(92, 156);
      g.closePath();
      paint(g, across(g, 78, 178, [[0, '#b97a48'], [0.3, '#e8b27c'], [0.55, '#f6d3a4'], [1, '#b97a48']]));
      for (const [x, y] of [[96, 112], [118, 104], [140, 112], [160, 106], [108, 92], [150, 90]] as const) { dot(g, x, y, 10, '#2a1512'); dot(g, x - 3, y - 3, 3, '#a8765a'); }
      box(g, 68, 34, 120, 20, '#fff8e0', 8);
    },
    trim: (g) => around(14, 101, (x, y) => dot(g, x, y, 7, '#2a1512')),
  },
  'turret-cat': {
    body: '#c9661a', rim: '#ffa13d', face: '#fff3dc',
    pistol: (g) => {
      box(g, 96, 24, 64, 132, across(g, 96, 160, [[0, '#d9731c'], [0.35, '#ffb35c'], [0.6, '#ffa13d'], [1, '#c9661a']]), 26);
      g.lineWidth = 9;
      g.lineCap = 'round';
      g.strokeStyle = '#9a4408';
      for (const y of [62, 84, 106]) { g.beginPath(); g.moveTo(102, y); g.lineTo(119, y + 5); g.moveTo(154, y); g.lineTo(137, y + 5); g.stroke(); }
      // 槍口是伸出來的貓掌
      g.lineWidth = 10;
      g.strokeStyle = INK;
      box(g, 88, 10, 80, 44, '#fff3dc', 22);
      dot(g, 128, 38, 9, '#ff8fa3');
      for (const [x, y] of [[106, 27], [128, 21], [150, 27]] as const) dot(g, x, y, 6, '#ff8fa3');
    },
    back: (g) => {
      for (const side of [-1, 1]) {
        for (const [k, fill] of [[1, '#ffa13d'], [0.55, '#ff8fa3']] as const) {
          g.beginPath();
          g.moveTo(side * (62 - 32 * k), -88 - 6 * k);
          g.lineTo(side * (78 + 4 * k), -96 - 46 * k);
          g.lineTo(side * (74 + 32 * k), -70 + 6 * k);
          g.closePath();
          g.fillStyle = fill;
          g.fill();
          if (k === 1) g.stroke();
        }
      }
    },
    trim: (g) => {
      g.lineWidth = 8;
      g.lineCap = 'round';
      g.strokeStyle = '#9a4408';
      around(12, 101, (x, y, a) => { g.beginPath(); g.moveTo(x - Math.cos(a) * 5, y - Math.sin(a) * 5); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke(); });
    },
  },
  'turret-gold': {
    body: '#a9650a', rim: '#ffc53d', face: '#3a2408',
    pistol: (g) => {
      box(g, 98, 26, 60, 130, across(g, 98, 158, GOLD));
      for (const y of [70, 96]) box(g, 92, y, 72, 14, across(g, 92, 164, GOLD), 6);
      box(g, 84, 14, 88, 34, across(g, 84, 172, GOLD), 12);
      star(g, 128, 31, 13, 6, 5);
      g.fillStyle = '#ff4d6d';
      g.fill();
    },
    trim: (g) => around(10, 101, (x, y) => { g.save(); g.translate(x, y); star(g, 0, 0, 9, 4, 5); g.fillStyle = '#fffbe0'; g.fill(); g.restore(); }),
  },
};

/** 隊友的砲台也用這個 */
export const turret = ({ barrels, half, body }: TurretSpec, over?: (g: Pen) => void) =>
  canvas(256, 256, (g) => {
    g.lineWidth = 10;
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    for (const [x, y, w, h, fill] of barrels) box(g, x, y, w, h, fill);
    g.save();
    over?.(g);
    g.restore();
    g.beginPath();
    g.moveTo(128 - half, 128);
    g.lineTo(128 + half, 128);
    g.lineTo(178, 214);
    g.lineTo(78, 214);
    g.closePath();
    paint(g, body);
  });

const orb = (g: Pen) => {
  g.beginPath();
  g.arc(128, 34, 24, 0, Math.PI * 2);
  paint(g, '#ffe14a');
};

/** 特別版的砲台：槍管更多，加上看得出是什麼的裝飾 */
const EVOLVED: Record<SpecialWeapon, TurretSpec & { over: (g: Pen) => void }> = {
  gatling: {
    barrels: [[14, 58, 34, 100, '#ff8f2e'], [208, 58, 34, 100, '#ff8f2e'], [54, 36, 40, 122, '#ffb52e'], [162, 36, 40, 122, '#ffb52e'], [104, 12, 48, 146, '#ffe27a']], half: 114, body: '#d9301f',
    over: (g) => { for (const [x, y] of [[31, 72], [225, 72], [74, 52], [182, 52], [128, 30]] as const) dot(g, x, y, 9, INK); },
  },
  // 紅白條紋的爆米花桶
  shotgun: {
    barrels: [], half: 96, body: '#b5432f',
    over: (g) => {
      const cup = () => { g.beginPath(); g.moveTo(44, 56); g.lineTo(212, 56); g.lineTo(196, 158); g.lineTo(60, 158); g.closePath(); };
      cup();
      paint(g, '#fff8e0');
      g.save();
      cup();
      g.clip();
      g.fillStyle = '#f0444f';
      for (const x of [44, 96, 148, 200]) g.fillRect(x, 56, 26, 104);
      g.restore();
      cup();
      g.stroke();
      for (const [x, y, r] of [[62, 48, 20], [96, 36, 23], [132, 30, 25], [168, 38, 22], [198, 50, 18], [114, 54, 18], [150, 56, 18]] as const) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.lineWidth = 8; paint(g, '#ffe9a8'); dot(g, x - r * 0.3, y - r * 0.3, r * 0.3, '#fffdf0'); }
    },
  },
  // 頂端是一朵帶電的烏雲
  lightning: {
    barrels: [[108, 60, 40, 100, '#e9dcff'], [70, 74, 116, 18, '#a45cff'], [70, 104, 116, 18, '#a45cff']], half: 86, body: '#4c1fae',
    over: (g) => {
      const puffs = [[84, 44, 24], [172, 44, 24], [110, 30, 27], [148, 32, 25], [128, 50, 26]] as const;
      for (const [x, y, r] of puffs) { g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.fillStyle = INK; g.fill(); }
      for (const [x, y, r] of puffs) dot(g, x, y, r, '#cfd8ff');
      g.beginPath();
      for (const [x, y] of [[138, 24], [108, 58], [126, 58], [116, 90], [152, 50], [132, 50], [146, 24]] as const) g.lineTo(x, y);
      g.closePath();
      g.lineWidth = 7;
      paint(g, '#ffe14a');
    },
  },
  // 一碗剉冰
  ice: {
    barrels: [[96, 86, 64, 72, '#dff6ff'], [70, 112, 116, 18, '#5ab8ec']], half: 86, body: '#2460a8',
    over: (g) => {
      g.beginPath();
      g.moveTo(62, 70);
      g.quadraticCurveTo(76, 34, 104, 26);
      g.quadraticCurveTo(128, -4, 152, 26);
      g.quadraticCurveTo(180, 34, 194, 70);
      g.closePath();
      paint(g, '#f4fcff');
      for (const [x, y] of [[104, 48], [128, 34], [152, 50], [128, 58]] as const) dot(g, x, y, 7, '#a8303c');
      g.beginPath();
      g.moveTo(50, 66);
      g.lineTo(206, 66);
      g.quadraticCurveTo(196, 112, 128, 112);
      g.quadraticCurveTo(60, 112, 50, 66);
      g.closePath();
      paint(g, '#8fe4ff');
    },
  },
  firework: {
    barrels: [[40, 50, 52, 108, '#ff9fd0'], [164, 50, 52, 108, '#ff9fd0'], [84, 26, 88, 132, '#ff5a7c'], [74, 78, 108, 18, '#ffd95a'], [74, 112, 108, 18, '#ffd95a']], half: 104, body: '#8f1650',
    over: (g) => {
      star(g, 128, 34, 34, 15, 8);
      paint(g, '#ffe14a');
      for (const x of [66, 190]) { star(g, x, 54, 20, 9, 6); g.lineWidth = 7; paint(g, '#7fe3ff'); }
    },
  },
};

export function turretArt(id: string, weapon: Weapon, evolved = false): HTMLCanvasElement {
  const [skin, spec] = [SKINS[id], TURRETS[weapon]];
  const body = skin?.body ?? spec.body;
  if (evolved && weapon in EVOLVED) {
    const { over, ...more } = EVOLVED[weapon as SpecialWeapon];
    return turret({ ...more, body: skin?.body ?? more.body }, over);
  }
  if (skin && weapon === 'pistol') return turret({ barrels: [], half: 66, body }, skin.pistol);
  return turret({ ...spec, body }, weapon === 'lightning' ? orb : undefined);
}

/** 底座：蓋住槍身下緣，外圈由場景畫上火箭環的進度。貓耳朵會超出圓圈，所以畫布比較大 */
export const baseArt = (id: string, rocket: HTMLCanvasElement) =>
  canvas(320, 320, (g) => {
    const skin = SKINS[id];
    g.translate(160, 160);
    g.lineWidth = 10;
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    skin?.back?.(g);
    for (const [r, fill] of skin ? [[114, INK], [107, skin.rim], [95, INK], [82, skin.face]] as const : [[104, INK], [94, '#fff8e0'], [82, INK]] as const) dot(g, 0, 0, r, fill);
    g.save();
    skin?.trim?.(g);
    g.restore();
    g.drawImage(rocket, -52, -52, 104, 104);
  });

/** 兌獎所的預覽：砲台加底座 */
export const turretPreview = (id: string, rocket: HTMLCanvasElement) =>
  canvas(272, 368, (g) => {
    const art = turretArt(id, 'pistol');
    g.translate(136, 240);
    g.scale(2.05, 2.05);
    g.drawImage(art, -128 * 0.62, -200 * 0.62, 256 * 0.62, 256 * 0.62);
    g.drawImage(baseArt(id, rocket), -80, -80, 160, 160);
    g.lineWidth = 7;
    g.strokeStyle = '#3fe0ff';
    g.beginPath();
    g.arc(0, 0, 44, -Math.PI / 2, Math.PI * 0.9);
    g.stroke();
  });

/** 隊友服裝：畫在頭像那一格（512 見方）的座標上。三個人的臉位置不同：中心、頭頂、兩眼 */
const HEADS = [{ x: 232, top: 125, eyes: [195, 267, 260] }, { x: 245, top: 130, eyes: [205, 283, 247] }, { x: 256, top: 118, eyes: [216, 301, 268] }] as const;
const LINE = `stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;
export function drawOutfit(id: string, ally: number): { svg: string; top: number; half: number } | undefined {
  const { x, top, eyes: [left, right, y] } = HEADS[ally]!;
  if (id === 'outfit-straw') {
    const [peak, brim] = [top - 62, top + 74];
    const ribs = [-92, -46, 0, 46, 92].map((dx) => `<path d="M${x} ${peak + 8}L${x + dx * 1.5} ${brim + 10 - Math.abs(dx) * 0.12}" stroke="#b98236" stroke-width="5" fill="none"/>`).join('');
    return {
      top: peak - 8, half: 168,
      svg: `<path d="M${x} ${peak}Q${x + 20} ${peak + 4} ${x + 158} ${brim}Q${x} ${brim + 44} ${x - 158} ${brim}Q${x - 20} ${peak + 4} ${x} ${peak}Z" fill="#f0c46a"/>${ribs}` +
        `<path d="M${x - 74} ${top + 8}Q${x} ${top + 34} ${x + 74} ${top + 8}" stroke="#d99a3e" stroke-width="7" fill="none"/>` +
        `<path d="M${x} ${peak}Q${x + 20} ${peak + 4} ${x + 158} ${brim}Q${x} ${brim + 44} ${x - 158} ${brim}Q${x - 20} ${peak + 4} ${x} ${peak}Z" fill="none" ${LINE}/>`,
    };
  }
  if (id === 'outfit-shades') {
    const lens = (cx: number) => `<path d="M${cx - 34} ${y - 22}H${cx + 34}Q${cx + 36} ${y + 26} ${cx} ${y + 28}Q${cx - 36} ${y + 26} ${cx - 34} ${y - 22}Z" fill="#23153f" ${LINE}/><path d="M${cx - 20} ${y - 10}L${cx - 6} ${y - 10}L${cx - 18} ${y + 10}Z" fill="#8fe4ff"/>`;
    return { top, half: 0, svg: `<path d="M${left - 62} ${y - 14}H${right + 62}" stroke="#ffc53d" stroke-width="9" stroke-linecap="round"/>${lens(left)}${lens(right)}<path d="M${left + 30} ${y - 16}H${right - 30}" ${LINE} fill="none"/>` };
  }
  if (id === 'outfit-party') {
    const [px, py] = [x + 22, top - 88];
    return {
      top: py - 26, half: 0,
      svg: `<path d="M${px} ${py}L${x + 62} ${top + 44}Q${x} ${top + 62} ${x - 58} ${top + 34}Z" fill="#ff4d8d" ${LINE}/>` +
        `<path d="M${px - 14} ${py + 34}L${px + 11} ${py + 40}M${x - 14} ${top - 14}L${x + 46} ${top - 2}" stroke="#ffd93b" stroke-width="13" stroke-linecap="round"/>` +
        `<path d="M${x - 46} ${top + 22}Q${x + 4} ${top + 46} ${x + 56} ${top + 32}" stroke="#7fe3ff" stroke-width="13" stroke-linecap="round" fill="none"/><circle cx="${px}" cy="${py}" r="20" fill="#ffd93b" ${LINE}/>`,
    };
  }
  return undefined;
}
