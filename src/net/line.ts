/** 同時開著這個頁面的一台裝置。data 是對方自己填的，不能直接相信 */
export interface Peer {
  id: string;
  mine: boolean;
  data: Readonly<Record<string, unknown>>;
}
/** 裝置之間的連線：每台有一份「現況」，改了就送給大家；可能會漏，但最後看到的一定是完整的 */
export interface Line {
  peers(): readonly Peer[];
  /** 連線不能用了，不會再恢復 */
  readonly dead: boolean;
  send(patch: Record<string, unknown>): void;
}

/** claude.ai 頁面內建的房間功能，只列出用到的部分 */
interface ClaudeRoom {
  peers(): readonly { peer: string; sameTab: boolean; kind: string; presence: Readonly<Record<string, unknown>> }[];
  presence(patch: Record<string, unknown>): Promise<void>;
  onPeers(fn: () => void, onError: () => void): () => void;
}

/** 頁面不在 claude.ai 上、沒有登入，或沒有權限時是 undefined */
export async function claudeLine(): Promise<Line | undefined> {
  const { claude } = globalThis as { claude?: { use?: (name: string) => Promise<unknown> } };
  const room = (await claude?.use?.('room').catch(() => null)) as ClaudeRoom | null | undefined;
  if (!room) return undefined;
  let dead = false;
  room.onPeers(() => undefined, () => { dead = true; });
  return {
    get dead() { return dead; },
    peers: () => room.peers().filter((p) => p.kind === 'viewer').map((p) => ({ id: p.peer, mine: p.sameTab, data: p.presence })),
    send: (patch) => { room.presence(patch).catch((e: { code?: string }) => { if (e.code === 'not_granted' || e.code === 'revoked') dead = true; }); },
  };
}

/** 測試用：同一個瀏覽器的兩個分頁互通，可以指定延遲（毫秒）和漏掉的比例 */
export function localLine(lag: number, loss: number): Line {
  const id = Math.random().toString(36).slice(2, 12);
  const wire = new BroadcastChannel('night-market-zombies');
  const others = new Map<string, { data: Record<string, unknown>; seen: number }>();
  let mine: Record<string, unknown> = {};
  let dirty = false;
  wire.onmessage = ({ data }: MessageEvent<{ id: string; data?: Record<string, unknown> }>) => {
    if (Math.random() < loss && data.data) return;
    setTimeout(() => {
      if (data.data) others.set(data.id, { data: data.data, seen: performance.now() });
      else others.delete(data.id);
    }, lag * (0.7 + Math.random() * 0.6));
  };
  let beat = 0;
  setInterval(() => {
    if (!dirty && ++beat % 10) return;
    dirty = false;
    wire.postMessage({ id, data: mine });
  }, 33);
  addEventListener('pagehide', () => wire.postMessage({ id }));
  return {
    dead: false,
    peers: () => {
      for (const [key, { seen }] of others) if (performance.now() - seen > 3000) others.delete(key);
      return [{ id, mine: true, data: mine }, ...[...others].map(([key, { data }]) => ({ id: key, mine: false, data }))];
    },
    send: (patch) => { mine = JSON.parse(JSON.stringify({ ...mine, ...patch })) as typeof mine; dirty = true; },
  };
}
