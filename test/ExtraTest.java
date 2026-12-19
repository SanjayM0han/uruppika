import app.uruppika.Logic;
import app.uruppika.PayNotif;
import app.uruppika.SmsParser;

/** Checks for what version 1.3 added: balances and payers in bank SMS, payment-app notifications, pairing, the weekly summary and the low-balance warning. */
public class ExtraTest {
    static int bad = 0, n = 0;
    static String pdf(String name, String word) throws Exception { return app.uruppika.Pdf.read(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/" + name + ".pdf")), word); }
    static int count(String s, String what) { int k = 0; for (int i = s.indexOf(what); i >= 0; i = s.indexOf(what, i + 1)) k++; return k; }
    static void eq(String label, Object got, Object want) { n++; if (!String.valueOf(got).equals(String.valueOf(want))) { bad++; System.out.println("FAIL " + label + ": got [" + got + "] want [" + want + "]"); } }
    static SmsParser.Txn sms(String from, String body) { return SmsParser.parse(from, body, 1796100000000L); }
    static String js(SmsParser.Txn t) { StringBuilder sb = new StringBuilder(); t.json(sb, false); return sb.toString(); }
    static String note(String pkg, String title, String text) {
        PayNotif.Hit h = PayNotif.parse(pkg, title, text, 1796100000000L);
        return h == null ? "null" : h.pay ? "pay \"" + h.who + "\" " + h.amount : "skip";
    }

    public static void main(String[] a) {
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("Asia/Kolkata"));

        // ---- balance stated in a bank SMS
        eq("bal hdfc", sms("VM-HDFCBK", "UPDATE: INR 5,000.00 debited from HDFC Bank XX1234 on 01-DEC-26. Info: ACH D- TP ACH BAJAJFIN-123. Avl bal:INR 12,345.67").bal, 12345.67);
        eq("bal credit", sms("VM-KERALB", "Rs 18,000.00 credited to your a/c XXXXXXXX3017 on 05-11-26 by NEFT-OLD EMPLOYER. Avl bal Rs 19,100.00").bal, 19100.0);
        eq("bal sbi", sms("JD-SBIINB", "Your A/c X1234 is debited by Rs.300.00 on 01Dec26 transfer to RAMESH. Avl Bal Rs 8,250.50. -SBI").bal, 8250.5);
        eq("bal words", sms("AD-FEDBNK", "Rs 120.00 debited from your A/c XX4321 on 01-12-2026 to VPA tea@okaxis. Available balance is Rs. 950.00").bal, 950.0);
        eq("bal whole rupees", sms("AD-FEDBNK", "Rs 120.00 debited from your A/c XX4321 on 01-12-2026 to VPA tea@okaxis. Bal INR 950").bal, 950.0);
        eq("bal none", sms("AX-AXISBK-S", "INR 120.00 debited\nA/c no. XX1234\n01-12-26, 13:05:22\nUPI/P2M/433212345678/SWIGGY\nNot you? SMS BLOCKUPI Cust ID to 919951860002\nAxis Bank").bal, -1.0);
        eq("bal not for cards", sms("AX-AXISBK-S", "INR 450 spent on Axis Bank Card no. XX7380 on 01-12-26 at 13:05:22 IST at SWIGGY. Avl Limit: INR 84550. Not you? SMS BLOCK 7380 to 919951860002").bal, -1.0);
        eq("bal not a phone number", sms("AD-FEDBNK", "Rs 120.00 debited from your A/c XX4321 to VPA tea@okaxis. For balance call 18004251199").bal, -1.0);
        eq("bal amount unchanged", sms("VM-HDFCBK", "UPDATE: INR 5,000.00 debited from HDFC Bank XX1234 on 01-DEC-26. Info: ACH D- TP ACH BAJAJFIN-123. Avl bal:INR 12,345.67").amount, 5000.0);
        // ---- what is left of a card's credit limit
        eq("lim axis lines", sms("AD-AXISBK", "Spent\nCard no. XX7380\nINR 450\n01-12-26 13:05:22\nSWIGGY\nAvl Lmt INR 85000\nSMS BLOCK 7380 to 919951860002, if not you - Axis Bank").lim, 85000.0);
        eq("lim with colon", sms("AX-IDFCFB", "INR 450.00 spent on your IDFC FIRST Bank Credit Card ending XX5824 at SWIGGY on 01 DEC 2026 at 01:05 PM. Avl Limit: INR 85,000.00. If not done by you, call 180010888").lim, 85000.0);
        eq("lim in words", sms("CP-BOBCRD", "ALERT: INR 450.00 spent on your BOBCARD ending 3158 at SWIGGY on 01-12-2026 13:05:22. Available credit limit is INR 49,550.00. Not you? Call 18002255100").lim, 49550.0);
        eq("lim rupees", sms("VM-SLICEIT", "Rs. 250 spent on your slice card ending 2285 at ZOMATO on 01-Dec-26. Available limit Rs. 9,750").lim, 9750.0);
        eq("lim none stated", sms("VM-HDFCBK", "Rs.450.00 spent on HDFC Bank Card x7731 at SWIGGY on 2026-12-01:13:05:22. Not U? To Block & Reissue Call 18002586161/SMS BLOCK CC 7731 to 7308080808").lim, -1.0);
        eq("lim not for accounts", sms("VM-HDFCBK", "UPDATE: INR 5,000.00 debited from HDFC Bank XX1234 on 01-DEC-26. Info: ACH D- TP ACH BAJAJFIN-123. Avl bal:INR 12,345.67").lim, -1.0);
        eq("lim amount unchanged", sms("AX-IDFCFB", "INR 450.00 spent on your IDFC FIRST Bank Credit Card ending XX5824 at SWIGGY on 01 DEC 2026 at 01:05 PM. Avl Limit: INR 85,000.00. If not done by you, call 180010888").amount, 450.0);
        StringBuilder lb = new StringBuilder();
        sms("AX-IDFCFB", "INR 450.00 spent on your IDFC FIRST Bank Credit Card ending XX5824 at SWIGGY on 01 DEC 2026 at 01:05 PM. Avl Limit: INR 85,000.00. If not done by you, call 180010888").json(lb, false);
        eq("json carries the limit left", lb.indexOf("\"lim\":85000") > 0, true);

        StringBuilder sb = new StringBuilder();
        sms("VM-KERALB", "Rs 18,000.00 credited to your a/c XXXXXXXX3017 on 05-11-26 by NEFT-OLD EMPLOYER. Avl bal Rs 19,100.00").json(sb, false);
        eq("json carries balance and text", sb.indexOf("\"bal\":19100") > 0 && sb.indexOf("\"body\":") > 0, true);

        // ---- who sent the money
        eq("credit payer upi", sms("VM-HDFCBK", "Rs.300.00 credited to HDFC Bank A/c XX1234 on 01-12-26 from VPA arun.k@okhdfc (UPI Ref No 433212345999)").who, "Arun");
        eq("credit payer neft", sms("VM-KERALB", "Rs 18,000.00 credited to your a/c XXXXXXXX3017 on 05-11-26 by NEFT-OLD EMPLOYER. Avl bal Rs 19,100.00").who, "Neft-Old Employer");
        eq("credit type kept", sms("VM-HDFCBK", "Rs.300.00 credited to HDFC Bank A/c XX1234 on 01-12-26 from VPA arun.k@okhdfc (UPI Ref No 433212345999)").type, "credit");

        // ---- the amount repeated after the payee is not part of the name
        eq("payee without the trailing amount", sms("VM-HDFCBK", "Rs.89.00 debited from A/c XX1234 on 02-12-26 towards Google for Rs.89.00 via autopay. Ref 433212345678").who, "Google");
        eq("payee with a plain for", sms("VM-HDFCBK", "Rs.250.00 debited from A/c XX1234 on 02-12-26 to Books for All via UPI. Ref 433212345679").who, "Books for All");

        // ---- payment-app notifications
        String PP = "com.phonepe.app", GP = "com.google.android.apps.nbu.paisa.user", PT = "net.one97.paytm";
        eq("phonepe paid", note(PP, "Payment Successful", "₹20 paid to SREE TEA STALL via UPI Lite"), "pay \"Sree Tea Stall\" 20.0");
        eq("phonepe paid 2", note(PP, "Paid ₹45 to Milma Booth", "Payment done from UPI Lite"), "pay \"Milma Booth\" 45.0");
        eq("gpay you paid", note(GP, "Ravi Stores", "You paid ₹50.00"), "pay \"Ravi Stores\" 50.0");
        eq("gpay paid to", note(GP, "Google Pay", "You paid ₹120.50 to Hotel Aryaas"), "pay \"Hotel Aryaas\" 120.5");
        eq("paytm payment of", note(PT, "Paytm", "Payment of Rs.30 to KSRTC is successful"), "pay \"Ksrtc\" 30.0");
        eq("paytm sent", note(PT, "Money sent", "Rs 500 sent to Amma from your bank account"), "pay \"Amma\" 500.0");
        eq("debited no payee", note(PP, "UPI Lite", "₹15 debited from your UPI Lite balance"), "pay \"\" 15.0");
        eq("promo with paid amount stays a payment", note(PP, "Payment Successful", "Paid ₹199 to Jio Prepaid. You won a scratch card!"), "pay \"Jio Prepaid\" 199.0");
        eq("received", note(GP, "Arun K", "You received ₹300.00"), "skip");
        eq("paid you", note(GP, "Arun K paid you ₹300.00", ""), "skip");
        eq("request", note(PP, "Payment request", "Vishnu has requested ₹250 from you"), "skip");
        eq("failed", note(PP, "Payment failed", "₹20 paid to SREE TEA STALL could not be completed"), "skip");
        eq("pending", note(GP, "Payment pending", "Your payment of ₹50 to Ravi Stores is pending"), "skip");
        eq("top-up", note(PP, "UPI Lite", "₹500 added to your UPI Lite balance"), "skip");
        eq("top-up 2", note(PT, "UPI Lite", "UPI Lite top-up of Rs 500 is successful"), "skip");
        eq("cashback", note(PP, "Cashback", "You won ₹5 cashback for paying your bill"), "skip");
        eq("offer", note(PT, "Offer", "Get up to Rs 100 cashback on your next recharge. Pay now"), "skip");
        eq("reminder", note(PP, "Bill reminder", "Your electricity bill of ₹840 is due on 5 Dec"), "skip");
        eq("no amount", note(PP, "PhonePe", "Check out what's new"), "null");
        eq("other app ignored", note("com.whatsapp", "Arun", "I paid ₹500 to the shop"), "null");
        eq("watched", PayNotif.watched(PP) + "," + PayNotif.watched("com.whatsapp") + "," + PayNotif.watched(null), "true,false,false");
        PayNotif.Hit h1 = PayNotif.parse(PP, "Payment Successful", "₹20 paid to SREE TEA STALL", 1796100000000L), h2 = PayNotif.parse(PP, "Payment Successful", "₹20 paid to SREE TEA STALL", 1796100060000L);
        eq("keys differ by time", h1.key.equals(h2.key), false);
        eq("key marks a notification", h1.key.startsWith("n"), true);
        eq("app name", h1.app, "PhonePe");

        // ---- one payment seen twice: the bank SMS and the app's notification
        long now = 1796202000000L;                         // 2 Dec 2026, 14:10 IST
        String pend = (now - 60000) + "|20|0|Sree Tea Stall|n\n";
        eq("sms after notification is the same payment", Logic.pairedOther(pend, now, 20, "s"), true);
        eq("another amount is not", Logic.pairedOther(pend, now, 25, "s"), false);
        eq("too far apart is not", Logic.pairedOther(pend, now + 700000, 20, "s"), false);
        eq("a second notification is a second payment", Logic.pairedOther(pend, now, 20, "n"), false);
        String pend2 = pend + now + "|20|9|Sree Tea Stall|s\n";
        eq("already matched one to one", Logic.pairedOther(pend2, now + 30000, 20, "s"), false);
        eq("matched half is never counted", Logic.pendingToday(pend2, "2026-12-02"), 20.0);
        eq("old lines without a source count as SMS", Logic.pairedOther((now - 60000) + "|20|0|Tea\n", now, 20, "n"), true);
        eq("sms duplicate check ignores notifications", Logic.isDupPending(pend, now, 20), false);
        eq("sms duplicate check still works", Logic.isDupPending((now - 60000) + "|20|0|Tea|s\n", now, 20), true);
        eq("repeat notification", Logic.seenNotif((now - 30000) + "|20|Sree Tea Stall|PhonePe|nabc|text\n", now, 20, "sree tea stall"), true);
        eq("not a repeat after a while", Logic.seenNotif((now - 300000) + "|20|Sree Tea Stall|PhonePe|nabc|text\n", now, 20, "Sree Tea Stall"), false);
        Logic.Status st = Logic.Status.parse("day=2026-12-02\ndaily=250\nspent=105\nhold=1000\nautolog=1\nnspend=1\n");
        eq("note names the app", Logic.spendNote(st, pend, "2026-12-02", 20, "Sree Tea Stall", 0, "PhonePe")[1], "₹20 to Sree Tea Stall, logged from PhonePe.");
        eq("old note unchanged", Logic.spendNote(st, pend, "2026-12-02", 20, "Sree Tea Stall", 0)[1], "₹20 to Sree Tea Stall, logged from SMS.");

        // ---- dates
        eq("shift forward", Logic.shift("2026-12-29", 5), "2027-01-03");
        eq("shift back", Logic.shift("2026-03-02", -6), "2026-02-24");
        eq("short date", Logic.shortDate("2026-12-07"), "7 Dec");

        // ---- Sunday summary (6 Dec 2026 is a Sunday)
        String week = "2026-11-24|300|Petrol\n2026-11-29|200|Swiggy\n2026-11-30|450|Swiggy\n2026-12-01|60|Sree Tea Stall\n2026-12-02|120|Swiggy\n2026-12-04|500|Petrol\n2026-12-06|40|Sree Tea Stall\n";
        String[] w = Logic.weekNote(week, "", "2026-12-06");
        eq("week title", w[0], "This week: ₹1,170 across 5 spends");
        eq("week text", w[1], "Most went to Swiggy ₹570, Petrol ₹500, Sree Tea Stall ₹100. ₹670 more than last week.");
        long sun = 1796565600000L;                         // 6 Dec 2026, 19:10 IST
        eq("sunday is the 6th", Logic.day(sun), "2026-12-06");
        String[] w2 = Logic.weekNote(week, (sun - 3600000) + "|80|0|Milma Booth|n\n" + (sun - 7200000) + "|5000|1|Landlord|s\n" + (sun - 100) + "|80|9|Milma Booth|s\n", "2026-12-06");
        eq("week adds what arrived since the app was opened", w2[0], "This week: ₹1,250 across 6 spends");
        eq("week alone", Logic.weekNote("2026-12-06|40|Tea\n", "", "2026-12-06")[1], "Most went to Tea ₹40.");
        eq("week less", Logic.weekNote("2026-11-25|900|Shoes\n2026-12-03|100|Tea\n", "", "2026-12-06")[1], "Most went to Tea ₹100. ₹800 less than last week.");
        eq("week empty", Logic.weekNote("", "", "2026-12-06"), null);
        eq("week nothing this week", Logic.weekNote("2026-11-25|900|Shoes\n", "", "2026-12-06")[0], "Nothing logged this week");

        // ---- low balance before bills fall due
        String status = "nbal=1\nacct=1234\nbal=1234|3200|" + (now - 86400000L) + "\nbal=9999|90000|" + now + "\n"
            + "due=2026-12-01|3800|Personal loan\ndue=2026-12-05|4000|Rent\ndue=2026-12-07|5000|Scooter EMI\ndue=2026-12-20|1200|Bazaar Shopping card\n";
        Logic.Status s = Logic.Status.parse(status);
        eq("status account", s.acct + "," + s.nBal + "," + s.bals.size(), "1234,true,2");
        String[] low = Logic.balNote(s, "", "", "2026-12-02", now);
        eq("low title", low[0], "Account 1234 has ₹3,200, ₹12,800 is due by 7 Dec");
        eq("low text", low[1], "Personal loan ₹3,800, Rent ₹4,000, Scooter EMI ₹5,000. Short by ₹9,600.");
        eq("a newer SMS balance wins", Logic.balNote(s, "1234|20000|" + now + "\n", "", "2026-12-02", now), null);
        eq("an older SMS balance does not", Logic.balNote(s, "1234|20000|" + (now - 2 * 86400000L) + "\n", "", "2026-12-02", now) != null, true);
        eq("stale balance is not trusted", Logic.balNote(s, "", "", "2026-12-02", now + 11L * 86400000L), null);
        eq("switched off", Logic.balNote(Logic.Status.parse(status.replace("nbal=1", "nbal=0")), "", "", "2026-12-02", now), null);
        eq("no account chosen", Logic.balNote(Logic.Status.parse(status.replace("acct=1234", "acct=")), "", "", "2026-12-02", now), null);
        eq("nothing due soon", Logic.balNote(Logic.Status.parse("nbal=1\nacct=1234\nbal=1234|3200|" + now + "\ndue=2026-12-20|1200|Card\n"), "", "", "2026-12-02", now), null);
        eq("only overdue", Logic.balNote(Logic.Status.parse("nbal=1\nacct=1234\nbal=1234|3200|" + now + "\ndue=2026-12-01|3800|Personal loan\n"), "", "", "2026-12-02", now)[0], "Account 1234 has ₹3,200, ₹3,800 is due now");
        eq("a bill paid since the app was opened is not asked for again", Logic.balNote(s, "1234|4400|" + now + "\n", (now - 3600000) + "|3800|1|Sbi Loan|s\n" + (now - 1800000) + "|4000|9|Landlord|n\n", "2026-12-02", now)[0], "Account 1234 has ₹4,400, ₹9,000 is due by 7 Dec");
        eq("once those are paid the balance is enough", Logic.balNote(s, "1234|5000|" + now + "\n", (now - 3600000) + "|3800|1|Sbi Loan|s\n" + (now - 1800000) + "|4000|2|Landlord|s\n", "2026-12-02", now), null);
        eq("flags", Logic.Status.parse("nf=1\nnweek=1\n").nf + "," + Logic.Status.parse("nf=1\nnweek=1\n").nWeek + "," + Logic.Status.parse("").nf, "true,true,false");

        // ---- alerts from a bank's own app
        final String HD = "com.snapwork.hdfc";
        eq("bank apps by list", PayNotif.bank(HD) + "," + PayNotif.bank("com.axis.mobile") + "," + PayNotif.bank("com.sbi.lotusintouch") + "," + PayNotif.bank("com.SIBMobile"), "true,true,true,true");
        eq("bank apps by name", PayNotif.bank("com.keralabank.kbprime") + "," + PayNotif.bank("com.sbicard.mobile") + "," + PayNotif.bank("in.kotak811.app") + "," + PayNotif.bank("com.xyz.bob.world"), "true,true,true,true");
        eq("other apps are not banks", PayNotif.bank("com.whatsapp") + "," + PayNotif.bank("com.google.android.apps.messaging") + "," + PayNotif.bank("com.sbishop.store") + "," + PayNotif.bank("org.telegram.messenger") + "," + PayNotif.bank(null), "false,false,false,false,false");
        eq("a payment app stays a payment app", PayNotif.bank(PP) + "," + PayNotif.watched(PP) + "," + PayNotif.watched(HD), "false,true,false");
        eq("bank name", PayNotif.bankName(HD) + "|" + PayNotif.bankName("com.keralabank.kbprime"), "HDFC Bank|");
        eq("title that says nothing is dropped", PayNotif.bankText("HDFC Bank", "Rs.500.00 debited from A/c XX1234"), "Rs.500.00 debited from A/c XX1234");
        eq("title with the amount is kept", PayNotif.bankText("₹250 paid to Swiggy", "From your savings account"), "₹250 paid to Swiggy. From your savings account");
        eq("title repeated in the text is not doubled", PayNotif.bankText("Money received", "Money received: Rs 500 credited to A/c XX1234"), "Money received: Rs 500 credited to A/c XX1234");
        eq("bars cannot break the stored line", PayNotif.bankText("Debit alert", "Rs 20 debited | A/c XX1234").indexOf('|'), -1);
        SmsParser.Txn b1 = PayNotif.bankRead(HD, "HDFC Bank", "Rs.500.00 debited from A/c XX1234 on 03-12-26 to VPA sreetea@okaxis (UPI Ref No 433212345678)", now);
        eq("bank debit", b1.type + " " + b1.amount + " " + b1.instKind + " " + b1.instId + " " + b1.mode + " " + b1.ref, "spend 500.0 acct 1234 upi 433212345678");
        eq("marked as from an app", b1.app + "," + b1.key.startsWith("b") + "," + b1.from, "true,true,HDFC Bank");
        StringBuilder bj = new StringBuilder(); b1.json(bj, false);
        eq("json says so", bj.indexOf("\"ap\":1") > 0, true);
        StringBuilder sj = new StringBuilder(); sms("VM-HDFCBK", "Rs.500.00 debited from A/c XX1234 on 03-12-26 to VPA sreetea@okaxis (UPI Ref No 433212345678)").json(sj, false);
        eq("an sms does not", sj.indexOf("\"ap\"") < 0, true);
        eq("read twice gives one key", PayNotif.bankRead(HD, "HDFC Bank", b1.body, now).key, b1.key);
        SmsParser.Txn b2 = PayNotif.bankRead(HD, "HDFC Bank", "Rs 5,000.00 credited to your A/c XX1234 on 03-12-26 by NEFT-RAHUL K S. Avl bal Rs 19,100.00", now);
        eq("bank credit", b2.type + " " + b2.amount + " " + b2.instId + " " + b2.bal, "credit 5000.0 1234 19100.0");
        SmsParser.Txn b3 = PayNotif.bankRead("money.jupiter", "Jupiter", PayNotif.bankText("₹250 paid to Swiggy", "From your savings account"), now);
        eq("no account number, plain wording", b3.type + " " + b3.amount + " " + b3.who, "spend 250.0 Swiggy");
        SmsParser.Txn b4 = PayNotif.bankRead("money.jupiter", "Jupiter", "You received ₹500 from Rahul K S", now);
        eq("money in, plain wording", b4.type + " " + b4.amount, "credit 500.0");
        eq("an offer is not money in", PayNotif.bankRead(HD, "HDFC Bank", "Get a pre-approved loan of Rs 5,00,000 credited to your account XX1234 in minutes. Apply now", now).type, "skip");
        eq("nor is a cashback advert", PayNotif.bankRead("com.axis.mobile", "Axis Mobile", "Up to Rs 500 cashback on your Axis Bank Credit Card spends this week. T&C apply", now).type, "skip");
        eq("vague and no account", PayNotif.bankRead(HD, "HDFC Bank", "Txn of Rs 1,200 at AMAZON", now).type, "skip");
        eq("a failed payment", PayNotif.bankRead(HD, "HDFC Bank", "Your payment of Rs 500 to Swiggy from A/c XX1234 failed. Amount debited, if any, will be reversed", now).type, "skip");
        eq("a one-time password", PayNotif.bankRead(HD, "HDFC Bank", "123456 is the OTP for txn of Rs 500 at AMAZON on your card ending 5824", now).type, "skip");
        eq("nothing about money", PayNotif.bankRead(HD, "HDFC Bank", "Your statement for November is ready to view", now), null);
        eq("not a bank app", PayNotif.bankRead("com.whatsapp", "WhatsApp", "Rs.500.00 debited from A/c XX1234 to VPA sreetea@okaxis", now), null);
        eq("a payment app is not read this way", PayNotif.bankRead(PP, "PhonePe", "Rs.500.00 debited from A/c XX1234 to VPA sreetea@okaxis", now), null);
        SmsParser.Txn b5 = PayNotif.bankRead("com.sbicard.mobile", "SBI Card", "Rs.1,250.00 spent on your SBI Card ending 5824 at AMAZON on 03/12/26. Avl Limit Rs 48,750", now);
        eq("card issuer's app", b5.type + " " + b5.amount + " " + b5.instKind + " " + b5.instId + " " + b5.cc + " " + b5.lim, "spend 1250.0 card 5824 1 48750.0");
        SmsParser.Txn b6 = PayNotif.bankRead(HD, "HDFC Bank", "Rs 2,000 withdrawn from A/c XX1234 at ATM KOLLAM on 03-12-26. Avl bal Rs 6,250.50", now);
        eq("cash withdrawal", b6.type + " " + b6.amount + " " + b6.bal, "atm 2000.0 6250.5");
        SmsParser.Txn b7 = PayNotif.bankRead(HD, "", "Rs.500.00 debited from A/c XX1234 to VPA sreetea@okaxis", now);
        eq("an app with no name still reads", b7.type + " " + b7.from, "spend Bank app");

        // ---- one payment told by up to three sources: the bank SMS, the payment app and the bank's app
        String p1 = (now - 60000) + "|20|0|Sree Tea Stall|n\n";
        eq("bank app after the payment app", Logic.pairedOther(p1, now, 20, "b"), true);
        String p2 = p1 + (now - 40000) + "|20|9|Sree Tea Stall|s\n";
        eq("bank app third", Logic.pairedOther(p2, now, 20, "b"), true);
        String p3 = p2 + (now - 20000) + "|20|9||b\n";
        eq("a second payment from the payment app is new", Logic.pairedOther(p3, now, 20, "n"), false);
        String p4 = p3 + now + "|20|0|Sree Tea Stall|n\n";
        eq("its sms belongs to it", Logic.pairedOther(p4, now + 5000, 20, "s"), true);
        eq("and so does its bank alert", Logic.pairedOther(p4 + (now + 5000) + "|20|9||s\n", now + 9000, 20, "b"), true);
        String p5 = (now - 60000) + "|450|0|Swiggy|b\n";
        eq("sms after the bank app", Logic.pairedOther(p5, now, 450, "s"), true);
        eq("payment app after the bank app", Logic.pairedOther(p5, now, 450, "n"), true);
        eq("another bank alert of that amount is another payment", Logic.pairedOther(p5, now, 450, "b"), false);
        eq("the same alert posted twice", Logic.isDupPending(p5, now, 450, "b"), true);
        eq("is not an sms duplicate", Logic.isDupPending(p5, now, 450), false);
        eq("nor after a while", Logic.isDupPending((now - 400000) + "|450|0|Swiggy|b\n", now, 450, "b"), false);
        String bk = (now - 30000) + "|" + HD + "|HDFC Bank|spend|500|Rs.500.00 debited from A/c XX1234 to VPA sreetea@okaxis\n";
        eq("same words again", Logic.seenBank(bk, now + 400000, "spend", 500, "Rs.500.00 debited from A/c XX1234 to VPA sreetea@okaxis"), true);
        eq("second alert for the same payment", Logic.seenBank(bk, now, "spend", 500, "Your UPI payment of Rs 500 to SREE TEA is successful"), true);
        eq("a credit of that amount is something else", Logic.seenBank(bk, now, "credit", 500, "Rs 500 credited to A/c XX1234"), false);
        eq("another amount", Logic.seenBank(bk, now, "spend", 501, "Rs.501.00 debited from A/c XX1234"), false);
        eq("same amount much later", Logic.seenBank(bk, now + 400000, "spend", 500, "Rs.500.00 debited from A/c XX1234 to VPA lunch@okaxis"), false);
        eq("same words after twenty minutes is still the same alert", Logic.seenBank(bk, now + 1200000, "spend", 500, "Rs.500.00 debited from A/c XX1234 to VPA sreetea@okaxis"), true);
        eq("same words after an hour is a new payment", Logic.seenBank(bk, now + 3600000, "spend", 500, "Rs.500.00 debited from A/c XX1234 to VPA sreetea@okaxis"), false);
        eq("empty file", Logic.seenBank("", now, "spend", 500, "x"), false);

        // ---- 1.13: the apps on his phone, apps picked by hand, banks in WhatsApp and mail, and which bank a message is from
        final String SL = "indwin.c3.shareapp", K811 = "com.kotak811mobilebankingapp.instantsavingsupiscanandpayrecharge";
        eq("slice is a bank now", PayNotif.bank(SL) + "," + PayNotif.watched(SL) + "," + PayNotif.bankName(SL), "true,false,slice");
        eq("more bank apps by name", PayNotif.bank(K811) + "," + PayNotif.bank("com.cheq.retail") + "," + PayNotif.bank("com.uniorbit.unicards") + "," + PayNotif.bank("com.uni.app") + "," + PayNotif.bank("com.keralabank.kbprime"), "true,true,true,true,true");
        eq("lookalikes are not", PayNotif.bank("com.unity3d.player") + "," + PayNotif.bank("com.universal.remote") + "," + PayNotif.bank("com.slicedbread.game"), "false,false,false");
        eq("what an app is", PayNotif.kind(PP) + "|" + PayNotif.kind(HD) + "|" + PayNotif.kind("com.whatsapp") + "|" + PayNotif.kind("com.instagram.android") + "|" + PayNotif.kind(null), "pay|bank|chat||");
        eq("chat apps", PayNotif.chat("com.whatsapp") + "," + PayNotif.chat("com.google.android.gm") + "," + PayNotif.chat("org.telegram.messenger") + "," + PayNotif.chatName("com.google.android.gm"), "true,true,false,Gmail");
        eq("a chat app is never a bank app", PayNotif.bank("com.whatsapp") + "," + PayNotif.watched("com.whatsapp"), "false,false");
        eq("senders that are banks", PayNotif.fromBank("HDFC Bank") + "," + PayNotif.fromBank("SBI Card") + "," + PayNotif.fromBank("Axis Bank Support") + "," + PayNotif.fromBank("ICICI Bank InstaAlerts") + "," + PayNotif.fromBank("Kotak 811") + "," + PayNotif.fromBank("slice"), "true,true,true,true,true,true");
        eq("people and groups are not", PayNotif.fromBank("Amma") + "," + PayNotif.fromBank("Family: Suresh") + "," + PayNotif.fromBank("Rahul K S") + "," + PayNotif.fromBank("Sbilal") + "," + PayNotif.fromBank("Office (3 messages)") + "," + PayNotif.fromBank("") + "," + PayNotif.fromBank(null), "false,false,false,false,false,false,false");
        SmsParser.Txn w1 = PayNotif.alertRead("com.whatsapp", "HDFC Bank (WhatsApp)", "Rs.500.00 debited from A/c XX1234 on 03-12-26 to VPA sreetea@okaxis (UPI Ref No 433212345678)", now, true);
        eq("a bank's alert in WhatsApp", w1.type + " " + w1.amount + " " + w1.instId + " " + w1.app + " " + w1.from, "spend 500.0 1234 true HDFC Bank (WhatsApp)");
        eq("with no account number it is not kept", PayNotif.alertRead("com.whatsapp", "HDFC Bank (WhatsApp)", "You paid ₹250 to Swiggy", now, true).type, "skip");
        eq("the same words from a bank's own app are", PayNotif.alertRead("money.jupiter", "Jupiter", "You paid ₹250 to Swiggy", now, false).type, "spend");
        eq("an offer in WhatsApp", PayNotif.alertRead("com.whatsapp", "HDFC Bank (WhatsApp)", "Get up to Rs 500 off on flights with your HDFC Bank Credit Card ending 7731. T&C apply", now, true).type, "skip");

        // ---- 1.35: banks' mail alerts, which from January 2027 may be the only word of a payment of Rs 500 or less. Gmail shows the sender as the title,
        // and the subject with the first lines of the mail as the text.
        String[][] mails = {
            {"HDFC Bank InstaAlerts", "\u2757 You have done a UPI txn. Check details!\nDear Customer, Rs.45.00 has been debited from account 1234 to VPA paytmqr28100505@paytm SRI KRISHNA STORES on 17-12-26. Your UPI transaction reference number is 635112345678.", "spend|45.0|acct:1234|Sri Krishna Stores"},
            {"HDFC Bank InstaAlerts", "Alert : Update on your HDFC Bank Credit Card\nDear Card Member, Thank you for using your HDFC Bank Credit Card ending 4321 for Rs 349.00 at SWIGGY on 17-12-2026 20:15:10. Authorization code:- 012345", "spend|349.0|card:4321|Swiggy"},
            {"ICICI Bank", "ICICI Bank Account XX123 debited\nDear Customer, Your ICICI Bank Account XX123 has been debited with INR 120.00 on 17-Dec-26. Info: UPI-635112345678-RAMU TEA STALL. The Available Balance is INR 8,412.55.", "spend|120.0|acct:123|Ramu Tea Stall"},
            {"ICICI Bank", "Transaction alert for your ICICI Bank Credit Card\nDear Customer, Your ICICI Bank Credit Card XX7007 has been used for a transaction of INR 250.00 on Dec 17, 2026 at 08:15:10. Info: ZOMATO.", "spend|250.0|card:7007|Zomato"},
            {"Axis Bank Alerts", "Debit transaction alert for Axis Bank A/c\nDear Customer, Your A/c no. XX1234 has been debited with INR 120.00 on 17-12-2026 at 10:15:22 IST. Info- UPI/P2M/635112345678/RAMU TEA.", "spend|120.0|acct:1234|Ramu Tea"},
            {"Kotak 811", "Kotak UPI: Sent Rs.80.00\nSent Rs.80.00 from Kotak Bank AC X1234 to ramutea@okaxis on 17-12-26.UPI Ref 635112345678.", "spend|80.0|acct:1234|Ramutea"},
            {"State Bank of India", "SBI UPI debit alert\nDear SBI UPI User, your A/c X3456 debited by Rs150.0 on 17Dec26 trf to RAMU TEA Refno 635112345678.", "spend|150.0|acct:3456|Ramu Tea"},
            {"HDFC Bank InstaAlerts", "View: Account update for your HDFC Bank A/c\nDear Customer, Rs. 250.00 is successfully credited to your account **1234 by VPA anu@okhdfcbank ANU T on 17-12-26.", "credit|250.0|acct:1234|Anu"},
        };
        for (String[] m : mails) {
            SmsParser.Txn t = PayNotif.alertRead("com.google.android.gm", m[0] + " (Gmail)", PayNotif.bankText(m[0], m[1]), now, true);
            eq("a mail from " + m[0] + ": " + m[2], PayNotif.fromBank(m[0]) + "|" + t.type + "|" + t.amount + "|" + t.instKind + ":" + t.instId + "|" + t.who, "true|" + m[2]);
        }
        eq("a shop's mail is not a bank's", PayNotif.fromBank("Amazon.in") + "," + PayNotif.fromBank("Anu T"), "false,false");
        eq("a bank's offer by mail is not a payment", PayNotif.alertRead("com.google.android.gm", "HDFC Bank (Gmail)", "Get 10% off with your HDFC Bank Credit Card ending 4321\nShop for Rs 5,000 and get Rs 500 off. T&C apply.", now, true).type, "skip");
        eq("a bank's mail that names no account is not kept", PayNotif.alertRead("com.google.android.gm", "Federal Bank (Gmail)", "Rs 75.00 debited via UPI on 17-12-2026 10:15:22 to VPA ramutea@okaxis.Ref No 635112345678.", now, true).type, "skip");
        // the same wordings in an SMS keep their payee
        eq("an SMS with a UPI reference keeps its payee", SmsParser.parse("AX-AXISBK", "INR 120.00 debited A/c no. XX1234 17-12-26, 10:15:22 UPI/P2M/635112345678/RAMU TEA Not you? SMS BLOCKUPI Cust ID to 919951860002 Axis Bank", now).who, "Ramu Tea");

        // ---- 1.36: what a UPI app says of a payment handed to it from a scanned code
        eq("a UPI app's answer: paid", Logic.upiStatus("txnId=AXI7f3a&responseCode=00&Status=SUCCESS&txnRef=abc123", null), "success");
        eq("a UPI app's answer: failed", Logic.upiStatus("txnId=&responseCode=ZD&Status=FAILURE&txnRef=abc123", null), "failure");
        eq("a UPI app's answer: still going through", Logic.upiStatus("Status=SUBMITTED&txnRef=abc123", null), "submitted");
        eq("the status by itself, in any case", Logic.upiStatus(null, "Success") + "," + Logic.upiStatus("status=failed", null) + "," + Logic.upiStatus(null, "PENDING"), "success,failure,submitted");
        eq("nothing said, or nothing that can be read", Logic.upiStatus(null, null) + "," + Logic.upiStatus("txnId=1&txnRef=2", null) + "," + Logic.upiStatus("", null) + "," + Logic.upiStatus(null, "cancelled"), "none,none,none,none");
        eq("a chat about money that is no alert", PayNotif.alertRead("com.whatsapp", "Axis Rahul (WhatsApp)", "send me Rs 500 when you can", now, true).type, "skip");
        PayNotif.Hit pk = PayNotif.parseAs("Tribe", "com.tribe.pay", "Payment successful", "₹250 paid to Swiggy", now);
        eq("an app picked by hand, worded like a payment app", pk.pay + " " + pk.amount + " " + pk.who + " " + pk.app + " " + pk.key.startsWith("n"), "true 250.0 Swiggy Tribe true");
        eq("the built-in reader still refuses other apps", PayNotif.parse("com.tribe.pay", "Payment successful", "₹250 paid to Swiggy", now), null);
        // the alerts his own banks' apps would post
        SmsParser.Txn y1 = PayNotif.bankRead("com.sbi.lotusintouch", "YONO SBI", "Dear UPI user A/C X1234 debited by 60.0 on date 03Dec26 trf to SREE TEA STALL Refno 633612340001. If not u? call 1800111109. -SBI", now);
        eq("YONO SBI", y1.type + " " + y1.amount + " " + y1.instId + " " + y1.who + " " + y1.bank, "spend 60.0 1234 Sree Tea Stall SBI");
        SmsParser.Txn k1 = PayNotif.bankRead(K811, "Kotak811", PayNotif.bankText("Money sent", "You've sent ₹250.00 to Sree Tea Stall"), now);
        eq("Kotak811, no account number", k1.type + " " + k1.amount + " " + k1.who, "spend 250.0 Sree Tea Stall");
        SmsParser.Txn k2 = PayNotif.bankRead(K811, "Kotak811", "Received Rs.500.00 in your Kotak Bank AC X1234 from rahulks@oksbi on 03-12-26.UPI Ref:633612345678.", now);
        eq("Kotak811 money in", k2.type + " " + k2.amount + " " + k2.instId + " " + k2.bank, "credit 500.0 1234 Kotak");
        SmsParser.Txn s1 = PayNotif.bankRead(SL, "slice", "₹500 received from Rahul K S", now);
        eq("slice money in", s1.type + " " + s1.amount, "credit 500.0");
        SmsParser.Txn s2 = PayNotif.bankRead(SL, "slice", "Interest of Rs.0.82 credited to your slice savings a/c XX4321 for 02-Dec-26. Balance Rs.3,200.82", now);
        eq("slice daily interest", s2.type + " " + s2.amount + " " + s2.instId + " " + s2.bal + " " + s2.bank, "credit 0.82 4321 3200.82 slice");
        SmsParser.Txn f1 = PayNotif.bankRead("com.idfcfirstbank.optimus", "IDFC FIRST Bank", "Your A/C XXXXXXX1234 is debited by INR 250.00 on 03/12/26 17:05. New Bal :INR 5,250.50. Team IDFC FIRST Bank", now);
        eq("IDFC FIRST", f1.type + " " + f1.amount + " " + f1.instId + " " + f1.bal + " " + f1.bank, "spend 250.0 1234 5250.5 IDFC FIRST");
        SmsParser.Txn kb = PayNotif.bankRead("com.keralabank.kbprime", "KB Prime", "Your a/c no. XXXXXXXX3017 is debited for Rs.300.00 on 03-12-26 and credited to a/c no. XXXXXXXX1111 (UPI Ref no 633612340001)", now);
        eq("KB Prime", kb.type + " " + kb.amount + " " + kb.instId + " " + kb.bank, "spend 300.0 3017 Kerala Bank");
        SmsParser.Txn ax = PayNotif.bankRead("com.axis.mobile", "Axis Mobile", "INR 500.00 credited to A/c no. XX1234 on 03-12-26 at 13:05:22 IST. Info- UPI/P2A/633612345678/RAHUL K S. Avl Bal- INR 5750.50 - Axis Bank", now);
        eq("Axis Mobile", ax.type + " " + ax.amount + " " + ax.instId + " " + ax.bal + " " + ax.bank, "credit 500.0 1234 5750.5 Axis");
        // which bank
        eq("bank from the sender", SmsParser.bankOf("JD-SBIUPI", "") + "|" + SmsParser.bankOf("VM-CBSSBI", "") + "|" + SmsParser.bankOf("AX-KOTAKB", "") + "|" + SmsParser.bankOf("VK-KBANKT", "") + "|" + SmsParser.bankOf("AX-IDFCFB-S", "") + "|" + SmsParser.bankOf("VM-KERALB", "") + "|" + SmsParser.bankOf("VM-SLICEB", "") + "|" + SmsParser.bankOf("VM-HDFCBK", ""),
            "SBI|SBI|Kotak|Kotak|IDFC FIRST|Kerala Bank|slice|HDFC");
        eq("bank from the wording", SmsParser.bankOf("VM-XYZABC", "a/c xx3017 debited inr 150.00 -kerala bank") + "|" + SmsParser.bankOf("Bank app", "rs.2000 withdrawn at sbi atm from a/cx1234 -sbi") + "|" + SmsParser.bankOf("VM-XYZABC", "rs 20 debited from a/c xx1234"), "Kerala Bank|SBI|");
        eq("a UPI handle is not the bank", SmsParser.bankOf("VM-XYZABC", "rs 20 debited from a/c xx1234 to vpa tea@oksbi on 03-12") + "|" + SmsParser.bankOf("VM-XYZABC", "rs 20 debited from a/c xx1234 to rahul@kotak on 03-12") + "|" + SmsParser.bankOf("VM-XYZABC", "rs 20 sent to shop@sliceaxis"), "||");
        eq("cards are not given a bank", sms("VM-SBICRD", "Rs.1,250.00 spent on your SBI Credit Card ending 5824 at AMAZON on 03/12/26.").bank, "");
        StringBuilder bkj = new StringBuilder(); y1.json(bkj, false);
        eq("json carries the bank", bkj.indexOf("\"bk\":\"SBI\"") > 0, true);
        // what the user picked and switched off, as the page tells it
        Logic.Status st13 = Logic.Status.parse("nf=1\nnfchat=1\napps=com.tribe.pay|Tribe;com.cheq.x|CheQ\nnoapps=net.one97.paytm,com.mobikwik_new\n");
        eq("picked apps", st13.apps.size() + " " + st13.apps.get("com.tribe.pay") + " " + st13.apps.get("com.cheq.x") + " " + st13.nfChat, "2 Tribe CheQ true");
        eq("apps switched off", st13.noApps.contains("net.one97.paytm") + "," + st13.noApps.contains("com.mobikwik_new") + "," + st13.noApps.contains(PP) + "," + Logic.Status.parse("nf=1\n").noApps.size() + "," + Logic.Status.parse("apps=\nnoapps=\n").apps.size(), "true,true,false,0,0");
        // a fourth telling: the bank writing in WhatsApp
        String q1 = (now - 60000) + "|500|0|Sree Tea|s\n";
        eq("WhatsApp after the SMS", Logic.pairedOther(q1, now, 500, "w"), true);
        String q2 = q1 + (now - 30000) + "|500|9||b\n" + (now - 20000) + "|500|9||w\n";
        eq("a second SMS of that amount is a second payment", Logic.pairedOther(q2, now, 500, "s"), false);
        eq("and its WhatsApp copy belongs to it", Logic.pairedOther(q2 + now + "|500|0|Sree Tea|s\n", now + 5000, 500, "w"), true);
        eq("WhatsApp alone is counted", Logic.pairedOther("", now, 500, "w"), false);

        // ---- the app's own notifications, in Malayalam when the app is
        Logic.Status mlS = Logic.Status.parse("lang=ml\ndaily=250\n"), enS = Logic.Status.parse("daily=250\n");
        eq("language of the status", mlS.lang + "," + enS.lang + "," + Logic.Status.parse("lang=xx\n").lang, "ml,en,en");
        eq("english stays english", app.uruppika.Tx.say(enS, "₹220 left today"), "₹220 left today");
        eq("left today", app.uruppika.Tx.say(mlS, "₹220 left today"), "ഇന്ന് ₹220 ബാക്കി");
        eq("left today in dirhams", app.uruppika.Tx.say(mlS, "AED\u00a037.50 left today"), "ഇന്ന് AED\u00a037.50 ബാക്കി");
        eq("logged in dollars", app.uruppika.Tx.say(mlS, "$12.50 to Cafe logged"), "$12.50 · Cafe ചേർത്തു");
        eq("over today", app.uruppika.Tx.ml("₹1,229.50 over today"), "ഇന്നത്തെ പരിധി ₹1,229.50 കടന്നു");
        String[] sn = Logic.spendNote(Logic.Status.parse("day=2026-12-02\ndaily=250\nspent=10\nhold=1000\n"), "", "2026-12-02", 20, "Sree Tea Stall", 0, "YONO SBI");
        eq("a real spend note, title", app.uruppika.Tx.ml(sn[0]), "ഇന്ന് ₹240 ബാക്കി");
        eq("a real spend note, text", app.uruppika.Tx.ml(sn[1]), "₹20 · Sree Tea Stall, YONO SBI-ൽ നിന്ന് ചേർത്തു.");
        String[] hn = Logic.spendNote(Logic.Status.parse("daily=250\nhold=1000\n"), (now - 1000) + "|1500|1|Vishnu P|s\n" + now + "|2500||1|s\n", "2026-12-02", 1500, "Vishnu P", 1);
        eq("one that waits, title", app.uruppika.Tx.ml(hn[0]), "₹1,500 · Vishnu P. ഇത് എന്തായിരുന്നു?");
        eq("one that waits, text", app.uruppika.Tx.ml(hn[1]).endsWith("ചെലവോ ബില്ലോ ട്രാൻസ്ഫറോ എന്ന് പറയാൻ ടാപ്പ് ചെയ്യൂ."), true);
        eq("kept out", app.uruppika.Tx.ml(Logic.spendNote(enS, "", "2026-12-02", 6000, "Landlord", 2)[0]) + "|" + app.uruppika.Tx.ml(Logic.spendNote(enS, "", "2026-12-02", 6000, "Landlord", 2)[1]), "₹6,000 · Landlord കുറിച്ചു|കഴിഞ്ഞ തവണത്തെപ്പോലെ ദിവസ പരിധിയിൽ കൂട്ടിയിട്ടില്ല.");
        eq("withdrawal", app.uruppika.Tx.ml("₹2,000 withdrawn. Count it as spending?"), "₹2,000 പിൻവലിച്ചു. ചെലവായി കൂട്ടണോ?");
        String[] dn = Logic.dueNote(Logic.Status.parse("due=2026-12-01|3800|Personal loan\ndue=2026-12-02|6000|Rent\ndue=2026-12-03|499|Netflix\n"), "2026-12-02", "2026-12-03");
        eq("morning reminder, title", app.uruppika.Tx.ml(dn[0]), "Personal loan ₹3,800: അടയ്ക്കാൻ വൈകി");
        eq("morning reminder, text", app.uruppika.Tx.ml(dn[1]), "വൈകിയത്: Personal loan ₹3,800. ഇന്ന്: Rent ₹6,000. നാളെ: Netflix ₹499.");
        eq("several due", app.uruppika.Tx.ml("3 bills are due today"), "3 ബില്ലുകൾ ഇന്ന് അടയ്ക്കണം");
        eq("nudge", app.uruppika.Tx.ml("Nothing logged today") + "|" + app.uruppika.Tx.ml("Add any cash spends, or mark it a no-spend day to keep your streak.").startsWith("ക്യാഷ് ചെലവുകൾ"), "ഇന്ന് ഒന്നും ചേർത്തിട്ടില്ല|true");
        eq("low balance", app.uruppika.Tx.ml("Account 1234 has ₹3,200, ₹3,800 is due by 5 Dec") + "|" + app.uruppika.Tx.ml("Personal loan ₹3,800. Short by ₹600."), "അക്കൗണ്ട് 1234: ₹3,200 മാത്രം; 5 Dec-നകം ₹3,800 അടയ്ക്കണം|Personal loan ₹3,800. ₹600 കുറവ്.");
        eq("week", app.uruppika.Tx.ml("This week: ₹2,340 across 14 spends") + "|" + app.uruppika.Tx.ml("Most went to Food ₹900, Travel ₹600, Tea ₹240. ₹120 less than last week."), "ഈ ആഴ്ച: ₹2,340, 14 ചെലവുകൾ|കൂടുതൽ പോയത്: Food ₹900, Travel ₹600, Tea ₹240. കഴിഞ്ഞ ആഴ്ചയേക്കാൾ ₹120 കുറവ്.");
        String[] wt = Logic.widgetText(Logic.Status.parse("day=2026-12-02\ndaily=250\nspent=10\nhold=1000\n"), now + "|1500|1|Vishnu P|s\n", "2026-12-02");
        eq("widget", app.uruppika.Tx.ml(wt[0]) + "|" + app.uruppika.Tx.ml(wt[1]), "₹240|ഇന്ന് ബാക്കി · 1 തരംതിരിക്കാൻ");
        eq("widget with no limit", app.uruppika.Tx.ml("Open the app") + "|" + app.uruppika.Tx.ml("to set a daily limit"), "ആപ്പ് തുറക്കൂ|ദിവസ പരിധി വയ്ക്കാൻ");
        eq("unknown text is left alone", app.uruppika.Tx.ml("uruppika-auto-2026-12-02.json could not be written"), "uruppika-auto-2026-12-02.json could not be written");

        // ---- 1.29: the same notifications in Hindi and in Tamil
        Logic.Status hiS = Logic.Status.parse("lang=hi\ndaily=250\n"), taS = Logic.Status.parse("lang=ta\ndaily=250\n");
        eq("Hindi and Tamil are languages of the status", hiS.lang + "," + taS.lang, "hi,ta");
        int[] txn = app.uruppika.Tx.counts();
        eq("each language has wording for every notification", txn[0] + "," + txn[1] + "," + txn[2], "94,94,94");
        String[] every = {
            "₹220 left today",
            "₹1,229.50 over today",
            "₹20 to Sree Tea Stall logged",
            "₹20 paid logged",
            "₹6,000 to Landlord noted",
            "₹6,000 paid noted",
            "₹1,500 to Vishnu P. What was it?",
            "₹1,500 paid. What was it?",
            "₹2,000 withdrawn. Count it as spending?",
            "Kept out of your daily limit, like last time.",
            "3 payments are waiting. Tap to mark it as a spend, a bill or a transfer.",
            "Tap to mark it as a spend, a bill or a transfer.",
            "₹20 to Sree Tea Stall, logged from YONO SBI.",
            "₹20 paid, logged from YONO SBI.",
            "Card ending 4321: ₹12,400, due 05/12",
            "Card ending 4321: ₹12,400",
            "Card bill: ₹12,400, due 05/12",
            "Card bill: ₹12,400",
            "Tap to add a spend",
            "Add a spend",
            "Open the app to set a daily limit",
            "Open Uruppika to track this bill.",
            "3 bills are overdue",
            "3 bills are due today",
            "3 bills are due tomorrow",
            "Personal loan ₹3,800 is overdue",
            "Rent ₹6,000 is due today",
            "Netflix ₹499 is due tomorrow",
            "Nothing logged today",
            "Add any cash spends, or mark it a no-spend day to keep your streak.",
            "The weekly backup didn't work",
            "Account 1234 has ₹3,200, ₹3,800 is due now",
            "Account 1234 has ₹3,200, ₹3,800 is due by 5 Dec",
            "Personal loan ₹3,800 and 2 more. Short by ₹900, keeping ₹500 in it.",
            "Personal loan ₹3,800. Short by ₹900, keeping ₹500 in it.",
            "Personal loan ₹3,800 and 2 more. Short by ₹600.",
            "Personal loan ₹3,800. Short by ₹600.",
            "This week: ₹2,340 across 14 spends",
            "Nothing logged this week",
            "Last week was ₹2,100. Add anything paid in cash so the numbers stay right.",
            "Most went to Food ₹900, Travel ₹600. About the same as last week.",
            "Most went to Food ₹900, Travel ₹600. ₹120 less than last week.",
            "Most went to Food ₹900, Travel ₹600. ₹120 more than last week.",
            "Most went to Food ₹900.",
            "₹199 for Netflix will be taken on 5 Dec",
            "₹199 will be taken on 5 Dec",
            "₹199 for Netflix will be taken soon",
            "₹199 will be taken soon",
            "A/c ending 1234 has ₹150. Add ₹49 before then.",
            "From A/c ending 1234, by itself.",
            "It comes out by itself.",
            "₹3,200 to Bajaj Finance did not go through",
            "₹3,200 did not go through",
            "A/c ending 1234. It may be tried again, and the bank may charge for it.",
            "It may be tried again, and the bank may charge for it.",
            "Low balance: ₹412.5",
            "A/c ending 1234 is under what the bank asks you to keep.",
            "AED 25.00 at Lulu Hypermarket",
            "AED 25.00 spent",
            "Open Uruppika to say what it was in rupees.",
            "No salary seen yet",
            "Payday was Tue 1 Dec. Nothing that looks like your salary has come in.",
            "Filed under Food",
            "left today",
            "over today",
            "left today · 1 to sort",
            "over today · 2 to sort",
            "Open the app",
            "to set a daily limit",
            // 1.40
            "Food is at 85% of its monthly limit",
            "Food is over its monthly limit",
            "Food has used up its monthly limit",
            "₹2,550 of ₹3,000 spent this month. ₹450 left.",
            "₹3,240 of ₹3,000 spent this month, ₹240 over.",
            "₹3,000 of ₹3,001 spent this month. Nothing left.",
            "Open Uruppika to see the figures.",
            "Amma: birthday today",
            "Amma: birthday tomorrow",
            "Amma: anniversary today",
            "Amma: anniversary tomorrow",
            "Amma: special day today",
            "Amma: special day tomorrow",
            "Special days today and tomorrow",
            "Special days today",
            "Special days tomorrow",
            "Gift budget ₹1,500.",
            "Tap to see your special days.",
            "To do today: Pay school fees",
            "Still to do: Pay school fees",
            "₹4,500. Tick it off in Money to-dos.",
            "Tick it off in Money to-dos.",
            "3 to-dos for today",
            "1 habit left to tick today",
            "2 habits left to tick today",
        };
        // names and words that are kept as they are: what the person or the bank called something, and the app's own name
        String keepRe = "Sree Tea Stall|Landlord|Vishnu P|YONO SBI|Personal loan|Rent|Netflix|Food|Travel|Bajaj Finance|Lulu Hypermarket|AED|Uruppika|Amma|Pay school fees";
        int left = 0, lost = 0, same = 0; String firstBad = "";
        for (int li = 0; li < 2; li++) {
            Logic.Status lst = li == 0 ? hiS : taS;
            java.util.HashSet<String> outs = new java.util.HashSet<String>();
            for (String en : every) {
                String o = app.uruppika.Tx.say(lst, en);
                boolean script = false;
                for (int ci = 0; ci < o.length(); ci++) { char ch = o.charAt(ci); if (li == 0 ? (ch >= 0x0900 && ch <= 0x097F) : (ch >= 0x0B80 && ch <= 0x0BFF)) script = true; }
                String bare = o.replaceAll(keepRe, "");   // a line that is only a figure and a name has no words to put in the language
                if (bare.matches(".*[A-Za-z]{2,}.*") || (!script && bare.matches(".*\\p{L}.*"))) { left++; if (firstBad.isEmpty()) firstBad = o; }
                java.util.regex.Matcher nm = java.util.regex.Pattern.compile("[₹]?\\d[\\d,.]*\\d|\\d").matcher(en.replace("5 Dec", "5").replace("Tue 1 Dec", "1"));
                while (nm.find()) if (o.indexOf(nm.group()) < 0) { lost++; if (firstBad.isEmpty()) firstBad = o; }
                if (!outs.add(o)) { same++; if (firstBad.isEmpty()) firstBad = o; }
            }
        }
        eq("all 94, in both: nothing left in English, no figure lost, no two alike", left + "," + lost + "," + same + " " + firstBad, "0,0,0 ");
        eq("hi left today", app.uruppika.Tx.say(hiS, "₹220 left today"), "₹220 आज बाकी");
        eq("ta left today", app.uruppika.Tx.say(taS, "₹220 left today"), "இன்று ₹220 மீதம்");
        eq("hi in dirhams", app.uruppika.Tx.say(hiS, "AED\u00a037.50 left today"), "AED\u00a037.50 आज बाकी");
        eq("hi a real spend note", app.uruppika.Tx.say(hiS, sn[0]) + "|" + app.uruppika.Tx.say(hiS, sn[1]), "₹240 आज बाकी|₹20 · Sree Tea Stall, YONO SBI से दर्ज हुआ।");
        eq("ta a real spend note", app.uruppika.Tx.say(taS, sn[0]) + "|" + app.uruppika.Tx.say(taS, sn[1]), "இன்று ₹240 மீதம்|₹20 · Sree Tea Stall, YONO SBI-இலிருந்து பதிவானது.");
        eq("hi one that waits", app.uruppika.Tx.say(hiS, hn[0]), "₹1,500 · Vishnu P। यह क्या था?");
        eq("ta one that waits", app.uruppika.Tx.say(taS, hn[0]), "₹1,500 · Vishnu P. இது என்ன?");
        eq("hi morning reminder", app.uruppika.Tx.say(hiS, dn[0]) + "|" + app.uruppika.Tx.say(hiS, dn[1]), "Personal loan ₹3,800: देर हो चुकी है|देर हो चुकी: Personal loan ₹3,800. आज: Rent ₹6,000. कल: Netflix ₹499.");
        eq("ta morning reminder", app.uruppika.Tx.say(taS, dn[0]) + "|" + app.uruppika.Tx.say(taS, dn[1]), "Personal loan ₹3,800: தாமதமாகிவிட்டது|தாமதம்: Personal loan ₹3,800. இன்று: Rent ₹6,000. நாளை: Netflix ₹499.");
        eq("hi widget", app.uruppika.Tx.say(hiS, wt[0]) + "|" + app.uruppika.Tx.say(hiS, wt[1]), "₹240|आज बाकी · 1 छाँटने हैं");
        eq("ta widget", app.uruppika.Tx.say(taS, wt[0]) + "|" + app.uruppika.Tx.say(taS, wt[1]), "₹240|இன்று மீதம் · 1 வகைப்படுத்த");
        eq("hi a date in a notification", app.uruppika.Tx.say(hiS, "₹199 for Netflix will be taken on 5 Dec") + "|" + app.uruppika.Tx.say(hiS, "Payday was Tue 1 Dec. Nothing that looks like your salary has come in."), "₹199 · Netflix: 5 दिसं को खाते से कटेगा|सैलरी का दिन 1 दिसं, मंगल था। सैलरी जैसा कुछ नहीं आया।");
        eq("ta a date in a notification", app.uruppika.Tx.say(taS, "₹199 for Netflix will be taken on 5 Dec") + "|" + app.uruppika.Tx.say(taS, "Account 1234 has ₹3,200, ₹3,800 is due by 5 Dec"), "₹199 · Netflix: 5 டிச அன்று கணக்கிலிருந்து எடுக்கப்படும்|கணக்கு 1234: ₹3,200 உள்ளது, 5 டிச-க்குள் ₹3,800 செலுத்த வேண்டும்");
        eq("hi and ta leave what they do not know alone", app.uruppika.Tx.say(hiS, "uruppika-auto-2026-12-02.json could not be written") + "|" + app.uruppika.Tx.say(taS, "uruppika-auto-2026-12-02.json could not be written"), "uruppika-auto-2026-12-02.json could not be written|uruppika-auto-2026-12-02.json could not be written");
        eq("Malayalam is as it was", app.uruppika.Tx.say(mlS, "₹199 for Netflix will be taken on 5 Dec"), app.uruppika.Tx.ml("₹199 for Netflix will be taken on 5 Dec"));

        // ---- 1.14: what the reader marks on a message
        SmsParser.Txn fee1 = sms("VM-SBICRD", "Late payment fee of Rs.500.00 plus GST has been levied on your SBI Card ending 5678.");
        eq("a fee on a card", fee1.type + "|" + fee1.amount + "|" + fee1.fee + "|" + fee1.who + "|" + fee1.cc, "spend|500.0|true|Late payment fee|1");
        eq("an ordinary spend is no fee", sms("JD-SBIUPI", "Dear UPI user A/C X1234 debited by 60.0 on date 02Dec26 trf to SREE TEA STALL Refno 633612350001. If not u? call 1800111109. -SBI").fee, false);
        eq("a shop called Service Charges Cafe is no fee", sms("VM-HDFCBK", "Rs.450.00 spent on HDFC Bank Card x7731 at ANNAS CAFE on 2026-12-01:13:05:22.").fee, false);
        SmsParser.Txn fxm = sms("VM-SBICRD", "USD 9.99 spent on your SBI Credit Card ending 5678 at SPOTIFY on 02/12/26. If not done by you, SMS PROBLEM to 9212500888");
        eq("foreign money", fxm.type + "|" + fxm.amount + "|" + fxm.fx + "|" + fxm.fxa + "|" + fxm.who + "|" + fxm.instId, "spend|0.0|USD|9.99|Spotify|5678");
        eq("with a rupee figure the rupee figure is used", sms("VM-SBICRD", "Rs.850.00 (USD 9.99) spent on your SBI Credit Card ending 5678 at SPOTIFY on 02/12/26.").fx, "");
        eq("a dollar sign", sms("AX-AXISBK-S", "Spent $12.50 on Axis Bank Card no. XX7380 at NOTION on 02-12-26.").fx + sms("AX-AXISBK-S", "Spent $12.50 on Axis Bank Card no. XX7380 at NOTION on 02-12-26.").fxa, "USD12.5");
        eq("a loan paid in", sms("VM-SBIBNK", "Your Personal Loan of Rs.50,000.00 has been disbursed and credited to A/c XX1234 on 02-12-26. -SBI").loan, true);
        eq("a salary is no loan", sms("VM-CBSSBI", "Your A/C XXXXX005678 Credited INR 42,000.00 on 02/12/26 -Deposit by transfer from XYZ TECH PVT LTD. Avl Bal INR 51,234.50-SBI").loan, false);
        eq("a deposit opened", sms("AX-IDFCFB", "Your FD of Rs.10,000.00 has been booked by debiting A/c XXXXXXX9911 on 02-12-26. Team IDFC FIRST Bank").sv, true);
        eq("an RD instalment", sms("VM-SBIBNK", "Your A/c XX1234 is debited Rs.1,500.00 on 02-12-26 towards RD installment for RD A/c XX7788. Avl Bal Rs.8,100.00 -SBI").sv, true);
        SmsParser.Txn lowm = sms("VM-SBIBNK", "Dear Customer, balance in your A/c XX1234 is below the minimum balance. Avl Bal Rs.412.50 as on 02-12-26. -SBI");
        eq("a low balance alert", lowm.type + "|" + lowm.bal + "|" + lowm.low + "|" + lowm.instId + "|" + lowm.bank, "bal|412.5|true|1234|SBI");
        eq("a plain balance message is not low", sms("VM-SBIBNK", "Avl Bal in A/c XX1234 as on 02-12-26 is Rs.8,432.10. -SBI").low, false);
        SmsParser.Txn duem = sms("VM-SBIBNK", "Dear Customer, Rs.199.00 will be debited from your A/c XX1234 on 5 Dec towards NETFLIX for UPI Mandate. Maintain sufficient balance. -SBI");
        eq("an upcoming debit with no year", duem.type + "|" + duem.due + "|" + duem.who, "due|2026-12-05|Netflix");
        eq("a date in January rolls into next year", sms("VM-SBIBNK", "Rs.199.00 will be debited from your A/c XX1234 on 3 Jan towards NETFLIX for UPI Mandate. -SBI").due, "2027-01-03");
        eq("a bank app tells of an upcoming debit too", PayNotif.alertRead("com.sbi.lotusintouch", "YONO SBI", "Rs.199.00 will be debited from your A/c XX1234 on 05-12-26 towards NETFLIX for UPI Mandate.", 1796100000000L, false).type, "due");

        // ---- 1.14: telling the user at once
        Logic.Status as = Logic.Status.parse("ndue=1\nnbal=1\nnspend=1\nbal=1234|120|1796090000000\n");
        String[] an = Logic.alertNote(as, duem, "");
        eq("upcoming debit, short", an[0] + "|" + an[1], "₹199 for Netflix will be taken on 5 Dec|A/c ending 1234 has ₹120. Add ₹79 before then.");
        an = Logic.alertNote(as, duem, "1234|5000|1796099000000\n");
        eq("upcoming debit, covered by a newer balance", an[1], "From A/c ending 1234, by itself.");
        eq("upcoming debit, notices off", Logic.alertNote(Logic.Status.parse("ndue=0\n"), duem, "") == null, true);
        SmsParser.Txn bnc = sms("VM-SBIBNK", "Your NACH debit of Rs.3,200.00 for BAJAJ FINANCE from A/c XX1234 has been returned due to insufficient funds on 02-12-26. -SBI");
        an = Logic.alertNote(as, bnc, "");
        eq("a bounce", an[0] + "|" + an[1], "₹3,200 to Bajaj Finance did not go through|A/c ending 1234. It may be tried again, and the bank may charge for it.");
        an = Logic.alertNote(as, lowm, "");
        eq("a low balance", an[0] + "|" + an[1], "Low balance: ₹412.50|A/c ending 1234 is under what the bank asks you to keep.");
        an = Logic.alertNote(as, fxm, "");
        eq("foreign money, told", an[0] + "|" + an[1], "USD 9.99 at Spotify|Open Uruppika to say what it was in rupees.");
        eq("an ordinary spend has no such note", Logic.alertNote(as, sms("JD-SBIUPI", "Dear UPI user A/C X1234 debited by 60.0 on date 02Dec26 trf to SREE TEA STALL Refno 633612350001. -SBI"), "") == null, true);
        eq("in Malayalam", app.uruppika.Tx.ml("₹199 for Netflix will be taken on 5 Dec") + "|" + app.uruppika.Tx.ml("₹3,200 to Bajaj Finance did not go through") + "|" + app.uruppika.Tx.ml("Low balance: ₹412.5"),
            "₹199 · Netflix: 5 Dec-ന് അക്കൗണ്ടിൽ നിന്ന് പോകും|₹3,200 · Bajaj Finance: പേയ്മെന്റ് നടന്നില്ല|ബാലൻസ് കുറവ്: ₹412.5");
        // the salary that has not come
        Logic.Status ss = Logic.Status.parse("ndue=1\nsalwait=2026-12-01|42000\n");
        eq("salary awaited", ss.salWait + "|" + ss.salAmt, "2026-12-01|42000.0");
        eq("the day after payday", Logic.salNote(ss, "", "2026-12-02")[0] + "|" + Logic.salNote(ss, "", "2026-12-02")[1], "No salary seen yet|Payday was 1 Dec. Nothing that looks like your salary has come in.");
        eq("not on payday itself", Logic.salNote(ss, "", "2026-12-01") == null, true);
        eq("not every day", Logic.salNote(ss, "", "2026-12-03") == null, true);
        eq("again two days later", Logic.salNote(ss, "", "2026-12-04") != null, true);
        eq("not once it came", Logic.salNote(ss, "2026-12-01", "2026-12-02") == null, true);
        eq("an early salary counts", Logic.salNote(ss, "2026-11-29", "2026-12-02") == null, true);
        eq("last month's does not", Logic.salNote(ss, "2026-11-01", "2026-12-02") != null, true);
        eq("big enough to be the salary", Logic.salSeen(ss, 30000) + "|" + Logic.salSeen(ss, 2000), "true|false");
        // what an account is meant to keep
        Logic.Status ms = Logic.Status.parse("nbal=1\nacct=1234\nbal=1234|4000|" + now + "\ndue=2026-12-03|3800|Personal loan\nmin=1234|500\nhide=1\ncats=food|Food;tea|Tea and snacks;travel|Travel\n");
        String[] mb = Logic.balNote(ms, "", "", "2026-12-02", now);
        eq("the amount to keep is set aside", mb == null ? "null" : mb[1], "Personal loan ₹3,800. Short by ₹300, keeping ₹500 in it.");
        eq("and in Malayalam", app.uruppika.Tx.ml(mb[1]), "Personal loan ₹3,800. അക്കൗണ്ടിൽ ₹500 നിർത്തിയാൽ ₹300 കുറവ്.");
        eq("with nothing to keep it is enough", Logic.balNote(Logic.Status.parse("nbal=1\nacct=1234\nbal=1234|4000|" + now + "\ndue=2026-12-03|3800|Personal loan\n"), "", "", "2026-12-02", now) == null, true);
        eq("status: hide and categories", ms.hide + "|" + ms.cats.size() + "|" + ms.cats.get(1)[0] + "|" + ms.cats.get(1)[1], "true|3|tea|Tea and snacks");

        // ---- 1.14: the user's own corrections
        String tmpl = "Txn alert: 60.00 INR moved out of acct XX1234 to SREE TEA STALL. Rs.60.00 was the amount. Kerala Bank";
        java.util.List<app.uruppika.Rules.Rule> rl = app.uruppika.Rules.parse("spend|" + app.uruppika.Rules.senderKey("VM-KERALB") + "|0|" + String.join(" ", app.uruppika.Rules.words(tmpl)) + "\nskip|SBIUPI|0|dear user your reward points balance has been updated visit portal\n");
        eq("rules read", rl.size(), 2);
        eq("sender key", app.uruppika.Rules.senderKey("JD-KERALB-S") + "|" + app.uruppika.Rules.senderKey("Kotak Mahindra Bank (WhatsApp)"), "KERALB|KOTAKMAHINDRABANK");
        String like = "Txn alert: 250.00 INR moved out of acct XX1234 to MODERN BAKERY. Rs.250.00 was the amount. Kerala Bank";
        eq("the parser alone does not read it as a spend", sms("VM-KERALB", like).type, "skip");
        SmsParser.Txn fx1 = app.uruppika.Rules.apply(rl, "JD-KERALB-S", like, 1796100000000L, sms("JD-KERALB-S", like));
        eq("a message like the corrected one is read the same way", fx1.type + "|" + fx1.amount + "|" + fx1.instId + "|" + fx1.fix, "spend|250.0|1234|true");
        eq("another sender is left alone", app.uruppika.Rules.match(rl, "VM-SBIBNK", like) == null, true);
        eq("another wording from the same sender is left alone", app.uruppika.Rules.match(rl, "VM-KERALB", "Your a/c no. XXXXXXXX3017 is credited for Rs.300.00 on 02-12-26 and debited from a/c no. XXXXXXXX1111 (UPI Ref no 633612350003)-Kerala Bank") == null, true);
        eq("a rule to leave out", app.uruppika.Rules.apply(rl, "VM-SBIUPI", "Dear user, your reward points balance has been updated. Rs.50 worth. Visit portal", 1796100000000L, null).type, "skip");
        eq("money in by rule", SmsParser.forced("VM-KERALB", "Amt 1,200.00 INR recd in acct XX1234 from RAHUL. Rs.1,200.00 Rs.9,000.00", 1796100000000L, "credit", 1).amount, 9000.0);
        eq("every amount", SmsParser.amounts("Rs.60.00 paid. Avl Bal INR 1,234.50").length, 2);
        eq("an app alert follows a rule too", PayNotif.alertRead("com.kbprime", "KB Prime", like, 1796100000000L, false, app.uruppika.Rules.parse("spend|KBPRIME|0|" + String.join(" ", app.uruppika.Rules.words(tmpl)))).type, "spend");

        // ---- 1.14: chat-style messages shown by the messages app
        eq("messages apps", PayNotif.smsApp("com.google.android.apps.messaging") + "|" + PayNotif.chat("com.google.android.apps.messaging") + "|" + PayNotif.smsApp("com.whatsapp"), "true|true|false");
        eq("a business header", PayNotif.senderId("VM-SBIUPI") + "|" + PayNotif.senderId("JD-KOTAKB-S") + "|" + PayNotif.senderId("SBIUPI"), "true|true|true");
        eq("a person is not one", PayNotif.senderId("Rahul K S") + "|" + PayNotif.senderId("+919876543210") + "|" + PayNotif.senderId("Vishnu") + "|" + PayNotif.senderId("Amma"), "false|false|false|false");

        // ---- 1.14: a password on the backup
        try {
            String plain = "{\"app\":\"till-payday\",\"v\":1,\"core\":{\"daily\":250},\"note\":\"മലയാളം ₹\"}";
            String locked = app.uruppika.Crypt.seal(plain, "kollam-2026");
            eq("sealed is marked", app.uruppika.Crypt.sealed(locked) + "|" + app.uruppika.Crypt.sealed(plain) + "|" + locked.contains("till-payday"), "true|false|false");
            eq("opens with the password", app.uruppika.Crypt.open(locked, "kollam-2026"), plain);
            eq("not with another", app.uruppika.Crypt.open(locked, "kollam-2027") == null, true);
            eq("sealed twice differs", locked.equals(app.uruppika.Crypt.seal(plain, "kollam-2026")), false);
            eq("a damaged file does not open", app.uruppika.Crypt.open(locked.substring(0, locked.length() - 6) + "AAAAAA", "kollam-2026") == null, true);
        } catch (Exception e) { eq("crypt", String.valueOf(e), "no exception"); }

        // ---- 1.16: cashback, mandates, investments
        SmsParser.Txn cb1 = sms("VM-HDFCBK", "Cashback of Rs.50.00 has been credited to your HDFC Bank A/c XX1234 on 02-12-26 for your UPI transactions.");
        eq("cashback that came in", cb1.type + "|" + cb1.amount + "|" + cb1.cb + "|" + cb1.who, "credit|50.0|true|");
        eq("its mark reaches the page", js(cb1).contains("\"cb\":1"), true);
        eq("a refund is not cashback", sms("VM-HDFCBK", "Refund of Rs.450.00 from SWIGGY has been credited to your HDFC Bank Card x7731 on 02-12-26.").cb, false);
        eq("a salary is not cashback", sms("VM-CBSSBI", "Your A/C XXXXX005678 Credited INR 42,000.00 on 02/12/26 -Deposit by transfer from XYZ TECH PVT LTD. Avl Bal INR 51,234.50-SBI").cb, false);
        eq("cashback on offer is left out", sms("VM-HDFCBK", "Rs.500 cashback will be credited to your HDFC Bank Credit Card ending 7731 within 90 days.").why, "Cashback on offer, not paid yet");
        eq("a spend with a cashback advert is still a spend", sms("VM-HDFCBK", "Rs.450.00 spent on HDFC Bank Card x7731 at SWIGGY on 02-12-26. Get 5% cashback on your next order.").type, "spend");
        SmsParser.Txn mn1 = sms("VM-HDFCBK", "Your UPI-Mandate is successfully created towards NETFLIX for Rs.649.00 from A/c XX1234. UMN 1234abcd@hdfcbank");
        eq("a mandate set up", mn1.type + "|" + mn1.hint + "|" + mn1.who + "|" + mn1.amount + "|" + mn1.instId, "mandate|new|Netflix|649.0|1234");
        SmsParser.Txn mn2 = sms("VM-SBIUPI", "Dear Customer, your UPI AutoPay mandate for HOTSTAR has been revoked successfully. -SBI");
        eq("a mandate stopped, with no amount in the message", mn2.type + "|" + mn2.hint + "|" + mn2.who + "|" + mn2.amount, "mandate|end|Hotstar|0.0");
        eq("a debit under a mandate is a spend", sms("VM-HDFCBK", "Rs.649.00 debited from A/c XX1234 for UPI Mandate NETFLIX on 02-12-26. Ref 433212345680").type, "spend");
        eq("a debit told ahead is still told ahead", sms("VM-SBIBNK", "Dear Customer, Rs.199.00 will be debited from your A/c XX1234 on 05-12-26 towards NETFLIX for UPI Mandate. Maintain sufficient balance. -SBI").type, "due");
        eq("a mandate that bounced is still a bounce", sms("VM-HDFCBK", "Your NACH mandate payment of Rs.4,500.00 towards BAJAJ FINANCE has been returned due to insufficient funds in A/c XX1234.").type, "bounce");
        eq("a request to approve is left out", sms("VM-HDFCBK", "You have received a UPI mandate request from NETFLIX for Rs.649.00. Approve it in your UPI app before 03-12-26.").type, "skip");
        eq("no amount and no mandate is nothing", sms("VM-SBIUPI", "Dear Customer, your mobile number has been registered for alerts. -SBI"), null);
        SmsParser.Txn sp1 = sms("VM-HDFCBK", "Rs.5000.00 debited from A/c XX1234 on 02-12-26 towards SIP in HDFC Mutual Fund folio 1234567. Avl Bal Rs.30,000.00");
        eq("a SIP", sp1.type + "|" + sp1.sip + "|" + sp1.sv + "|" + js(sp1).contains("\"sip\":1"), "spend|true|true|true");
        eq("a clearing house debit", sms("VM-SBIBNK", "Dear Customer, your A/c XX1234 is debited by Rs.3000.00 on 02-12-26 for NACH DR INDIAN CLEARING CORP. Avl Bal Rs.9,000.00 -SBI").sip, true);
        eq("a shop is no SIP", sms("VM-HDFCBK", "Rs.450.00 spent on HDFC Bank Card x7731 at SWIGGY on 2026-12-01:13:05:22.").sip, false);
        eq("the payee without the joining word", sms("VM-HDFCBK", "Rs.649.00 debited from A/c XX1234 towards NETFLIX for UPI AutoPay on 02-12-26. Ref 433212345681").who, "Netflix");

        // ---- 1.28: PDF statements, read with no library
        try {
            String helv = pdf("rl-helv", null), wk = pdf("wk", null);
            eq("a PDF's words come with where they stand", helv.startsWith("{\"kind\":\"pdf\",\"pages\":1,\"lines\":[{\"p\":1,\"y\":787.9,\"c\":[[157.6,429.7,\"KERALA GRAMEEN TEST BANK\"]]}"), true);
            eq("a row of the table, each cell apart", helv.contains("{\"p\":1,\"y\":731.5,\"c\":[[30.1,65.2,\"01/11/2026\"],[85.1,257.6,\"UPI-SREE TEA STALL-teastall@okaxis-630112345678\"],[320.1,366.8,\"630112345678\"],[427.6,445.1,\"45.00\"],[534,565.1,\"48,205.50\"]]}"), true);
            eq("letters placed one by one are put back into phrases", wk.contains("\"NEFT-SALARY NOV IP TECHNICS LLC\"") && wk.contains("\"UPI-SREE TEA STALL-teastall@okaxis-630112345678\"") && wk.contains("\"1,00,205.50\""), true);
            eq("a font packed into the file gives the same words", count(pdf("rl-ttf", null), "\"c\":[") + "|" + pdf("rl-ttf", null).contains("\"ACH D-HDFC HOME LOAN EMI-0044112233\""), "16|true");
            eq("a typed-out line is cut where two spaces fall", pdf("rl-mono", null).contains("[[30,78,\"01/11/2026\"],[87.6,313.2,\"UPI-SREE TEA STALL-teastall@okaxis-630112345678\"],[385.2,442.8,\"630112345678\"],[514.8,538.8,\"45.00\"],[658.8,702,\"48,205.50\"]]"), true);
            eq("a browser's print and an office program's export are read", pdf("cr", null).contains("\"Chq./Ref.No.\"") + "|" + pdf("lo", null).contains("\"N30626000111\""), "true|true");
            eq("objects packed together, and a file laid out for the web, give the very same", pdf("q-objstm", null).equals(helv) + "|" + pdf("q-linear", null).equals(wk), "true|true");
            eq("a page stored sideways is read the way its writing runs", count(pdf("q-rot90", null), "\"c\":[") + "|" + pdf("q-rot90", null).contains("\"Withdrawal Amt.\""), "16|true");
            eq("every page of a long one", pdf("rl-long", null).startsWith("{\"kind\":\"pdf\",\"pages\":3,") + "|" + pdf("cr-long", null).startsWith("{\"kind\":\"pdf\",\"pages\":9,") + "|" + count(pdf("rl-long", null), "@okaxis-"), "true|true|130");
            String[] locks = {"lock-rc4-40", "lock-rc4-128", "lock-aes-128", "lock-aes-256", "lock-aes-256-r5", "lock-aes-256-objstm"};
            for (String l : locks) {
                String plain = l.equals("lock-rc4-40") ? helv : l.equals("lock-aes-256-objstm") ? pdf("rl-long", null) : wk;
                eq(l + ": no password, a wrong one, the reader's, the owner's", pdf(l, null) + "|" + pdf(l, "kollam99") + "|" + pdf(l, "sanju123").equals(plain) + "|" + pdf(l, "owner9").equals(plain) + "|" + pdf(l, " sanju123 ").equals(plain),
                    "{\"kind\":\"pdf\",\"why\":\"locked\"}|{\"kind\":\"pdf\",\"why\":\"wrong\"}|true|true|true");
            }
            eq("locked only against changes: opens with no password", pdf("lock-owner-only", null).equals(helv), true);
            eq("only a picture", pdf("scan", null), "{\"kind\":\"pdf\",\"why\":\"scan\"}");
            eq("words that are not a PDF", pdf("broken", null), "{\"kind\":\"bad\"}");
            byte[] whole = java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/wk.pdf"));
            String cut = app.uruppika.Pdf.read(java.util.Arrays.copyOf(whole, whole.length / 3), null), mess = app.uruppika.Pdf.read(java.util.Arrays.copyOfRange(whole, 700, whole.length), null);
            eq("a file cut short or missing its start is an answer, not a crash", cut.startsWith("{\"kind\":") + "|" + mess.startsWith("{\"kind\":"), "true|true");
            byte[] noise = new byte[20000]; new java.util.Random(7).nextBytes(noise); System.arraycopy("%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n".getBytes("UTF-8"), 0, noise, 0, 56);
            eq("noise after a true start", app.uruppika.Pdf.read(noise, "x").startsWith("{\"kind\":"), true);
            eq("the pieces: LZW", new String(app.uruppika.Pdf.lzw(new byte[] {(byte) 0x80, 0x0B, 0x60, 0x50, 0x22, 0x0C, 0x0C, (byte) 0x85, 0x01}, 1), "ISO-8859-1"), "-----A---B");
            eq("ASCII85", new String(app.uruppika.Pdf.a85("87cURD]i,\"Ebo80~>".getBytes("ISO-8859-1")), "ISO-8859-1"), "Hello World!");
            eq("hex", new String(app.uruppika.Pdf.ahx("48 656C6c6F>".getBytes("ISO-8859-1")), "ISO-8859-1"), "Hello");
            eq("runs", new String(app.uruppika.Pdf.runs(new byte[] {2, 'a', 'b', 'c', (byte) 254, 'x', (byte) 128, 'z'}), "ISO-8859-1"), "abcxxx");
            byte[] rc = app.uruppika.Pdf.rc4("Key".getBytes("ISO-8859-1"), "Plaintext".getBytes("ISO-8859-1")); StringBuilder hx = new StringBuilder(); for (byte v : rc) hx.append(String.format("%02X", v));
            eq("RC4", hx.toString(), "BBF316E8D940AF0AD3");
            eq("the names of letters", app.uruppika.Pdf.glyph("seven") + app.uruppika.Pdf.glyph("uni20B9") + app.uruppika.Pdf.glyph("Euro") + app.uruppika.Pdf.glyph("A") + app.uruppika.Pdf.glyph("comma.alt") + app.uruppika.Pdf.glyph("g123"), "7₹€A,null");
        } catch (Exception e) { eq("PDF tests ran", e.toString(), ""); }

        // ---- 1.17: statement files, read with no library
        try {
            String jx = app.uruppika.Sheets.read(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/stmt.xlsx")));
            String jb = app.uruppika.Sheets.read(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/stmt.xls")));
            eq("an .xlsx statement is read into rows, the lines above the headings included", jx.startsWith("{\"kind\":\"rows\",\"rows\":[[\"EXAMPLE BANK LTD\"],[\"Account No : XXXXXXXX1234\",\"\",\"Statement from 01/11/2026 to 15/12/2026\"],[\"Date\",\"Narration\""), true);
            eq("date cells come out as dates, amounts as plain numbers", jx.contains("[\"2026-11-01\",\"UPI-SREE TEA STALL-teastall@okaxis REF100000\",\"633612000000\",\"2026-11-01\",\"311.45\",\"\",\"24688.55\"]"), true);
            eq("the older .xls gives the very same rows", jb.equals(jx), true);
            eq("letters outside English survive in both", jx.contains("\u0d2e\u0d40\u0d7b \u0d15\u0d1f") && jb.contains("\u0d2e\u0d40\u0d7b \u0d15\u0d1f"), true);
            eq("only the first sheet is read", jx.contains("not this one") || jb.contains("not this one"), false);
            eq("every row is there", jx.split("\\],\\[").length + "|" + jb.split("\\],\\[").length, "703|703");
            eq("a small .xls", app.uruppika.Sheets.read(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/small.xls"))),
                "{\"kind\":\"rows\",\"rows\":[[\"Date\",\"Narration\",\"Chq./Ref.No.\",\"Value Dt\",\"Withdrawal Amt.\",\"Deposit Amt.\",\"Closing Balance\"],[\"2026-12-01\",\"UPI-SREE TEA STALL\",\"\",\"\",\"60\",\"\",\"940.5\"]]}");
            eq("an HTML table saved as .xls", app.uruppika.Sheets.read(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/table.xls"))),
                "{\"kind\":\"rows\",\"rows\":[[\"Txn Date\",\"Description\",\"Debit\",\"Credit\",\"Balance\"],[\"01/12/2026\",\"UPI/SREE TEA STALL & SNACKS\",\"60.00\",\"\",\"9,940.00\"],[\"02/12/2026\",\"SALARY XYZ TECH\",\"\",\"42,000.00\",\"51,940.00\"]]}");
            eq("a CSV is handed over as text, without its marker bytes", app.uruppika.Sheets.read(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/stmt.csv"))).startsWith("{\"kind\":\"text\",\"text\":\"Transaction Date,Particulars,Debit"), true);
            eq("a file that only claims to be a PDF is refused", app.uruppika.Sheets.read("%PDF-1.4 statement".getBytes("UTF-8")), "{\"kind\":\"bad\"}");
            byte[] whole = java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/stmt.xlsx")), half = java.util.Arrays.copyOf(whole, 900);
            eq("a file cut short is refused, not a crash", app.uruppika.Sheets.read(half), "{\"kind\":\"bad\"}");
            byte[] xw = java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("test/files/stmt.xls"));
            eq("nor is a cut .xls", app.uruppika.Sheets.read(java.util.Arrays.copyOf(xw, 3000)).startsWith("{\"kind\":"), true);
            eq("nothing at all", app.uruppika.Sheets.read(new byte[0]), "{\"kind\":\"bad\"}");
        } catch (Exception e) { eq("sheets", String.valueOf(e), "no exception"); }
        eq("a spreadsheet's day numbers", app.uruppika.Sheets.day(46357, false) + "|" + app.uruppika.Sheets.day(25569, false) + "|" + app.uruppika.Sheets.day(36585.75, false), "2026-12-01|1970-01-01|2000-02-29");
        eq("which formats are dates", app.uruppika.Sheets.dateFormat(14, null) + "|" + app.uruppika.Sheets.dateFormat(0, "General") + "|" + app.uruppika.Sheets.dateFormat(164, "dd/mm/yyyy") + "|"
            + app.uruppika.Sheets.dateFormat(165, "#,##0.00 \"Dr\"") + "|" + app.uruppika.Sheets.dateFormat(166, "[$-409]d-mmm-yy") + "|" + app.uruppika.Sheets.dateFormat(2, "0.00"), "true|false|true|false|true|false");

        System.out.println(n + " checks, " + bad + " failed");
        if (bad > 0) System.exit(1);
    }
}
