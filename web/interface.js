/* The overview and the tool directory share the ledger, actions and shortcut
   list with the other pages. Navigation state is deliberately session-only. */
let editorOpen = false, activeGroup = '';
const openFolds = new Set();
const uiWords = {
  "Overdue bills stay overdue":["വൈകിയ ബില്ലുകൾ വൈകിയതായി തന്നെ കാണിക്കും", "बकाया बिल बकाया ही दिखेंगे", "தாமதமான பில்கள் தாமதமாகவே காட்டப்படும்"],
  "A bill left unpaid no longer looks on time when a new month begins. It stays overdue until you mark it paid.":["അടയ്ക്കാത്ത ബിൽ പുതിയ മാസം തുടങ്ങുമ്പോൾ ഇനി സമയത്തിനുള്ളതായി കാണിക്കില്ല. അടച്ചതായി കുറിക്കുന്നതുവരെ അത് വൈകിയതായി തന്നെ നിൽക്കും.", "बिना चुकाया बिल नया महीना शुरू होने पर अब समय पर नहीं दिखेगा। जब तक आप उसे चुकाया दर्ज न करें, वह बकाया ही रहेगा।", "செலுத்தப்படாத பில் புதிய மாதம் தொடங்கும்போது இனி சரியான நேரத்தில் இருப்பதாகக் காட்டாது. செலுத்தியதாகக் குறிக்கும் வரை அது தாமதமாகவே இருக்கும்."],
  "Sums read more carefully":["കണക്കുകൾ കൂടുതൽ കൃത്യമായി", "हिसाब अब ज़्यादा सटीक", "கணக்குகள் இன்னும் துல்லியமாக"],
  "Receipt totals, other currencies, payments counted twice and cashback checks are handled more carefully.":["രസീതിലെ ആകെ തുക, മറ്റ് കറൻസികൾ, രണ്ടുതവണ എണ്ണിയ പേയ്മെന്റുകൾ, ക്യാഷ്ബാക്ക് പരിശോധന എന്നിവ കൂടുതൽ ശ്രദ്ധയോടെ കൈകാര്യം ചെയ്യുന്നു.", "रसीद का कुल, दूसरी मुद्राएँ, दो बार गिने गए भुगतान और कैशबैक की जाँच अब ज़्यादा सावधानी से होती है।", "ரசீது மொத்தம், பிற நாணயங்கள், இருமுறை எண்ணப்பட்ட கட்டணங்கள், கேஷ்பேக் சரிபார்ப்பு ஆகியவை இன்னும் கவனமாகக் கையாளப்படுகின்றன."],
  "Smaller fixes":["ചെറിയ തിരുത്തലുകൾ", "छोटे सुधार", "சிறிய திருத்தங்கள்"],
  "Repeating spends, hidden amounts, larger text on small phones and very long names.":["ആവർത്തിക്കുന്ന ചെലവുകൾ, മറച്ച തുകകൾ, ചെറിയ ഫോണുകളിലെ വലിയ അക്ഷരങ്ങൾ, വളരെ നീണ്ട പേരുകൾ.", "दोहराने वाले खर्च, छिपी रकम, छोटे फ़ोन पर बड़े अक्षर और बहुत लंबे नाम।", "திரும்ப வரும் செலவுகள், மறைக்கப்பட்ட தொகைகள், சிறிய போன்களில் பெரிய எழுத்து, மிக நீண்ட பெயர்கள்."],
  "Overdue bills stay overdue, and a round of fixes.":["വൈകിയ ബില്ലുകൾ വൈകിയതായി തന്നെ കാണിക്കും; കൂടെ കുറെ തിരുത്തലുകളും.", "बकाया बिल बकाया ही दिखेंगे, और कई सुधार।", "தாமதமான பில்கள் தாமதமாகவே காட்டப்படும்; மேலும் பல திருத்தங்கள்."],
  "That is a very large amount. Tap again if it is right.":["ഇത് വളരെ വലിയ തുകയാണ്. ശരിയാണെങ്കിൽ ഒന്നുകൂടി തൊടൂ.", "यह बहुत बड़ी रकम है। सही है तो दोबारा दबाएँ।", "இது மிகப் பெரிய தொகை. சரியென்றால் மீண்டும் தட்டவும்."],
  "Left empty, your own salary is used.":["ഒന്നും നൽകിയില്ലെങ്കിൽ നിങ്ങളുടെ ശമ്പളം തന്നെ കണക്കാക്കും.", "खाली छोड़ने पर आपका अपना वेतन लिया जाएगा।", "காலியாக விட்டால் உங்கள் சம்பளமே கணக்கில் எடுக்கப்படும்."],
  "Change landscape":["ദൃശ്യം മാറ്റുക", "नज़ारा बदलें", "காட்சியை மாற்றவும்"],
  "Paddy fields":["നെൽവയലുകൾ", "धान के खेत", "நெல் வயல்கள்"],
  "Waterfalls":["വെള്ളച്ചാട്ടം", "झरने", "நீர்வீழ்ச்சிகள்"],
  "Forest trails":["വനപാതകൾ", "जंगल के रास्ते", "வனப் பாதைகள்"],
  "Change daily":["ദിവസവും മാറ്റുക", "रोज़ बदलें", "தினமும் மாற்றவும்"],
  "Today's landscape":["ഇന്നത്തെ ദൃശ്യം", "आज का नज़ारा", "இன்றைய காட்சி"],
  "Choose a fixed landscape or let it change each day. Every scene reflects the money left today.":["ഒരു ദൃശ്യം തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ ദിവസവും മാറ്റുക. ഓരോ ദൃശ്യവും ഇന്നത്തെ ബാക്കിയുള്ള പണത്തെ പ്രതിഫലിപ്പിക്കുന്നു.", "एक नज़ारा चुनें या उसे हर दिन बदलने दें। हर नज़ारा आज बचे पैसे को दर्शाता है।", "ஒரு காட்சியைத் தேர்ந்தெடுக்கவும் அல்லது தினமும் மாற விடவும். ஒவ்வொரு காட்சியும் இன்று மீதமுள்ள பணத்தைக் காட்டுகிறது."],
  "More living landscapes":["കൂടുതൽ ജീവിക്കുന്ന ദൃശ്യങ്ങൾ", "और जीवंत नज़ारे", "மேலும் உயிரோட்டமான காட்சிகள்"],
  "Pick a landscape directly from Home, or let the scenery change every day.":["ഹോമിൽ നിന്ന് നേരിട്ട് ദൃശ്യം തിരഞ്ഞെടുക്കുക, അല്ലെങ്കിൽ ദിവസവും ദൃശ്യം മാറട്ടെ.", "होम से सीधे नज़ारा चुनें या उसे हर दिन बदलने दें।", "முகப்பிலிருந்து நேரடியாகக் காட்சியைத் தேர்ந்தெடுக்கவும் அல்லது தினமும் காட்சி மாற விடவும்."],

  "Smoother performance":["കൂടുതൽ സുഗമമായ പ്രവർത്തനം", "ज़्यादा सुचारु प्रदर्शन", "மேலும் சீரான செயல்திறன்"],
  "Less repeated work on Home, during scrolling and when alerts arrive.":["ഹോമിലും സ്ക്രോൾ ചെയ്യുമ്പോഴും അറിയിപ്പുകൾ വരുമ്പോഴും ആവർത്തിക്കുന്ന പ്രവർത്തനങ്ങൾ കുറച്ചു.", "होम पर, स्क्रॉल करते समय और अलर्ट आने पर कम दोहराया जाने वाला काम।", "முகப்பிலும், ஸ்க்ரோல் செய்யும்போதும், விழிப்பூட்டல்கள் வரும்போதும் மீண்டும் செய்யப்படும் பணிகள் குறைவு."],
  "Release readiness":["റിലീസിനുള്ള തയ്യാറെടുപ്പ്", "रिलीज़ की तैयारी", "வெளியீட்டுக்கான தயார்நிலை"],
  "Safer backups, consistent version information and landscape accessibility.":["സുരക്ഷിത ബാക്കപ്പുകൾ, ശരിയായ പതിപ്പ് വിവരങ്ങൾ, ദൃശ്യങ്ങളുടെ ഉപയോഗസൗകര്യം.", "सुरक्षित बैकअप, सही संस्करण जानकारी और नज़ारों की सुगम्यता।", "பாதுகாப்பான காப்புகள், சரியான பதிப்புத் தகவல் மற்றும் காட்சிகளின் அணுகல்தன்மை."],
  "Backwaters":["കായൽ", "बैकवाटर्स", "உப்பங்கழி"],
  "Tea hills":["തേയില മലകൾ", "चाय की पहाड़ियाँ", "தேயிலை மலைகள்"],
  "Coastline":["കടൽത്തീരം", "समुद्र तट", "கடற்கரை"],
  "Choose your landscape":["നിങ്ങളുടെ ദൃശ്യം തിരഞ്ഞെടുക്കുക", "अपना नज़ारा चुनें", "உங்கள் காட்சியைத் தேர்ந்தெடுக்கவும்"],
  "Choose a Kerala landscape in Customize Home.":["ഹോം ക്രമീകരണത്തിൽ കേരളത്തിന്റെ ഒരു ദൃശ്യം തിരഞ്ഞെടുക്കുക.", "होम कस्टमाइज़ में केरल का नज़ारा चुनें।", "முகப்பைத் தனிப்பயனாக்குவதில் கேரளக் காட்சியைத் தேர்வுசெய்யவும்."],
  "Storage reliability":["സംഭരണ വിശ്വാസ്യത", "स्टोरेज की विश्वसनीयता", "சேமிப்பக நம்பகத்தன்மை"],
  "Safer ledger writes, recovery checks and backup password changes.":["സുരക്ഷിത രേഖസംഭരണം, വീണ്ടെടുക്കൽ പരിശോധന, ബാക്കപ്പ് പാസ്‌വേഡ് മാറ്റങ്ങൾ.", "सुरक्षित बही लेखन, रिकवरी जाँच और बैकअप पासवर्ड बदलाव।", "பாதுகாப்பான பதிவேடு எழுதுதல், மீட்புச் சோதனைகள் மற்றும் காப்புப் பிரதி கடவுச்சொல் மாற்றங்கள்."],
  "Living landscape":["ജീവിക്കുന്ന കായൽദൃശ്യം", "जीवंत नज़ारा", "உயிரோட்டமான காட்சி"],
  "The scenery and sun become smaller as daily money is used.":["ദിവസത്തെ പണം ചെലവാകുമ്പോൾ കാഴ്ചയും സൂര്യനും ചെറുതാകും.", "दैनिक पैसे खर्च होने पर नज़ारा और सूरज छोटे होते हैं।", "தினசரிப் பணம் செலவாகும்போது காட்சியும் சூரியனும் சிறிதாகும்."],
  "Spending outlook":["ചെലവ് പ്രവചനം", "खर्च का अनुमान", "செலவுக் கணிப்பு"],
  "Estimates based on sufficiently recorded days, calculated on your device.":["മതിയായ ദിവസങ്ങളിലെ രേഖകൾ ഉപയോഗിച്ച് ഫോണിൽ കണക്കാക്കുന്ന പ്രവചനം.", "पर्याप्त दर्ज दिनों के आधार पर फ़ोन पर निकाला गया अनुमान।", "போதிய பதிவு நாட்களின் அடிப்படையில் சாதனத்தில் கணக்கிடப்படும் மதிப்பீடு."],
  "Based on recorded days":["രേഖപ്പെടുത്തിയ ദിവസങ്ങൾ അനുസരിച്ച്", "दर्ज दिनों के आधार पर", "பதிவு செய்த நாட்களின் அடிப்படையில்"],
  "Needs more recorded days":["കൂടുതൽ ദിവസങ്ങൾ രേഖപ്പെടുത്തണം", "और दिन दर्ज करें", "மேலும் நாட்களைப் பதிவு செய்யவும்"],
  "per day":["ഒരു ദിവസം", "प्रति दिन", "ஒரு நாளுக்கு"],
  "Spending pace may exceed allowance":["ചെലവ് അനുവദിച്ച തുകയേക്കാൾ കൂടാം", "खर्च बजट से बढ़ सकता है", "செலவு வரம்பை மீறலாம்"],
  "An estimate of daily spending, not your bank balance or guaranteed savings.":["ദിവസച്ചെലവിന്റെ ഏകദേശ കണക്ക്; ബാങ്ക് ബാലൻസോ ഉറപ്പായ സമ്പാദ്യമോ അല്ല.", "यह दैनिक खर्च का अनुमान है, बैंक बैलेंस या बचत की गारंटी नहीं।", "தினசரிச் செலவின் மதிப்பீடு; வங்கி இருப்போ உறுதியான சேமிப்போ அல்ல."],
  "Recorded days (last 14)":["രേഖപ്പെടുത്തിയ ദിവസങ്ങൾ (കഴിഞ്ഞ 14)", "दर्ज दिन (पिछले 14)", "பதிவு நாட்கள் (கடந்த 14)"],
  "Recorded days in this cycle":["ഈ കാലയളവിൽ രേഖപ്പെടുത്തിയ ദിവസങ്ങൾ", "इस चक्र में दर्ज दिन", "இந்தச் சுழற்சியில் பதிவு நாட்கள்"],
  "Estimated spending before payday":["ശമ്പളദിവസത്തിന് മുമ്പുള്ള ഏകദേശ ചെലവ്", "वेतन दिवस से पहले अनुमानित खर्च", "சம்பள நாளுக்கு முன் மதிப்பிடப்பட்ட செலவு"],
  "Average recorded day":["രേഖപ്പെടുത്തിയ ദിവസത്തെ ശരാശരി", "दर्ज दिन का औसत", "பதிவு நாள் சராசரி"],
  "Recorded so far":["ഇതുവരെ രേഖപ്പെടുത്തിയത്", "अब तक दर्ज", "இதுவரை பதிவு"],
  "Salary plan spending allowance":["ശമ്പളപദ്ധതിയിലെ ചെലവ് വിഹിതം", "वेतन योजना का खर्च बजट", "சம்பளத் திட்ட செலவு ஒதுக்கீடு"],
  "Combined daily limits":["ആകെ ദിവസപരിധി", "कुल दैनिक सीमाएँ", "மொத்த தினசரி வரம்புகள்"],
  "Estimated over allowance":["അനുവദിച്ച തുകയിൽ അധികം (ഏകദേശം)", "बजट से अनुमानित अधिक", "வரம்புக்கு மேல் மதிப்பீடு"],
  "Estimated unused allowance":["ഏകദേശം ബാക്കിവരുന്ന വിഹിതം", "अनुमानित बचा बजट", "மதிப்பிடப்பட்ட மீதி ஒதுக்கீடு"],
  "Last 7 vs previous 7 complete days":["കഴിഞ്ഞ 7 പൂർണ്ണ ദിവസം മുൻ 7 ദിവസവുമായി", "पिछले 7 बनाम उससे पहले के 7 पूरे दिन", "கடந்த 7 மற்றும் முந்தைய 7 முழு நாட்கள்"],
  "Assumes the recorded daily pace continues. Missing or unlogged expenses can change the result; bills, transfers and held payments are excluded.":["ഇതേ ചെലവുരീതി തുടരുമെന്ന അനുമാനം. രേഖപ്പെടുത്താത്ത ചെലവ് കണക്ക് മാറ്റാം; ബില്ലുകളും കൈമാറ്റങ്ങളും തീർപ്പാക്കാത്ത പേയ്‌മെന്റുകളും ഉൾപ്പെടുത്തിയിട്ടില്ല.", "दर्ज दैनिक खर्च जारी रहने का अनुमान। छूटे खर्च परिणाम बदल सकते हैं; बिल, ट्रांसफ़र और लंबित भुगतान शामिल नहीं हैं।", "பதிவு வேகம் தொடரும் என்ற கணிப்பு. பதிவாகாத செலவுகள் முடிவை மாற்றலாம்; பில்கள், பரிமாற்றங்கள், நிலுவைப் பணங்கள் சேர்க்கப்படவில்லை."],
  "Not enough history for a reliable estimate":["വിശ്വസനീയമായ കണക്കിന് മതിയായ രേഖകളില്ല", "विश्वसनीय अनुमान के लिए पर्याप्त रिकॉर्ड नहीं", "நம்பகமான கணிப்புக்குப் போதிய பதிவுகள் இல்லை"],
  "Log spending or mark no-spend days. At least 12 of the last 14 days (6 in each week) and 80% of elapsed cycle days are needed.":["ചെലവ് ചേർക്കുക അല്ലെങ്കിൽ ചെലവില്ലാത്ത ദിവസങ്ങൾ അടയാളപ്പെടുത്തുക. കഴിഞ്ഞ 14-ൽ 12 ദിവസവും (ഓരോ ആഴ്ചയിലും 6) കാലയളവിലെ കഴിഞ്ഞ ദിവസങ്ങളിൽ 80% ഉം വേണം.", "खर्च दर्ज करें या बिना खर्च के दिन चिह्नित करें। पिछले 14 में कम से कम 12 दिन (हर सप्ताह 6) और चक्र के बीते दिनों के 80% चाहिए।", "செலவைப் பதிவு செய்யவும் அல்லது செலவில்லா நாட்களைக் குறிக்கவும். கடந்த 14இல் 12 (வாரத்திற்கு 6), சுழற்சியில் கடந்த நாட்களில் 80% தேவை."],
  "View spending":["ചെലവ് കാണുക", "खर्च देखें", "செலவைக் காண்க"],

  "Relevant reminders":["പ്രസക്തമായ ഓർമ്മപ്പെടുത്തലുകൾ", "ज़रूरी याद दिलाने वाले संकेत", "தொடர்புடைய நினைவூட்டல்கள்"],
  "Suggested tools":["നിർദ്ദേശിക്കുന്ന ഉപകരണങ്ങൾ", "सुझाए गए टूल", "பரிந்துரைக்கப்பட்ட கருவிகள்"],
  "Personalise Home":["ഹോം വ്യക്തിഗതമാക്കുക", "होम को अपने अनुसार बनाएँ", "முகப்பைத் தனிப்பயனாக்கு"],
  "Show one timely payment, payday or spending reminder.":["പണമടയ്ക്കൽ, ശമ്പളദിവസം, ചെലവ് എന്നിവയ്ക്കുള്ള സമയോചിതമായ ഒരു ഓർമ്മപ്പെടുത്തൽ കാണിക്കുക.", "भुगतान, वेतन दिवस या खर्च का एक समय पर संकेत दिखाएँ।", "கட்டணம், சம்பள நாள் அல்லது செலவு குறித்த ஒரு சரியான நேர நினைவூட்டலைக் காட்டு."],
  "Use recent tool opens and relevant records. Learning stays on this device.":["അടുത്തിടെ തുറന്ന ഉപകരണങ്ങളും പ്രസക്തമായ രേഖകളും ഉപയോഗിക്കുക. ഉപയോഗവിവരം ഈ ഉപകരണത്തിൽ മാത്രം സൂക്ഷിക്കും.", "हाल में खोले गए टूल और संबंधित रिकॉर्ड इस्तेमाल करें। सीखने का डेटा इसी डिवाइस पर रहता है।", "சமீபத்தில் திறந்த கருவிகளையும் தொடர்புடைய பதிவுகளையும் பயன்படுத்து. கற்றல் இந்தச் சாதனத்திலேயே இருக்கும்."],
  "Clear learned shortcuts":["പഠിച്ച കുറുക്കുവഴികൾ മായ്ക്കുക", "सीखे हुए शॉर्टकट मिटाएँ", "கற்ற குறுக்குவழிகளை அழி"],
  "Learned shortcuts cleared.":["പഠിച്ച കുറുക്കുവഴികൾ മായ്ച്ചു.", "सीखे हुए शॉर्टकट मिट गए।", "கற்ற குறுக்குவழிகள் அழிக்கப்பட்டன."],
  "Used on recent days":["അടുത്ത ദിവസങ്ങളിൽ ഉപയോഗിച്ചത്", "हाल के दिनों में इस्तेमाल किया", "சமீப நாட்களில் பயன்படுத்தப்பட்டது"],
  "Relevant to your records":["നിങ്ങളുടെ രേഖകൾക്ക് പ്രസക്തം", "आपके रिकॉर्ड से संबंधित", "உங்கள் பதிவுகளுடன் தொடர்புடையது"],
  "Payment needs attention":["പണമടയ്ക്കൽ ശ്രദ്ധിക്കണം", "भुगतान पर ध्यान दें", "கட்டணத்தைக் கவனிக்க வேண்டும்"],
  "Estimated card payment":["കണക്കാക്കിയ കാർഡ് അടവ്", "अनुमानित कार्ड भुगतान", "மதிப்பிடப்பட்ட அட்டைக் கட்டணம்"],
  "Savings contribution":["സമ്പാദ്യത്തിലേക്കുള്ള തുക", "बचत में योगदान", "சேமிப்புக்கான பங்களிப்பு"],
  "Scheduled automatic payment":["നിശ്ചയിച്ച സ്വയമേവയുള്ള അടവ്", "निर्धारित स्वचालित भुगतान", "திட்டமிட்ட தானியங்கு கட்டணம்"],
  "Recorded spending exceeds today’s limit":["രേഖപ്പെടുത്തിയ ചെലവ് ഇന്നത്തെ പരിധി കടന്നു", "दर्ज खर्च आज की सीमा से अधिक है", "பதிவு செய்த செலவு இன்றைய வரம்பை மீறியது"],
  "Review recovery options":["ബജറ്റ് വീണ്ടെടുക്കാനുള്ള വഴികൾ", "बजट सुधार के विकल्प देखें", "பட்ஜெட்டை மீட்கும் வழிகளைப் பார்"],
  "Scheduled payday":["നിശ്ചയിച്ച ശമ്പളദിവസം", "निर्धारित वेतन दिवस", "திட்டமிட்ட சம்பள நாள்"],
  "Review salary plan":["ശമ്പള പദ്ധതി പരിശോധിക്കുക", "वेतन योजना देखें", "சம்பளத் திட்டத்தைப் பாருங்கள்"],
  "Past expected date":["പ്രതീക്ഷിച്ച തീയതി കഴിഞ്ഞു", "अपेक्षित तारीख बीत गई", "எதிர்பார்த்த தேதி கடந்தது"],
  "Expected today":["ഇന്ന് പ്രതീക്ഷിക്കുന്നു", "आज अपेक्षित है", "இன்று எதிர்பார்க்கப்படுகிறது"],
  "A more relevant Home, personalised shortcuts and faster tools.":["കൂടുതൽ പ്രസക്തമായ ഹോം, വ്യക്തിഗത കുറുക്കുവഴികൾ, വേഗത്തിലുള്ള ഉപകരണങ്ങൾ.", "अधिक उपयोगी होम, व्यक्तिगत शॉर्टकट और तेज़ टूल।", "மிகவும் பொருத்தமான முகப்பு, தனிப்பயன் குறுக்குவழிகள், வேகமான கருவிகள்."],
  "Faster dashboards":["വേഗത്തിലുള്ള ഡാഷ്ബോർഡുകൾ", "तेज़ डैशबोर्ड", "வேகமான முகப்புப் பலகைகள்"],
  "Less repeated calculation when opening screens.":["സ്ക്രീനുകൾ തുറക്കുമ്പോൾ ആവർത്തിച്ചുള്ള കണക്കുകൂട്ടൽ കുറയ്ക്കുന്നു.", "स्क्रीन खोलते समय कम दोहराव वाली गणना।", "திரைகளைத் திறக்கும்போது மீண்டும் செய்யும் கணக்கீடுகள் குறையும்."],

  "Annual spending recap":["വാർഷിക ചെലവ് അവലോകനം", "वार्षिक खर्च की झलक", "ஆண்டு செலவுச் சுருக்கம்"],
  "Explore your recorded year in spending":["വർഷത്തിൽ രേഖപ്പെടുത്തിയ ചെലവുകൾ നോക്കൂ", "साल भर के दर्ज खर्च देखें", "ஆண்டில் பதிவு செய்த செலவுகளைப் பாருங்கள்"],
  "Your year in spending":["ഈ വർഷത്തെ ചെലവുകൾ", "आपके साल के खर्च", "இந்த ஆண்டின் உங்கள் செலவுகள்"],
  "Your recorded highlights":["രേഖപ്പെടുത്തിയ പ്രധാന വിവരങ്ങൾ", "दर्ज खर्च की झलकियाँ", "பதிவு செய்த செலவின் சிறப்புகள்"],
  "Recorded daily spending":["രേഖപ്പെടുത്തിയ ദൈനംദിന ചെലവ്", "दर्ज दैनिक खर्च", "பதிவு செய்த தினசரிச் செலவு"],
  "Months with spends":["ചെലവ് രേഖപ്പെടുത്തിയ മാസങ്ങൾ", "खर्च दर्ज वाले महीने", "செலவு பதிவு செய்த மாதங்கள்"],
  "Days with spends":["ചെലവ് രേഖപ്പെടുത്തിയ ദിവസങ്ങൾ", "खर्च दर्ज वाले दिन", "செலவு பதிவு செய்த நாட்கள்"],
  "No recorded spends":["ചെലവ് രേഖപ്പെടുത്തിയിട്ടില്ല", "कोई दर्ज खर्च नहीं", "செலவு பதிவு இல்லை"],
  "No recorded spends in this year yet.":["ഈ വർഷം ചെലവുകൾ ഇതുവരെ രേഖപ്പെടുത്തിയിട്ടില്ല.", "इस साल अभी कोई खर्च दर्ज नहीं है।", "இந்த ஆண்டில் இன்னும் செலவு பதிவு இல்லை."],
  "Tap a month to see its recorded spends.":["മാസത്തിൽ തൊട്ട് രേഖപ്പെടുത്തിയ ചെലവുകൾ കാണാം.", "दर्ज खर्च देखने के लिए महीने पर टैप करें।", "பதிவு செய்த செலவுகளைக் காண மாதத்தைத் தட்டவும்."],
  "Months without logs are not zero-spend months.":["രേഖകളില്ലാത്ത മാസങ്ങൾ ചെലവില്ലാത്ത മാസങ്ങളല്ല.", "बिना रिकॉर्ड वाले महीने शून्य खर्च वाले नहीं हैं।", "பதிவில்லாத மாதங்கள் செலவில்லாத மாதங்கள் அல்ல."],
  "Tap a category to explore its spends.":["വിഭാഗത്തിൽ തൊട്ട് ചെലവുകൾ കാണാം.", "खर्च देखने के लिए श्रेणी पर टैप करें।", "செலவுகளைக் காண வகையைத் தட்டவும்."],
  "Average per recorded spending day":["രേഖപ്പെടുത്തിയ ചെലവ് ദിവസത്തിലെ ശരാശരി", "दर्ज खर्च वाले दिन का औसत", "செலவு பதிவு செய்த நாளின் சராசரி"],
  "Largest recorded spend":["രേഖപ്പെടുത്തിയ ഏറ്റവും വലിയ ചെലവ്", "सबसे बड़ा दर्ज खर्च", "பதிவு செய்த மிகப்பெரிய செலவு"],
  "View largest spend":["ഏറ്റവും വലിയ ചെലവ് കാണുക", "सबसे बड़ा खर्च देखें", "மிகப்பெரிய செலவைக் காண்"],
  "Based only on recorded daily spends; incomplete logs do not represent all spending.":["രേഖപ്പെടുത്തിയ ദൈനംദിന ചെലവുകൾ മാത്രം; അപൂർണ്ണ രേഖകൾ എല്ലാ ചെലവുകളും കാണിക്കില്ല.", "केवल दर्ज दैनिक खर्च पर आधारित; अधूरे रिकॉर्ड सभी खर्च नहीं दर्शाते।", "பதிவு செய்த தினசரிச் செலவு மட்டும்; முழுமையற்ற பதிவுகள் அனைத்துச் செலவுகளையும் காட்டாது."],
  "Previous page":["മുൻ പേജ്", "पिछला पृष्ठ", "முந்தைய பக்கம்"],
  "Next page":["അടുത്ത പേജ്", "अगला पृष्ठ", "அடுத்த பக்கம்"],
  "Year report card":["വാർഷിക റിപ്പോർട്ട് കാർഡ്", "वार्षिक रिपोर्ट कार्ड", "ஆண்டு அறிக்கை அட்டை"],
  "Back to recap":["അവലോകനത്തിലേക്ക് മടങ്ങുക", "झलक पर लौटें", "சுருக்கத்திற்குத் திரும்பு"],
  "Account overview":["അക്കൗണ്ടുകൾ ഒറ്റനോട്ടത്തിൽ", "खातों का सार", "கணக்குகளின் சுருக்கம்"],
  "Previous account":["മുൻ അക്കൗണ്ട്", "पिछला खाता", "முந்தைய கணக்கு"],
  "Next account":["അടുത്ത അക്കൗണ്ട്", "अगला खाता", "அடுத்த கணக்கு"],
  "Credit card · recorded used":["ക്രെഡിറ്റ് കാർഡ് · രേഖപ്പെടുത്തിയ ഉപയോഗം", "क्रेडिट कार्ड · दर्ज उपयोग", "கடன் அட்டை · பதிவு செய்த பயன்பாடு"],
  "View details":["വിവരങ്ങൾ കാണുക", "विवरण देखें", "விவரங்களைக் காண்"],
  "Interaction and accessibility":["ഉപയോഗവും പ്രവേശനക്ഷമതയും", "इंटरैक्शन और सुलभता", "இயக்கமும் அணுகல்தன்மையும்"],
  "Reduce motion":["ചലനങ്ങൾ കുറയ്ക്കുക", "एनिमेशन कम करें", "அசைவைக் குறை"],
  "Respect your preference for fewer animations.":["ആനിമേഷനുകൾ കുറച്ച് കാണിക്കുക.", "कम एनिमेशन दिखाएँ।", "குறைவான அசைவூட்டங்களைக் காட்டு."],
  "Haptic feedback":["സ്പർശ പ്രതികരണം", "स्पर्श प्रतिक्रिया", "தொடு அதிர்வு"],
  "Touch feedback on supported phones.":["പിന്തുണയുള്ള ഫോണുകളിൽ സ്പർശ പ്രതികരണം.", "समर्थित फ़ोन पर स्पर्श प्रतिक्रिया।", "ஆதரிக்கப்படும் கைபேசிகளில் தொடு அதிர்வு."],
  "One-handed mode":["ഒറ്റക്കൈ ഉപയോഗം", "एक हाथ से इस्तेमाल", "ஒரு கை முறை"],
  "Keep quick actions within reach when scrolling Home.":["ഹോം സ്ക്രോൾ ചെയ്യുമ്പോഴും വേഗത്തിലുള്ള പ്രവർത്തനങ്ങൾ വിരൽത്തുമ്പിൽ.", "होम स्क्रॉल करते समय त्वरित क्रियाएँ पास रखें।", "முகப்பை உருட்டும்போது விரைவுச் செயல்களை அருகில் வைத்திரு."],
  "Use regular spacing":["സാധാരണ വിടവ്", "सामान्य दूरी रखें", "வழக்கமான இடைவெளி"],
  "Use compact spacing":["കുറഞ്ഞ വിടവ്", "कम दूरी रखें", "குறைந்த இடைவெளி"],
  "Explore annual spending, swipe accounts and customize interactions.":["വാർഷിക ചെലവ് കാണുക, അക്കൗണ്ടുകൾ സ്വൈപ്പ് ചെയ്യുക, ഉപയോഗം ക്രമീകരിക്കുക.", "वार्षिक खर्च देखें, खाते स्वाइप करें और इंटरैक्शन बदलें।", "ஆண்டு செலவைப் பாருங்கள், கணக்குகளை ஸ்வைப் செய்யுங்கள், இயக்கத்தை மாற்றுங்கள்."],
  "Swipe accounts and tap chart segments to explore.":["അക്കൗണ്ടുകൾ സ്വൈപ്പ് ചെയ്യുക, ചാർട്ട് ഭാഗങ്ങളിൽ തൊടുക.", "खाते स्वाइप करें और चार्ट के भाग पर टैप करें।", "கணக்குகளை ஸ்வைப் செய்து விளக்கப்படப் பகுதிகளைத் தட்டவும்."],
  "Choose motion, feedback, quick actions and Home spacing.":["ചലനങ്ങൾ, സ്പർശ പ്രതികരണം, വേഗത്തിലുള്ള പ്രവർത്തനങ്ങൾ, ഹോം വിടവ് എന്നിവ തിരഞ്ഞെടുക്കുക.", "एनिमेशन, स्पर्श प्रतिक्रिया, त्वरित क्रियाएँ और होम की दूरी चुनें।", "அசைவு, தொடு அதிர்வு, விரைவுச் செயல்கள், முகப்பு இடைவெளியைத் தேர்ந்தெடு."],

  "Transaction history":["ഇടപാട് മാറ്റങ്ങളുടെ ചരിത്രം", "लेनदेन इतिहास", "பரிவர்த்தனை வரலாறு"],
  "Merchant recognition":["വ്യാപാരി തിരിച്ചറിയൽ", "व्यापारी पहचान", "வணிகர் அடையாளம்"],
  "Cash reconciliation":["കയ്യിലെ പണം ഒത്തുനോക്കുക", "नकद मिलान", "ரொக்கக் கணக்கு ஒப்பிடுதல்"],
  "Review and restore previous spend values":["പഴയ ചെലവ് വിവരങ്ങൾ പരിശോധിച്ച് തിരികെ കൊണ്ടുവരുക", "खर्च की पिछली जानकारी देखें और बहाल करें", "முந்தைய செலவு மதிப்புகளைப் பார்த்து மீட்டமை"],
  "Group different merchant descriptions":["വിവിധ വ്യാപാരി വിവരണങ്ങൾ ഒരുമിപ്പിക്കുക", "अलग व्यापारी विवरण एक साथ रखें", "வேறுபட்ட வணிகர் விளக்கங்களை ஒன்றிணை"],
  "Compare withdrawals, cash payments and your count":["പിൻവലിക്കൽ, പണച്ചെലവ്, കയ്യിലെ പണം താരതമ്യം ചെയ്യുക", "निकासी, नकद खर्च और गिनती मिलाएँ", "பணம் எடுத்தல், செலவு, கையிருப்பை ஒப்பிடு"],
  "Current values":["നിലവിലെ വിവരങ്ങൾ", "वर्तमान मान", "தற்போதைய மதிப்புகள்"],
  "Edited spend":["മാറ്റിയ ചെലവ്", "बदला गया खर्च", "திருத்திய செலவு"],
  "Category changed":["വിഭാഗം മാറ്റി", "श्रेणी बदली", "வகை மாற்றப்பட்டது"],
  "Restored previous values":["പഴയ വിവരങ്ങൾ തിരികെ കൊണ്ടുവന്നു", "पिछले मान बहाल किए", "முந்தைய மதிப்புகள் மீட்கப்பட்டன"],
  "Restore previous values?":["പഴയ വിവരങ്ങൾ തിരികെ കൊണ്ടുവരണോ?", "पिछले मान बहाल करें?", "முந்தைய மதிப்புகளை மீட்டமைக்கவா?"],
  "Restore these values":["ഈ വിവരങ്ങൾ തിരികെ കൊണ്ടുവരുക", "इन मानों को बहाल करें", "இந்த மதிப்புகளை மீட்டமை"],
  "Restore to":["തിരികെ കൊണ്ടുവരുന്നത്", "इस पर बहाल करें", "இதற்கு மீட்டமை"],
  "Restore spend":["ചെലവ് തിരികെ കൊണ്ടുവരുക", "खर्च बहाल करें", "செலவை மீட்டமை"],
  "View only":["കാണാൻ മാത്രം", "केवल देखें", "பார்க்க மட்டும்"],
  "All transaction history":["എല്ലാ ഇടപാട് മാറ്റങ്ങളും", "सभी लेनदेन का इतिहास", "அனைத்து பரிவர்த்தனை வரலாறும்"],
  "Recognise merchant":["വ്യാപാരിയെ തിരിച്ചറിയുക", "व्यापारी पहचानें", "வணிகரை அடையாளம் காண்"],
  "Add merchant":["വ്യാപാരിയെ ചേർക്കുക", "व्यापारी जोड़ें", "வணிகரைச் சேர்"],
  "Edit merchant":["വ്യാപാരിയുടെ വിവരങ്ങൾ മാറ്റുക", "व्यापारी संपादित करें", "வணிகரைத் திருத்து"],
  "Merchant name":["വ്യാപാരിയുടെ പേര്", "व्यापारी का नाम", "வணிகரின் பெயர்"],
  "Descriptions, one per line":["വിവരണങ്ങൾ ഓരോ വരിയിൽ", "हर पंक्ति में एक विवरण", "ஒரு வரிக்கு ஒரு விளக்கம்"],
  "Find descriptions":["വിവരണങ്ങൾ തിരയുക", "विवरण खोजें", "விளக்கங்களைத் தேடு"],
  "Save merchant":["വ്യാപാരിയെ സൂക്ഷിക്കുക", "व्यापारी सहेजें", "வணிகரைச் சேமி"],
  "Recognised descriptions":["തിരിച്ചറിഞ്ഞ വിവരണങ്ങൾ", "पहचाने गए विवरण", "அடையாளம் காணப்பட்ட விளக்கங்கள்"],
  "Add to existing merchant":["നിലവിലുള്ള വ്യാപാരിയുമായി ചേർക്കുക", "मौजूदा व्यापारी में जोड़ें", "ஏற்கனவே உள்ள வணிகருடன் இணை"],
  "All merchants":["എല്ലാ വ്യാപാരികളും", "सभी व्यापारी", "அனைத்து வணிகர்களும்"],
  "Remove merchant group":["വ്യാപാരി ഗ്രൂപ്പ് നീക്കുക", "व्यापारी समूह हटाएँ", "வணிகர் குழுவை நீக்கு"],
  "ATM withdrawals":["എടിഎം പിൻവലിക്കൽ", "एटीएम निकासी", "ஏடிஎம் பணம் எடுத்தல்"],
  "Opening cash":["തുടക്കത്തിലുള്ള പണം", "शुरुआती नकद", "தொடக்க ரொக்கம்"],
  "Logged cash payments":["രേഖപ്പെടുത്തിയ പണച്ചെലവ്", "दर्ज नकद भुगतान", "பதிவு செய்த ரொக்கச் செலவுகள்"],
  "Estimated cash in hand":["കയ്യിലുണ്ടാകേണ്ട പണം", "अनुमानित हाथ में नकद", "மதிப்பிடப்பட்ட கையிருப்பு"],
  "Cash you counted":["എണ്ണിയ പണം", "गिना गया नकद", "எண்ணிய ரொக்கம்"],
  "Compare cash":["പണം താരതമ്യം ചെയ്യുക", "नकद मिलाएँ", "ரொக்கத்தை ஒப்பிடு"],
  "Confirm cash count":["പണത്തിന്റെ കണക്ക് സ്ഥിരീകരിക്കുക", "नकद गिनती की पुष्टि करें", "ரொக்க எண்ணிக்கையை உறுதிசெய்"],
  "Cash counted":["എണ്ണിയ പണം", "गिना गया नकद", "எண்ணிய ரொக்கம்"],
  "Expected cash":["ഉണ്ടാകേണ്ട പണം", "अपेक्षित नकद", "எதிர்பார்க்கும் ரொக்கம்"],
  "Difference":["വ്യത്യാസം", "अंतर", "வேறுபாடு"],
  "Cash matches":["പണം ഒത്തുവരുന്നു", "नकद मेल खाता है", "ரொக்கம் பொருந்துகிறது"],
  "Less cash than expected":["പ്രതീക്ഷിച്ചതിലും കുറവ് പണം", "अपेक्षा से कम नकद", "எதிர்பார்த்ததை விட குறைந்த ரொக்கம்"],
  "More cash than expected":["പ്രതീക്ഷിച്ചതിലും കൂടുതൽ പണം", "अपेक्षा से अधिक नकद", "எதிர்பார்த்ததை விட அதிக ரொக்கம்"],
  "Set opening cash":["തുടക്കത്തിലുള്ള പണം നൽകുക", "शुरुआती नकद सेट करें", "தொடக்க ரொக்கத்தை அமை"],
  "Previous cash counts":["പഴയ പണത്തിന്റെ കണക്കുകൾ", "पिछली नकद गिनतियाँ", "முந்தைய ரொக்க எண்ணிக்கைகள்"],
  "Withdrawal breakdown":["പിൻവലിക്കൽ കണക്ക്", "निकासी का विवरण", "பணம் எடுத்தலின் விவரம்"],
  "Estimated spent":["ചെലവഴിച്ചതിന്റെ അനുമാനം", "अनुमानित खर्च", "மதிப்பிடப்பட்ட செலவு"],
  "Estimated remaining":["ബാക്കി പണത്തിന്റെ അനുമാനം", "अनुमानित शेष", "மதிப்பிடப்பட்ட மீதம்"],
  "Log cash expense":["പണച്ചെലവ് രേഖപ്പെടുത്തുക", "नकद खर्च दर्ज करें", "ரொக்கச் செலவைப் பதிவு செய்"],
  "Not confirmed":["സ്ഥിരീകരിച്ചിട്ടില്ല", "पुष्टि नहीं हुई", "உறுதிசெய்யப்படவில்லை"],
  "Financial calendar":["സാമ്പത്തിക കലണ്ടർ", "वित्तीय कैलेंडर", "நிதி நாள்காட்டி"],
  "Shopping returns":["വാങ്ങിയവ തിരികെ നൽകൽ", "खरीदारी की वापसी", "வாங்கிய பொருட்களைத் திருப்புதல்"],
  "Work reimbursements":["ജോലി ചെലവ് തിരിച്ചുകിട്ടൽ", "काम के खर्च की प्रतिपूर्ति", "பணி செலவு திருப்பிச் செலுத்தல்"],
  "Work expense claim":["ജോലി ചെലവ് ക്ലെയിം", "काम के खर्च का दावा", "பணி செலவுக் கோரிக்கை"],
  "Personal inflation":["വ്യക്തിഗത വിലക്കയറ്റം", "व्यक्तिगत महँगाई", "தனிப்பட்ட விலைவாசி மாற்றம்"],
  "Search everywhere":["എല്ലായിടത്തും തിരയുക", "सब जगह खोजें", "எங்கும் தேடவும்"],
  "Customize Home":["ഹോം ക്രമീകരിക്കുക", "होम अनुकूलित करें", "முகப்பைத் தனிப்பயனாக்கு"],
  "Track a return":["തിരികെ നൽകൽ ചേർക്കുക", "वापसी दर्ज करें", "திருப்புதலைப் பதிவு செய்"],
  "New claim":["പുതിയ ക്ലെയിം", "नया दावा", "புதிய கோரிக்கை"],
  "Edit claim":["ക്ലെയിം മാറ്റുക", "दावा संपादित करें", "கோரிக்கையைத் திருத்து"],
  "Remove claim":["ക്ലെയിം നീക്കുക", "दावा हटाएँ", "கோரிக்கையை நீக்கு"],
  "Purchase or merchant":["വാങ്ങിയ സാധനം അല്ലെങ്കിൽ കട", "खरीद या दुकानदार", "பொருள் அல்லது கடை"],
  "Claim name":["ക്ലെയിം പേര്", "दावे का नाम", "கோரிக்கையின் பெயர்"],
  "Claim amount":["ക്ലെയിം തുക", "दावे की राशि", "கோரிக்கைத் தொகை"],
  "Amount received":["ലഭിച്ച തുക", "प्राप्त राशि", "பெற்ற தொகை"],
  "Claim submitted":["ക്ലെയിം സമർപ്പിച്ചു", "दावा जमा किया", "கோரிக்கை சமர்ப்பிக்கப்பட்டது"],
  "Receipt attached to claim":["രസീത് ചേർത്തു", "रसीद दावे में लगाई", "ரசீது இணைக்கப்பட்டது"],
  "Return by":["തിരികെ നൽകേണ്ട തീയതി", "वापसी की अंतिम तारीख", "திருப்புவதற்கான கடைசி நாள்"],
  "Deadline":["അവസാന തീയതി", "अंतिम तारीख", "கடைசி தேதி"],
  "Expected by":["പ്രതീക്ഷിക്കുന്ന തീയതി", "अपेक्षित तारीख", "எதிர்பார்க்கும் தேதி"],
  "Check return deadlines":["തിരികെ നൽകാനുള്ള തീയതികൾ നോക്കുക", "वापसी की तारीखें जाँचें", "திருப்பும் தேதிகளைச் சரிபார்"],
  "Check pending claims":["ബാക്കി ക്ലെയിമുകൾ നോക്കുക", "लंबित दावे जाँचें", "நிலுவைக் கோரிக்கைகளைப் பார்"],
  "Close return":["റിട്ടേൺ അവസാനിപ്പിക്കുക", "वापसी बंद करें", "திருப்புதலை முடி"],
  "Reopen":["വീണ്ടും തുറക്കുക", "फिर खोलें", "மீண்டும் திற"],
  "Reimbursed":["തിരിച്ചുകിട്ടി", "प्रतिपूर्ति मिली", "திரும்பப் பெற்றது"],
  "Partially reimbursed":["ഭാഗികമായി തിരിച്ചുകിട്ടി", "आंशिक प्रतिपूर्ति", "பகுதி தொகை பெற்றது"],
  "Submitted":["സമർപ്പിച്ചു", "जमा किया", "சமர்ப்பிக்கப்பட்டது"],
  "To submit":["സമർപ്പിക്കാനുണ്ട്", "जमा करना है", "சமர்ப்பிக்க வேண்டும்"],
  "Still to receive":["ഇനി ലഭിക്കാനുള്ളത്", "अभी मिलना बाकी", "இன்னும் பெற வேண்டியது"],
  "Open spend":["ചെലവ് തുറക്കുക", "खर्च खोलें", "செலவைத் திற"],
  "Average recorded price change":["ശരാശരി വിലമാറ്റം", "दर्ज कीमतों में औसत बदलाव", "பதிவு செய்த சராசரி விலை மாற்றம்"],
  "Comparable items":["താരതമ്യം ചെയ്യാവുന്നവ", "तुलनीय वस्तुएँ", "ஒப்பிடக்கூடிய பொருட்கள்"],
  "View prices":["വിലകൾ കാണുക", "कीमतें देखें", "விலைகளைப் பார்"],
  "Open price book":["വിലപ്പട്ടിക തുറക്കുക", "कीमतों की सूची खोलें", "விலைப் புத்தகத்தைத் திற"],
  "Return deadline":["തിരികെ നൽകാനുള്ള തീയതി", "वापसी की अंतिम तारीख", "திருப்பும் கடைசி நாள்"],
  "Statement date (estimated)":["സ്റ്റേറ്റ്മെന്റ് തീയതി (പ്രതീക്ഷിച്ചത്)", "स्टेटमेंट तारीख (अनुमानित)", "அறிக்கை தேதி (மதிப்பீடு)"],
  "Reimbursement expected":["തിരിച്ചുകിട്ടുമെന്ന് പ്രതീക്ഷിക്കുന്നത്", "प्रतिपूर्ति अपेक्षित", "திருப்பிச் செலுத்தல் எதிர்பார்ப்பு"],
  "Payments calendar":["പണമടയ്ക്കൽ കലണ്ടർ", "भुगतान कैलेंडर", "கட்டண நாள்காட்டி"],
  "Visible":["കാണിക്കുക", "दिख रहा है", "தெரியும்"],
  "Hidden":["മറച്ചത്", "छिपा हुआ", "மறைக்கப்பட்டது"],
  "Move up":["മുകളിലേക്ക്", "ऊपर ले जाएँ", "மேலே நகர்த்து"],
  "Move down":["താഴേക്ക്", "नीचे ले जाएँ", "கீழே நகர்த்து"],
  "Hide":["മറയ്ക്കുക", "छिपाएँ", "மறை"],
  "Show":["കാണിക്കുക", "दिखाएँ", "காட்டு"],
  "Restore default layout":["പഴയ ക്രമം തിരികെ കൊണ്ടുവരുക", "मूल लेआउट बहाल करें", "இயல்பான அமைப்பை மீட்டமை"],
  "Type at least two characters.":["രണ്ട് അക്ഷരമെങ്കിലും നൽകുക.", "कम से कम दो अक्षर लिखें।", "குறைந்தது இரண்டு எழுத்துகளை உள்ளிடவும்."],
  "No matching results.":["ഫലങ്ങളൊന്നുമില്ല.", "कोई परिणाम नहीं।", "பொருந்தும் முடிவுகள் இல்லை."],
  "Transactions, accounts, bills, goals or tools":["ഇടപാടുകൾ, അക്കൗണ്ടുകൾ, ബില്ലുകൾ, ലക്ഷ്യങ്ങൾ, ടൂളുകൾ", "लेनदेन, खाते, बिल, लक्ष्य या टूल", "பரிவர்த்தனைகள், கணக்குகள், பில்கள், இலக்குகள் அல்லது கருவிகள்"],
  "See payday, payments and reminders together":["ശമ്പളം, പണമടയ്ക്കൽ, ഓർമ്മപ്പെടുത്തലുകൾ", "वेतन, भुगतान और रिमाइंडर साथ देखें", "சம்பளம், கட்டணம் மற்றும் நினைவூட்டல்களை ஒன்றாகப் பார்"],
  "Keep track of return deadlines":["തിരികെ നൽകേണ്ട തീയതികൾ ഓർക്കുക", "वापसी की समय सीमा याद रखें", "திருப்பும் கடைசி தேதிகளை நினைவில் கொள்"],
  "Track claims and repayments":["ക്ലെയിമുകളും ലഭിച്ച തുകയും", "दावे और मिली राशि दर्ज करें", "கோரிக்கைகள் மற்றும் பெற்ற தொகையைப் பதிவு செய்"],
  "Compare your recorded prices over time":["നിങ്ങൾ രേഖപ്പെടുത്തിയ വിലകൾ താരതമ്യം ചെയ്യുക", "अपनी दर्ज कीमतों की तुलना करें", "பதிவு செய்த விலைகளை ஒப்பிடு"],
  "Find transactions, accounts, bills, goals and tools":["ഇടപാടുകളും അക്കൗണ്ടുകളും ടൂളുകളും കണ്ടെത്തുക", "लेनदेन, खाते, बिल, लक्ष्य और टूल खोजें", "பரிவர்த்தனைகள், கணக்குகள், பில்கள், இலக்குகள், கருவிகளைத் தேடு"],
  "Move or hide dashboard sections":["ഹോമിലെ ഭാഗങ്ങൾ മാറ്റുകയോ മറയ്ക്കുകയോ ചെയ്യുക", "होम के भाग हटाएँ या खिसकाएँ", "முகப்புப் பகுதிகளை நகர்த்து அல்லது மறை"],
  'tools':['ടൂളുകൾ','टूल','கருவிகள்'],
  'Recorded days':['രേഖപ്പെടുത്തിയ ദിവസം','दर्ज दिन','பதிவு செய்த நாட்கள்'],
  'Missing days are excluded.':['രേഖപ്പെടുത്താത്ത ദിവസങ്ങൾ ഒഴിവാക്കി.','बिना रिकॉर्ड वाले दिन शामिल नहीं हैं।','பதிவில்லாத நாட்கள் சேர்க்கப்படவில்லை.'],
  'Check the total and enter it in':['ആകെ തുക പരിശോധിച്ച് ഈ കറൻസിയിൽ നൽകുക','कुल जाँचें और इस मुद्रा में दर्ज करें','மொத்தத்தைச் சரிபார்த்து இந்த நாணயத்தில் உள்ளிடவும்'],
  'Daily spending':['ദിവസച്ചെലവ്','रोज़ के खर्च','தினச் செலவு'],
  'Budget & goals':['ബജറ്റും ലക്ഷ്യങ്ങളും','बजट और लक्ष्य','பட்ஜெட், இலக்கு'],
  'Banks & cards':['ബാങ്കും കാർഡും','बैंक और कार्ड','வங்கி, கார்டு'],
  'Reports':['റിപ്പോർട്ടുകൾ','रिपोर्ट','அறிக்கை'],
  'Travel & family':['യാത്രയും കുടുംബവും','यात्रा और परिवार','பயணம், குடும்பம்'],
  'Calculators':['കണക്കുകൂട്ടാം','कैलकुलेटर','கணக்கீடு'],
  'Daily planner':['ദിനക്രമം','दिन की योजना','நாள் திட்டம்'],
  'Records & app':['രേഖകളും ആപ്പും','कागज़ात और ऐप','ஆவணம், செயலி'],
  'Receipts, shopping':['രസീതുകൾ, വാങ്ങൽ','रसीद, खरीदारी','ரசீது, பொருட்கள்'],
  'Salary, savings':['ശമ്പളം, സമ്പാദ്യം','सैलरी, बचत','சம்பளம், சேமிப்பு'],
  'Balances, rewards':['ബാലൻസ്, റിവാർഡുകൾ','बैलेंस, रिवॉर्ड','இருப்பு, வெகுமதிகள்'],
  'Trends, reviews':['മാറ്റങ്ങൾ, അവലോകനം','रुझान, समीक्षा','போக்குகள், மதிப்பாய்வு'],
  'Trips, shared costs':['യാത്ര, കൂട്ടുചെലവ്','सफ़र, साझा खर्च','பயணம், பகிர்வு'],
  'EMI, SIP, tax':['EMI, SIP, നികുതി','EMI, SIP, टैक्स','EMI, SIP, வரி'],
  'Calendar, habits':['കലണ്ടർ, ശീലങ്ങൾ','कैलेंडर, आदतें','நாள்காட்டி, பழக்கங்கள்'],
  'Documents, settings':['രേഖകൾ, സെറ്റിംഗ്സ്','कागज़ात, सेटिंग्स','ஆவணங்கள், அமைப்புகள்'],
  'Browse by category':['വിഭാഗങ്ങൾ','श्रेणियाँ','பிரிவுகள்'],
  'All tools':['എല്ലാ ടൂളുകളും','सभी टूल','எல்லாக் கருவிகளும்'],
  'Search results':['തിരച്ചിൽ ഫലങ്ങൾ','खोज के नतीजे','தேடல் முடிவுகள்'],
  'Pin to Home':['ഹോമിൽ ചേർക്കുക','होम पर रखें','முகப்பில் சேர்'],
  'Clear search':['തിരച്ചിൽ മായ്ക്കുക','खोज हटाएँ','தேடலை அழி'],
  'Last 7 days':['കഴിഞ്ഞ 7 ദിവസം','पिछले 7 दिन','கடந்த 7 நாட்கள்'],
  'Not logged':['ചേർത്തിട്ടില്ല','दर्ज नहीं','பதிவாகவில்லை'],
  'View all':['എല്ലാം','सब देखें','அனைத்தும்'],
  'All today':['ഇന്നത്തെ എല്ലാം','आज के सभी','இன்றைய அனைத்தும்'],
  'For review':['ശ്രദ്ധിക്കേണ്ടവ','देखना बाकी','பார்க்க வேண்டியவை'],
  'Resume spend':['തുടരുക','जारी रखें','தொடர்'],
  'Close entry':['അടയ്ക്കുക','बंद करें','மூடு'],
  'Income':['വരവ്','आमदनी','வரவு'],
  'Receipt':['രസീത്','रसीद','ரசீது'],
  'Reconcile':['ബാലൻസ് നോക്കുക','खाता मिलाएँ','கணக்கை ஒப்பிடு'],
  'Compare cards':['കാർഡ് താരതമ്യം','कार्ड तुलना','கார்டு ஒப்பீடு'],
  'Autopay':['ഓട്ടോപേ','ऑटोपे','ஆட்டோபே'],
  'Planner':['പ്ലാനർ','प्लानर','திட்டமிடல்']
};
LANG_UI = uiWords;
function uiWord(k){
  return (uiWords[k] || [])[['ml','hi','ta'].indexOf(core.lang)] || (LANG && mlText(k,LANG)) || k;
}
const uiPaths = {
  add:'M12 5v14M5 12h14', close:'m6 6 12 12M18 6 6 18', down:'m6 9 6 6 6-6',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  star:'m12 3 2.9 5.9 6.6 1-4.8 4.6 1.2 6.5-5.9-3.1L6.1 21l1.2-6.5-4.8-4.6 6.6-1z',
  income:'M12 2v12m-5-5 5 5 5-5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  receipt:'M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M7.5 7h9v10h-9zM10.5 10h3m-3 3h2',
  track:'M4 7h16l1 12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 10V6a3 3 0 0 1 6 0v4',
  yours:'M20 12a8 8 0 1 1-8-8m4 8a4 4 0 1 1-4-4m0 4 6-6m-1 1V4l3-2v3h3l-3 2z',
  plan:'M2 7q0-2 2-2h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2zM2 10h20M6 15h3',
  back:'M4 20v-6m6 6V9m6 11V6m5 14V3',
  family:'m3 11 7 2-2 7 2 1 4-6 5 1 1-1-4-4 4-6c1-2-1-3-3-1l-5 5-7-1z',
  calc:'M5 3h14v18H5zM9 7h6M9 12h.1m5.9 0h.1M9 16h.1m5.9 0h.1',
  life:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M9 15l2 2 4-4',
  papers:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM3 10h18',
  repeat:'M4 10a8 8 0 0 1 14-3l2 2m-5 0h5V4M20 14a8 8 0 0 1-14 3l-2-2m5 0H4v5',
  review:'M4 5h16v14H4zM4 13h4a4 4 0 0 0 8 0h4',
  gear:'M10.1 5.2L10.4 2.7L13.6 2.7L13.9 5.2A7.1 7.1 0 0 1 15.5 5.8L17.5 4.3L19.7 6.5L18.2 8.5A7.1 7.1 0 0 1 18.8 10.1L21.3 10.4L21.3 13.6L18.8 13.9A7.1 7.1 0 0 1 18.2 15.5L19.7 17.5L17.5 19.7L15.5 18.2A7.1 7.1 0 0 1 13.9 18.8L13.6 21.3L10.4 21.3L10.1 18.8A7.1 7.1 0 0 1 8.5 18.2L6.5 19.7L4.3 17.5L5.8 15.5A7.1 7.1 0 0 1 5.2 13.9L2.7 13.6L2.7 10.4L5.2 10.1A7.1 7.1 0 0 1 5.8 8.5L4.3 6.5L6.5 4.3L8.5 5.8A7.1 7.1 0 0 1 10.1 5.2ZM15.1 12a3.1 3.1 0 1 1-6.2 0a3.1 3.1 0 0 1 6.2 0Z',
  flame:'M12 3c.6 3.4 4.6 5 4.6 9.6a4.6 4.6 0 0 1-9.2 0c0-1.7.7-3 1.6-4 .3 1.4 1 2.3 1.9 2.6C10.6 8.6 10.8 5.6 12 3Z'
};
const uiIcon = key => '<svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + uiPaths[key] + '"/></svg>';
const toolGroups = {
  track:['Daily spending','Receipts, shopping'], yours:['Budget & goals','Salary, savings'],
  plan:['Banks & cards','Balances, rewards'], back:['Reports','Trends, reviews'],
  family:['Travel & family','Trips, shared costs'], calc:['Calculators','EMI, SIP, tax'],
  life:['Daily planner','Calendar, habits'], papers:['Records & app','Documents, settings']
};
function toolSection(id, rows){
  return '<h2 tabindex="-1" id="tools-h-' + id + '" hidden>' + uiWord(toolGroups[id][0]) + '</h2>' +
    '<ul class="list tone-' + id + '" id="tools-' + id + '" hidden>' + rows + '</ul>';
}
function pTools(){
  const tiles = Object.entries(toolGroups).map(([id, labels]) =>
    '<button type="button" data-act="toolgroup" data-to="tools-h-' + id + '" class="group-tile tone-' + id + '">' +
    '<i>' + uiIcon(id) + '</i><strong>' + uiWord(labels[0]) + '</strong><small>' + uiWord(labels[1]) + '</small></button>').join('');
  return '<div class="tool-search">' + uiIcon('search') + '<input id="tl-q" type="search" autocomplete="off" enterkeyhint="search" maxlength="60" placeholder="Find a tool" aria-label="Find a tool" value="' + esc(toolQ) + '">' +
    '<button id="tl-clear" data-act="clearquery" aria-label="' + uiWord('Clear search') + '" hidden>' + uiIcon('close') + '</button></div>' +
    '<div id="tl-jump"><div id="tool-pins">' + shortHome() + '</div><h2>' + uiWord('Browse by category') + '</h2><div class="tool-grid">' + tiles + '</div></div>' +
    '<div id="tool-sub" hidden><button class="link" data-act="alltools">' + uiWord('All tools') + '</button><span role="status"></span></div>' +
    '<p class="empty" id="tl-none" hidden>No tool has that word in it.</p>' + groupedTools();
}
const toolAliases = {
  lchistory:'transaction edit revision restore audit changes previous values', lcmerchant:'merchant payee shop alias name descriptions recognition', lccash:'atm cash withdrawal cash count reconcile physical cash',
  cpsearch:"universal search all transactions accounts bills goals tools",
  cpreturns:'amazon flipkart return deadline shopping', cpclaims:'work office reimbursement expense claim employer', cpcalendar:'salary card subscription bills emi payday calendar', cpinflation:'price book grocery price increase inflation',
  btreceipt:'ocr photo bill scan invoice', btcheck:'statement match balance', salary:'payday income budgeting',
  btcard:'credit cashback best rewards', range:'report dates history', mandates:'upi autopay subscriptions',
  btimpact:'afford buy cost before after hours work', cashback:'expected missing verify check',
  calcs:'emi sip loan fd rd deposit', btrecover:'overspent budget', bttravel:'foreign exchange currency fx',
  btdetect:'trends analytics', owe:'loans borrowed debt', opensettings:'privacy backup restore language lock'
};
function matchingTools(root, query, group){
  const terms = query.trim().toLowerCase().split(/\s+/);
  let total = 0;
  $$(root).forEach(ul => {
    const hd = ul.previousElementSibling;
    const selected = !group || ul.id === 'tools-' + group;
    let n = 0;
    if (!selected) { hd.hidden = ul.hidden = true; return; }
    const parent = Object.values(toolGroups).find(g => uiWord(g[0]) === hd.textContent);
    for (const li of ul.children) {
      if (!query.trim()) { li.hidden = false; n++; continue; }
      const row = li.querySelector('button.row'), key = row.dataset.pseg || row.dataset.a || row.dataset.act;
      const text = [li.textContent, li.dataset.en, hd.textContent, parent && parent[0], toolAliases[key.replace('pseg:', '')]].join(' ').toLowerCase();
      li.hidden = !terms.every(t => text.includes(t));
      if (!li.hidden) n++;
    }
    hd.hidden = ul.hidden = !n;
    if (ul.parentElement.tagName === 'DETAILS') {
      ul.parentElement.hidden = !n;
      ul.parentElement.open = !!query.trim() && !!n;
    }
    total += n;
  });
  return total;
}
function filterPins(){
  $('#pn-none').hidden = !!matchingTools('#pn-list ul', $('#pn-search').value);
}
function showDirectory(){
  const tile = activeGroup && document.querySelector('[data-to="tools-h-' + activeGroup + '"]');
  activeGroup = '';
  toolQ = $('#tl-q').value = '';
  toolFilter();
  window.scrollTo(0,0);
  if (tile) tile.focus({preventScroll:true});
}
function toolFilter(){
  if (!$('#tl-q')) return;
  const searching = !!toolQ.trim(), hub = !activeGroup && !searching;
  $('#tl-jump').hidden = !hub;
  $('#bar-back').hidden = hub;
  $('#tool-sub').hidden = hub;
  $('#tl-clear').hidden = !toolQ;
  $$('#tl-jump [data-to]').forEach(b => {
    if (!searching && b.dataset.to === 'tools-h-' + activeGroup) b.setAttribute('aria-current','location');
    else b.removeAttribute('aria-current');
  });
  const n = matchingTools('#view ul[id^="tools-"]', toolQ, searching ? '' : activeGroup || 'none');
  $('#tool-sub span').textContent = (searching ? uiWord('Search results') + ' · ' : '') + n + (searching ? '' : ' ' + uiWord('tools'));
  $('#tl-none').hidden = !searching || !!n;
}
function addPinButtons(){
  const pins = pinList();
  $$('#view ul[id^="tools-"] li[data-en]').forEach(li => {
    const row = li.querySelector('button.row'), key = row.dataset.act + (row.dataset.pseg ? ':' + row.dataset.pseg : '');
    const star = document.createElement('button');
    star.type = 'button';
    star.dataset.act = 'togglepin';
    star.dataset.key = key;
    star.setAttribute('aria-pressed', String(pins.includes(key)));
    star.setAttribute('aria-label', uiWord('Pin to Home') + ' · ' + (LANG && mlText(li.dataset.en) || li.dataset.en));
    star.innerHTML = uiIcon('star');
    li.appendChild(star);
  });
}
Object.assign(A, {
  toolgroup(el){
    activeGroup = el.dataset.to.slice('tools-h-'.length);
    toolFilter();
    window.scrollTo(0, 0);
    document.getElementById(el.dataset.to).focus({preventScroll:true});
  },
  clearquery(){ toolQ = $('#tl-q').value = ''; toolFilter(); $('#tl-q').focus(); },
  togglepin(el){
    const key = el.dataset.key, pins = pinList().slice(), i = pins.indexOf(key);
    if (i !== -1) pins.splice(i,1);
    else {
      if (pins.length >= PIN_MAX) return toast('That is ' + PIN_MAX + ' already. Take one off first.');
      pins.push(key);
    }
    core.x.pins = pins;
    touchCore();
    el.setAttribute('aria-pressed', String(i < 0));
    // Update only the hidden shortcuts. Typing, scroll and keyboard focus stay put.
    $('#tool-pins').innerHTML = shortHome();
    buzz('tick');
  }
});


/* The landscape is entirely local artwork. The visual scale tracks the same
   remaining budget as the bar; the card and all monetary text stay fixed. */
function landscapeStyle(scene){
  return '--set:'+scene.used+';--scene-scale:'+scene.scale+';--sun-scale:'+scene.sun+';--sun-travel:'+scene.travel+'px';
}
function setLandscape(card,scene){
  card.style.setProperty('--set',scene.used);
  card.style.setProperty('--scene-scale',scene.scale);
  card.style.setProperty('--sun-scale',scene.sun);
  card.style.setProperty('--sun-travel',scene.travel+'px');
}
const LANDSCAPES = Object.freeze({backwaters:'Backwaters',tea:'Tea hills',coast:'Coastline',paddy:'Paddy fields',falls:'Waterfalls',forest:'Forest trails'});
// A fixed selection survives updates and backup restore; daily mode is purely
// date-driven, not spend-driven, and introduces no timers, storage or tracking.
function landscapeChoice(raw){return raw==='daily'||typeof raw==='string'&&Object.prototype.hasOwnProperty.call(LANDSCAPES,raw)?raw:'backwaters';}
function landscapeForDate(raw, day){
  const k=landscapeChoice(raw);if(k!=='daily')return k;
  const stamp=typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)?Date.parse(day+'T00:00:00Z'):NaN;
  if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==day)return 'backwaters';
  const keys=Object.keys(LANDSCAPES),n=Math.floor(stamp/86400000);
  return keys[((n%keys.length)+keys.length)%keys.length];
}
function landscape(choice='backwaters', preview=false){
  choice=landscapeForDate(choice,todayKey());
  const id=k=>k+'-'+(preview?'sample-'+choice:'home');
  const url=k=>'url(#'+id(k)+')';
  const defs=(name)=>'id="'+id(name)+'"';
  const palm = at => '<g class="sil" transform="' + at + '"><path d="M0 0Q-12-43-34-69Q-10-45 6 0Z"/><path transform="translate(-34 -69)" d="M0 0Q-13-23-35-11L-20-9l-3-3Q-10-10 0 0Q-27-13-39 8L-27 3l-1-2 9 1-2-3Q-8-2 0 0Q-25 3-23 26l8-13-1-2 6-2V7L0 1Q-11 13 2 25L1 10l-2 1L0 1Q20 2 23 21l3-9Q23-6 0 0Q14-7 27 1l-1-3 10 8Q30-19 0 0Q10-16 24-15Q15-23 7-15Z"/></g>';
  const backwaters = '<path class="ridge" d="M103 79q23-15 39-10l31-15 28 19 19-8 23 14 36-20 43 17 38-17v45H103z"/>' +
    '<path class="h1" d="M80 77q23-19 60-6t48-2q18-13 46 3t49 1q20-13 43 1l34-7v32H80z"/>' +
    '<path class="h2" d="M125 65q44-16 76 6t69 12q15-6 30-1t60-9v25H125z"/>' +
    '<path class="h3" d="M0 73q92-30 144-1t98 18l15 7H0ZM275 96q20-6 43-6t42-14v20z"/>' +
    '<g stroke-linecap="round" fill="none"><path class="glint" d="M240 98h48m-39 3h26m-37 3h21m2 2h19m-27 3h10m-25 5h34m-17 4h9"/>' +
    '<path class="ripple" d="M180 102h53m48 2h36m-117 6h37m40 1h47m-94 12h36m-58-2h23m58-4h31"/>' +
    '<path class="birds" stroke-width="1.5" d="M215 36q6-1 8 4 1-5 6-6m-2-5q4 0 6 3 1-3 5-4m-27 18q4-1 6 2 1-4 5-4"/></g>' +
    '<g class="houseboat"><path class="sil" d="M200 106q26 5 52-1l-8 7h-35z"/><path class="boat-roof" d="M214 105v-6q13-12 26 0v6z"/><path class="boat-detail" d="M218 103h18m-13-4v6m8-6v6"/><path class="pole" d="m211 99 9 14"/></g>' + palm('translate(356 103) scale(.99)') + palm('translate(328 101) scale(.62)') +
    '<path class="sil" d="M360 86q-9 9-30 7t-48 10l78 9z"/>'+
    '<path class="sil" d="M291 101q2-8 7-10l-2 8q7-6 11-5l-4 7m10-1q3-11 8-12l-2 8 8-5-3 8"/>';
  const tea =
    '<path class="ridge" d="M105 87l39-32 13 8 32-30 22 11 18-8 37 33 33-22 61 33v28H105z"/>'+
    '<path class="h1" d="M96 94q33-29 76-37t66 24q30-19 50-24t72 20v52H96z"/>'+
    '<path class="h2" d="M135 107q36-51 70-47t47 35q50-36 108-25v60H135z"/>'+
    '<path class="h3" d="M150 128q48-43 87-26t49-6q41-24 74-23v57H150z"/>'+
    '<g class="terraces" fill="none" stroke-linecap="round"><path d="M170 101q20-26 40-28m-29 31q21-27 38-25m-24 26q14-16 33-17m32 12q37-24 94-24m-91 31q36-23 91-23m-84 29q36-21 84-20m-72 26q33-19 72-18m-57 24q28-16 57-15m-144 13q20-16 47-15m-38 18q22-16 47-13"/></g>'+
    '<g class="sil"><path d="M309 95l11-10 11 10v10h-22z"/><path d="M305 96l15-14 15 14h-3l-12-10-12 10z"/><path d="M344 95v-21h2v21z"/><path d="M345 72q-8-12-11 1q-8 5 1 11q4 9 10 1q7 7 11-1q7-5 1-11q-4-10-12-1z"/></g>'+
    '<path class="boat-detail" d="M315 105v-6h4v6m4-6h4v3h-4z"/>'+
    '<path class="trail" fill="none" d="M278 124q20-14 30-16t9-3"/>';
  const coast =
    '<path class="ridge" d="M104 92q29-14 48-15t53 5 52 1 50 7 53-6v25H104z"/>'+
    '<path class="h1" d="M112 99q53-7 82-2t67 1 99-4v34H112z"/>'+
    '<g class="tide" fill="none" stroke-linecap="round"><path class="glint" d="M239 98h54m-41 5h28m-45 4h48m-24 5h17"/><path class="ripple" d="M178 111q17-3 35 0t37 0m31-8q16-4 37 0m-131 17q17-5 41-1t38 0m19-6q17-4 37 0"/></g>'+
    '<path class="h2" d="M293 111q29-14 67-15v30h-83z"/><path class="h3" d="M311 116q21-11 49-12v23h-61z"/>'+
    '<g class="houseboat"><path class="sil" d="M212 111q18 2 33-1l-7 5h-19z"/><path class="sail" d="M228 88l-2 18h-12zM230 96l10 11h-10z"/><path class="pole" d="M229 87v24"/></g>'+
    '<g class="sil"><path d="M328 96l2-25h11l2 25zM326 70l9-8 10 8z"/><path d="M333 61h4v3h-4z"/></g>'+
    '<path class="lighthouse-light" d="M332 75h7v6h-7z"/>'+palm('translate(360 105) scale(.86)');
  const paddy =
    '<path class="ridge" d="M108 79q32-23 62-15l29-17 33 20 36-11 45 13 47-9v43H108z"/>'+
    '<path class="h1" d="M117 90q60-29 122-9t121-9v51H117z"/>'+
    '<path class="h2" d="M145 104q80-28 99-14t116-3v55H145z"/>'+
    '<path class="h3" d="M174 130l77-37 26 6-64 37zm97-33 37-7 52 16v29h-82z"/>'+
    '<path class="ripple" fill="none" stroke-width="3" d="M252 95q-4 10 17 19t-5 19M179 119l45-20m-29 28 44-21m61-1 55 13m-60-4 61 15"/>'+
    '<path class="terraces" fill="none" d="M205 101l-6-7m20 0-3-6m16 8-4-10m65 11 2-9m15 12 4-9m12 13 4-8m-94 26-5-8m-15 14-4-10"/>'+
    '<g class="sil"><path d="M292 84l11-9 12 9v11h-23zM287 85l16-14 17 14h-5l-12-10-11 10z"/></g>'+
    '<path class="boat-detail" d="M301 94v-6h5v6"/>'+palm('translate(353 103) scale(.78)')+palm('translate(332 100) scale(.53)');
  const falls =
    '<path class="ridge" d="M111 89l39-35 29 7 24-23 33 12 23-24 26 16 28-5 47 30v45H111z"/>'+
    '<path class="h1" d="M143 112l49-43 48-4 20-12 34 14 66-18v86H143z"/>'+
    '<path class="h2" d="M176 128l37-40 24-3 7-20 28 3 15 24 23-12 50-3v63H176z"/>'+
    '<path class="h3" d="M177 133q35-17 74-11l16-14 24 7 69-13v42H177z"/>'+
    '<path class="waterfall" d="M249 65l19 2-4 16 9 10-2 17-12 12-11-1 12-13 1-12-10-12z"/>'+
    '<path class="glint" fill="none" stroke-width="1.8" d="M255 70l-2 12 10 14-2 13-9 10m14-38 2 8m-18 34 25 1m-33 5h38"/>'+
    '<path class="sil" d="M323 109q-14-18-30-11 9-7 25-4-9-14-2-20 8 7 10 20 11-13 21-9-3 11-15 14 17 2 21 11z"/>'+palm('translate(360 112) scale(.86)');
  const tree=(x,y,k)=>'<g class="sil" transform="translate('+x+' '+y+') scale('+k+')"><path d="M-2 0v-24h4V0zM0-47q-13 2-12 13-12 8-3 17 7 5 15-2 8 7 15 2 9-9-3-17Q13-45 0-47z"/></g>';
  const forest =
    '<path class="ridge" d="M103 89l42-35 24 7 30-24 28 11 28-13 37 17 23-13 45 28v48H103z"/>'+
    '<path class="h1" d="M130 105q29-24 64-20l24-15 43 11 40-16 59 12v58H130z"/>'+
    '<path class="h2" d="M155 123q23-31 75-21t66-15q28-15 64-12v66H155z"/>'+
    '<path class="h3" d="M175 135q64-20 88-9l97-23v43H175z"/>'+
    '<path class="forest-path" d="M216 139q60-21 53-37l6-9-1 9q19 12-28 37z"/>'+
    tree(190,109,.85)+tree(215,100,.73)+tree(241,100,.55)+tree(302,119,.95)+tree(330,119,1.15)+tree(357,119,.91)+
    '<path class="glint" fill="none" stroke-width="1.4" d="M273 114l-6 5m-10 5-9 4m-13 4-11 4"/>'+
    '<path class="birds" fill="none" stroke-linecap="round" stroke-width="1.5" d="M216 35q6-1 8 4 1-5 6-6m-2-5q4 0 6 3 1-3 5-4"/>';
  return '<svg class="backwaters'+(preview?' scene-sample':'')+'" data-landscape="'+choice+'" aria-hidden="true" focusable="false" viewBox="'+(preview?'168 0 192 126':'0 0 360 176')+'" preserveAspectRatio="'+(preview?'xMidYMid slice':'xMaxYMin meet')+'">'+
    '<defs>'+
    '<linearGradient '+defs('lagoon')+' x2="0" y2="1"><stop class="sk1"/><stop class="sk2" offset=".54"/><stop class="sk3" offset=".56"/><stop class="sk4" offset="1"/></linearGradient>'+
    '<linearGradient '+defs('haze')+'><stop offset=".32" stop-color="white" stop-opacity="0"/><stop offset=".65" stop-color="white"/></linearGradient>'+
    '<linearGradient '+defs('shore')+' x2="0" y2="1"><stop offset=".56" stop-color="white"/><stop offset=".74" stop-color="white" stop-opacity="0"/></linearGradient>'+
    '<mask '+defs('scene-left')+'><rect width="360" height="176" fill="'+url('haze')+'"/></mask>'+
    '<mask '+defs('scene-base')+'><rect width="360" height="176" fill="'+url('shore')+'"/></mask>'+
    '<clipPath '+defs('sky-only')+'><path d="M0 0h360v99H0z"/></clipPath>'+
    '<radialGradient '+defs('sun-glow')+'><stop class="halo-core"/><stop offset="1" class="halo-edge"/></radialGradient></defs>'+
    '<g'+(preview?'':' mask="'+url('scene-left')+'"')+'><g'+(preview?'':' mask="'+url('scene-base')+'"')+'><path fill="'+url('lagoon')+'" d="M0 0h360v176H0z"/>'+
    '<g class="stars"><circle cx="176" cy="9" r="1.1"/><circle cx="212" cy="13" r=".8"/><circle cx="238" cy="7" r="1.2"/><circle cx="292" cy="9" r=".9"/><circle cx="286" cy="60" r=".8"/><circle cx="231" cy="24" r=".7"/></g>'+
    '<path class="moon" d="M258 22a19 19 0 1 0 15 30a15 15 0 0 1-15-30z"/>'+
    '<g class="clouds" fill="none" stroke-linecap="round"><path d="M180 24q13-5 25 0h21M294 31q13-5 25 0h16M192 42h19M312 48h30"/></g>'+
    '<g clip-path="'+url('sky-only')+'"><g class="sun"><g class="sun-disc"><circle class="halo" fill="'+url('sun-glow')+'" cx="267" cy="61" r="42"/><circle class="disc" cx="267" cy="61" r="24"/></g></g></g>'+
    '<g class="scene-art">'+({backwaters,tea,coast,paddy,falls,forest})[choice]+'</g></g></g></svg>';

}
function entryLabel(){
  return editorOpen ? uiWord('Close entry') : draft.amt || draft.note ? uiWord('Resume spend') : 'Log spend';
}
function actionButton(act, symbol, text){
  return '<button type="button" data-act="' + act + '">' + uiIcon(symbol) + '<span>' + uiWord(text) + '</span></button>';
}
function homeActions(travel){
  return '<div class="home-actions"><button type="button" data-act="entry" aria-controls="spend-editor" aria-expanded="' +
    editorOpen + '">' + uiIcon(editorOpen ? 'close' : 'add') + '<span>' + entryLabel() + '</span>' +
    (travel ? '<small>' + travel + '</small>' : '') + '</button>' +
    actionButton('incomeNow','income','Income') + actionButton('btreceipt','receipt','Receipt') + '</div>';
}
function toggleEntry(open){
  const panel = $('#spend-editor'), b = $('[data-act="entry"]');
  if (!panel || !b) return;
  editorOpen = open;
  panel.hidden = !open;
  b.setAttribute('aria-expanded', String(open));
  b.querySelector('.ui-icon').outerHTML = uiIcon(open ? 'close' : 'add');
  b.querySelector('span').textContent = entryLabel();
  if (!open) b.focus({preventScroll:true});
}
Object.assign(A, {
  entry(){
    toggleEntry(!editorOpen);
    if (editorOpen) $('#q-amt').focus();
  },
  incomeNow(){ incomeSheet(iso(today()).slice(0,7)); },
  allspends(){ spSeg = 'log'; logQ = ''; logF = 'all'; logDays = 30; logRows = 100; go('spends'); }
});
function noticeDrawer(html){
  const d = document.createElement('div');
  d.innerHTML = html;
  const first = d.querySelector('[data-al="forecast"] strong') || d.querySelector('strong,h2,h3');
  const count = d.children.length;
  return '<details class="fold review-fold" id="review-box"><summary>' + uiIcon('review') + '<span>' +
    (first ? esc(first.textContent) : uiWord('For review')) + '</span><b>' + count + '</b></summary><div class="need">' + html + '</div></details>';
}
function weekPanel(t, ix){
  const days = Array.from({length:7}, (_,i) => {
    const d = addDays(t,i-6), di = iso(d), day = ix.byDay[di];
    return {d,di,recorded:checked(di),amount:day ? day.total : 0};
  });
  const max = Math.max(1,...days.map(x => x.amount));
  const bars = days.map(({d,di,recorded,amount},i) => {
    const status = !recorded ? 'missing' : HIDE ? 'masked' : !amount ? 'zero' : amount > limitFor(di) ? 'above' : '';
    const height = HIDE ? 0 : Math.round(100*amount/max);
    const label = (LANG ? mlText(fmtDay(d)) : '') || fmtDay(d);
    return '<button type="button" class="' + status + '" aria-label="' + esc(label + ', ' + (recorded ? rs(amount) : uiWord('Not logged'))) +
      '" data-act="spday" data-d="' + di + '"' + (i === 6 ? ' aria-current="date"' : '') +
      '><span><i style="height:' + height + '%"></i></span><b data-keep>' + (WKH[core.lang] || WKH.en)[(d.getDay()+6)%7] + '</b></button>';
  }).join('');
  /* The streak sits here, over the bars that show which days were logged. */
  const st = streakNow();
  const streak = '<p class="streak-say' + (st ? '' : ' none') + '">' + uiIcon('flame') + '<span>' +
    (st ? '<b>' + st + '-day streak</b>' + (checked(iso(t)) ? '' : ', log today to keep it') : 'No streak yet. Log today to start one.') + '</span></p>';
  return '<section class="week-panel"><div><h2>' + uiWord('Last 7 days') + '</h2><strong>' +
    rs(sum(days.map(x => x.amount))) + '</strong></div>' + streak + '<div class="day-bars" role="group" aria-label="Logged on ' + days.filter(x => x.recorded).length + ' of the last 7 days">' + bars + '</div>' + outlook.summary() + homeHealth() + '</section>';
}
function prepareInterface(){
  $('#brand-symbol').toggleAttribute('hidden',cur !== 'home');
  if (cur === 'home') {
    $$('#view details.fold').forEach(d => {
      d.open = openFolds.has(d.id);
      d.addEventListener('toggle', () => {
        if (!d.isConnected) return;
        if (d.open) openFolds.add(d.id); else openFolds.delete(d.id);
      });
    });
    return;
  }
  if (cur === 'plan' && plSeg === 'tools') { addPinButtons(); return; }
  if (simpleOn()) return;
  const related = cur === 'spends' ? (spSeg === 'log' ? [['btreceipt','receipt','Scan receipt'], ['range','back','Reports']] : null) :
    cur === 'bills' ? [['mandates','repeat','Autopay'], ['planner','life','Planner']] :
    cur === 'cards' ? [['btcheck','yours','Reconcile'], ['btcard','plan','Compare cards']] : null;
  if (related) {
    const after = $('#mn-have') || $('#view .segnav');
    if (after) after.insertAdjacentHTML('afterend', '<div class="related">' + related.map(a => actionButton(...a)).join('') + '</div>');
  }
}
