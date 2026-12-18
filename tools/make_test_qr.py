#!/usr/bin/env python3
"""Pictures of QR codes for test/v136-test.js, written to test/files/qr/. Made once and kept with the tests; run again only to change them.

Each is what the phone's camera app would hand back: a UPI link, the same code photographed at an angle, a code with its amount,
a signed shop code, a Bharat QR stand, a code that is not for paying, and a picture with no code in it. Every name and address is made up.
"""
import io, os
import segno
from PIL import Image, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'test', 'files', 'qr')

def tlv(tag, value):
    return '%s%02d%s' % (tag, len(value), value)

CODES = {
    'static': 'upi://pay?pa=sreetea@okaxis&pn=Sree%20Tea%20Stall&mc=5814&cu=INR',
    'amount': 'upi://pay?pa=milmabooth@ybl&pn=Milma%20Booth&am=45.00&cu=INR&tn=Milk',
    'signed': 'upi://pay?pa=bazaarstores@icici&pn=Bazaar%20Stores&mc=5411&mode=02&purpose=00&orgid=159761&sign=MEUCIQDmadeUpForTheTests0123456789abcdefghijklmnopqrstuvwxyzAB==',
    'bharat': tlv('00', '01') + tlv('01', '11') + tlv('26', tlv('00', 'A000000524') + tlv('01', 'annakirana@upi')) + tlv('52', '5411') + tlv('53', '356') + tlv('58', 'IN') + tlv('59', 'ANNA KIRANA') + tlv('60', 'KOLLAM') + tlv('63', 'ABCD'),
    'other': 'https://example.com/menu',
}

def picture(text, scale=8):
    buf = io.BytesIO()
    segno.make(text, error='m', micro=False).save(buf, kind='png', scale=scale, border=4)
    return Image.open(io.BytesIO(buf.getvalue())).convert('RGB')

def save(im, name, quality=80):
    im.save(os.path.join(OUT, name + '.jpg'), 'JPEG', quality=quality)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, text in CODES.items():
        save(picture(text), name)
    # the first code as a phone would photograph it: on a counter, turned a little, slightly soft, with the light uneven
    qr = picture(CODES['static'], scale=9).rotate(8, expand=True, fillcolor=(228, 224, 214), resample=Image.BICUBIC)
    desk = Image.new('RGB', (1400, 1050), (150, 132, 110))
    card = Image.new('RGB', (qr.width + 120, qr.height + 220), (228, 224, 214))
    card.paste(qr, (60, 150))
    desk.paste(card, ((1400 - card.width) // 2, (1050 - card.height) // 2))
    shade = Image.linear_gradient('L').resize(desk.size).point(lambda v: 150 + v * 105 // 255)
    desk = Image.composite(desk, Image.new('RGB', desk.size, (40, 36, 30)), shade).filter(ImageFilter.GaussianBlur(1.1))
    save(desk, 'photo', quality=62)
    save(Image.new('RGB', (900, 700), (150, 132, 110)), 'none')
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)))
