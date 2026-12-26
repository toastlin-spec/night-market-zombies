import type { SceneId } from '.';

/** 每個場景的原創曲子。旋律一格是半拍，「-」是延長、「.」是休止；鼓和低音一格是四分之一拍 */
export interface Tune {
  /** 每分鐘幾拍 */
  bpm: number;
  /** 一小節幾拍 */
  beats: 3 | 4;
  /** 調性的主音（MIDI 音高，C2 是 36）和音階；所有的音都在音階裡 */
  root: number;
  scale: readonly number[];
  /** 後半拍往後拖幾成，三拍子才會搖 */
  swing: number;
  lead: 'square' | 'accordion' | 'pulse' | 'flute' | 'organ' | 'brass' | 'whistle' | 'pluck';
  /** 每小節一個和弦（主音是音階的第幾個音，從 0 算），A、B 兩段各八小節 */
  chords: readonly number[];
  melody: readonly string[];
  /** r 根音、5 五度、o 高八度 */
  bass: string;
  /** 伴奏和弦的位置 */
  comp: string;
  drums: Partial<Record<Drum, string>>;
}
export type Drum = 'kick' | 'snare' | 'hat' | 'wood' | 'gong' | 'cymbal';

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

export const TUNES: Record<SceneId, Tune> = {
  // 輕快的五聲音階，木魚像攤販在敲鍋子
  street: {
    bpm: 126, beats: 4, root: 36, scale: MAJOR, swing: 0, lead: 'square',
    chords: [0, 5, 3, 4, 0, 5, 3, 0, 3, 4, 2, 5, 3, 4, 0, 0],
    melody: [
      'E5 G5 A5 G5 E5 D5 C5 D5', 'E5 - A4 C5 D5 E5 D5 -', 'A4 C5 D5 C5 A4 G4 A4 C5', 'D5 - D5 E5 G5 - D5 -',
      'E5 G5 A5 C6 A5 G5 E5 G5', 'A5 - G5 E5 D5 C5 A4 -', 'C5 D5 E5 G5 E5 D5 C5 A4', 'C5 - - G4 C5 . . .',
      'A5 - C6 - A5 G5 E5 -', 'D5 - G5 - D5 E5 G5 -', 'E5 - G5 - E5 D5 E5 -', 'A4 - C5 D5 E5 - - -',
      'A5 - C6 D6 C6 A5 G5 -', 'G5 - D5 E5 G5 A5 G5 -', 'E5 G5 C6 - A5 G5 E5 D5', 'C5 - - - . G4 A4 C5',
    ],
    bass: 'r..r..5.r..r5.o.', comp: '..x...x...x...x.',
    drums: { kick: 'x.......x.x.....', snare: '....x.......x..x', hat: '..x...x...x...x.', wood: 'x..x..x...x.x...' },
  },
  // 三拍子的船歌，手風琴
  harbor: {
    bpm: 152, beats: 3, root: 38, scale: MINOR, swing: 0.3, lead: 'accordion',
    chords: [0, 6, 0, 4, 2, 6, 0, 0, 5, 2, 3, 0, 5, 6, 0, 0],
    melody: [
      'D5 - F5 A5 - G5', 'E5 - G5 C5 - E5', 'F5 - E5 D5 - A4', 'C5 - D5 E5 - -', 'A5 - C6 A5 - F5', 'G5 - A5 G5 - E5', 'F5 - G5 F5 E5 C5', 'D5 - - D5 . .',
      'D6 - C6 A#5 - F5', 'A5 - G5 F5 - C5', 'G5 - A5 A#5 - G5', 'A5 - - F5 - D5', 'D5 - F5 A#5 - A5', 'G5 - E5 C5 - E5', 'F5 - E5 D5 - C5', 'D5 - - - . .',
    ],
    bass: 'r...5...5...', comp: '....x...x...',
    drums: { kick: 'x...........', snare: '....x...x...', hat: '..x...x...x.' },
  },
  // 低音一直往前跑，像列車過鐵軌
  station: {
    bpm: 132, beats: 4, root: 40, scale: MINOR, swing: 0, lead: 'pulse',
    chords: [0, 0, 5, 6, 0, 0, 3, 4, 3, 0, 5, 6, 3, 0, 6, 0],
    melody: [
      'E5 . E5 G5 . E5 D5 .', 'B4 - - - . B4 D5 .', 'C5 . C5 E5 . G5 E5 .', 'D5 - - F#5 - - A5 -', 'B5 . B5 A5 . G5 E5 .', 'G5 - - E5 - - B4 -', 'A4 . C5 E5 . D5 C5 .', 'B4 - D5 - F#5 - B5 -',
      'A5 - - E5 - - C5 -', 'B4 - - G5 - - E5 -', 'C5 - E5 - G5 - E5 -', 'D5 - F#5 - A5 - F#5 -', 'E5 E5 . E5 A5 . G5 .', 'G5 G5 . E5 B5 . G5 .', 'A5 - F#5 - D5 - F#5 -', 'E5 - - - . B4 D5 .',
    ],
    bass: 'r.rrr.rrr.rrr.ro', comp: '......x.......x.',
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' },
  },
  // 笛子和鑼鼓，廟會的節奏
  hill: {
    bpm: 108, beats: 4, root: 43, scale: MAJOR, swing: 0, lead: 'flute',
    chords: [0, 5, 3, 4, 0, 5, 1, 0, 5, 2, 3, 0, 5, 2, 3, 4],
    melody: [
      'D5 - E5 G5 B5 - A5 G5', 'E5 - G5 A5 G5 E5 D5 -', 'G5 - A5 B5 D6 - B5 A5', 'A5 - - B5 A5 G5 E5 D5', 'B5 - D6 E6 D6 B5 A5 G5', 'B5 A5 G5 E5 G5 - - -', 'E5 G5 A5 B5 A5 G5 E5 D5', 'G5 - - - D5 - . .',
      'E6 - D6 B5 G5 - E5 -', 'D6 - B5 A5 B5 - - -', 'G5 A5 G5 E5 G5 - E5 D5', 'B4 - D5 E5 G5 - - -', 'E5 - G5 A5 B5 - G5 -', 'D6 - E6 D6 B5 - A5 -', 'G5 E5 G5 A5 B5 A5 G5 E5', 'D5 - E5 G5 A5 - - -',
    ],
    bass: 'r.....5.r...5...', comp: 'x.......x.......',
    drums: { kick: 'x..x..x.x.x.x...', cymbal: '....x.......x.x.', wood: '..x...x...x...xx' },
  },
  // 啦啦隊進行曲，球場的電風琴
  stadium: {
    bpm: 140, beats: 4, root: 41, scale: MAJOR, swing: 0, lead: 'organ',
    chords: [0, 0, 3, 0, 0, 5, 1, 4, 3, 0, 3, 0, 1, 4, 0, 0],
    melody: [
      'C5 F5 A5 F5 C6 - A5 -', 'C5 F5 A5 F5 C6 - - -', 'D6 - A#5 D6 C6 - A5 -', 'C6 A5 F5 A5 C6 - . .',
      'C5 F5 A5 F5 C6 - D6 -', 'D6 - C6 A5 F5 - A5 -', 'G5 - A#5 A5 G5 - D5 -', 'C5 C5 E5 G5 C6 - . .',
      'D6 - D6 C6 A#5 - F5 -', 'C6 - C6 A#5 A5 - F5 -', 'A#5 - A#5 C6 D6 - A#5 -', 'C6 - A5 F5 C5 - - -',
      'G5 A5 A#5 G5 D5 - G5 -', 'E5 F5 G5 E5 C5 - C5 -', 'F5 . F5 . A5 C6 F6 -', 'F5 - . C5 F5 . . .',
    ],
    bass: 'r...5...r...5...', comp: '....x.......x...',
    drums: { kick: 'x.......x.......', snare: '....x..x....x.xx', hat: '..x...x...x...x.', cymbal: 'x...............' },
  },
  // 風越吹越急，低音像心跳
  typhoon: {
    bpm: 148, beats: 4, root: 33, scale: MINOR, swing: 0, lead: 'brass',
    chords: [0, 0, 5, 6, 0, 0, 3, 4, 5, 6, 0, 0, 5, 6, 4, 4],
    melody: [
      'A4 C5 E5 A5 - G5 E5 -', 'A4 C5 E5 B5 - A5 E5 -', 'C6 - A5 F5 - A5 C6 -', 'B5 - G5 D5 - G5 B5 -',
      'A5 A5 . A5 C6 B5 A5 G5', 'E5 - - A4 C5 E5 - -', 'D5 F5 A5 D6 - C6 A5 -', 'B5 - - G5 E5 - - -',
      'A5 - - C6 - - A5 -', 'B5 - - D6 - - B5 -', 'C6 - B5 A5 - E5 - -', 'A5 - - - . E5 G5 A5',
      'C6 C6 . A5 F5 . A5 C6', 'D6 D6 . B5 G5 . B5 D6', 'E6 - - B5 - - G5 -', 'E5 - - - . E5 D5 B4',
    ],
    bass: 'rr.rr.r.rr.rr.5.', comp: '....x..x....x...',
    drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: '..x...x...x...x.' },
  },
  // 口哨和火車過枕木的節奏
  railway: {
    bpm: 118, beats: 4, root: 38, scale: MAJOR, swing: 0.3, lead: 'whistle',
    chords: [0, 0, 3, 0, 5, 3, 4, 4, 0, 0, 3, 0, 1, 4, 0, 0],
    melody: [
      'D5 - F#5 A5 - B5 A5 -', 'F#5 - A5 D6 - B5 A5 -', 'B5 - D6 B5 - A5 F#5 -', 'A5 - - - F#5 E5 D5 -',
      'B4 - D5 F#5 - A5 B5 -', 'B5 - A5 G5 - D5 B4 -', 'E5 - A5 - C#6 - B5 -', 'A5 - - - . A4 B4 C#5',
      'D6 - - A5 - - F#5 -', 'A5 B5 A5 F#5 D5 - - -', 'D6 - - B5 - - G5 -', 'A5 - F#5 E5 F#5 - - -',
      'G5 - B5 E6 - D6 B5 -', 'A5 - C#6 E6 - C#6 A5 -', 'D6 - A5 F#5 A5 - D6 -', 'D6 - - - . . . .',
    ],
    bass: 'r.....5.r.....5.', comp: '....x.......x...',
    drums: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx' },
  },
  // 溫泉旅館的那卡西，三味線慢慢彈
  onsen: {
    bpm: 92, beats: 4, root: 35, scale: MINOR, swing: 0.15, lead: 'pluck',
    chords: [0, 0, 3, 0, 5, 3, 4, 0, 3, 0, 5, 2, 3, 4, 0, 0],
    melody: [
      'F#5 - G5 F#5 - D5 C#5 B4', 'D5 - C#5 B4 F#4 - - -', 'G4 - B4 C#5 D5 - E5 -', 'F#5 - - - D5 C#5 B4 -',
      'G5 - F#5 G5 B5 - G5 -', 'G5 - F#5 E5 - D5 B4 -', 'C#5 - D5 C#5 A4 - F#4 -', 'B4 - - - . F#5 G5 A5',
      'B5 - - G5 - E5 G5 -', 'F#5 - - D5 - B4 D5 -', 'G5 - B5 D6 - B5 G5 -', 'A5 - - F#5 - - D5 -',
      'E5 - G5 F#5 E5 - D5 -', 'C#5 - E5 D5 C#5 - A4 -', 'B4 C#5 D5 F#5 G5 F#5 D5 C#5', 'B4 - - - . . . .',
    ],
    bass: 'r.....5.r...5...', comp: '..x...x...x...x.',
    drums: { kick: 'x.......x.x.....', wood: 'x..x..x.....x...', hat: '..x...x...x...x.' },
  },
};

/** 魔王來了：低音在主音上打轉，用升一個半音的音製造緊張感。數字是比主音高幾個半音 */
export const DANGER = {
  scale: [0, 1, 3, 5, 7, 8, 10],
  bass: [0, 0, 12, 0, 1, 0, 3, 1, 0, 0, 12, 0, 8, 7, 5, 3],
  stabs: [0, 3, 7],
  /** 速度是平常的幾倍 */
  faster: 1.2,
};
/** 射氣球時快多少 */
export const FESTIVAL = 1.15;
