import type { TargetKind, WeaponKind } from '../config';
import { CHARACTER_DEFS, drawBoss, drawCharacter, drawOctopusArms, drawOctopusBody, drawRocket, drawTakoyaki, framesOf, INK, SKINS, type ArtKind } from './characters';

/** 角色貼圖：512 見方才能產生縮小版，遠處的角色才不會閃爍 */
export const ART = { size: 512, scale: 1.38, footY: 470 };
/** 魔王貼圖：原點在杯底中央 */
export const BOSS_ART = { size: 1024, scale: 1.6, footY: 960 };
/** 章魚燒魔王：top 是觸手貼圖頂端在準星平面上的高度 */
export const OCTO_ART = { width: 660, height: 430, top: -110, body: 300, scale: 1.6 };
export const TAKO_ART = { size: 100, scale: 1.8 };
/** 射氣球攤：top 是頂端在準星平面上的高度 */
export const STALL_ART = { width: 632, height: 372, top: -98, scale: 1.6 };
/** 氣球貼圖：半徑，以及圓心在貼圖中的高度比例 */
export const BALLOON_ART = { radius: 48, center: 0.44 };
export const BALLOON_COLORS = ['#ff4d6d', '#ffc53d', '#27c4c0', '#a45cff', '#ff8f5a'];
/** 三個隊友的座位顏色 */
export const SEAT_COLORS = ['#5aa9ff', '#7ddf64', '#ff7486'];
export const FONT = `900 %px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;

export type Art = Map<string, HTMLCanvasElement>;
export const characterKey = (kind: ArtKind, skin: number, frame: number) => `${kind}-${skin}-${frame}`;
export const skinIndex = (kind: TargetKind, look: number) => Math.min(SKINS[kind].length - 1, Math.floor(look * SKINS[kind].length));

function canvas(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  draw(c.getContext('2d')!);
  return c;
}

/** 把向量圖畫成貼圖；x、y 是左上角在圖中的座標 */
async function rasterBox(body: string, x: number, y: number, w: number, h: number, scale: number): Promise<HTMLCanvasElement> {
  const img = new Image();
  const [width, height] = [Math.round(w * scale), Math.round(h * scale)];
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}">${body}</svg>`);
  await img.decode();
  return canvas(width, height, (g) => g.drawImage(img, 0, 0, width, height));
}

async function rasterize(body: string, { size, scale, footY } = ART): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${CHARACTER_DEFS}` +
        `<g transform="translate(${size / 2} ${footY}) scale(${scale})">${body}</g></svg>`,
    );
  await img.decode();
  return canvas(size, size, (g) => g.drawImage(img, 0, 0, size, size));
}

export function label(text: string, size: number, fill: string): HTMLCanvasElement {
  const font = FONT.replace('%', String(size));
  const stroke = size * 0.2;
  const measure = canvas(1, 1, () => undefined).getContext('2d')!;
  measure.font = font;
  return canvas(Math.ceil(measure.measureText(text).width + stroke * 2), Math.ceil(size * 1.5), (g) => {
    g.font = font;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = stroke;
    g.strokeStyle = INK;
    g.strokeText(text, stroke, size * 0.78);
    g.fillStyle = fill;
    g.fillText(text, stroke, size * 0.78);
  });
}

function radial(size: number, stops: [number, string][]): HTMLCanvasElement {
  return canvas(size, size, (g) => {
    const r = size / 2;
    const fill = g.createRadialGradient(r, r, 0, r, r, r);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    g.fillStyle = fill;
    g.fillRect(0, 0, size, size);
  });
}

function star(g: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, points: number): void {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

const ticket = () =>
  canvas(96, 64, (g) => {
    g.translate(48, 32);
    g.beginPath();
    g.moveTo(-42, -26);
    g.lineTo(42, -26);
    g.lineTo(42, -10);
    g.arc(42, 0, 10, -Math.PI / 2, Math.PI / 2, true);
    g.lineTo(42, 26);
    g.lineTo(-42, 26);
    g.lineTo(-42, 10);
    g.arc(-42, 0, 10, Math.PI / 2, -Math.PI / 2, true);
    g.closePath();
    g.fillStyle = '#7fe3ff';
    g.fill();
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    g.stroke();
    star(g, 0, 1, 16, 7, 5);
    g.fillStyle = '#fff';
    g.fill();
  });

interface TurretSpec { barrels: [x: number, y: number, w: number, h: number, fill: string][]; half: number; body: string }
/** 砲台：槍口朝上，轉軸在 (128, 200) */
const TURRETS: Record<WeaponKind | 'rocket', TurretSpec> = {
  pistol: { barrels: [[100, 26, 56, 130, '#27c4c0'], [92, 18, 72, 30, '#7ff0e4']], half: 66, body: '#1f8f9c' },
  gatling: { barrels: [[44, 38, 40, 120, '#ffb52e'], [172, 38, 40, 120, '#ffb52e'], [106, 16, 44, 142, '#ffd95a']], half: 102, body: '#ff5a3c' },
  shotgun: { barrels: [[66, 34, 58, 124, '#ff8f5a'], [132, 34, 58, 124, '#ff8f5a'], [56, 22, 144, 34, '#ffd0a8']], half: 92, body: '#b5432f' },
  lightning: { barrels: [[108, 40, 40, 118, '#e9dcff'], [80, 60, 96, 20, '#a45cff'], [80, 94, 96, 20, '#a45cff']], half: 74, body: '#6a35c9' },
  ice: { barrels: [[96, 30, 64, 128, '#dff6ff'], [84, 22, 88, 34, '#8fe4ff'], [72, 96, 112, 20, '#5ab8ec']], half: 78, body: '#2f7fc0' },
  rocket: { barrels: [[74, 52, 108, 110, '#ff5a3c'], [62, 40, 132, 30, '#ffb52e']], half: 88, body: '#8a2740' },
};
const turret = ({ barrels, half, body }: TurretSpec, orb = false) =>
  canvas(256, 256, (g) => {
    g.lineWidth = 10;
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    for (const [x, y, w, h, fill] of barrels) {
      g.beginPath();
      g.roundRect(x, y, w, h, 10);
      g.fillStyle = fill;
      g.fill();
      g.stroke();
    }
    if (orb) {
      g.beginPath();
      g.arc(128, 34, 24, 0, Math.PI * 2);
      g.fillStyle = '#ffe14a';
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(128 - half, 128);
    g.lineTo(128 + half, 128);
    g.lineTo(178, 214);
    g.lineTo(78, 214);
    g.closePath();
    g.fillStyle = body;
    g.fill();
    g.stroke();
  });

/** 砲台底座，蓋住槍身下緣；外圈由場景畫上火箭環的進度 */
const turretBase = (rocket: HTMLCanvasElement) =>
  canvas(224, 224, (g) => {
    const disc = (r: number, fill: string) => {
      g.beginPath();
      g.arc(112, 112, r, 0, Math.PI * 2);
      g.fillStyle = fill;
      g.fill();
    };
    disc(104, INK);
    disc(94, '#fff8e0');
    disc(82, INK);
    g.drawImage(rocket, 60, 60, 104, 104);
  });

/** 木板牆、遮雨棚和兩側柱子；內容以街道準星平面的單位繪製 */
const stall = ({ width, height, scale } = STALL_ART) =>
  canvas(width * scale, height * scale, (g) => {
    g.scale(scale, scale);
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    g.lineWidth = 6;
    const box = (x: number, y: number, w: number, h: number, fill: string, r = 6) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fillStyle = fill;
      g.fill();
      g.stroke();
    };
    box(14, 40, width - 28, height - 48, '#4a2f7a');
    g.lineWidth = 3;
    g.strokeStyle = '#3a2363';
    for (let y = 92; y < height - 20; y += 44) {
      g.beginPath();
      g.moveTo(20, y);
      g.lineTo(width - 20, y);
      g.stroke();
    }
    g.strokeStyle = INK;
    g.lineWidth = 6;
    box(4, 30, 20, height - 34, '#ffb52e');
    box(width - 24, 30, 20, height - 34, '#ffb52e');
    const stripes = 12;
    const w = width / stripes - 0.5;
    for (let i = 0; i < stripes; i++) {
      g.beginPath();
      g.moveTo(3 + i * w, 4);
      g.lineTo(3 + (i + 1) * w, 4);
      g.lineTo(3 + (i + 1) * w, 44);
      g.arc(3 + (i + 0.5) * w, 44, w / 2, 0, Math.PI);
      g.closePath();
      g.fillStyle = i % 2 ? '#fff8e0' : '#ff4d6d';
      g.fill();
      g.stroke();
    }
  });

const balloon = (fill: string) =>
  canvas(128, 144, (g) => {
    const [x, y, r] = [64, 144 * BALLOON_ART.center, BALLOON_ART.radius];
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x, y + r);
    g.lineTo(x + 11, y + r + 15);
    g.lineTo(x - 11, y + r + 15);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(x, y, r * 0.95, r * 1.04, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(x - 17, y - 20, 9, 15, 0.6, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.fill();
  });

/** 所有貼圖在進入遊戲前一次畫好。 */
export async function createArt(): Promise<Art> {
  const art: Art = new Map();
  const jobs: Promise<unknown>[] = [];
  for (const kind of Object.keys(SKINS) as TargetKind[]) {
    SKINS[kind].forEach((color, skin) => {
      for (let frame = 0; frame < framesOf(kind); frame++) {
        jobs.push(rasterize(drawCharacter(kind, color, frame)).then((c) => art.set(characterKey(kind, skin, frame), c)));
      }
    });
  }
  for (let frame = 0; frame < framesOf('box'); frame++) jobs.push(rasterize(drawCharacter('box', '', frame)).then((c) => art.set(characterKey('box', 0, frame), c)));
  for (const hurt of [false, true]) jobs.push(rasterize(drawBoss(hurt), BOSS_ART).then((c) => art.set(hurt ? 'boss-hurt' : 'boss', c)));
  const box = (key: string, body: string, x: number, y: number, w: number, h: number, scale: number) => jobs.push(rasterBox(body, x, y, w, h, scale).then((c) => art.set(key, c)));
  const { width, height, top, body, scale } = OCTO_ART;
  box('octo-arms', drawOctopusArms(), -width / 2, top, width, height, scale);
  for (const hurt of [false, true]) box(hurt ? 'octo-body-hurt' : 'octo-body', drawOctopusBody(hurt), -body / 2, -body / 2, body, body, scale);
  for (const lit of [true, false]) box(lit ? 'tako' : 'tako-dim', drawTakoyaki(lit), -TAKO_ART.size / 2, -TAKO_ART.size / 2, TAKO_ART.size, TAKO_ART.size, TAKO_ART.scale);
  jobs.push(rasterize(drawRocket(), { size: 256, scale: 1.25, footY: 138 }).then((c) => art.set('rocket', c)));
  await Promise.all(jobs);

  art.set('glow', radial(256, [[0, 'rgba(255,250,214,1)'], [0.3, 'rgba(255,214,80,.95)'], [0.6, 'rgba(255,138,20,.55)'], [1, 'rgba(255,90,0,0)']]));
  art.set('shadow', radial(128, [[0, 'rgba(8,2,20,.6)'], [0.6, 'rgba(8,2,20,.45)'], [1, 'rgba(8,2,20,0)']]));
  art.set('smoke', radial(128, [[0, 'rgba(255,240,250,.9)'], [0.55, 'rgba(226,190,226,.55)'], [1, 'rgba(200,160,210,0)']]));
  art.set('ring', canvas(256, 256, (g) => {
    g.lineWidth = 14;
    g.strokeStyle = '#fff3c0';
    g.beginPath();
    g.arc(128, 128, 116, 0, Math.PI * 2);
    g.stroke();
  }));
  art.set('spark', canvas(64, 64, (g) => {
    star(g, 32, 32, 30, 10, 4);
    g.fillStyle = '#fff6b0';
    g.fill();
  }));
  art.set('bang', canvas(128, 128, (g) => {
    star(g, 64, 64, 58, 30, 9);
    g.fillStyle = '#ffd93b';
    g.fill();
    star(g, 64, 64, 34, 18, 9);
    g.fillStyle = '#fff';
    g.fill();
  }));
  art.set('plank', canvas(48, 24, (g) => {
    g.fillStyle = '#c98544';
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.fillRect(3, 3, 42, 18);
    g.strokeRect(3, 3, 42, 18);
  }));
  art.set('tracer', canvas(24, 128, (g) => {
    g.lineCap = 'round';
    for (const [width, color] of [[18, '#ff9d00'], [8, '#fff6b0']] as const) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(12, 12);
      g.lineTo(12, 116);
      g.stroke();
    }
  }));
  art.set('ticket', ticket());
  for (const [name, spec] of Object.entries(TURRETS)) art.set(`turret-${name}`, turret(spec, name === 'lightning'));
  SEAT_COLORS.forEach((color, i) => art.set(`turret-ally-${i}`, turret({ barrels: [[102, 40, 52, 120, color], [94, 30, 68, 28, '#fff8e0']], half: 66, body: color })));
  art.set('stall', stall());
  BALLOON_COLORS.forEach((color, i) => art.set(`balloon-${i}`, balloon(color)));
  art.set('base', turretBase(art.get('rocket')!));
  art.set('pearl', canvas(64, 64, (g) => {
    g.beginPath();
    g.arc(32, 32, 26, 0, Math.PI * 2);
    g.fillStyle = '#2a1512';
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = '#8a5a3a';
    g.stroke();
    g.beginPath();
    g.arc(23, 22, 6, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.fill();
  }));
  art.set('drop', canvas(32, 32, (g) => {
    g.beginPath();
    g.arc(16, 16, 12, 0, Math.PI * 2);
    g.fillStyle = '#bff3ff';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#4fb6d8';
    g.stroke();
  }));
  // 光柱：左右漸層，上下等寬
  art.set('beam', canvas(256, 64, (g) => {
    const fill = g.createLinearGradient(0, 0, 256, 0);
    for (const [at, color] of [[0, 'rgba(255,122,30,0)'], [0.16, 'rgba(255,150,40,.85)'], [0.32, 'rgba(255,225,74,1)'], [0.42, '#fff'], [0.58, '#fff'], [0.68, 'rgba(255,225,74,1)'], [0.84, 'rgba(255,150,40,.85)'], [1, 'rgba(255,122,30,0)']] as const) fill.addColorStop(at, color);
    g.fillStyle = fill;
    g.fillRect(0, 0, 256, 64);
  }));
  // 冰塊：底部對齊腳底，半透明才看得到裡面的怪
  art.set('ice', canvas(256, 256, (g) => {
    const path = (points: [number, number][]) => { g.beginPath(); for (const [x, y] of points) g.lineTo(x, y); g.closePath(); };
    g.lineJoin = 'round';
    path([[26, 250], [8, 176], [34, 96], [58, 124], [84, 34], [124, 88], [158, 12], [186, 92], [218, 70], [248, 168], [232, 250]]);
    g.fillStyle = 'rgba(143,228,255,.5)';
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(232,250,255,.95)';
    g.stroke();
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(255,255,255,.75)';
    for (const [x0, y0, x1, y1] of [[84, 60, 72, 160], [158, 44, 170, 170], [214, 104, 208, 200], [42, 132, 48, 214]] as const) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  }));
  art.set('shard', canvas(48, 48, (g) => {
    g.beginPath();
    for (const [x, y] of [[24, 3], [42, 28], [22, 45], [7, 22]] as const) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = '#dff6ff';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#5ab8ec';
    g.stroke();
  }));
  for (const kind of ['gas', 'puffer', 'bomb', 'taxi']) art.set(`value-${kind}`, label('4', 64, '#ffd93b'));
  art.set('value-rugby', label('5', 68, '#ffd93b'));
  art.set('value-fat', label('8', 76, '#ffd93b'));
  for (let n = 1; n <= 9; n++) art.set(`pop-${n}`, n < 4 ? label(`+${n}`, 56, '#fff8e0') : label(`+${n}`, 80 + n * 3, '#ffd93b'));
  art.set('pop-ammo', label('+5 發', 60, '#ffc53d'));
  art.set('pop-gatling', label('機關槍！', 104, '#ffd93b'));
  art.set('pop-shotgun', label('散彈槍！', 104, '#ff9d5a'));
  art.set('pop-lightning', label('閃電槍！', 104, '#c79bff'));
  art.set('pop-ice', label('冰爆槍！', 104, '#8fe4ff'));
  art.set('pop-seer', label('算命仙登場！', 104, '#d9b8ff'));
  art.set('pop-rocket', label('狂熱導彈！', 104, '#ff7a5c'));
  art.set('pop-broken', label('擊破！', 128, '#ffd93b'));
  for (const n of [10, 20]) art.set(`pop-mission-${n}`, label(`任務完成 +${n}`, 88, '#9dff8a'));
  art.set('pop-stall', label('射氣球！', 104, '#ffd93b'));
  art.set('pop-gone', label('收攤！', 96, '#cdbdf0'));
  art.set('pop-chain', label('連環爆！', 88, '#ff8f5a'));
  return art;
}
