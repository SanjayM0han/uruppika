#!/usr/bin/env python3
"""Turns web/index.html into assets/index.html: the page with its font built in, so the app needs no network."""
import base64, json, os
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def b64(p):
    return base64.b64encode(open(os.path.join(HERE, 'fonts', p), 'rb').read()).decode()
FACE = '@font-face{font-family:"Anek Latin";font-style:normal;font-display:block;font-weight:100 800;font-stretch:75%% 125%%;src:url(data:font/woff2;base64,%s) format("woff2");unicode-range:%s}'
css = (FACE % (b64('anek-latin.woff2'), 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD')
       + FACE % (b64('anek-rupee.woff2'), 'U+20B9')
       )
# Malayalam, Hindi and Tamil: weight only, at their normal width. These three stay out of the page, as files beside it (font-ml.woff2 and so on):
# a browser fetches one only when letters of that script are on the screen, so a phone kept in English never opens them and the page is a
# third smaller. The fonts are 0.37 MB together, and as text inside the page they were 0.5 MB that every start had to read past.
SCRIPTS = [('ml', 'anek-malayalam.woff2', 'U+0D00-0D7F,U+200C-200D,U+25CC'), ('hi', 'anek-devanagari.woff2', 'U+0900-097F,U+A8E0-A8FF'), ('ta', 'anek-tamil.woff2', 'U+0B80-0BFF')]
for code, _file, rng in SCRIPTS:
    # The width range is stated the same as for the Latin face although these fonts have one width. A browser groups the faces of a family by
    # weight, width and slant before it looks at which letters each covers, and a face that states another width range is left out of the group:
    # stated as "normal", these three were never used, and Malayalam, Hindi and Tamil were drawn in the phone's own font.
    css += '@font-face{font-family:"Anek Latin";font-style:normal;font-display:block;font-weight:100 800;font-stretch:75%% 125%%;src:url(font-%s.woff2) format("woff2");unicode-range:%s}' % (code, rng)
html = open(os.path.join(HERE, 'web', 'index.html'), encoding='utf-8').read()
# Keep source line numbers, licenses and embedded resources. Strip only standalone
# JS explanations and section dividers from the single inline script before bundling.
import re
assert html.count('/*UI_CSS*/') == 1
html = html.replace('/*UI_CSS*/', open(os.path.join(HERE, 'web', 'interface.css'), encoding='utf-8').read())
assert html.count('/*BUDGET_TOOLS*/') == 1
html = html.replace('/*BUDGET_TOOLS*/', '\n'.join(
    open(os.path.join(HERE, 'web', name), encoding='utf-8').read()
    for name in ('performance.js', 'budget-tools.js', 'receipt.js', 'interface.js', 'companion.js', 'ledger-companion.js', 'experience.js', 'smart-home.js', 'outlook.js')))
before, script = html.split('<script>', 1)
script, after = script.split('</script>', 1)
script = re.sub(r'(?m)^[ \t]*(?:// [^\n]*|/\* ---[^\n]*--- \*/)$', '', script)
html = before + '<script>' + script + '</script>' + after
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
for code, file, _rng in SCRIPTS:
    shutil.copy(os.path.join(HERE, 'fonts', file), os.path.join(HERE, 'assets', 'font-%s.woff2' % code))
print('assets/index.html %.0f KB' % (len(html.encode()) / 1024))

# All recognition assets are local. The page only requests this script on first use.
ocr = os.path.join(HERE, 'web', 'ocr')
def resource(name):
    return base64.b64encode(open(os.path.join(ocr, name), 'rb').read()).decode('ascii')
worker = open(os.path.join(ocr, 'tesseract-core-lstm.js'), encoding='utf-8').read() + '\n'
worker += open(os.path.join(ocr, 'worker.js'), encoding='utf-8').read().replace(
    'WASM_DATA', resource('tesseract-core-lstm.wasm')).replace('MODEL_DATA', resource('eng.traineddata'))
with open(os.path.join(HERE, 'assets', 'receipt-engine.js'), 'w', encoding='utf-8') as out:
    out.write('window.receiptWorkerSource=' + json.dumps(worker).replace('<', '\\u003c') + ';\n')
for file, output in [('LICENSE', 'ocr-license.txt'), ('NOTICE.txt', 'ocr-notice.txt')]:
    shutil.copy(os.path.join(ocr, file), os.path.join(HERE, 'assets', output))
