# Test statements: one made-up account table written out by different PDF tools, then repacked and locked with qpdf.
import subprocess, os, sys, json
ROWS = [
 ("01/11/2026", "UPI-SREE TEA STALL-teastall@okaxis-630112345678", "630112345678", "45.00", "", "48,205.50"),
 ("02/11/2026", "NEFT-SALARY NOV IP TECHNICS LLC", "N30626000111", "", "52,000.00", "1,00,205.50"),
 ("03/11/2026", "POS 4321XXXXXXXX1234 MORE SUPERMARKET KOLLAM", "000000004411", "1,864.25", "", "98,341.25"),
 ("05/11/2026", "ACH D-HDFC HOME LOAN EMI-0044112233", "0044112233", "14,500.00", "", "83,841.25"),
 ("07/11/2026", "ATM WDL KOLLAM CHINNAKKADA", "", "5,000.00", "", "78,841.25"),
 ("09/11/2026", "UPI-KSEB BILL PAYMENT-kseb@sbi-631312345678", "631312345678", "1,236.00", "", "77,605.25"),
 ("12/11/2026", "UPI-ANU THOMAS-anu.t@okhdfcbank-631612345000", "631612345000", "", "2,500.00", "80,105.25"),
 ("15/11/2026", "IMPS-631912345111-RENT NOVEMBER-RAJAN PILLAI", "631912345111", "9,000.00", "", "71,105.25"),
 ("18/11/2026", "UPI-INDIAN OIL PETROL PUMP-iocl.kollam@icici-632212345222", "632212345222", "700.00", "", "70,405.25"),
 ("21/11/2026", "BIL/ONL/JIO PREPAID RECHARGE/000123456", "000123456", "349.00", "", "70,056.25"),
 ("25/11/2026", "UPI-ARYAAS RESTAURANT-aryaas@ybl-632912345333", "632912345333", "620.00", "", "69,436.25"),
 ("28/11/2026", "INT PD 01-08-26 TO 31-10-26", "", "", "412.00", "69,848.25"),
]
HEAD = ("Date", "Narration", "Chq./Ref.No.", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance")
MANY = []
for i in range(130):   # a long statement, to run over several pages
    d = "%02d/%02d/2026" % (i % 28 + 1, 6 + i // 28)
    MANY.append((d, "UPI-SHOP NUMBER %d-shop%d@okaxis-%012d" % (i + 1, i + 1, 600000000000 + i), "%012d" % (600000000000 + i), "%d.00" % (40 + i) if i % 9 else "", "1,000.00" if i % 9 == 0 else "", "%s.00" % format(50000 + i * 7, ",")))

def html2(kind):
    # other ways banks lay a statement out
    css = ("<html><head><meta charset='utf-8'><style>body{font-family:Arial,Helvetica,sans-serif;font-size:8.5pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:3px 5px;vertical-align:VALIGN}td.n,th.n{text-align:right}</style></head><body><h3>TEST BANK OF KERALA</h3><p>Statement of account 00112233445566 for the period 01 Nov 2026 to 30 Nov 2026</p><table><thead><tr>").replace("VALIGN", "middle" if kind == "mid" else "top")
    mon = lambda d: "%d Nov 2026" % int(d[:2])
    if kind == "sbi":
        head = ("Txn Date", "Value Date", "Description", "Ref No./Cheque No.", "Debit", "Credit", "Balance")
        body = [(mon(r[0]), mon(r[0]), r[1], r[2], r[3], r[4], r[5]) for r in ROWS]; num = 4
    elif kind == "amt":
        head = ("Sl No", "Date", "Transaction Details", "Amount (INR)", "Dr/Cr", "Balance")
        body = [(str(i + 1), r[0].replace("/", "-"), r[1], r[3] or r[4], "DR" if r[3] else "CR", r[5]) for i, r in enumerate(ROWS)]; num = 3
    else:
        head = HEAD; body = ROWS; num = 3
    h = css + "".join("<th%s>%s</th>" % (" class='n'" if i >= num and c != "Dr/Cr" else "", c) for i, c in enumerate(head)) + "</tr></thead><tbody>"
    for r in body:
        h += "<tr>" + "".join("<td%s%s>%s</td>" % (" class='n'" if i >= num and head[i] != "Dr/Cr" else "", " style='width:130px'" if kind == "mid" and i == 1 else "", c) for i, c in enumerate(r)) + "</tr>"
    return h + "</tbody></table><p>This is a computer generated statement and does not need a signature.</p></body></html>"

def html(rows, wrap=False, two_line_head=False):
    head = ("Txn<br>Date", "Narration", "Chq./Ref.No.", "Withdrawal<br>Amt.", "Deposit<br>Amt.", "Closing<br>Balance") if two_line_head else HEAD
    w = "width:150px;" if wrap else ""
    h = "<html><head><meta charset='utf-8'><style>body{font-family:Arial,Helvetica,sans-serif;font-size:9pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:3px 5px;vertical-align:top}td.n,th.n{text-align:right}thead{display:table-header-group}</style></head><body>"
    h += "<h3>KERALA GRAMEEN TEST BANK</h3><p>Account statement for SANJAY TEST<br>Account No : 00112233445566 &nbsp; Branch : KOLLAM<br>Statement from 01/11/2026 to 30/11/2026</p>"
    h += "<table><thead><tr>" + "".join("<th%s>%s</th>" % (" class='n'" if i > 2 else "", c) for i, c in enumerate(head)) + "</tr></thead><tbody>"
    for r in rows:
        h += "<tr>" + "".join("<td%s style='%s'>%s</td>" % (" class='n'" if i > 2 else "", w if i == 1 else "", c) for i, c in enumerate(r)) + "</tr>"
    h += "</tbody></table><p>Total withdrawals 33,314.25 &nbsp; Total deposits 54,912.00</p><p>*** End of statement ***</p></body></html>"
    return h

def reportlab_pdf(path, rows, font="Helvetica", ttf=None):
    from reportlab.lib.pagesizes import A4
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib import colors
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    if ttf: pdfmetrics.registerFont(TTFont("Body", ttf)); font = "Body"
    st = getSampleStyleSheet()
    doc = SimpleDocTemplate(path, pagesize=A4, leftMargin=28, rightMargin=28, topMargin=30, bottomMargin=30)
    t = Table([HEAD] + rows, repeatRows=1, colWidths=[55, 235, 75, 62, 58, 62])
    t.setStyle(TableStyle([("FONT", (0, 0), (-1, -1), font, 7), ("GRID", (0, 0), (-1, -1), 0.3, colors.grey), ("ALIGN", (3, 0), (-1, -1), "RIGHT")]))
    doc.build([Paragraph("KERALA GRAMEEN TEST BANK", st["Title"]), Paragraph("Statement of account 00112233445566 from 01/11/2026 to 30/11/2026", st["Normal"]), Spacer(1, 10), t,
               Spacer(1, 8), Paragraph("Total withdrawals 33,314.25  Total deposits 54,912.00", st["Normal"])])

def mono_pdf(path, rows):
    # the old kind: a text report, every line one string with the columns padded out by spaces
    from reportlab.pdfgen import canvas
    from reportlab.lib.pagesizes import A4, landscape
    c = canvas.Canvas(path, pagesize=landscape(A4)); y = 560
    c.setFont("Courier", 8)
    def line(s):
        nonlocal y
        c.drawString(30, y, s); y -= 11
        if y < 40: c.showPage(); c.setFont("Courier", 8); y = 560
    line("KERALA GRAMEEN TEST BANK                     STATEMENT OF ACCOUNT"); line("A/C 00112233445566   SANJAY TEST   01/11/2026 TO 30/11/2026"); line("")
    fmt = "%-12s%-62s%-16s%16s%16s%18s"
    line(fmt % ("DATE", "PARTICULARS", "CHQ NO", "DEBIT", "CREDIT", "BALANCE")); line("-" * 140)
    for r in rows: line(fmt % r)
    line("-" * 140); line("%-90s%16s%16s" % ("TOTAL", "33,314.25", "54,912.00"))
    c.save()

def run(cmd): subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

rows = ROWS
reportlab_pdf("rl-helv.pdf", rows)
ttf = next((p for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf") if os.path.exists(p)), None)
if ttf: reportlab_pdf("rl-ttf.pdf", rows, ttf=ttf)
reportlab_pdf("rl-long.pdf", MANY)
mono_pdf("rl-mono.pdf", rows)
open("t.html", "w").write(html(rows)); open("t-wrap.html", "w").write(html(rows, wrap=True)); open("t-two.html", "w").write(html(rows, two_line_head=True)); open("t-long.html", "w").write(html(MANY))
for n in ("t", "t-wrap", "t-two", "t-long"):
    try: run(["wkhtmltopdf", "-q", n + ".html", "wk-" + n[2:].strip("-") .replace("", "") + ".pdf" if n != "t" else "wk.pdf"])
    except Exception as e: print("wkhtmltopdf failed", n, e)
try:
    run(["soffice", "--headless", "--convert-to", "pdf:writer_web_pdf_Export", "--outdir", "lo", "t.html"]); os.replace("lo/t.pdf", "lo.pdf")
    run(["soffice", "--headless", "--convert-to", "pdf:writer_web_pdf_Export", "--outdir", "lo", "t-wrap.html"]); os.replace("lo/t-wrap.pdf", "lo-wrap.pdf")
except Exception as e: print("soffice failed", e)
for k in ("sbi", "amt", "mid"):
    open("v-%s.html" % k, "w").write(html2(k))
    run(["wkhtmltopdf", "-q", "v-%s.html" % k, "wk-%s.pdf" % k])
# repacked and locked copies
run(["qpdf", "--object-streams=generate", "rl-helv.pdf", "q-objstm.pdf"])
run(["qpdf", "--linearize", "wk.pdf", "q-linear.pdf"])
run(["qpdf", "--stream-data=uncompress", "rl-helv.pdf", "q-plain.pdf"])
run(["qpdf", "--rotate=+90", "rl-helv.pdf", "q-rot90.pdf"])
run(["qpdf", "--allow-weak-crypto", "--encrypt", "sanju123", "owner9", "40", "--", "rl-helv.pdf", "lock-rc4-40.pdf"])
run(["qpdf", "--allow-weak-crypto", "--encrypt", "sanju123", "owner9", "128", "--use-aes=n", "--", "wk.pdf", "lock-rc4-128.pdf"])
run(["qpdf", "--encrypt", "sanju123", "owner9", "128", "--use-aes=y", "--", "wk.pdf", "lock-aes-128.pdf"])
run(["qpdf", "--encrypt", "sanju123", "owner9", "256", "--", "wk.pdf", "lock-aes-256.pdf"])
run(["qpdf", "--allow-weak-crypto", "--encrypt", "sanju123", "owner9", "256", "--force-R5", "--", "wk.pdf", "lock-aes-256-r5.pdf"])
run(["qpdf", "--encrypt", "", "owner9", "256", "--", "rl-helv.pdf", "lock-owner-only.pdf"])
run(["qpdf", "--object-streams=generate", "--encrypt", "sanju123", "owner9", "256", "--", "rl-long.pdf", "lock-aes-256-objstm.pdf"])
print(sorted(f for f in os.listdir(".") if f.endswith(".pdf")))
