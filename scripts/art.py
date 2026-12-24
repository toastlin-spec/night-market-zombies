"""用 Nano Banana 畫角色，再去背、裁切成遊戲用的貼圖。

python3 scripts/art.py draw <暫存資料夾> [編號...]   產生原圖；沒給編號就畫還沒有原圖的
python3 scripts/art.py cut  <暫存資料夾> [編號...]   去背裁切，寫進 public/art/ 和 src/view/sprites.json
python3 scripts/art.py sheet <暫存資料夾> <圖檔>     把裁好的貼圖排成一張，方便檢查

需要 Pillow、numpy，以及環境變數 GEMINI_API_KEY（雲端環境已代為附上金鑰時不用設）。
暫存資料夾裡的 refs/<名稱>.png 是原本的角色設計，style.png 是畫風參考；沒有就不附。
"""
import base64, json, os, sys, time, urllib.error, urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SPEC = json.loads((ROOT / 'scripts/art/characters.json').read_text())
MODEL = os.environ.get('ART_MODEL', 'gemini-nano-banana-3')
OUT = ROOT / 'public/art'
META = ROOT / 'src/view/sprites.json'
# 和 src/view/sprites.ts 相同：腳底在 512 見方貼圖的 y=470，1 單位是 1.38 像素
SIZE, FOOT, UNIT = 512, 470, 1.38
INK = np.array([22, 10, 44], float)


def prompt(item, refs):
    poses = item.get('poses', SPEC['walk'])
    lines = [SPEC['style'], SPEC['layout'].format(n=len(poses))]
    if item.get('portrait') or item['id'] == 'crate-0':
        lines[1] = f'One horizontal row of exactly {len(poses)} separate drawings, equal size, evenly spaced with a wide empty gap between them, nothing cropped.'
    lines += [f"Subject: {item['text']}"] + [f'Drawing {i + 1} (from the left): {p}.' for i, p in enumerate(poses)]
    if 'design' in refs: lines.append('The FIRST attached picture is the original character design: keep its idea, costume, colours and personality, but redraw it with far more detail.')
    if 'style' in refs: lines.append('The LAST attached picture shows the art style only: match its outline weight, shading and finish. Do not copy its character.')
    lines.append(SPEC['background'].format(key=f"{item['key']} {SPEC['keys'][item['key']]}"))
    return '\n'.join(lines)


def draw(item, work):
    refs = {}
    if 'ref' in item and (work / f"refs/{item['ref']}.png").exists(): refs['design'] = work / f"refs/{item['ref']}.png"
    if (work / 'style.png').exists(): refs['style'] = work / 'style.png'
    parts = [{'text': prompt(item, refs)}] + [{'inlineData': {'mimeType': 'image/png', 'data': base64.b64encode(p.read_bytes()).decode()}} for p in refs.values()]
    body = {'contents': [{'parts': parts}], 'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': '16:9', 'imageSize': '2K'}}}
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent'
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, json.dumps(body).encode(), {'content-type': 'application/json', 'x-goog-api-key': os.environ.get('GEMINI_API_KEY', 'proxy')})
            data = json.load(urllib.request.urlopen(req, timeout=100))
            for part in data['candidates'][0].get('content', {}).get('parts', []):
                if 'inlineData' in part:
                    (work / f"{item['id']}.img").write_bytes(base64.b64decode(part['inlineData']['data']))
                    return f"{item['id']} 完成"
            why = data['candidates'][0].get('finishReason')
        except urllib.error.HTTPError as e:
            why = f'{e.code} {e.read().decode()[:200]}'
            if e.code not in (429, 500, 503): break
        except Exception as e:
            why = repr(e)
        time.sleep(4 * (attempt + 1))
    return f"{item['id']} 失敗：{why}"


def matte(img, key):
    """純色背景變透明。只有靠近背景的邊緣才算半透明，並還原邊緣混到的背景色。"""
    rgb = np.asarray(img.convert('RGB'), float)
    # 實際的背景色和要求的略有不同，取四邊的中位數
    edge = np.concatenate([rgb[:6].reshape(-1, 3), rgb[-6:].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)])
    back = np.median(edge, axis=0)
    away = np.linalg.norm(rgb - back, axis=2)
    empty = away < 70
    near = np.asarray(Image.fromarray((empty * 255).astype('uint8')).filter(ImageFilter.MaxFilter(9))) > 0
    full = np.linalg.norm(INK - back)
    alpha = np.where(empty, 0, np.where(near, np.clip((away - 40) / (full * 0.72 - 40), 0, 1), 1))
    a = np.maximum(alpha, 0.05)[..., None]
    clean = np.clip((rgb - (1 - a) * back) / a, 0, 255)
    # 邊緣殘留的背景色往外框色靠
    c = back / 255
    spill = {'magenta': np.minimum(clean[..., 0], clean[..., 2]) - clean[..., 1], 'green': clean[..., 1] - np.maximum(clean[..., 0], clean[..., 2]), 'blue': clean[..., 2] - np.maximum(clean[..., 0], clean[..., 1])}[key]
    fix = np.where(near, np.clip(spill, 0, None), 0)[..., None] * (c > 0.5)
    return np.dstack([np.clip(clean - fix, 0, 255), alpha * 255])


def split(rgba, n):
    """依直向空白把一排姿勢分開。"""
    solid = (rgba[..., 3] > 128).sum(axis=0) > 2
    runs, start = [], None
    for x, on in enumerate(np.append(solid, False)):
        if on and start is None: start = x
        elif not on and start is not None:
            runs.append([start, x])
            start = None
    while len(runs) > n:
        i = min(range(len(runs) - 1), key=lambda i: runs[i + 1][0] - runs[i][1])
        runs[i:i + 2] = [[runs[i][0], runs[i + 1][1]]]
    if len(runs) != n: raise ValueError(f'找到 {len(runs)} 個姿勢，應該是 {n} 個')
    out = []
    for x0, x1 in runs:
        part = rgba[:, x0:x1]
        rows = np.where((part[..., 3] > 128).sum(axis=1) > 2)[0]
        out.append(part[rows[0]:rows[-1] + 1])
    return out


def shrink(part, w, h):
    """先乘上透明度再縮小，邊緣才不會有雜色。"""
    a = part[..., 3:] / 255
    layers = [Image.fromarray((ch).astype('float32')).resize((w, h), Image.LANCZOS) for ch in np.moveaxis(np.dstack([part[..., :3] * a, part[..., 3]]), 2, 0)]
    arr = np.dstack([np.asarray(l) for l in layers])
    alpha = np.clip(arr[..., 3:], 0, 255)
    return np.dstack([np.clip(arr[..., :3] / np.maximum(alpha / 255, 1e-3), 0, 255), alpha]).astype('uint8')


def cut(item, work):
    poses = item.get('poses', SPEC['walk'])
    size = item.get('size', SIZE)
    unit = UNIT if size == SIZE else 1.6
    foot = FOOT if size == SIZE else 960
    parts = split(matte(Image.open(work / f"{item['id']}.img"), item['key']), len(poses))
    tall = max(p.shape[0] for p in parts)
    wide = max(p.shape[1] for p in parts)
    scale = min(item['height'] * unit / tall, (size - 8) / wide)
    sheet = Image.new('RGBA', (size * len(poses), size))
    boxes = []
    for i, part in enumerate(parts):
        k = min(scale, item['height'] * unit / part.shape[0]) if item.get('portrait') else scale
        w, h = round(part.shape[1] * k), round(part.shape[0] * k)
        small = shrink(part, w, h)
        # 以身體重心對齊中線，兩個姿勢切換時才不會左右跳
        mass = np.cumsum(small[..., 3].astype(float).sum(axis=0))
        mid = int(np.searchsorted(mass, mass[-1] / 2))
        x = size // 2 - (w // 2 if item.get('center') else mid)
        x = max(2, min(size - w - 2, x))
        y = (size - h) // 2 if item.get('center') else foot - h
        sheet.paste(Image.fromarray(small), (i * size + x, max(0, y)))
        boxes.append([x, max(0, y), w, h])
    sheet.save(OUT / f"{item['id']}.webp", quality=86, alpha_quality=92, method=6)
    return {'frames': len(poses), 'size': size, 'boxes': boxes}


def attempt(item, work):
    try: return cut(item, work)
    except ValueError as e: return str(e)


def main():
    mode, work, rest = sys.argv[1], Path(sys.argv[2]), sys.argv[3:]
    items = [i for i in SPEC['items'] if mode == 'sheet' or not rest or i['id'] in rest]
    if mode == 'draw':
        items = [i for i in items if rest or not (work / f"{i['id']}.img").exists()]
        with ThreadPoolExecutor(6) as pool:
            for line in pool.map(lambda i: draw(i, work), items): print(line, flush=True)
    elif mode == 'cut':
        meta = json.loads(META.read_text()) if META.exists() else {}
        ready = [i for i in items if (work / f"{i['id']}.img").exists()]
        OUT.mkdir(parents=True, exist_ok=True)
        with ProcessPoolExecutor(3) as pool:
            for item, got in zip(ready, pool.map(attempt, ready, [work] * len(ready))):
                if isinstance(got, str): print(item['id'], got)
                else: meta[item['id']] = got
        order = [i['id'] for i in SPEC['items']]
        META.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(meta[k])}' for k in order if k in meta) + '\n}\n')
        print(f"{len(meta)} 張，共 {sum(f.stat().st_size for f in OUT.glob('*.webp')) / 1e6:.2f} MB")
    else:
        cells = [(k, i) for k, m in json.loads(META.read_text()).items() for i in range(m['frames'])]
        side, cols = 200, 14
        page = Image.new('RGB', (side * cols, side * -(-len(cells) // cols)), (92, 64, 110))
        for at, (k, i) in enumerate(cells):
            full = Image.open(OUT / f'{k}.webp').convert('RGBA')
            s = full.height
            pic = full.crop((i * s, 0, (i + 1) * s, s)).resize((side, side), Image.LANCZOS)
            page.paste(pic, (at % cols * side, at // cols * side), pic)
        page.save(rest[0])


if __name__ == '__main__': main()
