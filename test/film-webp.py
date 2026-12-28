"""Turns the frames of test/film.mjs into an animated WebP that GitHub plays by itself.
  python3 test/film-webp.py /tmp/film-wide assets/demo.webp 1280 [quality]
Every second frame, 30 a second. Only the 16 x 16 blocks that changed are stored, compared with the frame they were last stored from:
libwebp's own animation encoder skips changes it finds small, and on soft shading that leaves ghosts behind."""
import glob, io, struct, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image

src, out, wide, quality = sys.argv[1], sys.argv[2], int(sys.argv[3]), int((sys.argv + [70])[4])


def load(f):
    im = Image.open(f).convert("RGB")
    return np.asarray(im.resize((wide, round(im.height * wide / im.width / 2) * 2), Image.LANCZOS))


def pack(job):
    box, rgb, blocks = job
    a = Image.fromarray(blocks.astype(np.uint8) * 255).resize((blocks.shape[1] * 16, blocks.shape[0] * 16), 0).crop((0, 0, rgb.shape[1], rgb.shape[0]))
    near = np.pad(blocks, 1); near = near[1:-1, 1:-1] | near[:-2, 1:-1] | near[2:, 1:-1] | near[1:-1, :-2] | near[1:-1, 2:] | near[:-2, :-2] | near[2:, 2:] | near[:-2, 2:] | near[2:, :-2]
    rgb[~near.repeat(16, 0).repeat(16, 1)[:rgb.shape[0], :rgb.shape[1]]] = 0   # the hidden blocks next to a shown one keep their picture, or black would bleed in
    im = Image.fromarray(rgb); b = io.BytesIO()
    if not blocks.all(): im.putalpha(a)
    im.save(b, "WEBP", quality=quality, method=4, exact=True)
    data = b.getvalue()[12:]
    if data[:4] == b"VP8X": data = data[8 + struct.unpack("<I", data[4:8])[0]:]   # an animation carries its own header
    return box, data


def jobs(frames):                # yields what each picture adds; None when nothing changed
    kept = None
    for f in frames:
        if kept is None: kept = f.copy(); blocks = np.ones((-(-f.shape[0] // 16), -(-f.shape[1] // 16)), bool)
        else:
            d = np.maximum(f, kept) - np.minimum(f, kept)
            p = np.pad(d.max(2) > 3, ((0, -f.shape[0] % 16), (0, -f.shape[1] % 16)))
            blocks = p.reshape(p.shape[0] // 16, 16, -1, 16).any((1, 3))
        if not blocks.any(): yield None; continue
        r, c = np.flatnonzero(blocks.any(1)), np.flatnonzero(blocks.any(0)); y, x, y2, x2 = r[0], c[0], r[-1] + 1, c[-1] + 1
        m = blocks.repeat(16, 0).repeat(16, 1)[:f.shape[0], :f.shape[1]]; kept[m] = f[m]
        yield (x * 16, y * 16), f[y * 16:y2 * 16, x * 16:x2 * 16].copy(), blocks[y:y2, x:x2]


chunk = lambda name, d: name + struct.pack("<I", len(d)) + d + b"\0" * (len(d) % 2)
u24 = lambda n: struct.pack("<I", int(n))[:3]
if __name__ == "__main__":
    files = sorted(glob.glob(src + "/*.jpg"))[::2]
    with Pool() as pool:
        todo, held = [], []      # held: how many ticks of 1/30 s each stored picture stays
        for j in jobs(pool.imap(load, files, 8)):
            if j is None: held[-1] += 1
            else: todo.append(pool.apply_async(pack, (j,))); held.append(1); size = size if len(held) > 1 else j[1].shape
        body, tick = b"", 0
        for t, n in zip(todo, held):
            (x, y), data = t.get(); w, h = wide, 0
            im = Image.open(io.BytesIO(b"RIFF" + struct.pack("<I", len(data) + 4) + b"WEBP" + data)) if data[:4] == b"VP8 " else None
            if im: w, h = im.size
            else: i = data.index(b"VP8 ") + 14; w, h = (v & 0x3fff for v in struct.unpack("<HH", data[i:i + 4]))
            ms = round((tick + n) * 1000 / 30) - round(tick * 1000 / 30); tick += n
            body += chunk(b"ANMF", u24(x // 2) + u24(y // 2) + u24(w - 1) + u24(h - 1) + u24(ms) + b"\0" + data)
        body = b"WEBP" + chunk(b"VP8X", b"\x12\0\0\0" + u24(size[1] - 1) + u24(size[0] - 1)) + chunk(b"ANIM", b"\xff\xff\xff\xff\0\0") + body
        open(out, "wb").write(b"RIFF" + struct.pack("<I", len(body)) + body); print(out, len(body) // 1024, "KB", len(held), "pictures")
