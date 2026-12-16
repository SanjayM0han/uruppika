package app.tillpayday;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Puts the app's own notifications and the widget's label into Malayalam, Hindi or Tamil when the app is set to one of them.
 * The English text is made first, as always, and is matched here whole. Anything not in this list stays in English.
 * Malayalam stands beside each pattern; Hindi and Tamil are lists in the same order.
 * Pure Java, no Android classes, so it runs in tests.
 */
public final class Tx {
    private Tx() {}

    private static final String A = "(-?(?:[₹$€£]|[A-Z]{3}\u00a0)[\\d,]+(?:\\.\\d+)?)";

    /** Whole strings: a pattern, then what it becomes. The more particular ones come first. */
    private static final String[][] WHOLE = {
        // after a payment
        {"^" + A + " left today$", "ഇന്ന് $1 ബാക്കി"},
        {"^" + A + " over today$", "ഇന്നത്തെ പരിധി $1 കടന്നു"},
        {"^" + A + " to (.+) logged$", "$1 · $2 ചേർത്തു"},
        {"^" + A + " paid logged$", "$1 ചേർത്തു"},
        {"^" + A + " to (.+) noted$", "$1 · $2 കുറിച്ചു"},
        {"^" + A + " paid noted$", "$1 കുറിച്ചു"},
        {"^" + A + " to (.+)\\. What was it\\?$", "$1 · $2. ഇത് എന്തായിരുന്നു?"},
        {"^" + A + " paid\\. What was it\\?$", "$1 അടച്ചു. ഇത് എന്തായിരുന്നു?"},
        {"^" + A + " withdrawn\\. Count it as spending\\?$", "$1 പിൻവലിച്ചു. ചെലവായി കൂട്ടണോ?"},
        {"^Kept out of your daily limit, like last time\\.$", "കഴിഞ്ഞ തവണത്തെപ്പോലെ ദിവസ പരിധിയിൽ കൂട്ടിയിട്ടില്ല."},
        {"^(\\d+) payments are waiting\\. Tap to mark it as a spend, a bill or a transfer\\.$", "$1 പേയ്മെന്റുകൾ കാത്തിരിക്കുന്നു. ചെലവോ ബില്ലോ ട്രാൻസ്ഫറോ എന്ന് പറയാൻ ടാപ്പ് ചെയ്യൂ."},
        {"^Tap to mark it as a spend, a bill or a transfer\\.$", "ചെലവോ ബില്ലോ ട്രാൻസ്ഫറോ എന്ന് പറയാൻ ടാപ്പ് ചെയ്യൂ."},
        {"^" + A + " to (.+), logged from (.+)\\.$", "$1 · $2, $3-ൽ നിന്ന് ചേർത്തു."},
        {"^" + A + " paid, logged from (.+)\\.$", "$1, $2-ൽ നിന്ന് ചേർത്തു."},
        // a card bill read from a message
        {"^Card ending (\\d+): " + A + ", due (\\d\\d/\\d\\d)$", "$1-ൽ അവസാനിക്കുന്ന കാർഡ്: $2, അടയ്ക്കേണ്ടത് $3"},
        {"^Card ending (\\d+): " + A + "$", "$1-ൽ അവസാനിക്കുന്ന കാർഡ്: $2"},
        {"^Card bill: " + A + ", due (\\d\\d/\\d\\d)$", "കാർഡ് ബിൽ: $1, അടയ്ക്കേണ്ടത് $2"},
        {"^Card bill: " + A + "$", "കാർഡ് ബിൽ: $1"},
        {"^Tap to add a spend$", "ചെലവ് ചേർക്കാൻ ടാപ്പ് ചെയ്യൂ"},
        {"^Add a spend$", "ചെലവ് ചേർക്കുക"},
        {"^Open the app to set a daily limit$", "ദിവസ പരിധി നൽകാൻ ആപ്പ് തുറക്കൂ"},
        {"^Open Uruppika to track this bill\\.$", "ഈ ബിൽ ശ്രദ്ധിക്കാൻ ഉറുപ്പിക തുറക്കൂ."},
        // the morning reminder
        {"^(\\d+) bills are overdue$", "$1 ബില്ലുകൾ അടയ്ക്കാൻ വൈകി"},
        {"^(\\d+) bills are due today$", "$1 ബില്ലുകൾ ഇന്ന് അടയ്ക്കണം"},
        {"^(\\d+) bills are due tomorrow$", "$1 ബില്ലുകൾ നാളെ അടയ്ക്കണം"},
        {"^(.+) is overdue$", "$1: അടയ്ക്കാൻ വൈകി"},
        {"^(.+) is due today$", "$1: ഇന്ന് അടയ്ക്കണം"},
        {"^(.+) is due tomorrow$", "$1: നാളെ അടയ്ക്കണം"},
        // the evening nudge and the weekly backup
        {"^Nothing logged today$", "ഇന്ന് ഒന്നും ചേർത്തിട്ടില്ല"},
        {"^Add any cash spends, or mark it a no-spend day to keep your streak\\.$", "ക്യാഷ് ചെലവുകൾ ചേർക്കൂ, അല്ലെങ്കിൽ സ്ട്രീക്ക് നിലനിർത്താൻ ചെലവില്ലാത്ത ദിവസമായി അടയാളപ്പെടുത്തൂ."},
        {"^The weekly backup didn't work$", "ആഴ്ചതോറുമുള്ള ബാക്കപ്പ് നടന്നില്ല"},
        // a low balance before bills
        {"^Account (\\S+) has " + A + ", " + A + " is due now$", "അക്കൗണ്ട് $1: $2 മാത്രം; $3 ഇപ്പോൾ അടയ്ക്കണം"},
        {"^Account (\\S+) has " + A + ", " + A + " is due by (.+)$", "അക്കൗണ്ട് $1: $2 മാത്രം; $4-നകം $3 അടയ്ക്കണം"},
        {"^(.+) and (\\d+) more\\. Short by " + A + ", keeping " + A + " in it\\.$", "$1, കൂടാതെ $2 എണ്ണം. അക്കൗണ്ടിൽ $4 നിർത്തിയാൽ $3 കുറവ്."},
        {"^(.+)\\. Short by " + A + ", keeping " + A + " in it\\.$", "$1. അക്കൗണ്ടിൽ $3 നിർത്തിയാൽ $2 കുറവ്."},
        {"^(.+) and (\\d+) more\\. Short by " + A + "\\.$", "$1, കൂടാതെ $2 എണ്ണം. $3 കുറവ്."},
        {"^(.+)\\. Short by " + A + "\\.$", "$1. $2 കുറവ്."},
        // the Sunday summary
        {"^This week: " + A + " across (\\d+) spends?$", "ഈ ആഴ്ച: $1, $2 ചെലവുകൾ"},
        {"^Nothing logged this week$", "ഈ ആഴ്ച ഒന്നും ചേർത്തിട്ടില്ല"},
        {"^Last week was " + A + "\\. Add anything paid in cash so the numbers stay right\\.$", "കഴിഞ്ഞ ആഴ്ച $1. കണക്ക് ശരിയാകാൻ ക്യാഷായി കൊടുത്തതും ചേർക്കൂ."},
        {"^Most went to (.+?)\\. About the same as last week\\.$", "കൂടുതൽ പോയത്: $1. കഴിഞ്ഞ ആഴ്ചയുടെ അത്ര തന്നെ."},
        {"^Most went to (.+?)\\. " + A + " less than last week\\.$", "കൂടുതൽ പോയത്: $1. കഴിഞ്ഞ ആഴ്ചയേക്കാൾ $2 കുറവ്."},
        {"^Most went to (.+?)\\. " + A + " more than last week\\.$", "കൂടുതൽ പോയത്: $1. കഴിഞ്ഞ ആഴ്ചയേക്കാൾ $2 കൂടുതൽ."},
        {"^Most went to (.+?)\\.$", "കൂടുതൽ പോയത്: $1."},
        // a debit told ahead of time, one that bounced, a low balance, a spend in foreign money, a salary that is late
        {"^" + A + " for (.+) will be taken on (.+)$", "$1 · $2: $3-ന് അക്കൗണ്ടിൽ നിന്ന് പോകും"},
        {"^" + A + " will be taken on (.+)$", "$1 $2-ന് അക്കൗണ്ടിൽ നിന്ന് പോകും"},
        {"^" + A + " for (.+) will be taken soon$", "$1 · $2: ഉടൻ അക്കൗണ്ടിൽ നിന്ന് പോകും"},
        {"^" + A + " will be taken soon$", "$1 ഉടൻ അക്കൗണ്ടിൽ നിന്ന് പോകും"},
        {"^A/c ending (\\d+) has " + A + "\\. Add " + A + " before then\\.$", "$1-ൽ അവസാനിക്കുന്ന അക്കൗണ്ടിൽ $2 മാത്രം. അതിനു മുമ്പ് $3 കൂടി ഇടൂ."},
        {"^From A/c ending (\\d+), by itself\\.$", "$1-ൽ അവസാനിക്കുന്ന അക്കൗണ്ടിൽ നിന്ന് തനിയെ പോകും."},
        {"^It comes out by itself\\.$", "അക്കൗണ്ടിൽ നിന്ന് തനിയെ പോകും."},
        {"^" + A + " to (.+) did not go through$", "$1 · $2: പേയ്മെന്റ് നടന്നില്ല"},
        {"^" + A + " did not go through$", "$1: പേയ്മെന്റ് നടന്നില്ല"},
        {"^A/c ending (\\d+)\\. It may be tried again, and the bank may charge for it\\.$", "$1-ൽ അവസാനിക്കുന്ന അക്കൗണ്ട്. വീണ്ടും ശ്രമിച്ചേക്കാം; ബാങ്ക് ഇതിന് ചാർജ് ഈടാക്കിയേക്കാം."},
        {"^It may be tried again, and the bank may charge for it\\.$", "വീണ്ടും ശ്രമിച്ചേക്കാം; ബാങ്ക് ഇതിന് ചാർജ് ഈടാക്കിയേക്കാം."},
        {"^Low balance: " + A + "$", "ബാലൻസ് കുറവ്: $1"},
        {"^A/c ending (\\d+) is under what the bank asks you to keep\\.$", "$1-ൽ അവസാനിക്കുന്ന അക്കൗണ്ടിൽ ബാങ്ക് പറയുന്ന മിനിമം ബാലൻസിലും കുറവാണ്."},
        {"^([A-Z]{3}) ([\\d.,]+) at (.+)$", "$1 $2 · $3"},
        {"^([A-Z]{3}) ([\\d.,]+) spent$", "$1 $2 ചെലവായി"},
        {"^Open Uruppika to say what it was in rupees\\.$", "രൂപയിൽ എത്രയായിരുന്നു എന്ന് പറയാൻ ഉറുപ്പിക തുറക്കൂ."},
        {"^No salary seen yet$", "ശമ്പളം വന്നതായി ഇതുവരെ കണ്ടില്ല"},
        {"^Payday was (.+)\\. Nothing that looks like your salary has come in\\.$", "ശമ്പള ദിവസം $1 ആയിരുന്നു. ശമ്പളം പോലെ തോന്നുന്ന തുകയൊന്നും വന്നിട്ടില്ല."},
        {"^Filed under (.+)$", "$1 എന്ന വിഭാഗത്തിൽ ചേർത്തു"},
        // the widget
        {"^left today$", "ഇന്ന് ബാക്കി"},
        {"^over today$", "പരിധി കടന്നു"},
        {"^left today · (\\d+) to sort$", "ഇന്ന് ബാക്കി · $1 തരംതിരിക്കാൻ"},
        {"^over today · (\\d+) to sort$", "പരിധി കടന്നു · $1 തരംതിരിക്കാൻ"},
        {"^Open the app$", "ആപ്പ് തുറക്കൂ"},
        {"^to set a daily limit$", "ദിവസ പരിധി വയ്ക്കാൻ"},
    };
    /** Parts of the morning reminder's second line, which lists what is due under three heads. */
    private static final String[][] PART = {
        {"Overdue: ", "വൈകിയത്: "}, {"Due today: ", "ഇന്ന്: "}, {"Due tomorrow: ", "നാളെ: "},
    };
    private static final String[] HI = {
        "$1 आज बाकी",
        "आज की सीमा से $1 ज़्यादा",
        "$1 · $2 दर्ज हुआ",
        "$1 दर्ज हुआ",
        "$1 · $2 नोट किया गया",
        "$1 नोट किया गया",
        "$1 · $2। यह क्या था?",
        "$1 चुकाया। यह क्या था?",
        "$1 निकाले गए। इसे खर्च में गिनें?",
        "पिछली बार की तरह रोज़ की सीमा से बाहर रखा गया।",
        "$1 पेमेंट इंतज़ार में हैं। खर्च, बिल या ट्रांसफ़र बताने के लिए टैप करें।",
        "खर्च, बिल या ट्रांसफ़र बताने के लिए टैप करें।",
        "$1 · $2, $3 से दर्ज हुआ।",
        "$1, $2 से दर्ज हुआ।",
        "कार्ड (…$1): $2, देय $3",
        "कार्ड (…$1): $2",
        "कार्ड का बिल: $1, देय $2",
        "कार्ड का बिल: $1",
        "खर्च जोड़ने के लिए टैप करें",
        "खर्च जोड़ें",
        "रोज़ की सीमा तय करने के लिए ऐप खोलें",
        "इस बिल पर नज़र रखने के लिए Uruppika खोलें।",
        "$1 बिलों में देर हो चुकी है",
        "$1 बिल आज देय हैं",
        "$1 बिल कल देय हैं",
        "$1: देर हो चुकी है",
        "$1: आज देय है",
        "$1: कल देय है",
        "आज कुछ दर्ज नहीं हुआ",
        "कोई नकद खर्च हो तो जोड़ें, या सिलसिला बनाए रखने के लिए इसे बिना खर्च का दिन दर्ज करें।",
        "हफ़्ते का बैकअप नहीं हो सका",
        "खाता $1: $2 हैं, $3 अभी देय हैं",
        "खाता $1: $2 हैं, $4 तक $3 देय हैं",
        "$1 और $2 और। $4 खाते में रखने पर $3 की कमी।",
        "$1। $3 खाते में रखने पर $2 की कमी।",
        "$1 और $2 और। $3 की कमी।",
        "$1। $2 की कमी।",
        "इस हफ़्ते: $1, $2 खर्चों में",
        "इस हफ़्ते कुछ दर्ज नहीं हुआ",
        "पिछला हफ़्ता $1 का था। जो नकद चुकाया हो वह जोड़ें, ताकि आँकड़े सही रहें।",
        "सबसे ज़्यादा गया: $1। लगभग पिछले हफ़्ते जितना।",
        "सबसे ज़्यादा गया: $1। पिछले हफ़्ते से $2 कम।",
        "सबसे ज़्यादा गया: $1। पिछले हफ़्ते से $2 ज़्यादा।",
        "सबसे ज़्यादा गया: $1।",
        "$1 · $2: $3 को खाते से कटेगा",
        "$1 $2 को खाते से कटेगा",
        "$1 · $2: जल्द खाते से कटेगा",
        "$1 जल्द खाते से कटेगा",
        "खाते (…$1) में $2 हैं। उससे पहले $3 और डालें।",
        "खाते (…$1) से अपने आप कटेगा।",
        "यह अपने आप कट जाएगा।",
        "$1 · $2: पेमेंट पूरा नहीं हुआ",
        "$1: पेमेंट पूरा नहीं हुआ",
        "खाता (…$1)। इसकी फिर कोशिश हो सकती है, और बैंक शुल्क ले सकता है।",
        "इसकी फिर कोशिश हो सकती है, और बैंक शुल्क ले सकता है।",
        "बैलेंस कम: $1",
        "खाते (…$1) में बैंक के बताए न्यूनतम से कम है।",
        "$1 $2 · $3",
        "$1 $2 खर्च",
        "रुपयों में कितना था, बताने के लिए Uruppika खोलें।",
        "अभी कोई सैलरी नहीं दिखी",
        "सैलरी का दिन $1 था। सैलरी जैसा कुछ नहीं आया।",
        "$1 में रखा गया",
        "आज बाकी",
        "आज ज़्यादा",
        "आज बाकी · $1 छाँटने हैं",
        "आज ज़्यादा · $1 छाँटने हैं",
        "ऐप खोलें",
        "रोज़ की सीमा तय करने के लिए",
    };
    private static final String[] TA = {
        "இன்று $1 மீதம்",
        "இன்றைய வரம்பைவிட $1 கூடுதல்",
        "$1 · $2 பதிவானது",
        "$1 பதிவானது",
        "$1 · $2 குறிக்கப்பட்டது",
        "$1 குறிக்கப்பட்டது",
        "$1 · $2. இது என்ன?",
        "$1 செலுத்தப்பட்டது. இது என்ன?",
        "$1 எடுக்கப்பட்டது. செலவாகக் கணக்கிடவா?",
        "கடந்த முறை போலவே தினசரி வரம்பில் சேர்க்கப்படவில்லை.",
        "$1 பேமெண்ட்கள் காத்திருக்கின்றன. செலவு, பில் அல்லது பரிமாற்றம் என்று குறிக்கத் தட்டவும்.",
        "செலவு, பில் அல்லது பரிமாற்றம் என்று குறிக்கத் தட்டவும்.",
        "$1 · $2, $3-இலிருந்து பதிவானது.",
        "$1, $2-இலிருந்து பதிவானது.",
        "கார்டு (…$1): $2, செலுத்த வேண்டிய நாள் $3",
        "கார்டு (…$1): $2",
        "கார்டு பில்: $1, செலுத்த வேண்டிய நாள் $2",
        "கார்டு பில்: $1",
        "செலவைச் சேர்க்கத் தட்டவும்",
        "செலவைச் சேர்",
        "தினசரி வரம்பை அமைக்கச் செயலியைத் திறக்கவும்",
        "இந்தப் பில்லைக் கண்காணிக்க Uruppika-வைத் திறக்கவும்.",
        "$1 பில்கள் தாமதமாகிவிட்டன",
        "$1 பில்கள் இன்று செலுத்த வேண்டும்",
        "$1 பில்கள் நாளை செலுத்த வேண்டும்",
        "$1: தாமதமாகிவிட்டது",
        "$1: இன்று செலுத்த வேண்டும்",
        "$1: நாளை செலுத்த வேண்டும்",
        "இன்று எதுவும் பதிவாகவில்லை",
        "ரொக்கச் செலவுகள் இருந்தால் சேருங்கள், அல்லது தொடரைத் தக்கவைக்க செலவில்லா நாளாகக் குறியுங்கள்.",
        "வாராந்திரக் காப்புப்பிரதி நடக்கவில்லை",
        "கணக்கு $1: $2 உள்ளது, $3 இப்போது செலுத்த வேண்டும்",
        "கணக்கு $1: $2 உள்ளது, $4-க்குள் $3 செலுத்த வேண்டும்",
        "$1, மேலும் $2. கணக்கில் $4 வைத்தால் $3 பற்றாக்குறை.",
        "$1. கணக்கில் $3 வைத்தால் $2 பற்றாக்குறை.",
        "$1, மேலும் $2. $3 பற்றாக்குறை.",
        "$1. $2 பற்றாக்குறை.",
        "இந்த வாரம்: $1, $2 செலவுகளில்",
        "இந்த வாரம் எதுவும் பதிவாகவில்லை",
        "கடந்த வாரம் $1. எண்கள் சரியாக இருக்க, ரொக்கமாகச் செலுத்தியதைச் சேருங்கள்.",
        "அதிகம் போனது: $1. கடந்த வாரம் அளவே.",
        "அதிகம் போனது: $1. கடந்த வாரத்தைவிட $2 குறைவு.",
        "அதிகம் போனது: $1. கடந்த வாரத்தைவிட $2 அதிகம்.",
        "அதிகம் போனது: $1.",
        "$1 · $2: $3 அன்று கணக்கிலிருந்து எடுக்கப்படும்",
        "$1 $2 அன்று கணக்கிலிருந்து எடுக்கப்படும்",
        "$1 · $2: விரைவில் கணக்கிலிருந்து எடுக்கப்படும்",
        "$1 விரைவில் கணக்கிலிருந்து எடுக்கப்படும்",
        "கணக்கில் (…$1) $2 உள்ளது. அதற்கு முன் $3 சேருங்கள்.",
        "கணக்கிலிருந்து (…$1) தானாக எடுக்கப்படும்.",
        "இது தானாக எடுக்கப்படும்.",
        "$1 · $2: பேமெண்ட் நிறைவேறவில்லை",
        "$1: பேமெண்ட் நிறைவேறவில்லை",
        "கணக்கு (…$1). மீண்டும் முயற்சிக்கப்படலாம்; வங்கி கட்டணம் வசூலிக்கலாம்.",
        "மீண்டும் முயற்சிக்கப்படலாம்; வங்கி கட்டணம் வசூலிக்கலாம்.",
        "இருப்பு குறைவு: $1",
        "கணக்கில் (…$1) வங்கி வைத்திருக்கச் சொல்லும் அளவைவிடக் குறைவாக உள்ளது.",
        "$1 $2 · $3",
        "$1 $2 செலவானது",
        "ரூபாயில் எவ்வளவு என்று சொல்ல Uruppika-வைத் திறக்கவும்.",
        "இன்னும் சம்பளம் எதுவும் தெரியவில்லை",
        "சம்பள நாள் $1. சம்பளம் போல எதுவும் வரவில்லை.",
        "$1 என்பதன் கீழ் வைக்கப்பட்டது",
        "இன்று மீதம்",
        "இன்று கூடுதல்",
        "இன்று மீதம் · $1 வகைப்படுத்த",
        "இன்று கூடுதல் · $1 வகைப்படுத்த",
        "செயலியைத் திற",
        "தினசரி வரம்பை அமைக்க",
    };
    private static final String[][] PART_HI = {{"Overdue: ", "देर हो चुकी: "}, {"Due today: ", "आज: "}, {"Due tomorrow: ", "कल: "}};
    private static final String[][] PART_TA = {{"Overdue: ", "தாமதம்: "}, {"Due today: ", "இன்று: "}, {"Due tomorrow: ", "நாளை: "}};
    private static final Pattern[] RE = new Pattern[WHOLE.length];
    static { for (int i = 0; i < WHOLE.length; i++) RE[i] = Pattern.compile(WHOLE[i][0]); }

    /** The Malayalam for one notification title or text, or the text unchanged when it is not known. */
    public static String ml(String s) { return in(s, null, PART); }

    /** How many notification texts each language must have wording for. */
    public static int[] counts() { return new int[] {WHOLE.length, HI.length, TA.length}; }

    private static String in(String s, String[] words, String[][] parts) {
        if (s == null || s.isEmpty()) return s;
        for (int i = 0; i < RE.length; i++) {
            Matcher m = RE[i].matcher(s);
            if (m.matches()) {
                String out = words == null ? WHOLE[i][1] : i < words.length ? words[i] : s;
                for (int g = m.groupCount(); g >= 1; g--) out = out.replace("$" + g, m.group(g) == null ? "" : m.group(g));
                return out;
            }
        }
        String out = s;
        for (String[] p : parts) out = out.replace(p[0], p[1]);
        return out;
    }

    /** In the language the app is set to. */
    public static String say(Logic.Status s, String text) {
        if (s == null) return text;
        if ("ml".equals(s.lang)) return ml(text);
        if ("hi".equals(s.lang)) return dates(in(text, HI, PART_HI), MON_HI, DOW_HI);
        if ("ta".equals(s.lang)) return dates(in(text, TA, PART_TA), MON_TA, DOW_TA);
        return text;
    }

    private static final String MONS = "JanFebMarAprMayJunJulAugSepOctNovDec", DOWS = "MonTueWedThuFriSatSun";
    private static final String[] MON_HI = {"जन", "फ़र", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अग", "सितं", "अक्टू", "नवं", "दिसं"};
    private static final String[] DOW_HI = {"सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "रवि"};
    private static final String[] MON_TA = {"ஜன", "பிப்", "மார்ச்", "ஏப்", "மே", "ஜூன்", "ஜூலை", "ஆக", "செப்", "அக்", "நவ", "டிச"};
    private static final String[] DOW_TA = {"திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி", "ஞாயிறு"};
    private static final Pattern DATE = Pattern.compile("\\b(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun) )?(\\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\\b");

    /** A day and month written the English way, such as 5 Dec or Mon 7 Dec, the way the page writes it in that language. */
    private static String dates(String s, String[] mon, String[] dow) {
        if (s == null || s.indexOf(' ') < 0) return s;
        Matcher m = DATE.matcher(s);
        StringBuffer b = new StringBuffer();
        while (m.find()) {
            String d = m.group(2) + " " + mon[MONS.indexOf(m.group(3)) / 3];
            if (m.group(1) != null) d += ", " + dow[DOWS.indexOf(m.group(1)) / 3];
            m.appendReplacement(b, Matcher.quoteReplacement(d));
        }
        m.appendTail(b);
        return b.toString();
    }
}
