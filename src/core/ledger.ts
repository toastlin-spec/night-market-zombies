export type Account = 'ammo' | 'coins' | 'tickets';

/** 子彈、代幣、彩票的唯一出入口，每筆都記來源。 */
export class Ledger {
  private readonly balance: Record<Account, number> = { ammo: 0, coins: 0, tickets: 0 };
  private readonly sources: Record<Account, Record<string, number>> = { ammo: {}, coins: {}, tickets: {} };

  get ammo() { return this.balance.ammo; }
  get coins() { return this.balance.coins; }
  get tickets() { return this.balance.tickets; }

  add(account: Account, source: string, amount: number): void {
    this.balance[account] += amount;
    const s = this.sources[account];
    s[source] = (s[source] ?? 0) + amount;
  }

  /** 餘額不足時回傳 false，且完全不變動。 */
  spend(account: Account, source: string, amount: number): boolean {
    if (this.balance[account] < amount) return false;
    this.add(account, source, -amount);
    return true;
  }

  bySource(account: Account): Record<string, number> {
    return { ...this.sources[account] };
  }
}
