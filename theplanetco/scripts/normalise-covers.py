"""
Normalise client cover art from assets/ into public/clients/covers/.

Covers arrive in batches with inconsistent naming and geometry — mixed case,
.jpg/.jpeg/.png, spaces, re-downloaded "(1)" copies, and both 830x620 and
square. The site renders every cover in a 4:3 well, so each file is
centre-cropped to 4:3 and written at a single size under a slugified name.

Cropping rather than padding avoids a visible seam on covers whose background
carries a pattern; every cover supplied so far centres its lockup with enough
margin that only background is lost.

Two files can slug to the same cover — `WAKEELAK.jpeg` and a later
`wakeelak.jpg` both want `wakeelak.jpg`. The newest by mtime wins, and the
loser is reported rather than silently overwritten, since which one won would
otherwise depend on filesystem ordering.

Files already correct are rewritten byte-identically, so re-running is safe and
the report shows exactly what changed.

    python3 scripts/normalise-covers.py
"""
from PIL import Image
import hashlib, os, re

SRC, OUT = "assets", "public/clients/covers"
W, H = 830, 620
EXTS = (".jpg", ".jpeg", ".png")
SKIP = {"astronaut", "planet-logo"}
# Re-downloading leaves "Alshawwa (1).jpg" beside the original — a byte-identical
# copy that would otherwise become a separate cover.
DUPLICATE = re.compile(r"\s*\(\d+\)$")


def slug(stem: str) -> str:
    """`implant gate` -> `implant-gate`, so the name is URL- and key-safe."""
    return re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")


def md5(path: str):
    return hashlib.md5(open(path, "rb").read()).hexdigest()[:8] if os.path.exists(path) else None


# ---- pass 1: collect eligible files, grouped by the cover they'd produce ----
groups: dict[str, list[str]] = {}
rows: list[tuple[str, str, str, str]] = []
seen: dict[str, str] = {}

for f in sorted(os.listdir(SRC)):
    stem, ext = os.path.splitext(f)
    if ext.lower() not in EXTS or stem.lower() in SKIP:
        continue
    if not os.path.isfile(os.path.join(SRC, f)):
        continue
    if DUPLICATE.search(stem):
        rows.append((f, "", "—", "skipped · re-download"))
        continue
    digest = md5(os.path.join(SRC, f))
    if digest in seen:
        rows.append((f, "", "—", f"skipped · same bytes as {seen[digest]}"))
        continue
    seen[digest] = f
    groups.setdefault(slug(stem), []).append(f)

# ---- pass 2: resolve collisions, then write ----
os.makedirs(OUT, exist_ok=True)

for name, files in sorted(groups.items()):
    files.sort(key=lambda f: os.path.getmtime(os.path.join(SRC, f)), reverse=True)
    winner, superseded = files[0], files[1:]
    for s in superseded:
        rows.append((s, "", "—", f"superseded by {winner}"))

    im = Image.open(os.path.join(SRC, winner)).convert("RGB")
    ow, oh = im.size

    target = W / H
    if abs(ow / oh - target) > 0.01:
        if ow / oh > target:                       # too wide -> trim the sides
            nw = int(oh * target)
            im = im.crop(((ow - nw) // 2, 0, (ow - nw) // 2 + nw, oh))
        else:                                      # too tall -> trim top/bottom
            nh = int(ow / target)
            im = im.crop((0, (oh - nh) // 2, ow, (oh - nh) // 2 + nh))
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS)

    dst = os.path.join(OUT, name + ".jpg")
    before = md5(dst)
    im.save(dst, "JPEG", quality=82, optimize=True, progressive=True)
    after = md5(dst)
    state = "NEW" if before is None else ("changed" if before != after else "unchanged")
    rows.append((winner, f"{ow}x{oh}", name + ".jpg", f"{os.path.getsize(dst) // 1024} KB · {state}"))

rows.sort()
w1 = max(len(r[0]) for r in rows)
w2 = max(len(r[2]) for r in rows)
for src, size, dst, note in rows:
    print(f"{src:<{w1}}  {size:>9}  ->  {dst:<{w2}}  {note}")
