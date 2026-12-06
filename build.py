import pathlib
R = pathlib.Path(__file__).resolve().parent; src = R/'src'
t = (src/'index.tpl.html').read_text()
rep = {'CSS': (src/'style.css').read_text(), 'ENGINE': (src/'engine.js').read_text(), 'PLOT': (src/'plot.js').read_text(), 'APP': (src/'app.js').read_text(), 'VERSION': '1.2.0'}
for k, v in rep.items(): t = t.replace('{{'+k+'}}', v)
(R/'dist').mkdir(exist_ok=True); (R/'dist'/'index.html').write_text(t)
import re
bad = [m for m in re.finditer('—', t)]
print('built', len(t)//1024, 'KB; em dashes:', len(bad))
