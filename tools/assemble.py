#!/usr/bin/env python3
"""Turns web/index.html into assets/index.html: the page with its font built in, so the app needs no network."""
import base64, json, os
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def b64(p):
    return base64.b64encode(open(os.path.join(HERE, 'fonts', p), 'rb').read()).decode()
FACE = '@font-face{font-family:"Anek Latin";font-style:normal;font-display:block;font-weight:100 800;font-stretch:75%% 125%%;src:url(data:font/woff2;base64,%s) format("woff2");unicode-range:%s}'
css = (FACE % (b64('anek-latin.woff2'), 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD')
       + FACE % (b64('anek-rupee.woff2'), 'U+20B9')
       # Malayalam, for the Malayalam language option: weight only, at its normal width
       + '@font-face{font-family:"Anek Latin";font-style:normal;font-display:block;font-weight:100 800;src:url(data:font/woff2;base64,%s) format("woff2");unicode-range:U+0D00-0D7F,U+200C-200D,U+25CC}' % b64('anek-malayalam.woff2')
       # Hindi and Tamil, the same way. A browser only unpacks the one whose letters are on the screen.
       + '@font-face{font-family:"Anek Latin";font-style:normal;font-display:block;font-weight:100 800;src:url(data:font/woff2;base64,%s) format("woff2");unicode-range:U+0900-097F,U+A8E0-A8FF}' % b64('anek-devanagari.woff2')
       + '@font-face{font-family:"Anek Latin";font-style:normal;font-display:block;font-weight:100 800;src:url(data:font/woff2;base64,%s) format("woff2");unicode-range:U+0B80-0BFF}' % b64('anek-tamil.woff2'))
html = open(os.path.join(HERE, 'web', 'index.html'), encoding='utf-8').read()
assert html.count('/*FONTS*/') == 1
html = html.replace('/*FONTS*/', css)
# the wording in other languages stays out of the page: it only learns which languages there are, and reads one when it is first used
import glob
LANGS = sorted(os.path.basename(p)[5:-5] for p in glob.glob(os.path.join(HERE, 'web', 'lang-*.json')) if not p.endswith('lang-keys.json'))
LANGS.sort(key=lambda c: ['ml', 'hi', 'ta'].index(c) if c in ('ml', 'hi', 'ta') else 9)
assert html.count('/*LANGS*/[]') == 1
html = html.replace('/*LANGS*/[]', json.dumps(LANGS if os.path.exists(os.path.join(HERE, 'web', 'lang-keys.json')) else []))
# the page that opens a backup on a computer, carried as text so it can be saved out as a file
assert html.count("/*VIEWER*/''") == 1
viewer = open(os.path.join(HERE, 'web', 'viewer.html'), encoding='utf-8').read()
html = html.replace("/*VIEWER*/''", json.dumps(viewer, ensure_ascii=False).replace('</', '<\\/').replace('<script', '<\\u0073cript').replace('<!--', '<\\u0021--').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029'))
os.makedirs(os.path.join(HERE, 'assets'), exist_ok=True)
open(os.path.join(HERE, 'assets', 'index.html'), 'w', encoding='utf-8').write(html)
# the reader for QR codes (jsQR), loaded by the page only when a code is scanned, and its licence
import shutil
for name in ['qr.js', 'qr-licence.txt'] + (['lang-keys.json'] + ['lang-%s.json' % c for c in LANGS] if LANGS else []):
    shutil.copy(os.path.join(HERE, 'web', name), os.path.join(HERE, 'assets', name))
for old in glob.glob(os.path.join(HERE, 'assets', 'bench-*.html')): os.remove(old)
print('assets/index.html %.0f KB' % (len(html.encode()) / 1024))
