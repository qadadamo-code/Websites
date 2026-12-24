import re,pathlib
root=pathlib.Path(__file__).resolve().parent.parent
svg=(root/'assets/logo.svg').read_text()
vb=re.search(r'viewBox="([^"]+)"',svg).group(1); d=re.search(r' d="([^"]+)"',svg).group(1)
tpl=(root/'src/index.tpl.html').read_text()
(root/'index.html').write_text(tpl.replace('{{VB}}',vb).replace('{{D}}',d))
print('built',len(tpl))
