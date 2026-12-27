#!/usr/bin/env python3
"""The UPI code shown under "Buy me a chai".

Writes the rows the page draws (DEV_QR in web/index.html) from the link below, which is the one the
developer's own bank puts in his code. Run it again if the UPI ID ever changes, paste the rows into the page,
then run it with --write. The test fixture uses a separate non-payable URI and never copies the production payment handle.

    python3 tools/make_qr.py            prints the rows
    python3 tools/make_qr.py --check    stops unless the rows in the page are the code for the UPI ID in the page
    python3 tools/make_qr.py --pin      also rewrites test/qr-pin.json, once the rows are in the page
    python3 tools/make_qr.py --write    also rewrites the non-payable test/qr-expected.json, and test/qr-pin.json

test/qr-pin.json holds only a SHA-256 of the shipped link and rows. tools/release_check.py, and so every build, compares
the page with it without needing segno: a UPI ID or a code that changed by accident stops the release.
"""
import hashlib, json, os, re, sys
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

def shipped_rows():
    src = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'index.html')
    with open(src, encoding='utf-8') as f:
        match = re.search(r"^const DEV_QR = \[([^\]]*)\];$", f.read(), re.M)
    if not match:
        raise ValueError('The QR rows are missing from the page')
    return re.findall(r"'([0-9a-f]+)'", match.group(1))

def pin(link, out):
    return hashlib.sha256((link + '\n' + ','.join(out)).encode('utf-8')).hexdigest()

if __name__ == '__main__':
    qr, out = rows()
    if '--check' in sys.argv:
        if shipped_rows() != out:
            raise SystemExit('The QR code in the page is not the code for the UPI ID in the page')
        print('The QR code in the page is the code for the UPI ID in the page (%d squares a side).' % len(out))
        sys.exit(0)
    print('version', qr.version, 'error level', qr.error, 'squares', len(out))
    print('const DEV_QR = ' + json.dumps(out).replace('"', "'").replace(', ', ',') + ';')
    if '--write' in sys.argv:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'test', 'qr-expected.json')
        fixture = 'upi://pay?pa=fixture-only@invalid&pn=SANJAY%20MOHAN'
        _, fixture_rows = rows(fixture)
        with open(path, 'w', encoding='utf-8') as f:
            json.dump({'link': fixture, 'rows': fixture_rows}, f, indent=1)
        print('wrote', os.path.normpath(path))
    if '--write' in sys.argv or '--pin' in sys.argv:
        if shipped_rows() != out:
            raise SystemExit('Paste the rows above into the page first: the page still draws another code')
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'test', 'qr-pin.json')
        with open(path, 'w', encoding='utf-8') as f:
            json.dump({'sha256': pin(LINK, out)}, f, indent=1)
            f.write('\n')
        print('wrote', os.path.normpath(path))
