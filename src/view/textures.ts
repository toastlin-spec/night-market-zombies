import type { SpecialWeapon } from '../config';
import { GUNS } from '../config/dex';
import { drawOctopusArms, drawRocket, INK } from './characters';
import { canvas, star } from './paint';
import { drawBall, drawCar, drawEngine, drawGeyser, drawValve } from './props';
import { EAVES, station } from './railway';
import { turret } from './skins';
import { loadSprites } from './sprites';

/** 角色貼圖：512 見方才能產生縮小版，遠處的角色才不會閃爍 */
export const ART = { size: 512, scale: 1.38, footY: 470 };
/** 弱點的靶心 */
export const WEAK_ART = { size: 128, radius: 44 };
/** 魔王貼圖：原點在杯底中央 */
export const BOSS_ART = { size: 1024, scale: 1.6, footY: 960 };
/** 章魚燒魔王：top 是觸手貼圖頂端在準星平面上的高度 */
export const OCTO_ART = { width: 660, height: 430, top: -110, scale: 1.6 };
/** 射氣球攤：top 是頂端在準星平面上的高度 */
export const STALL_ART = { width: 632, height: 372, top: -98, scale: 1.6 };
/** 氣球貼圖：半徑，以及圓心在貼圖中的高度比例 */
export const BALLOON_ART = { radius: 48, center: 0.44 };
export const BALLOON_COLORS = ['#ff4d6d', '#ffc53d', '#27c4c0', '#a45cff', '#ff8f5a'];
/** 溫泉開關：轉盤中心在 (width / 2, center)，往下是水管 */
export const VALVE_ART = { width: 132, height: 176, center: 66, scale: 1.5 };
/** 高山小火車：left 是左緣，foot 是輪子底下 */
export const RAIL_ART = { scale: 0.8, left: -10, width: 370, height: 326, foot: 316 };
/** 三個隊友的座位顏色 */
export const SEAT_COLORS = ['#5aa9ff', '#7ddf64', '#ff7486'];
export const FONT = `900 %px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;

export type Art = Map<string, HTMLCanvasElement>;
/** 把向量圖畫成貼圖；x、y 是左上角在圖中的座標 */
async function rasterBox(body: string, x: number, y: number, w: number, h: number, scale: number): Promise<HTMLCanvasElement> {
  const img = new Image();
  const [width, height] = [Math.round(w * scale), Math.round(h * scale)];
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}">${body}</svg>`);
  await img.decode();
  return canvas(width, height, (g) => g.drawImage(img, 0, 0, width, height));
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

/** 兩行字，上下置中 */
const stack = (a: HTMLCanvasElement, b: HTMLCanvasElement) =>
  canvas(Math.max(a.width, b.width), a.height + b.height - 18, (g) => {
    for (const [img, y] of [[a, 0], [b, a.height - 18]] as const) g.drawImage(img, (g.canvas.width - img.width) / 2, y);
  });

/** 弱點的靶心：外圈半徑是 WEAK_ART.radius。中間留空，才看得到底下的閥門或引信 */
const target = () =>
  canvas(WEAK_ART.size, WEAK_ART.size, (g) => {
    const [c, r] = [WEAK_ART.size / 2, WEAK_ART.radius];
    g.lineCap = 'round';
    for (const [width, color] of [[17, INK], [9, '#ffe14a']] as const) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 4; i++) {
        const [x, y] = [Math.cos((i * Math.PI) / 2), Math.sin((i * Math.PI) / 2)];
        g.beginPath();
        g.moveTo(c + x * (r - 14), c + y * (r - 14));
        g.lineTo(c + x * (r + 11), c + y * (r + 11));
        g.stroke();
      }
    }
    for (const [size, color] of [[11, INK], [7, '#ff4d5e']] as const) { g.beginPath(); g.arc(c, c, size, 0, Math.PI * 2); g.fillStyle = color; g.fill(); }
  });

function radial(size: number, stops: [number, string][]): HTMLCanvasElement {
  return canvas(size, size, (g) => {
    const r = size / 2;
    const fill = g.createRadialGradient(r, r, 0, r, r, r);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    g.fillStyle = fill;
    g.fillRect(0, 0, size, size);
  });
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
  const box = (key: string, body: string, x: number, y: number, w: number, h: number, scale: number) => jobs.push(rasterBox(body, x, y, w, h, scale).then((c) => art.set(key, c)));
  jobs.push(loadSprites((key, c) => art.set(key, c)));
  const { width, height, top, scale } = OCTO_ART;
  box('octo-arms', drawOctopusArms(), -width / 2, top, width, height, scale);
  box('rocket', drawRocket(), -102.4, -110.4, 204.8, 204.8, 1.25);
  box('baseball', drawBall(), 0, 0, 128, 128, 1.5);
  box('valve', drawValve(), 0, 0, VALVE_ART.width, VALVE_ART.height, VALVE_ART.scale);
  box('geyser', drawGeyser(), -6, -6, 172, 262, 1);
  for (const [key, svg] of [['rail-car', drawCar()], ['rail-engine', drawEngine()]] as const) box(key, svg, RAIL_ART.left, 0, RAIL_ART.width, RAIL_ART.height, RAIL_ART.scale);
  box('rail-eaves', station(1), EAVES.u, EAVES.v, EAVES.width, EAVES.height, 2);
  await Promise.all(jobs);

  art.set('glow', radial(256, [[0, 'rgba(255,250,214,1)'], [0.3, 'rgba(255,214,80,.95)'], [0.6, 'rgba(255,138,20,.55)'], [1, 'rgba(255,90,0,0)']]));
  art.set('shadow', radial(128, [[0, 'rgba(8,2,20,.6)'], [0.6, 'rgba(8,2,20,.45)'], [1, 'rgba(8,2,20,0)']]));
  art.set('smoke', radial(128, [[0, 'rgba(255,240,250,.9)'], [0.55, 'rgba(226,190,226,.55)'], [1, 'rgba(200,160,210,0)']]));
  // 燈塔的光：從左邊的一點往右張開，越遠越淡
  art.set('searchlight', canvas(256, 128, (g) => {
    const fade = g.createLinearGradient(0, 0, 256, 0);
    fade.addColorStop(0, 'rgba(255,240,176,.75)');
    fade.addColorStop(0.35, 'rgba(255,240,176,.4)');
    fade.addColorStop(1, 'rgba(255,240,176,0)');
    g.fillStyle = fade;
    for (const half of [62, 34]) {
      g.beginPath();
      g.moveTo(0, 62);
      g.lineTo(256, 64 - half);
      g.lineTo(256, 64 + half);
      g.lineTo(0, 66);
      g.fill();
    }
  }));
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
  // 燒著的天燈掉下來的火球
  art.set('flame', canvas(96, 128, (g) => {
    g.lineJoin = 'round';
    for (const [k, color] of [[1, '#ff7a1e'], [0.6, '#ffd23f'], [0.3, '#fff6c0']] as const) {
      g.beginPath();
      g.moveTo(48, 122);
      g.bezierCurveTo(48 - 58 * k, 122, 48 - 46 * k, 122 - 62 * k, 48 - 12 * k, 122 - 112 * k);
      g.bezierCurveTo(48 - 6 * k, 122 - 78 * k, 48 + 14 * k, 122 - 84 * k, 48 + 20 * k, 122 - 98 * k);
      g.bezierCurveTo(48 + 52 * k, 122 - 50 * k, 48 + 50 * k, 122, 48, 122);
      g.fillStyle = color;
      g.fill();
      if (k < 1) continue;
      g.lineWidth = 7;
      g.strokeStyle = INK;
      g.stroke();
    }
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
  art.set('coin', canvas(96, 96, (g) => {
    for (const [r, color] of [[44, '#160a2c'], [38, '#d98e1f'], [31, '#ffd25e']] as const) {
      g.beginPath();
      g.arc(48, 48, r, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    }
    g.fillStyle = '#d98e1f';
    g.fillRect(38, 38, 20, 20);
  }));
  SEAT_COLORS.forEach((color, i) => art.set(`turret-ally-${i}`, turret({ barrels: [[102, 40, 52, 120, color], [94, 30, 68, 28, '#fff8e0']], half: 66, body: color })));
  art.set('stall', stall());
  BALLOON_COLORS.forEach((color, i) => art.set(`balloon-${i}`, balloon(color)));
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
  for (const n of [4, 5, 6, 7, 8]) art.set(`value-${n}`, label(String(n), 52 + n * 3, '#ffd93b'));
  for (let n = 1; n <= 9; n++) art.set(`pop-${n}`, n < 4 ? label(`+${n}`, 56, '#fff8e0') : label(`+${n}`, 80 + n * 3, '#ffd93b'));
  art.set('pop-ammo', label('+5 發', 60, '#ffc53d'));
  art.set('combo-2', label('連擊 ×2', 88, '#ffd93b'));
  art.set('combo-3', label('連擊 ×3', 104, '#ff8f5a'));
  art.set('combo-4', label('連擊 ×4', 116, '#ff6b9a'));
  art.set('combo-lost', label('斷了', 72, '#cdbdf0'));
  for (const [gun, color] of Object.entries({ gatling: '#ffd93b', shotgun: '#ff9d5a', lightning: '#c79bff', ice: '#8fe4ff', firework: '#ff9fd0' })) {
    const { name: plain, special } = GUNS[gun as SpecialWeapon];
    const name = label(`${special}！`, 104, color);
    art.set(`pop-${gun}`, label(`${plain}！`, 104, color));
    art.set(`pop-${gun}+`, name);
    art.set(`evolve-${gun}`, stack(label('武器進化！', 72, '#fff8e0'), name));
  }
  art.set('pop-weak', label('弱點！', 72, '#ffe14a'));
  art.set('weak', target());
  art.set('pop-seer', label('算命仙登場！', 104, '#d9b8ff'));
  art.set('pop-rocket', label('狂熱導彈！', 104, '#ff7a5c'));
  art.set('pop-broken', label('擊破！', 128, '#ffd93b'));
  for (const n of [10, 20]) art.set(`pop-mission-${n}`, label(`任務完成 +${n}`, 88, '#9dff8a'));
  art.set('pop-stall', label('射氣球！', 104, '#ffd93b'));
  art.set('pop-gone', label('收攤！', 96, '#cdbdf0'));
  art.set('pop-inning', label('換局！', 104, '#ffd93b'));
  art.set('pop-caught', label('被抓到了！', 84, '#ff7a5c'));
  art.set('pop-chain', label('連環爆！', 88, '#ff8f5a'));
  return art;
}
