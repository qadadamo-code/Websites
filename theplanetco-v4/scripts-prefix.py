"""Prefix absolute url(/...) paths in exported CSS for a sub-folder preview (code uses lib/asset.ts).
Usage: python3 scripts-prefix.py out /planet-v4"""
import os, re, sys
root, base = sys.argv[1], sys.argv[2].rstrip("/")
tops = sorted(n for n in os.listdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")))
names = "|".join(re.escape(n) for n in tops)
pat = re.compile(r'(["\'(`]|\\")/(' + names + r')(?=[/"\'`)?\\])')
n = 0
for dp, _, fs in os.walk(root):
    for f in fs:
        if not f.endswith(".css"):  # CSS only: HTML/JS carry length-prefixed React data
            continue
        p = os.path.join(dp, f)
        s = open(p, encoding="utf-8", errors="surrogateescape").read()
        t, k = pat.subn(lambda m: m.group(1) + base + "/" + m.group(2), s)
        if k:
            open(p, "w", encoding="utf-8", errors="surrogateescape").write(t); n += k
print("rewrote", n, "paths")
