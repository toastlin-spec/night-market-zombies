import { SCENES } from './index';
import { DEX_IDS } from './dex';
import type { Profile } from '../profile';

/** 累計或單局最高的數字，存在存檔裡；其他成就直接看存檔算得出來 */
export const STATS = ['rocket', 'combo', 'round', 'frozen', 'picks', 'crates', 'missions', 'jackpots', 'days'] as const;
export type StatId = (typeof STATS)[number];
export type FeatId = 'opening' | 'guard' | 'rocket' | 'freeze' | 'hot' | 'steady' | 'busy' | 'legend' | 'picks' | 'crates' | 'missions' | 'jackpot' | 'bosses' | 'dex' | 'trip' | 'dress' | 'daily' | 'stamps';

export interface Feat {
  name: string;
  text: string;
  goal: number;
  /** 達成送幾張彩票 */
  reward: number;
  /** 目前做到多少 */
  now: (profile: Profile) => number;
}

const BOSSES = Object.values(SCENES).map(({ boss }) => boss.kind);
const stat = (id: StatId) => ({ stats }: Profile) => stats[id] ?? 0;
const kills = ({ beaten }: Profile) => Object.values(beaten).reduce((sum, n) => sum + n, 0);

/** 成就：名稱、條件和獎勵。由容易到難，畫面照這個順序排 */
export const FEATS: Record<FeatId, Feat> = {
  opening: { name: '開張大吉', text: '累計打倒 100 隻殭屍', goal: 100, reward: 50, now: kills },
  dress: { name: '換新裝', text: '在兌獎所換一樣東西', goal: 1, reward: 50, now: ({ owned }) => owned.length },
  daily: { name: '今日特餐', text: '每日挑戰達標一次', goal: 1, reward: 50, now: stat('days') },
  trip: { name: '夜市一日遊', text: '八個場景都玩過一局', goal: Object.keys(SCENES).length, reward: 100, now: ({ places }) => places.length },
  busy: { name: '生意興隆', text: '一局拿到 500 張彩票', goal: 500, reward: 100, now: stat('round') },
  freeze: { name: '冰棒店', text: '冰爆槍一槍凍住 5 隻', goal: 5, reward: 100, now: stat('frozen') },
  picks: { name: '加好加滿', text: '一局選到 6 張強化', goal: 6, reward: 100, now: stat('picks') },
  missions: { name: '跑腿王', text: '累計完成 15 個收集任務', goal: 15, reward: 100, now: stat('missions') },
  crates: { name: '拆箱達人', text: '累計打破 100 個箱子', goal: 100, reward: 100, now: stat('crates') },
  jackpot: { name: '抱走大獎', text: '射氣球全破一次', goal: 1, reward: 200, now: stat('jackpots') },
  rocket: { name: '一鍋端', text: '一發導彈炸倒 10 隻', goal: 10, reward: 100, now: stat('rocket') },
  hot: { name: '停不下來', text: '連擊 30 下', goal: 30, reward: 200, now: stat('combo') },
  bosses: { name: '八大魔王', text: '八個魔王都打倒過', goal: BOSSES.length, reward: 300, now: ({ beaten }) => BOSSES.filter((id) => beaten[id]).length },
  stamps: { name: '集點高手', text: '每日挑戰達標 7 天', goal: 7, reward: 300, now: stat('days') },
  guard: { name: '夜市保全', text: '累計打倒 1000 隻殭屍', goal: 1000, reward: 300, now: kills },
  legend: { name: '夜市傳奇', text: '一局拿到 1000 張彩票', goal: 1000, reward: 300, now: stat('round') },
  steady: { name: '穩如老闆', text: '連擊 60 下', goal: 60, reward: 400, now: stat('combo') },
  dex: { name: '夜市通', text: '圖鑑全部解鎖', goal: DEX_IDS.length, reward: 400, now: ({ beaten }) => DEX_IDS.filter((id) => beaten[id]).length },
};
export const FEAT_IDS = Object.keys(FEATS) as FeatId[];
