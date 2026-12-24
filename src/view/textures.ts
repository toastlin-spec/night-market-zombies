import type { TargetKind } from '../config';
import { CHARACTER_DEFS, drawCharacter, framesOf, INK, SKINS } from './characters';

/** 角色貼圖：512 見方才能產生縮小版，遠處的角色才不會閃爍 */
export const ART = { size: 512, scale: 1.38, footY: 470 };
export const FONT = `900 %px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;

export type Art = Map<string, HTMLCanvasElement>;
export const characterKey = (kind: TargetKind, skin: number, frame: number) => `${kind}-${skin}-${frame}`;
export const skinIndex = (kind: TargetKind, look: number) => Math.min(SKINS[kind].length - 1, Math.floor(look * SKINS[kind].length));

function canvas(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  draw(c.getContext('2d')!);
  return c;
}

async function rasterize(body: string): Promise<HTMLCanvasElement> {
  const { size, scale, footY } = ART;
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

function label(text: string, size: number, fill: string): HTMLCanvasElement {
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

/** 砲台：槍口朝上，轉軸在 (128, 200) */
const turret = (gatling: boolean) =>
  canvas(256, 256, (g) => {
    g.lineWidth = 10;
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    const barrel = (x: number, y: number, w: number, h: number, fill: string) => {
      g.beginPath();
      g.roundRect(x, y, w, h, 10);
      g.fillStyle = fill;
      g.fill();
      g.stroke();
    };
    if (gatling) {
      barrel(44, 38, 40, 120, '#ffb52e');
      barrel(172, 38, 40, 120, '#ffb52e');
      barrel(106, 16, 44, 142, '#ffd95a');
    } else {
      barrel(100, 26, 56, 130, '#27c4c0');
      barrel(92, 18, 72, 30, '#7ff0e4');
    }
    g.beginPath();
    g.moveTo(gatling ? 26 : 62, 128);
    g.lineTo(gatling ? 230 : 194, 128);
    g.lineTo(178, 214);
    g.lineTo(78, 214);
    g.closePath();
    g.fillStyle = gatling ? '#ff5a3c' : '#1f8f9c';
    g.fill();
    g.stroke();
  });

/** 砲台底座，蓋住槍身下緣 */
const turretBase = () =>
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
    star(g, 112, 116, 54, 25, 5);
    g.fillStyle = '#ffd93b';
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
  art.set('turret-pistol', turret(false));
  art.set('turret-gatling', turret(true));
  art.set('base', turretBase());
  art.set('value-gas', label('4', 64, '#ffd93b'));
  art.set('pop-1', label('+1', 56, '#fff8e0'));
  art.set('pop-4', label('+4', 88, '#ffd93b'));
  art.set('pop-ammo', label('+5 發', 60, '#ffc53d'));
  art.set('pop-gatling', label('機關槍！', 104, '#ffd93b'));
  art.set('pop-chain', label('連環爆！', 88, '#ff8f5a'));
  return art;
}
