/** 瀏覽器可能不允許存資料；存取失敗時遊戲照常進行。 */
const PREFIX = 'night-market-zombies.';

export function load(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // 不能存就算了，只影響下次開啟時的紀錄
  }
}
