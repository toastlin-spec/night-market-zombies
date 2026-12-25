import { DAILY, dailyOf, RULES, type Daily } from '../config/daily';
import { PLACES } from '../config/dex';
import { FEAT_IDS, FEATS, type FeatId } from '../config/feats';
import type { Profile } from '../profile';
import { amount } from './book';
import { INK } from './characters';
import { bossIcon } from './sprites';

const $ = (id: string) => document.getElementById(id)!;

/** 玩家當地的日期 YYYY-MM-DD；later 是往後幾天 */
export function dayOf(later = 0): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + later);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** 一次達成很多項時只列前三個，結算才放得下 */
export function featNames(won: readonly FeatId[]): string {
  const names = won.slice(0, 3).map((id) => FEATS[id].name).join('、');
  const reward = won.reduce((sum, id) => sum + FEATS[id].reward, 0);
  return `成就達成：${names}${won.length > 3 ? `等 ${won.length} 項` : ''}　＋${amount(reward)} 張`;
}

const LINE = `stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"`;
/** 獎牌：獎勵越多顏色越好，還沒達成的是灰色 */
function medal(reward: number, done: boolean): string {
  const [edge, face] = !done ? ['#5b4d7a', '#3a2f55'] : reward >= 300 ? ['#ffc53d', '#fff0a8'] : reward >= 200 ? ['#c4d2e4', '#f4f8ff'] : ['#d98a4a', '#ffd2a0'];
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M20 4h10l6 22H26ZM44 4H34l-6 22h10Z" fill="${done ? '#ff3d6e' : '#4a3f63'}" ${LINE}/><circle cx="32" cy="41" r="19" fill="${edge}" ${LINE}/><circle cx="32" cy="41" r="12.5" fill="${face}"/><path d="M32 31l3 6.6 7.2.8-5.4 4.8 1.6 7.1-6.4-3.7-6.4 3.7 1.6-7.1-5.4-4.8 7.2-.8Z" fill="${edge}"/></svg>`;
}

/** 選單上兩個入口的文字。unseen 是還沒看過的新成就 */
export function boardEntries(profile: Profile, unseen: ReadonlySet<FeatId>): void {
  const { rule, day } = dailyOf(dayOf());
  const done = profile.daily.day === day && profile.daily.done;
  $('open-daily-note').textContent = `${RULES[rule].name}${done ? '，已達標' : ''}`;
  $('open-daily').classList.toggle('done', done);
  $('open-feats-note').textContent = `${profile.feats.length} / ${FEAT_IDS.length}`;
  $('open-feats').classList.toggle('ready', unseen.size > 0);
}

export function showDaily(profile: Profile): Daily {
  const today = dailyOf(dayOf());
  const { name, text } = RULES[today.rule];
  const { best, done } = profile.daily.day === today.day ? profile.daily : { best: 0, done: false };
  const [, month, date] = today.day.split('-').map(Number);
  $('daily-date').textContent = `${month} 月 ${date} 日`;
  $('daily-icon').innerHTML = bossIcon(today.config.boss.kind);
  $('daily-rule').textContent = name;
  $('daily-text').textContent = text;
  $('daily-place').textContent = `場景：${PLACES[today.place]}`;
  $('daily-goal').innerHTML = `拿到 <b>${amount(today.goal)}</b> 張就達標${best ? `，今天最多 ${amount(best)} 張` : ''}${done ? '，已領獎' : ''}`;
  $('daily-stamps-text').textContent = `每天第一次達標送 ${DAILY.reward} 張和一格，集滿 ${DAILY.stamps} 格再送 ${DAILY.bonus} 張，不用連續`;
  $('daily-stamps').innerHTML = Array.from({ length: DAILY.stamps }, (_, i) => `<li class="${i < profile.stamps ? 'on' : ''}">${i < profile.stamps ? '讚' : i + 1}</li>`).join('');
  $('daily-stamps').setAttribute('aria-label', `集點卡 ${profile.stamps} / ${DAILY.stamps}`);
  $('daily-go').textContent = best ? '再挑戰一次' : '開始挑戰';
  const next = dailyOf(dayOf(1));
  $('daily-next').textContent = `明天是「${RULES[next.rule].name}」。`;
  return today;
}

export function showFeats(profile: Profile, unseen: ReadonlySet<FeatId>): void {
  $('feats-count').textContent = `${profile.feats.length} / ${FEAT_IDS.length}`;
  $('feats-list').innerHTML = FEAT_IDS.map((id) => {
    const { name, text, goal, reward, now } = FEATS[id];
    const done = profile.feats.includes(id);
    const have = done ? goal : Math.min(goal, now(profile));
    return `<li id="feat-${id}" class="${done ? 'done' : ''}${unseen.has(id) ? ' fresh' : ''}">${medal(reward, done)}<div><strong>${name}</strong><p>${text}</p><div class="meter"><i style="transform:scaleX(${have / goal})"></i></div></div><span>${done ? '達成' : `${amount(have)} / ${amount(goal)}`}<small>${done ? '已領' : '送'} ${reward} 張</small></span></li>`;
  }).join('');
}
