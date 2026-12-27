"""Plays install.sh in a real pseudo terminal and photographs what it draws.
  python3 test/install/render.py [demo] [COLSxROWS] [light|dark] [--true] [--gif out.gif] [--bash path]
PNG frames land in /tmp/install-<demo>-<size>-<theme>/. Needs pyte and Pillow."""
import argparse, fcntl, os, pty, select, struct, subprocess, sys, termios, time
import pyte
from PIL import Image, ImageDraw, ImageFont

a = argparse.ArgumentParser()
a.add_argument("demo", nargs="?", default="1"); a.add_argument("size", nargs="?", default="80x24")
a.add_argument("theme", nargs="?", default="dark"); a.add_argument("--true", action="store_true")
a.add_argument("--gif"); a.add_argument("--bash", default="/bin/bash")
a.add_argument("--resize", help="COLSxROWS to change to after 3 seconds"); a.add_argument("--interrupt", type=float)
a = a.parse_args()
cols, rows = map(int, a.size.split("x"))
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
fonts = [ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVuSansMono{b}.ttf", 20) for b in ("", "-Bold")]
CW, CH = 12, 24
BACK, FORE = ("#ffffff", "#1c1c1e") if a.theme == "light" else ("#1c1c1e", "#e8e8ea")


class Screen(pyte.Screen):       # pyte has no dim, so keep it in the italics slot this script never uses
    def select_graphic_rendition(self, *attrs, **kw):
        super().select_graphic_rendition(*(3 if x == 2 and len(attrs) == 1 else x for x in attrs), **kw)


def block(d, ch, x, y, fg):      # drawn exactly, the way Terminal does it, so rows meet without seams
    x2, y2, hx, hy = x + CW - 1, y + CH - 1, x + CW // 2, y + CH // 2
    if "▁" <= ch <= "█": return d.rectangle((x, y + CH - (ord(ch) - 0x2580) * CH // 8, x2, y2), fg)
    if "▉" <= ch <= "▏": return d.rectangle((x, y, x + (0x2590 - ord(ch)) * CW // 8 - 1, y2), fg)
    quads = {"▀": "ab", "▖": "c", "▗": "d", "▘": "a", "▝": "b", "▛": "abc", "▜": "abd", "▐": "bd"}[ch]
    for q in quads:
        d.rectangle({"a": (x, y, hx - 1, hy - 1), "b": (hx, y, x2, hy - 1), "c": (x, hy, hx - 1, y2), "d": (hx, hy, x2, y2)}[q], fg)


def shot(screen):
    im = Image.new("RGB", (screen.columns * CW + 24, screen.lines * CH + 24), BACK); d = ImageDraw.Draw(im)
    color = lambda c, other: other if c == "default" else "#" + c if len(c) == 6 else c
    for r in range(screen.lines):
        for c in range(screen.columns):
            k = screen.buffer[r][c]; x, y = 12 + c * CW, 12 + r * CH
            fg, bg = color(k.fg, FORE), color(k.bg, BACK)
            if k.italics: fg = "#8a8a8e"
            if bg != BACK: d.rectangle((x, y, x + CW - 1, y + CH - 1), bg)
            if k.data == " ": continue
            if "▀" <= k.data <= "▟": block(d, k.data, x, y, fg)
            else: d.text((x, y - 1), k.data, fg, fonts[k.bold])
    return im


screen = Screen(cols, rows); stream = pyte.ByteStream(screen)
pid, fd = pty.fork()
if pid == 0:
    env = dict(os.environ, NOTCH_DEMO=a.demo, TERM="xterm-256color", LANG="en_US.UTF-8")
    env.pop("COLORTERM", None); env.pop("NO_COLOR", None)
    if a.true: env["COLORTERM"] = "truecolor"
    time.sleep(.3); os.execvpe(a.bash, [a.bash, root + "/install.sh"], env)
size = lambda c, r: fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", r, c, 0, 0))
size(cols, rows)
start, frames, raw = time.time(), [], 0
while True:
    now = time.time() - start
    if a.resize and now > 3: c, r = map(int, a.resize.split("x")); screen.resize(r, c); size(c, r); a.resize = None
    if a.interrupt and now > a.interrupt: os.write(fd, b"\x03"); a.interrupt = None
    if not select.select([fd], [], [], .03)[0]: continue
    try: data = os.read(fd, 1 << 16)
    except OSError: break
    if not data: break
    raw += len(data); stream.feed(data)
    if data.endswith(b"2026l") and (not frames or now - frames[-1][0] > .05): frames.append((now, shot(screen)))
code = os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1])
frames.append((time.time() - start, shot(screen)))
out = f"/tmp/install-{a.demo}-{cols}x{rows}-{a.theme}"; os.makedirs(out, exist_ok=True)
for f in os.listdir(out): os.remove(f"{out}/{f}")
for i, (t, im) in enumerate(frames): im.save(f"{out}/{i:03}.png")
print(f"{out}: {len(frames)} frames, {frames[-1][0]:.1f} s, {raw // 1024} KB, exit {code}, cursor {'HIDDEN' if screen.cursor.hidden else 'back'}")
print("\n".join(l.rstrip() for l in screen.display))
if a.gif:
    listing = "/tmp/install-frames.txt"
    with open(listing, "w") as f:
        for (t, _), (n, _), i in zip(frames, frames[1:] + [(frames[-1][0] + 4, None)], range(999)):
            f.write(f"file '{out}/{i:03}.png'\nduration {n - t:.3f}\n")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listing, "-vf",
        "fps=12.5,scale=760:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", a.gif], check=True)
    print(a.gif, os.path.getsize(a.gif) // 1024, "KB")
sys.exit(code)
