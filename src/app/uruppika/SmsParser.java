package app.uruppika;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads one bank SMS and says what it is. Pure Java, no Android classes, so it runs in tests.
 * parse() returns null for messages that are not from a business sender or carry no amount,
 * a Txn of type "skip" (with a reason) for money-looking messages that are not logged,
 * and otherwise one of: spend, atm, credit, refund, stmt (card bill), cardpay (card bill paid).
 */
public final class SmsParser {

    public static final class Txn {
        public String type = "skip", why = "", instKind = "", instId = "", mode = "", who = "", ref = "", due = "", hint = "";
        public String from = "", body = "", key = "";
        public String bank = "";  // the bank an account message is from, when the sender or the wording tells
        public double amount;
        public double bal = -1;   // account balance after this message, when the bank states it
        public double lim = -1;   // credit limit still available on the card after this message, when the bank states it
        public int cc = -1;
        public long ts;
        public boolean app;       // read from a bank app's notification, not from an SMS
        public String fx = "";    // the currency of a spend made in foreign money, when the message gives no rupee figure
        public double fxa;        // and the amount in that currency
        public boolean fee;       // a bank's own charge: a fee, a penalty, GST on one
        public boolean loan;      // money in that is a loan being paid out, not income
        public boolean sv;        // a debit that went into a deposit: savings, not a spend
        public boolean low;       // the bank says the balance is under what it should be
        public boolean fix;       // read the way the user said messages like this should be read
        public boolean cb;        // money in that is cashback
        public boolean sip;       // a debit that went into a mutual fund or another investment

        public void json(StringBuilder sb, boolean debug) {
            sb.append("{\"k\":\"").append(key).append("\",\"ts\":").append(ts)
              .append(",\"from\":").append(q(from)).append(",\"type\":\"").append(type).append('"')
              .append(",\"a\":").append(num(amount));
            if (instKind.length() > 0) sb.append(",\"ik\":\"").append(instKind).append("\",\"id\":\"").append(instId).append('"');
            if (cc >= 0) sb.append(",\"cc\":").append(cc);
            if (mode.length() > 0) sb.append(",\"mode\":\"").append(mode).append('"');
            if (who.length() > 0) sb.append(",\"who\":").append(q(who));
            if (ref.length() > 0) sb.append(",\"ref\":").append(q(ref));
            if (due.length() > 0) sb.append(",\"due\":\"").append(due).append('"');
            if (hint.length() > 0) sb.append(",\"hint\":\"").append(hint).append('"');
            if (why.length() > 0) sb.append(",\"why\":").append(q(why));
            if (bal >= 0) sb.append(",\"bal\":").append(num(bal));
            if (lim >= 0) sb.append(",\"lim\":").append(num(lim));
            if (app) sb.append(",\"ap\":1");
            if (bank.length() > 0) sb.append(",\"bk\":").append(q(bank));
            if (fx.length() > 0) sb.append(",\"fx\":\"").append(fx).append("\",\"fa\":").append(num(fxa));
            if (fee) sb.append(",\"fee\":1");
            if (loan) sb.append(",\"loan\":1");
            if (sv) sb.append(",\"sv\":1");
            if (low) sb.append(",\"low\":1");
            if (fix) sb.append(",\"fix\":1");
            if (cb) sb.append(",\"cb\":1");
            if (sip) sb.append(",\"sip\":1");
            sb.append(",\"body\":").append(q(body.length() > 400 ? body.substring(0, 400) : body));
            sb.append('}');
        }
    }

    private static final int CI = Pattern.CASE_INSENSITIVE;
    private static final String NUM = "([0-9][0-9,]*(?:\\.[0-9]{1,2})?)";
    private static final String CUR = "(?:rs\\.?|inr|\u20B9)";
    private static final Pattern HAS_LETTER = Pattern.compile("[A-Za-z]");
    private static final Pattern AMT = Pattern.compile("(?<![a-z])" + CUR + "\\s*" + NUM, CI);
    private static final Pattern DEB_BY = Pattern.compile("\\b(?:debited|credited)\\s+(?:by|for|with)\\s+" + NUM);
    private static final Pattern NOT_TXN_AMT = Pattern.compile(
        "(?:\\bbal(?:ance)?|\\blimit|\\blmt|\\bavl|\\bavail(?:able)?|outstanding|\\bo/s|\\bdue|\\bmin(?:imum)?|\\bupto|\\bup to|cashback(?: of)?|\\breward|\\bworth|\\babove|\\bover|\\bleast|\\bfees?(?: of)?|\\bcharges?(?: of)?)"
        + "[^a-z0-9]{0,4}(?:is|of|amt|amount)?[^a-z0-9]{0,4}$");

    private static final Pattern OTP = Pattern.compile(
        "\\botp\\s*(?:is|for|:|-)|is\\s+(?:your\\s+|the\\s+)?(?:otp|one)|\\botp\\b\\W{0,3}\\d{4,8}|\\d{4,8}\\s+is\\s+(?:your|the)\\s+(?:otp|one|verification)|"
        + "\\b(?:use|enter)\\s+(?:the\\s+)?otp|one[- ]time\\s+pass|verification\\s+code|\\bcvv\\b");
    private static final Pattern STMT = Pattern.compile(
        "total\\s*(?:amt|amount)?\\.?\\s*due|tot\\.?\\s*(?:amt\\.?)?\\s*due|\\b(?:amt|amount)\\.?\\s*due|min(?:imum)?\\.?\\s*(?:amt|amount)?\\.?\\s*due|"
        + "payment\\s+(?:is\\s+)?(?:over)?due|\\boverdue\\b|due\\s+date|\\bdue\\s+on\\b|\\bdue\\s+by\\b|payable\\s+by|"
        + "statement\\s+(?:is\\s+|has\\s+been\\s+)?(?:generated|ready)|bill\\s+(?:is\\s+|has\\s+been\\s+)?generated|outstanding\\s+(?:of|is|amt|amount)");
    private static final Pattern HARD_SPEND = Pattern.compile("\\bspent\\b|\\bdebited\\b|\\bwithdrawn\\b|\\bpurchase\\b");
    private static final Pattern TOTAL_DUE = Pattern.compile(
        "tot(?:al)?\\.?\\s*(?:amt|amount|outstanding|o/s)?\\.?\\s*(?:due|payable|outstanding)?\\s*(?:is|of)?\\s*[:\\-]?\\s*" + CUR + "\\s*" + NUM);
    private static final Pattern AMT_DUE = Pattern.compile(
        "(?:\\b(?:amt|amount)\\.?\\s*due|outstanding|payment)\\s*(?:is|of)?\\s*[:\\-]?\\s*" + CUR + "\\s*" + NUM);
    private static final String MON = "(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*";
    private static final Pattern DUE_DATE = Pattern.compile(
        "(?:due\\s+date|due\\s+on|due\\s+by|payable\\s+by|pay\\s+by|on\\s+or\\s+before|before|\\bby)\\s*(?:is|of)?\\s*[:\\-]?\\s*"
        + "(?:(\\d{1,2})\\s*[-/. ]\\s*(\\d{1,2})\\s*[-/. ]\\s*(\\d{2,4})|(\\d{1,2})\\s*[-/. ]?\\s*" + MON + "\\s*[-/., ]?\\s*(\\d{2,4}))");
    private static final Pattern FUTURE = Pattern.compile(
        "(?:will|shall|would|to)\\s+be\\s+(?:auto[- ]?)?(?:debited|deducted|charged|processed|levied|recovered)|due\\s+for\\s+(?:auto[- ]?)?debit|is\\s+scheduled|\\bupcoming\\b|"
        + "auto[- ]?debit\\s+(?:is\\s+)?(?:due|scheduled)|will\\s+be\\s+presented|maintain\\s+(?:sufficient|adequate)");
    private static final Pattern REQUEST = Pattern.compile(
        "requested\\s+money|has\\s+requested|collect\\s+request|request(?:ed)?\\s+to\\s+pay|payment\\s+request|\\bapprove\\b|mandate\\s+(?:is\\s+|has\\s+been\\s+)?(?:created|registered|set|approved)|"
        + "autopay\\s+(?:is\\s+|has\\s+been\\s+)?(?:set|created|registered|activated)");
    private static final Pattern FAILED = Pattern.compile(
        "\\b(?:failed|declined|unsuccessful|rejected)\\b|not\\s+(?:been\\s+)?(?:successful|processed|completed)|could\\s+not\\s+be|couldn'?t\\s+be|insufficient");
    private static final Pattern CARDPAY = Pattern.compile(
        "payment\\b.{0,60}?\\b(?:received|credited|processed|updated)|(?:received|credited)\\b.{0,40}\\bpayment|thank(?:s|\\s+you)\\s+for\\s+(?:your\\s+|the\\s+)?payment|payment\\s+received");
    private static final Pattern REFUND = Pattern.compile("\\brefund|\\breversal|\\breversed|\\bcashback");
    private static final Pattern MONEY_BACK = Pattern.compile("\\brefund|\\breversal|\\breversed");
    private static final Pattern P_FROM = Pattern.compile("\\b(?:from|by|for)\\s+(?!your\\b)([A-Za-z][^;(]{1,40}?)(?=\\s+has\\b|\\s+is\\b|\\s+was\\b|\\s+to\\s+your\\b|\\s+in\\s+your\\b|\\s+into\\b|\\s+on\\s+\\d|\\s+on\\s+your\\b|\\s+credited\\b|\\s+towards\\b|\\s*[.;,]|\\s*$)", CI);
    private static final Pattern DEBIT = Pattern.compile(
        "\\bdebited\\b|\\bspent\\b|\\bwithdrawn\\b|\\bwithdrawal\\b|\\bdeducted\\b|\\bpurchase\\b|\\bsent\\b|\\bpaid\\b|\\bdebit\\b(?!\\s*card)|\\btxn\\s+(?:of\\s+)?(?:rs|inr|\u20B9)|"
        + "\\btransaction\\s+(?:of|for)\\s+(?:rs|inr|\u20B9)|\\btransaction\\s+number\\s+\\w+\\s+for\\s+(?:rs|inr)|\\bused\\s+(?:for|at)\\b|\\bcharged\\b|\\btransferred\\b|\\btrf\\b|\\bwdl\\b|"
        + "payment\\s+of\\s+(?:rs\\.?|inr|\u20B9)\\s*[\\d,.]+\\s+(?:has\\s+been\\s+|is\\s+|was\\s+)?(?:made|done|successful)|"
        + "\\busing\\s+your\\b[^.]{0,60}\\bcard\\b[^.]{0,40}\\bfor\\s+(?:rs\\.?|inr|\u20B9)\\s*\\d|"
        + "\\blevied\\b|\\bby\\s+debiting\\b|\\bdebiting\\s+(?:your\\s+)?(?:a/c|ac|acct|account)|added\\s+to\\s+(?:your\\s+)?upi\\s*lite|upi\\s*lite\\b[^.]{0,30}\\b(?:loaded|topped|top[- ]?up)");

    /** A spend in foreign money: a currency code or a dollar sign, then the amount. Used only when the message gives no rupee figure. */
    private static final Pattern FX = Pattern.compile(
        "(?<![a-z])(usd|eur|gbp|aed|sgd|aud|cad|jpy|chf|sar|qar|omr|kwd|bhd|thb|myr|hkd|nzd|cny|lkr|npr)\\.?\\s*" + NUM + "|(?<![a-z0-9])(\\$)\\s*" + NUM, CI);
    private static final Pattern EMI_CONV = Pattern.compile("converted\\s+(?:in)?to\\s+(?:\\d+\\s+)?(?:easy\\s+|monthly\\s+)?emis?\\b|\\bemi\\s+conversion|conversion\\s+(?:in)?to\\s+emis?\\b");
    /** A bank's own charge, by what it is called ... */
    private static final Pattern FEE = Pattern.compile(
        "\\b(?:sms|amb|mab|qab|non[- ]?maint(?:enance)?|min(?:imum)?\\.?\\s*bal(?:ance)?|annual|joining|renewal|late\\s+payment|late|over[- ]?limit|finance|processing|convenience|service|maintenance"
        + "|atm|debit\\s+card|card\\s+replacement|cheque\\s+(?:return|bounce)|ecs\\s+return|nach\\s+return|return|bounce|penal|fuel\\s+sur)\\w*\\s*(?:fees?|charges?|chrgs?|chgs?)\\b"
        + "|\\bpenalty\\b|\\bpenal\\s+interest\\b|\\blate\\s+fee\\b|\\bcharges?\\s+(?:incl|plus|\\+|with)\\.?\\s*gst\\b|\\bgst\\s+on\\b|\\bconsolidated\\s+charges\\b|\\btds\\b");
    /** ... and the wording that says it was taken. */
    private static final Pattern LEVIED = Pattern.compile("\\blevied\\b|\\bcharged\\b|\\bdebited\\b|\\bdeducted\\b|\\brecovered\\b|\\bapplied\\b|\\bbilled\\b");
    private static final Pattern LOAN_IN = Pattern.compile(
        "\\bloan\\b.{0,80}?\\b(?:disbursed|disbursal|disbursement)|\\b(?:disbursed|disbursal|disbursement)\\b.{0,80}?\\bloan\\b");
    private static final Pattern DEPOSIT = Pattern.compile(
        "\\b(?:fd|fixed\\s+deposit|term\\s+deposit|rd|recurring\\s+deposit)\\b.{0,60}?\\b(?:booked|opened|created|inst(?:al)?l?ment)|\\b(?:booked|opened|created)\\b.{0,30}?\\b(?:fd|fixed\\s+deposit|term\\s+deposit|rd|recurring\\s+deposit)\\b"
        + "|towards\\s+(?:your\\s+)?(?:rd|fd|sip)\\b");
    /** Cashback that has come in, as against cashback on offer. */
    private static final Pattern CASHBACK = Pattern.compile("\\bcash\\s?back\\b");
    private static final Pattern CB_NOT = Pattern.compile(
        "(?:will|shall|would|to|can)\\s+be\\s+(?:credited|processed|given|added|posted|received)|\\b(?:get|earn|win|avail|enjoy|grab|claim|unlock|upto|eligible)\\b|\\bup\\s+to\\b|\\boffer\\s+(?:valid|ends)|t&c|\\btnc\\b"
        + "|\\bwithin\\s+\\d+\\s+(?:working\\s+|business\\s+)?days");
    /** A debit that went into a mutual fund, shares or a pension account. */
    private static final Pattern SIP = Pattern.compile(
        "\\bsip\\b|mutual\\s+fund|\\bmf\\b|systematic\\s+investment|\\bfolio\\b|indian\\s+clearing|\\biccl\\b|\\bbse\\s+(?:limited|ltd|star)|\\bnse\\s+clearing|\\bnps\\b|\\bppf\\b|\\bcams\\b|\\bkfin\\w*");
    /** A mandate or autopay being set up or stopped. Nothing moves; the page keeps the payee in its list of automatic payments. */
    private static final Pattern MAND_WORD = Pattern.compile("\\be-?mandate\\b|\\bmandate\\b|\\bauto\\s?pay\\b|standing\\s+instruction");
    private static final Pattern MAND_NEW = Pattern.compile(
        "\\b(?:created|registered|approved|activated|authori[sz]ed|set\\s?up)\\b|\\bregistration\\b.{0,60}\\b(?:successful|success|completed|done)\\b");
    private static final Pattern MAND_END = Pattern.compile("\\b(?:cancelled|canceled|revoked|deleted|deactivated|terminated|paused|stopped|expired)\\b|\\bcancellation\\b");
    private static final Pattern MAND_NOT = Pattern.compile(
        "\\bdebited\\b|\\bdeducted\\b|\\bspent\\b|\\bwithdrawn\\b|\\b(?:failed|declined|unsuccessful|rejected)\\b|could\\s+not|not\\s+(?:been\\s+)?(?:successful|created|registered)"
        + "|\\bapprove\\b|\\bpending\\b|\\brequest(?:ed)?\\b|\\bto\\s+(?:create|register|set|approve|authori[sz]e|activate)\\b");
    /** Money taken by itself: a mandate, an EMI, a standing instruction, a cheque. */
    private static final Pattern MANDATE = Pattern.compile(
        "\\bnach\\b|\\bach\\b|\\becs\\b|\\be-?mandate\\b|\\bmandate\\b|\\bautopay\\b|auto[- ]?debit|standing\\s+instruction|\\bemi\\b|\\bsip\\b|\\bcheque\\b|\\bchq\\b");
    /** Said of one that did not go through. Past tense only: "will be returned if" is a warning, not a bounce. */
    private static final Pattern BOUNCED = Pattern.compile(
        "(?:has|have|was|is|got)\\s+(?:been\\s+)?(?:returned|bounced|dishonou?red|rejected|declined|failed|unsuccessful)|\\breturned\\s+(?:unpaid|due|for|as)\\b|\\bbounced\\b|\\bfailed\\s+due\\b"
        + "|could\\s+not\\s+be\\s+(?:processed|debited|honou?red|completed)|not\\s+(?:been\\s+)?(?:honou?red|successful)|(?:due\\s+to|for)\\s+insufficient");
    /** An upcoming debit, plainly said, as against "your refund will be processed". */
    private static final Pattern FUTURE_DEBIT = Pattern.compile(
        "(?:will|shall|would|to)\\s+be\\s+(?:auto[- ]?)?(?:debited|deducted|charged|recovered)|will\\s+be\\s+presented|due\\s+for\\s+(?:auto[- ]?)?debit|auto[- ]?debit\\s+(?:is\\s+)?(?:due|scheduled)"
        + "|\\bemi\\b.{0,50}?\\bis\\s+due\\b|maintain\\s+(?:sufficient|adequate)");
    /** Words that make a bounce a warning of one: "charges apply if the mandate is returned". */
    private static final Pattern IF_ONLY = Pattern.compile("\\b(?:if|in\\s+case|to\\s+avoid|avoid|will\\s+be|would\\s+be|may\\s+be|might\\s+be|can\\s+be|could\\s+be|should)\\b[^.]{0,50}$");
    private static final Pattern BAL_WORD = Pattern.compile("\\b(?:avl|avail|available|clear|current|ledger|closing|a/c|account)\\.?\\s*bal(?:ance)?\\b|\\bbal(?:ance)?\\s+(?:in|of|for)\\s+(?:your\\s+)?(?:a/c|ac|acct|account)");
    private static final Pattern ON_DATE = Pattern.compile(
        "(?:\\bon|\\bby|\\bbefore|\\bdated?|due\\s+date(?:\\s+is)?)\\s*[:\\-]?\\s*(?:(\\d{1,2})\\s*[-/.]\\s*(\\d{1,2})\\s*[-/.]\\s*(\\d{2,4})|(\\d{1,2})(?:st|nd|rd|th)?\\s*[-/. ]?\\s*" + MON + "(?:\\s*[-/., ]?\\s*(\\d{2,4}))?(?![0-9]))");
    private static final Pattern LOW = Pattern.compile(
        "below\\s+(?:the\\s+)?(?:min(?:imum)?|required|average)|\\blow\\s+bal|bal(?:ance)?\\s+is\\s+low|fallen\\s+below|less\\s+than\\s+(?:the\\s+)?min|insufficient\\s+bal");
    /** Just before a "balance" that is a figure to keep, not the figure held. */
    private static final Pattern BAL_NOT = Pattern.compile("(?:min(?:imum)?|average|avg|monthly|quarterly|required|maintain(?:ing)?|maintenance\\s+of|least|a|of)\\W{0,3}$");
    private static final Pattern FOR_NAME = Pattern.compile(
        "\\b(?:for|towards|to|of|mandate|autopay)\\s+([A-Z][A-Za-z0-9 .&'\\-]{2,40}?)(?=\\s+from\\b|\\s+has\\b|\\s+was\\b|\\s+is\\b|\\s+on\\b|\\s+due\\b|\\s+will\\b|\\s+for\\b|\\s+via\\b|\\s+mandate\\b|\\s+of\\s+(?:[Rr]s|INR|\u20B9)|\\s*[.,;(]|\\s*$)");
    private static final Pattern CREDIT = Pattern.compile(
        "\\bcredited\\b|\\breceived\\b|\\bdeposited\\b|\\brefund(?:ed)?\\b|\\breversed\\b|\\breversal\\b|\\bcashback\\b|\\bcredit\\b(?!\\s*card)(?=\\s+(?:of|by|inr|rs))");
    private static final Pattern ATM = Pattern.compile("\\batm\\b|cash\\s+withdrawal|\\bwdl\\b|\\bwithdrawn\\b");
    private static final Pattern CARD = Pattern.compile(
        "card\\s*(?:no\\.?|number|num\\.?|ending(?:\\s+(?:with|in))?|a/c)?\\s*[:\\-]?\\s*(?:\\d{4,6}[\\s\\-]?(?=[x*]))?(?:(?:x+|\\*+|\\.{2,}|#+)[\\s\\-]?)*(\\d{3,6})\\b", CI);
    private static final Pattern ACCT = Pattern.compile(
        "(?<![a-z])(?:a/c|acct|account|ac(?=[\\s.:*#\\d-]))\\.?\\s*(?:no\\.?|number|num\\.?|ending(?:\\s+(?:with|in))?)?\\s*[:\\-]?\\s*(?:(?:x+|\\*+|\\.{2,}|#+)[\\s\\-]?)*(\\d{3,})\\b", CI);
    private static final Pattern MASKED = Pattern.compile("(?:x{2,}|\\*{2,})\\s?(\\d{3,6})\\b", CI);
    private static final Pattern UPI = Pattern.compile("\\bupi\\b|\\bvpa\\b|[a-z0-9._-]{2,}@[a-z]{2,}");
    private static final Pattern CARDBILL_HINT = Pattern.compile("credit\\s*card|card\\s+(?:bill|payment|dues)|\\bcc\\s+(?:bill|payment)|\\bcred\\b|sbi\\s*card|bobcard|onecard");
    private static final Pattern EMI_HINT = Pattern.compile("\\bemi\\b|\\bnach\\b|\\bach\\b|\\becs\\b|\\bloan\\b|\\bmandate\\b|standing\\s+instruction|\\bsi[-/ ]");
    private static final Pattern REF = Pattern.compile(
        "(?:\\bref(?:erence)?\\.?\\s*(?:no|number|id)?\\.?|\\brefno|\\brrn|\\butr|\\btxn\\s*(?:id|no)\\.?|\\btransaction\\s*(?:id|no\\.?))\\s*[:\\-.#]?\\s*([a-z]{0,4}\\d{6,})", CI);

    private static final Pattern BAL = Pattern.compile(
        "\\bbal(?:ance)?\\b[^0-9a-z\u20B9]{0,3}(?:is|of|amt|amount)?[^0-9a-z\u20B9]{0,3}(rs\\.?|inr|\u20B9)?\\s*" + NUM);

    private static final String END = "(?=\\s+on\\s+\\d|\\s+on\\s+date|\\s+by\\s+upi|\\s+via\\b|\\s+avl\\b|\\s+bal\\b|\\s+available\\b|\\s+not\\s+(?:you|u)\\b|\\s+if\\s+not\\b"
        + "|\\s+ref\\b|\\s+refno\\b|\\s+upi\\b|\\s+txn\\b|\\s+at\\s+\\d|\\s+has\\s+been\\b|\\s+is\\s+(?:successful|credited|debited|reversed)\\b|\\s+was\\s+(?:successful|declined|reversed)\\b|\\s+from\\b|\\s+using\\b|\\s+with\\b|\\s+through\\b|\\s+-\\s|\\s*[;,(]|\\s*\\.(?:\\s|$|[A-Za-z])|\\s*$)";
    private static final Pattern P_AT = Pattern.compile("\\bat\\s+(?!\\d{1,2}:\\d{2})([A-Za-z0-9*][^;(]{0,44}?)" + END, CI);
    private static final Pattern P_TO = Pattern.compile("\\b(?:to|towards)\\s+(?:vpa\\s+)?([A-Za-z0-9][^;(]{1,48}?)" + END, CI);
    private static final Pattern P_FOR = Pattern.compile("\\bfor\\s+(?:upi\\s+)?(?:mandate|autopay|auto[- ]?debit)\\s+(?:of\\s+|to\\s+)?([A-Za-z][^;(]{1,40}?)" + END, CI);
    private static final Pattern P_TIME = Pattern.compile("\\d{2}:\\d{2}:\\d{2}\\s+(?:ist\\s+)?([A-Za-z][^;(]{1,60}?)(?=\\s+avl\\b|\\s+bal\\b|\\s+not\\s+(?:you|u)\\b|\\s+sms\\b|\\s+available\\b|\\s+if\\s+not\\b|\\s*$)", CI);
    private static final Pattern P_INFO = Pattern.compile("\\binfo\\s*[:\\-]\\s*([^;(]{2,50}?)(?=\\s*\\.(?:\\s|$)|\\s+avl\\b|\\s+bal\\b|\\s*$)", CI);
    /** The name at the end of a UPI reference, as banks write it in a mail or an SMS: UPI/P2M/635112345678/RAMU TEA, or UPI-635112345678-RAMU TEA STALL. */
    private static final Pattern P_UPIREF = Pattern.compile("\\bupi[/-](?:p2[amp][/-])?\\d{9,}[/-]([A-Za-z][^;(/]{1,40}?)" + END, CI);
    /** A UPI address with the payee's name after it, as in "to VPA paytmqr2810@paytm SRI KRISHNA STORES": the name says more than the address. */
    private static final Pattern VPA_NAME = Pattern.compile("^[\\w.\\-]{2,}@[a-z]{2,}\\s+([A-Za-z][A-Za-z0-9 .&'\\-]{2,40})$", CI);
    private static final Pattern P_SEMI = Pattern.compile(";\\s*([A-Za-z][A-Za-z0-9 .&'\\-]{1,40}?)\\s+credited", CI);
    private static final Pattern P_ON = Pattern.compile("\\bon\\s+(?!\\d)(?!date\\b)([A-Za-z][^;(]{1,40}?)(?=\\s*\\.(?:\\s|$)|\\s+avl\\b|\\s*$)", CI);
    private static final Pattern SLASHED = Pattern.compile("^(?:upi|imps|neft|rtgs|atm|pos|ecom|ach|nach|mob|inb)[\\w-]*/|/.*/", CI);
    private static final Pattern ENDING = Pattern.compile("ending\\s+(?:with\\s+|in\\s+)?(?:x+|\\*+)?\\s?(\\d{3,6})\\b", CI);
    private static final Pattern BAD_WHO = Pattern.compile(
        "^(?:block|call|report|dispute|know|avoid|stop|your|you|the|a/c|ac|acct|account|card|bank|be|mobile|sms|check|view|pay|avail|get|us|any|this|that|it|his|her|our|register|update|link|click)\\b"
        + "|\\bcard\\b|\\ba/c\\b|\\bacct\\b|\\baccount\\b|\\bcust\\s*id\\b|\\bhelpline\\b|https?:|www\\.", CI);

    public static Txn parse(String from, String rawBody, long ts) {
        if (from == null || rawBody == null) return null;
        String sender = from.trim();
        if (!HAS_LETTER.matcher(sender).find()) return null;
        if (sender.toUpperCase(Locale.ROOT).endsWith("-P")) return null;
        String s = rawBody.replaceAll("\\s+", " ").trim();
        if (s.length() < 12 || s.length() > 1200) return null;
        String t = s.toLowerCase(Locale.ROOT);

        double amt = pickAmount(s, t);
        if (amt <= 0) {
            Matcher m = DEB_BY.matcher(t);
            if (m.find()) amt = num(m.group(1));
        }
        Matcher fxm = null;
        if (amt <= 0 && !AMT.matcher(s).find()) {
            fxm = FX.matcher(s);
            if (!fxm.find()) {
                // no amount at all: only a mandate being set up or stopped is still worth reading
                if (!(MAND_WORD.matcher(t).find() && (MAND_NEW.matcher(t).find() || MAND_END.matcher(t).find()))) return null;
                fxm = null;
            }
        }

        Txn x = new Txn();
        x.from = sender; x.body = s; x.ts = ts; x.key = key(sender, ts, s);
        if (OTP.matcher(t).find()) return skip(x, "A one-time password, not a payment");
        if (fxm != null) return foreign(x, s, t, fxm);

        boolean cardCtx = t.contains("card");
        if (cardCtx && STMT.matcher(t).find() && !HARD_SPEND.matcher(t).find()) {
            double due = 0;
            Matcher m = TOTAL_DUE.matcher(t);
            if (m.find()) due = num(m.group(1));
            if (due <= 0) { m = AMT_DUE.matcher(t); if (m.find()) due = num(m.group(1)); }
            if (due <= 0) due = firstAmount(s);
            if (due <= 0) return skip(x, "A card bill message with nothing due");
            x.type = "stmt"; x.amount = due; x.due = dueDate(t);
            instrument(x, s, t, true);
            return x;
        }
        if (EMI_CONV.matcher(t).find()) return skip(x, "A purchase turned into EMIs, not a new spend");
        Matcher bm = BOUNCED.matcher(t);
        if (MANDATE.matcher(t).find() && bm.find() && !IF_ONLY.matcher(t.substring(0, bm.start())).find()) {
            // an EMI, a mandate or a cheque that did not go through
            double ba = amt > 0 ? amt : firstAmount(s);
            if (ba > 0) {
                x.type = "bounce"; x.amount = ba;
                instrument(x, s, t, false);
                x.who = named(s);
                return x;
            }
        }
        if (FUTURE.matcher(t).find()) {
            int fd = first(DEBIT, t), fc = first(CREDIT, t);
            if (amt > 0 && FUTURE_DEBIT.matcher(t).find() && !MONEY_BACK.matcher(t).find() && !(fc >= 0 && (fd < 0 || fc < fd))) {
                instrument(x, s, t, false);
                if (x.instKind.equals("acct") || MANDATE.matcher(t).find()) {
                    // told ahead of time: kept, so it can be shown as coming up and checked against the balance
                    x.type = "due"; x.amount = amt; x.due = onDate(t, ts); x.who = named(s);
                    return x;
                }
            }
            return skip(x, "An upcoming debit, not paid yet");
        }
        if (MAND_WORD.matcher(t).find() && !MAND_NOT.matcher(t).find()) {
            boolean end = MAND_END.matcher(t).find();
            if (end || MAND_NEW.matcher(t).find()) {
                // an automatic payment set up or stopped: nothing has moved, but the page lists who may take money by themselves
                String w = named(s);
                if (!w.isEmpty()) {
                    x.type = "mandate"; x.hint = end ? "end" : "new"; x.amount = amt > 0 ? amt : firstAmount(s); x.who = w;
                    instrument(x, s, t, false);
                    return x;
                }
            }
        }
        if (REQUEST.matcher(t).find()) return skip(x, "A request or mandate, not a payment");
        int di = first(DEBIT, t), ci = first(CREDIT, t);
        boolean creditFirst = ci >= 0 && (di < 0 || ci < di);
        if (creditFirst && amt > 0 && MONEY_BACK.matcher(t).find()) {
            // money that came back: a refund, or a reversal of a payment that did not go through
            x.type = "refund"; x.amount = amt;
            instrument(x, s, t, false);
            x.bal = balance(x, t);
            x.lim = limit(x, t);
            x.who = refundFrom(s);
            return x;
        }
        if (FAILED.matcher(t).find()) return skip(x, "A failed or declined payment");

        boolean refund = REFUND.matcher(t).find();
        if (cardCtx && !refund && CARDPAY.matcher(t).find() && !HARD_SPEND.matcher(t).find()) {
            if (amt <= 0) return skip(x, "A card payment message without an amount");
            x.type = "cardpay"; x.amount = amt;
            instrument(x, s, t, true);
            return x;
        }

        if (di < 0 && ci < 0) {
            Txn b = balanceOnly(x, s, t);
            return b != null ? b : skip(x, "Couldn't tell if money left your account");
        }
        Matcher fm = FEE.matcher(t);
        boolean fee = fm.find() && LEVIED.matcher(t).find() && di >= 0 && (ci < 0 || di < ci);
        if (fee && amt <= 0) amt = firstAmount(s);
        boolean creditSide = di < 0 || (ci >= 0 && ci < di), cashback = creditSide && CASHBACK.matcher(t).find();
        if (cashback) {
            // cashback that has come in is read; cashback on offer, or promised for later, is not
            if (CB_NOT.matcher(t).find()) return skip(x, "Cashback on offer, not paid yet");
            if (amt <= 0) amt = firstAmount(s);
        }
        if (amt <= 0) return skip(x, "Couldn't find the amount");
        x.amount = amt;
        if (creditSide) {
            instrument(x, s, t, false);
            if (!refund && x.instKind.equals("card") && x.cc != 0) { x.type = "cardpay"; return x; }
            x.type = "credit";
            x.bal = balance(x, t);
            x.loan = LOAN_IN.matcher(t).find();
            x.cb = cashback && !x.loan;
            x.who = x.loan || x.cb ? "" : refundFrom(s);
            return x;
        }
        instrument(x, s, t, false);
        x.bal = balance(x, t);
        x.lim = limit(x, t);
        x.type = ATM.matcher(t).find() ? "atm" : "spend";
        x.mode = x.instKind.equals("card") ? "card" : x.type.equals("atm") ? "atm" : UPI.matcher(t).find() ? "upi" : "bank";
        x.who = payee(s);
        Matcher r = REF.matcher(s);
        if (r.find()) x.ref = r.group(1);
        if (fee) {
            // the bank's own charge: named by what the bank calls it
            x.fee = true;
            x.who = feeName(s.substring(fm.start(), Math.min(s.length(), fm.end())));
            return x;
        }
        if (x.type.equals("spend") && SIP.matcher(t).find()) x.sip = true;
        if (x.type.equals("spend") && DEPOSIT.matcher(t).find()) { x.sv = true; if (!x.sip) x.who = ""; }
        if (!x.instKind.equals("card")) {
            if (CARDBILL_HINT.matcher(t).find()) x.hint = "cardbill";
            else if (EMI_HINT.matcher(t).find()) x.hint = "emi";
        }
        return x;
    }

    /** A card or account used abroad: the message gives the amount in that country's money and no rupee figure. */
    private static Txn foreign(Txn x, String s, String t, Matcher m) {
        if (FAILED.matcher(t).find()) return skip(x, "A failed or declined payment");
        if (FUTURE.matcher(t).find() || REQUEST.matcher(t).find()) return skip(x, "Not a payment yet");
        int di = first(DEBIT, t), ci = first(CREDIT, t);
        if (di < 0 || (ci >= 0 && ci < di)) return skip(x, "Foreign money, but not a payment");
        instrument(x, s, t, false);
        if (x.instId.isEmpty()) return skip(x, "Foreign money with no card or account named");
        boolean code = m.group(1) != null;
        x.fx = code ? m.group(1).toUpperCase(Locale.ROOT) : "USD";
        x.fxa = num(code ? m.group(2) : m.group(4));
        if (x.fxa <= 0) return skip(x, "Couldn't find the amount");
        x.type = "spend"; x.amount = 0;
        x.mode = x.instKind.equals("card") ? "card" : "bank";
        x.who = payee(s);
        x.lim = limit(x, t);
        Matcher r = REF.matcher(s);
        if (r.find()) x.ref = r.group(1);
        return x;
    }

    /** A message that only states what an account holds, such as a low-balance alert. */
    private static Txn balanceOnly(Txn x, String s, String t) {
        instrument(x, s, t, false);
        if (!x.instKind.equals("acct") || x.instId.isEmpty()) return null;
        Matcher m = BAL.matcher(t);
        while (m.find()) {
            if (m.group(1) == null) continue;   // a figure with no rupee sign could be anything
            if (BAL_NOT.matcher(t.substring(Math.max(0, m.start() - 24), m.start())).find()) continue;
            x.type = "bal"; x.amount = 0; x.bal = num(m.group(2)); x.low = LOW.matcher(t).find();
            return x;
        }
        // "Avl Bal in A/c XX1234 as on 02-12-26 is Rs.8,432.10": the one amount in a message about the balance
        double[] all = amounts(s);
        if (all.length == 1 && BAL_WORD.matcher(t).find() && !t.matches(".*\\b(?:min(?:imum)?|average|avg|required|maintain\\w*)\\s+(?:monthly\\s+|quarterly\\s+)?bal.*") ) {
            x.type = "bal"; x.amount = 0; x.bal = all[0]; x.low = LOW.matcher(t).find();
            return x;
        }
        x.instKind = ""; x.instId = ""; x.bank = "";
        return null;
    }

    private static String feeName(String raw) {
        String w = raw.replaceAll("\\s+", " ").trim().toLowerCase(Locale.ROOT);
        if (w.isEmpty()) return "Bank charge";
        Matcher m = Pattern.compile("\\b(?:sms|amb|mab|qab|gst|atm|ecs|nach|tds)\\b").matcher(w);
        StringBuffer sb = new StringBuffer();
        while (m.find()) m.appendReplacement(sb, m.group().toUpperCase(Locale.ROOT));
        m.appendTail(sb);
        return Character.toUpperCase(sb.charAt(0)) + sb.substring(1);
    }

    /** Who a mandate or EMI is for: a name in capitals after "for" or "towards" first, then the usual payee wording. */
    private static String named(String s) {
        Matcher m = FOR_NAME.matcher(s);
        while (m.find()) { String w = nameOnly(clean(m.group(1))); if (!w.isEmpty()) return w; }
        return nameOnly(payee(s));
    }

    private static final Pattern NOT_NAME = Pattern.compile(
        "^(?:upi|e-?mandate|mandate|autopay|auto[- ]?debit|emi|nach|ach|ecs|si|loan|sip|insufficient.*|funds?|balance|your.*|rs\\b.*|inr\\b.*|non.*|payment|debit|credit|technical.*)$", CI);
    private static String nameOnly(String w) {
        w = w.replaceAll("(?i)\\s+(?:for|via|through|under)\\s+(?:your\\s+)?(?:upi\\s+)?(?:e-?mandate|mandate|autopay|auto[- ]?debit|emi|nach|ecs|si)\\b.*$", "")
             .replaceAll("(?i)\\s+(?:for|via|through|under|upi|e-?mandate|mandate|autopay)$", "").replaceAll("(?i)\\s+(?:upi\\s+)?(?:e-?mandate|mandate|autopay)$", "").trim();
        if (w.length() < 2 || NOT_NAME.matcher(w).matches()) return "";
        if (w.equals(w.toUpperCase(Locale.ROOT))) w = title(w);
        return w;
    }

    /** The day an upcoming debit is said to fall on, as yyyy-MM-dd, or empty. A date with no year is the next such day after the message. */
    private static String onDate(String t, long ts) {
        java.util.Calendar c = java.util.Calendar.getInstance();
        c.setTimeInMillis(ts);
        int ty = c.get(java.util.Calendar.YEAR), tm = c.get(java.util.Calendar.MONTH) + 1, td = c.get(java.util.Calendar.DAY_OF_MONTH);
        if (t.contains("tomorrow")) { c.add(java.util.Calendar.DAY_OF_MONTH, 1); return String.format(Locale.ROOT, "%04d-%02d-%02d", c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH)); }
        Matcher m = ON_DATE.matcher(t);
        while (m.find()) {
            int d, mo, y = 0;
            try {
                if (m.group(1) != null) { d = Integer.parseInt(m.group(1)); mo = Integer.parseInt(m.group(2)); y = Integer.parseInt(m.group(3)); }
                else { d = Integer.parseInt(m.group(4)); mo = month(m.group(5)); if (m.group(6) != null) y = Integer.parseInt(m.group(6)); }
            } catch (NumberFormatException e) { continue; }
            if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
            if (y == 0) y = mo < tm || (mo == tm && d < td) ? ty + 1 : ty;
            else if (y < 100) y += 2000;
            if (y < 2020 || y > 2099) continue;
            String day = String.format(Locale.ROOT, "%04d-%02d-%02d", y, mo, d);
            // a date already gone by is when the notice was written, not when the money leaves
            if (day.compareTo(String.format(Locale.ROOT, "%04d-%02d-%02d", ty, tm, td)) < 0) continue;
            return day;
        }
        return "";
    }

    /** Every rupee amount in a message, in the order they appear. */
    public static double[] amounts(String body) {
        java.util.List<Double> out = new java.util.ArrayList<Double>();
        Matcher m = AMT.matcher(body == null ? "" : body.replaceAll("\\s+", " "));
        while (m.find()) { double v = num(m.group(1)); if (v > 0) out.add(v); }
        double[] a = new double[out.size()];
        for (int i = 0; i < a.length; i++) a[i] = out.get(i);
        return a;
    }

    /**
     * A message read the way the user said messages like it are to be read: as a spend, as money in, or left out.
     * which is the place, counting from 0, of the amount to take among the rupee amounts in the message.
     */
    public static Txn forced(String from, String rawBody, long ts, String type, int which) {
        if (from == null || rawBody == null) return null;
        String sender = from.trim(), s = rawBody.replaceAll("\\s+", " ").trim(), t = s.toLowerCase(Locale.ROOT);
        Txn x = new Txn();
        x.from = sender; x.body = s; x.ts = ts; x.key = key(sender, ts, s); x.fix = true;
        if (!"spend".equals(type) && !"credit".equals(type)) return skip(x, "You said to leave out messages like this");
        double[] all = amounts(s);
        if (all.length == 0) return skip(x, "You said how to read this, but it has no amount");
        x.amount = all[which >= 0 && which < all.length ? which : 0];
        instrument(x, s, t, false);
        x.bal = balance(x, t);
        if (type.equals("credit")) { x.type = "credit"; x.who = refundFrom(s); return x; }
        x.type = "spend";
        x.lim = limit(x, t);
        x.mode = x.instKind.equals("card") ? "card" : UPI.matcher(t).find() ? "upi" : "bank";
        x.who = payee(s);
        Matcher r = REF.matcher(s);
        if (r.find()) x.ref = r.group(1);
        return x;
    }

    private static Txn skip(Txn x, String why) { x.type = "skip"; x.why = why; return x; }

    private static int first(Pattern p, String t) { Matcher m = p.matcher(t); return m.find() ? m.start() : -1; }

    /** First amount that is the payment itself, not a balance, limit or due figure. */
    private static double pickAmount(String s, String t) {
        Matcher m = AMT.matcher(s);
        while (m.find()) {
            String before = t.substring(Math.max(0, m.start() - 26), m.start());
            if (NOT_TXN_AMT.matcher(before).find()) continue;
            double v = num(m.group(1));
            if (v > 0) return v;
        }
        return 0;
    }

    private static final Pattern LIM = Pattern.compile(
        "\\b(?:avl|avail(?:able)?)\\.?\\s*(?:cr(?:edit)?\\.?\\s*)?(?:lmt|limit)\\b[^0-9a-z\u20B9]{0,3}(?:is|of)?[^0-9a-z\u20B9]{0,3}(?:rs\\.?|inr|\u20B9)?\\s*" + NUM);

    /** What a card message says is still available of the credit limit ("Avl Lmt INR 85,000"), or -1. */
    private static double limit(Txn x, String t) {
        if (!x.instKind.equals("card")) return -1;
        Matcher m = LIM.matcher(t);
        return m.find() ? num(m.group(1)) : -1;
    }

    /** The balance a bank account message ends with ("Avl Bal Rs 1,234.50"), or -1. Card messages give a limit instead, so they are left out. */
    private static double balance(Txn x, String t) {
        if (!x.instKind.equals("acct")) return -1;
        Matcher m = BAL.matcher(t);
        while (m.find()) {
            String n = m.group(2);
            if (m.group(1) == null && n.indexOf('.') < 0) continue;
            double v = num(n);
            if (v >= 0) return v;
        }
        return -1;
    }

    private static double firstAmount(String s) {
        Matcher m = AMT.matcher(s);
        while (m.find()) { double v = num(m.group(1)); if (v > 0) return v; }
        return 0;
    }

    private static void instrument(Txn x, String s, String t, boolean cardOnly) {
        Matcher c = CARD.matcher(s), a = ACCT.matcher(s);
        boolean hc = c.find(), ha = !cardOnly && a.find();
        if (hc && (!ha || c.start() < a.start())) { x.instKind = "card"; x.instId = last(c.group(1), 5); }
        else if (ha) { x.instKind = "acct"; x.instId = last(a.group(1), 4); }
        else {
            Matcher k = cardOnly ? ENDING.matcher(s) : MASKED.matcher(s);
            boolean hk = k.find();
            if (!hk && cardOnly) { k = MASKED.matcher(s); hk = k.find(); }
            if (hk) { x.instKind = cardOnly ? "card" : "acct"; x.instId = last(k.group(1), cardOnly ? 5 : 4); }
        }
        if (x.instKind.equals("acct")) x.bank = bankOf(x.from, t);
        String f = x.from.toUpperCase(Locale.ROOT);
        if (t.contains("credit card") || t.contains("creditcard") || f.contains("SBICRD") || f.contains("BOBCRD") || t.contains("bobcard") || f.contains("ONECRD")) x.cc = 1;
        else if (t.contains("debit card") || t.contains("atm card")) x.cc = 0;
    }

    private static String last(String d, int n) { return d.length() > n ? d.substring(d.length() - n) : d; }

    /** Sender headers (and app names, squeezed to letters) and the bank they belong to. The first that fits wins, so the longer ones come first. */
    private static final String[][] BANK_BY_SENDER = {
        {"SBICRD", "SBI Card"}, {"SBICARD", "SBI Card"}, {"SBI", "SBI"}, {"KOTAK", "Kotak"}, {"KBANKT", "Kotak"}, {"IDFC", "IDFC FIRST"},
        {"KERALB", "Kerala Bank"}, {"KSCB", "Kerala Bank"}, {"KLBANK", "Kerala Bank"}, {"KBPRIME", "Kerala Bank"}, {"KERALABANK", "Kerala Bank"}, {"KGBANK", "Kerala Gramin Bank"},
        {"HDFC", "HDFC"}, {"ICICI", "ICICI"}, {"AXIS", "Axis"}, {"FEDBNK", "Federal Bank"}, {"FEDBK", "Federal Bank"}, {"FEDMOB", "Federal Bank"}, {"FEDERAL", "Federal Bank"},
        {"SLICE", "slice"}, {"SLCE", "slice"}, {"BOBCRD", "BOBCARD"}, {"BOBCARD", "BOBCARD"}, {"BOBTXN", "Bank of Baroda"}, {"BOBSMS", "Bank of Baroda"}, {"BOBWORLD", "Bank of Baroda"},
        {"CANBNK", "Canara Bank"}, {"CANARA", "Canara Bank"}, {"PNBSMS", "PNB"}, {"PNBONE", "PNB"}, {"UNIONB", "Union Bank"}, {"UBOI", "Union Bank"}, {"INDUS", "IndusInd"},
        {"YESBNK", "YES Bank"}, {"YESBK", "YES Bank"}, {"YESBANK", "YES Bank"}, {"SIBSMS", "South Indian Bank"}, {"SIBBNK", "South Indian Bank"}, {"SOUTHINDIAN", "South Indian Bank"},
        {"AUBANK", "AU Bank"}, {"AUBNK", "AU Bank"}, {"IDBI", "IDBI"}, {"CSBBNK", "CSB Bank"}, {"CSBBK", "CSB Bank"}, {"IOBCHN", "IOB"}, {"IOBBNK", "IOB"},
        {"BOIIND", "Bank of India"}, {"BOIBNK", "Bank of India"}, {"INDBNK", "Indian Bank"}, {"INDIANBANK", "Indian Bank"}, {"UCOBNK", "UCO Bank"}, {"CENTBK", "Central Bank"},
        {"DHANBK", "Dhanlaxmi Bank"}, {"KVBANK", "KVB"}, {"TMBANK", "TMB"}, {"RBLBNK", "RBL Bank"}, {"RBLBANK", "RBL Bank"}, {"DBSBNK", "DBS"}, {"HSBC", "HSBC"}, {"CITI", "Citi"},
        {"ESAF", "ESAF Bank"}, {"EQUITA", "Equitas"}, {"UJJIV", "Ujjivan"}, {"BANDH", "Bandhan Bank"}, {"PAYTMB", "Paytm Payments Bank"}, {"AIRBNK", "Airtel Payments Bank"},
        {"IPBMSG", "India Post Payments Bank"}, {"IPPB", "India Post Payments Bank"}, {"JUPIT", "Jupiter"},
    };
    /** The same, from how a message signs itself, for senders that are not in the list. A UPI handle such as @oksbi or @kotak is not a signature. */
    private static final String[][] BANK_BY_WORDS = {
        {"kerala gramin bank", "Kerala Gramin Bank"}, {"kerala bank", "Kerala Bank"}, {"south indian bank", "South Indian Bank"}, {"idfc first", "IDFC FIRST"},
        {"kotak bank", "Kotak"}, {"kotak mahindra", "Kotak"}, {"kotak811", "Kotak"}, {"hdfc bank", "HDFC"}, {"icici bank", "ICICI"}, {"axis bank", "Axis"},
        {"federal bank", "Federal Bank"}, {"canara bank", "Canara Bank"}, {"bank of baroda", "Bank of Baroda"}, {"union bank", "Union Bank"}, {"indian bank", "Indian Bank"},
        {"indusind", "IndusInd"}, {"yes bank", "YES Bank"},
    };
    private static final Pattern W_SBI = Pattern.compile("(?<![a-z@])sbi\\b"), W_SLICE = Pattern.compile("(?<![a-z@])slice\\b");

    /** Which bank an account message is from, or empty when nothing says. */
    public static String bankOf(String from, String lowerBody) {
        String f = from == null ? "" : from.toUpperCase(Locale.ROOT).replaceAll("^[A-Z]{2}-", "").replaceAll("[^A-Z0-9]", "");
        for (String[] b : BANK_BY_SENDER) if (f.contains(b[0])) return b[1];
        String t = lowerBody == null ? "" : lowerBody;
        for (String[] b : BANK_BY_WORDS) if (t.contains(b[0])) return b[1];
        if (W_SLICE.matcher(t).find()) return "slice";
        if (W_SBI.matcher(t).find()) return "SBI";
        return "";
    }

    private static String payee(String s) {
        Pattern[] ps = {P_UPIREF, P_AT, P_TO, P_FOR, P_TIME, P_INFO, P_SEMI, P_ON};
        for (Pattern p : ps) {
            Matcher m = p.matcher(s);
            while (m.find()) {
                String w = clean(m.group(1));
                if (w.length() > 0) return w;
            }
        }
        return "";
    }

    private static String refundFrom(String s) {
        Pattern[] ps = {P_AT, P_FROM};
        for (Pattern p : ps) {
            Matcher m = p.matcher(s);
            while (m.find()) {
                // "by transfer from X" names X; "credited for Rs.300" names nobody
                String g = m.group(1).replaceFirst("(?i)^(?:transfer|trf|deposit)\\s+(?:by\\s+transfer\\s+)?from\\s+", "");
                if (g.matches("(?i)^(?:rs\\.?|inr|\u20B9|transfer|trf|deposit)\\b.*") || g.matches("(?i)^(?:a/c|ac|acct|account)\\b.*")) continue;
                String w = clean(g);
                if (w.length() > 0 && !w.matches("(?i).*\\b(?:failed|declined|txn|transaction|upi|refund|reversal|merchant|the)\\b.*")) return w;
            }
        }
        return "";
    }

    static String clean(String raw) {
        String w = raw.trim();
        if (BAD_WHO.matcher(w).find()) return "";
        if (SLASHED.matcher(w).find()) {
            String[] parts = w.split("/");
            String best = "";
            for (String p : parts) { String q = p.trim(); if (HAS_LETTER.matcher(q).find() && !q.matches("(?i)upi|p2m|p2a|p2p|imps|neft|dr|cr|mob|inb") && q.length() >= best.length()) best = q; }
            w = best;
        }
        Matcher vn = VPA_NAME.matcher(w);
        int at = w.indexOf('@');
        if (vn.matches()) w = vn.group(1);
        else if (at > 0) w = w.substring(0, at);
        // "Google for Rs.89.00": the amount repeated after the payee is not part of the name
        w = w.replaceAll("(?i)\\s+for\\s+(?:rs\\.?|inr|\u20B9)\\s*[\\d,.]+.*$", "");
        w = w.replaceAll("(?i)^(?:m/s\\.?|mr\\.?|mrs\\.?|ms\\.?|vpa)\\s+", "").replaceAll("[\\s.,:;\\-_*]+$", "").replaceAll("^[\\s.,:;\\-_*]+", "").replaceAll("\\s+", " ");
        w = w.replaceAll("(?i)\\s+(?:for|via|through|under|towards|using)$", "");
        if (w.length() < 2 || !HAS_LETTER.matcher(w).find()) return "";
        if (BAD_WHO.matcher(w).find()) return "";
        int digits = 0;
        for (int i = 0; i < w.length(); i++) if (Character.isDigit(w.charAt(i))) digits++;
        if (digits >= 6 && digits * 2 >= w.length()) return "";
        if (w.length() > 40) w = w.substring(0, 40).trim();
        if (w.equals(w.toUpperCase(Locale.ROOT)) || w.equals(w.toLowerCase(Locale.ROOT))) w = title(w);
        return w;
    }

    private static String title(String w) {
        StringBuilder sb = new StringBuilder(w.length());
        boolean up = true;
        for (int i = 0; i < w.length(); i++) {
            char ch = w.charAt(i);
            if (Character.isLetter(ch)) { sb.append(up ? Character.toUpperCase(ch) : Character.toLowerCase(ch)); up = false; }
            else { sb.append(ch); up = !(ch == '\'' ); }
        }
        return sb.toString();
    }

    private static String dueDate(String t) {
        Matcher m = DUE_DATE.matcher(t);
        while (m.find()) {
            int d, mo, y;
            try {
                if (m.group(1) != null) { d = Integer.parseInt(m.group(1)); mo = Integer.parseInt(m.group(2)); y = Integer.parseInt(m.group(3)); }
                else { d = Integer.parseInt(m.group(4)); mo = month(m.group(5)); y = Integer.parseInt(m.group(6)); }
            } catch (NumberFormatException e) { continue; }
            if (y < 100) y += 2000;
            if (d < 1 || d > 31 || mo < 1 || mo > 12 || y < 2020 || y > 2099) continue;
            return String.format(Locale.ROOT, "%04d-%02d-%02d", y, mo, d);
        }
        return "";
    }

    private static int month(String m) {
        String[] n = {"jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"};
        for (int i = 0; i < n.length; i++) if (m.startsWith(n[i])) return i + 1;
        return 0;
    }

    static double num(String s) {
        try { return Double.parseDouble(s.replace(",", "")); } catch (NumberFormatException e) { return 0; }
    }

    static String num(double v) {
        long cents = Math.round(v * 100);
        if (cents % 100 == 0) return Long.toString(cents / 100);
        return (cents / 100) + "." + (cents % 100 < 10 ? "0" : "") + (cents % 100);
    }

    static String key(String sender, long ts, String body) {
        long h = 0xcbf29ce484222325L;
        String all = sender + "|" + ts + "|" + body;
        for (int i = 0; i < all.length(); i++) { h ^= all.charAt(i); h *= 0x100000001b3L; }
        return Long.toString(h & Long.MAX_VALUE, 36);
    }

    static String q(String s) {
        StringBuilder sb = new StringBuilder(s.length() + 8).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') sb.append('\\').append(c);
            else if (c == '\n') sb.append("\\n");
            else if (c == '\r') sb.append("\\r");
            else if (c == '\t') sb.append("\\t");
            else if (c < 0x20 || c == 0x2028 || c == 0x2029) sb.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
            else if (c == '<') sb.append("\\u003c");
            else sb.append(c);
        }
        return sb.append('"').toString();
    }
}
