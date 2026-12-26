import type { Room } from '../net/room';
import { $ } from './hud';

/** connecting：正在連；none：這裡連不上 */
export type Link = Room | 'connecting' | 'none';

const say = (title: string, text: string) => ({ title, text });

function words(link: Link): { title: string; text: string } {
  if (link === 'connecting') return say('正在連線…', '第一次開可能要等一下');
  if (link === 'none') return say('這裡連不上房間', '兩台都要登入能開這個頁面的 Claude 帳號，登入後重新整理再試一次。');
  const { stage, code, seat, why, rooms } = link;
  if (stage === 'waiting') return say(`房號 ${code}`, `${why ? `${why}。` : ''}在另一台打開這個頁面，選「雙人同樂」，按「加入 ${code}」。`);
  if (stage === 'asking') return say(`正在加入 ${code}…`, '');
  if (stage === 'together') return seat === 0 ? say('連上了，你是 1P', '選一個場景就開始') : say(`加入了房間 ${code}，你是 2P`, '等 1P 選場景，選好會自動開始。');
  if (why) return say(why, '可以再開一個房間，或加入別的房間。');
  if (rooms.some((r) => r.same)) return say('找到房間了', '號碼和另一台一樣，就按下去加入。');
  if (rooms.length) return say('兩台的版本不一樣', '把兩台的頁面都重新整理，再試一次。');
  return say('平板和筆電一起玩', '兩台都打開這個頁面。一台按「開房間」，另一台就會看到房號。');
}

/** 選單上的房間面板；只在內容改變時重畫，才不會打斷按鈕 */
export class Lobby {
  private shown = '';

  draw(link: Link): void {
    const { title, text } = words(link);
    const room = typeof link === 'string' ? undefined : link;
    const stage = room?.stage;
    const codes = room && (stage === 'alone' || stage === 'waiting') ? room.rooms.filter((r) => r.same).map((r) => r.code).slice(0, 4) : [];
    const key = [title, text, stage, codes].join('|');
    if (key === this.shown) return;
    this.shown = key;
    $('lobby-title').textContent = title;
    $('lobby-text').textContent = text;
    $('lobby').dataset.stage = stage ?? String(link);
    $('room-list').replaceChildren(...codes.map((code) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'go';
      button.dataset.code = code;
      button.textContent = `加入 ${code}`;
      return button;
    }));
    $('room-open').hidden = stage !== 'alone';
    $('room-open').classList.toggle('plain', codes.length > 0);
    $('room-leave').hidden = !stage || stage === 'alone';
    $('room-leave').textContent = stage === 'together' ? '離開房間' : '取消';
    $('room-here').hidden = stage !== undefined && stage !== 'alone';
  }
}
