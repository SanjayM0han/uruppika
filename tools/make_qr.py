#!/usr/bin/env python3
"""The UPI code shown under "Buy me a chai".

Writes the rows the page draws (DEV_QR in web/index.html) from the link below, which is the one the
developer's own bank puts in his code. Run it again if the UPI ID ever changes, paste the rows into the page,
The test fixture uses a separate non-payable URI and never copies the production payment handle.

    python3 tools/make_qr.py            prints the rows
    python3 tools/make_qr.py --write    also rewrites the non-payable test/qr-expected.json
"""
import json, os, sys
import segno

def production_link():
    import re
    src = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'index.html')
    with open(src, encoding='utf-8') as f:
        match = re.search(r"upi: PLAY \? '' : '([^']+)'", f.read())
    if not match:
        raise ValueError('Configured website payment handle is missing')
    return 'upi://pay?pa=' + match.group(1) + '&pn=SANJAY%20MOHAN'

LINK = production_link()

def rows(link=LINK):
    qr = segno.make(link, error='m', micro=False, boost_error=False)
    out = []
    for r in qr.matrix:
        bits = ''.join('1' if v else '0' for v in r)
        out.append('%0*x' % ((len(bits) + 3) // 4, int(bits.ljust((len(bits) + 3) // 4 * 4, '0'), 2)))
    return qr, out

if __name__ == '__main__':
    qr, out = rows()
    print('version', qr.version, 'error level', qr.error, 'squares', len(out))
    print('const DEV_QR = ' + json.dumps(out).replace('"', "'").replace(', ', ',') + ';')
    if '--write' in sys.argv:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'test', 'qr-expected.json')
        fixture = 'upi://pay?pa=fixture-only@invalid&pn=SANJAY%20MOHAN'
        _, fixture_rows = rows(fixture)
        with open(path, 'w', encoding='utf-8') as f:
            json.dump({'link': fixture, 'rows': fixture_rows}, f, indent=1)
        print('wrote', os.path.normpath(path))
