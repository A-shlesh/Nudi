// English, Kannada and Hindi copy for the Family Connect dashboard.

const words = {
  brand: ["Nudi Family", "ನುಡಿ ಕುಟುಂಬ", "नुडी परिवार"],
  language: ["Language", "ಭಾಷೆ", "भाषा"],
  startTitle: ["Join with an invite", "ಆಹ್ವಾನದ ಮೂಲಕ ಸೇರಿ", "न्योते से जुड़ें"],
  startHelp: ["Ask them to open Family in Nudi and tap Add family. Scan the QR code with your phone camera, or open the WhatsApp link they send you.", "ನುಡಿಯಲ್ಲಿ ಕುಟುಂಬ ತೆರೆದು ಕುಟುಂಬದವರನ್ನು ಸೇರಿಸಿ ಒತ್ತಲು ಹೇಳಿ. QR ಕೋಡ್ ಅನ್ನು ನಿಮ್ಮ ಫೋನ್ ಕ್ಯಾಮೆರಾದಿಂದ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, ಅಥವಾ ಅವರು ಕಳುಹಿಸುವ ವಾಟ್ಸಾಪ್ ಲಿಂಕ್ ತೆರೆಯಿರಿ.", "उनसे नुडी में परिवार खोलकर परिवार जोड़ें दबाने को कहें। QR कोड को अपने फ़ोन के कैमरे से स्कैन करें, या उनका भेजा व्हाट्सऐप लिंक खोलें।"],
  joinTitle: ["You’re invited to help", "ಸಹಾಯ ಮಾಡಲು ನಿಮಗೆ ಆಹ್ವಾನವಿದೆ", "आपको मदद के लिए बुलाया गया है"],
  join: ["Join", "ಸೇರಿ", "जुड़ें"],
  badInvite: ["This invite has expired or was already used. Ask for a new one.", "ಈ ಆಹ್ವಾನದ ಅವಧಿ ಮುಗಿದಿದೆ ಅಥವಾ ಈಗಾಗಲೇ ಬಳಸಲಾಗಿದೆ. ಹೊಸದನ್ನು ಕೇಳಿ.", "इस न्योते की समय-सीमा खत्म हो गई है या यह पहले ही इस्तेमाल हो चुका है। नया न्योता माँगें।"],
  cancelJoin: ["Cancel", "ರದ್ದುಮಾಡಿ", "रद्द करें"],
  helpers: ["Helping: {names}", "ಸಹಾಯ ಮಾಡುತ್ತಿರುವವರು: {names}", "मदद कर रहे हैं: {names}"],
  someone: ["Someone", "ಯಾರೋ", "कोई"],
  name: ["Your name", "ನಿಮ್ಮ ಹೆಸರು", "आपका नाम"],
  pairPrivacy: ["You’ll see the questions they send, their approval requests and their Nudi activity.", "ಅವರು ಕಳುಹಿಸಿದ ಪ್ರಶ್ನೆಗಳು, ಅನುಮತಿ ವಿನಂತಿಗಳು ಮತ್ತು ನುಡಿ ಚಟುವಟಿಕೆಗಳು ನಿಮಗೆ ಕಾಣುತ್ತವೆ.", "आपको उनके भेजे सवाल, मंज़ूरी के अनुरोध और नुडी की गतिविधि दिखेगी।"],
  disconnected: ["You are no longer connected. Ask for a new invite to join again.", "ನೀವು ಈಗ ಸಂಪರ್ಕದಲ್ಲಿಲ್ಲ. ಮತ್ತೆ ಸೇರಲು ಹೊಸ ಆಹ್ವಾನ ಕೇಳಿ.", "अब आप जुड़े नहीं हैं। फिर से जुड़ने के लिए नया न्योता माँगें।"],
  waiting: ["Waiting for {name} to allow", "{name} ಅವರ ಅನುಮತಿಗಾಗಿ ಕಾಯುತ್ತಿದ್ದೇವೆ", "{name} की अनुमति का इंतज़ार है"],
  waitInstructions: ["Ask them to tap Allow in Nudi.", "ನುಡಿಯಲ್ಲಿ ಅನುಮತಿಸಿ ಒತ್ತಲು ಹೇಳಿ.", "उनसे नुडी में अनुमति दें दबाने को कहें।"],
  sharing: ["Connected to {name}", "{name} ಅವರೊಂದಿಗೆ ಸಂಪರ್ಕಗೊಂಡಿದೆ", "{name} से जुड़े हैं"],
  paused: ["{name} paused sharing", "{name} ಹಂಚಿಕೆಯನ್ನು ವಿರಾಮಗೊಳಿಸಿದ್ದಾರೆ", "{name} ने शेयरिंग रोक दी है"],
  needs: ["Needs you now", "ಈಗ ನಿಮ್ಮ ನೆರವು ಬೇಕು", "अभी आपकी मदद चाहिए"],
  requestCount: ["Open requests · {count}", "ಬಾಕಿ ವಿನಂತಿಗಳು · {count}", "लंबित अनुरोध · {count}"],
  allClear: ["You’re caught up. New questions and approvals will appear here.", "ಎಲ್ಲ ವಿನಂತಿಗಳಿಗೆ ಉತ್ತರ ನೀಡಲಾಗಿದೆ. ಹೊಸ ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಅನುಮತಿ ವಿನಂತಿಗಳು ಇಲ್ಲಿ ಕಾಣುತ್ತವೆ.", "अभी कोई अनुरोध बाकी नहीं है। नए सवाल और मंज़ूरी के अनुरोध यहाँ दिखेंगे।"],
  questionFrom: ["Question from {name}", "{name} ಅವರ ಪ್ರಶ್ನೆ", "{name} का सवाल"],
  reply: ["Your reply", "ನಿಮ್ಮ ಉತ್ತರ", "आपका जवाब"],
  sendReply: ["Send reply", "ಉತ್ತರ ಕಳುಹಿಸಿ", "जवाब भेजें"],
  waitCall: ["Wait, I’ll call you", "ಸ್ವಲ್ಪ ಕಾಯಿರಿ, ನಾನು ಕರೆ ಮಾಡುತ್ತೇನೆ", "इंतज़ार कीजिए, मैं फ़ोन करूँगा"],
  stopPayment: ["Don’t pay, close this page", "ಪಾವತಿಸಬೇಡಿ, ಈ ಪುಟವನ್ನು ಮುಚ್ಚಿ", "भुगतान मत कीजिए, यह पेज बंद करें"],
  replySent: ["Reply sent.", "ಉತ್ತರ ಕಳುಹಿಸಲಾಗಿದೆ.", "जवाब भेज दिया गया।"],
  paymentRequest: ["{name} wants to pay", "{name} ಪಾವತಿಸಲು ಬಯಸುತ್ತಾರೆ", "{name} भुगतान करना चाहते हैं"],
  siteRequest: ["{name} wants you to check this website", "{name} ಈ ವೆಬ್‌ಸೈಟ್ ಪರಿಶೀಲಿಸಲು ಕೇಳಿದ್ದಾರೆ", "{name} आपसे यह वेबसाइट जाँचने को कहते हैं"],
  pendingAmount: ["Check the amount with them", "ಅವರನ್ನು ಕೇಳಿ ಮೊತ್ತ ಪರಿಶೀಲಿಸಿ", "उनसे रकम की पुष्टि करें"],
  websiteAdvice: ["Only approve if you know this is the real website.", "ಇದು ನಿಜವಾದ ವೆಬ್‌ಸೈಟ್ ಎಂದು ಖಚಿತವಾದರೆ ಮಾತ್ರ ಅನುಮೋದಿಸಿ.", "मंज़ूरी तभी दें जब आप जानते हों कि यह असली वेबसाइट है।"],
  reasons: ["Why Nudi flagged it", "ನುಡಿ ಏಕೆ ಎಚ್ಚರಿಸಿತು", "नुडी ने चेतावनी क्यों दी"],
  AGE_UNKNOWN: ["Nudi couldn’t check the age of this website.", "ಈ ವೆಬ್‌ಸೈಟ್ ಎಷ್ಟು ಹಳೆಯದು ಎಂದು ನುಡಿ ಪರಿಶೀಲಿಸಲಿಲ್ಲ.", "नुडी इस वेबसाइट की उम्र जाँच नहीं सका।"],
  AGE_NEW: ["This website is very new.", "ಈ ವೆಬ್‌ಸೈಟ್ ತುಂಬಾ ಹೊಸದು.", "यह वेबसाइट बहुत नई है।"],
  AGE_YOUNG: ["This website is less than six months old.", "ಈ ವೆಬ್‌ಸೈಟ್ ಆರು ತಿಂಗಳಿಗಿಂತ ಹೊಸದು.", "यह वेबसाइट छह महीने से कम पुरानी है।"],
  BRAND_IN_NAME: ["The name uses another company’s brand.", "ಈ ಹೆಸರು ಬೇರೊಂದು ಸಂಸ್ಥೆಯ ಬ್ರ್ಯಾಂಡ್ ಬಳಸುತ್ತದೆ.", "वेबसाइट के नाम में किसी दूसरी कंपनी का ब्रैंड है।"],
  NEAR_MISS: ["The address resembles another website with a small change.", "ಈ ವಿಳಾಸ ಬೇರೊಂದು ವೆಬ್‌ಸೈಟ್‌ನ ವಿಳಾಸದಂತೆ ಇದ್ದು, ಸಣ್ಣ ವ್ಯತ್ಯಾಸವಿದೆ.", "यह पता किसी दूसरी वेबसाइट के पते जैसा है और इसमें थोड़ा बदलाव है।"],
  reasonUnknown: ["Nudi flagged this website for review.", "ನುಡಿ ಈ ವೆಬ್‌ಸೈಟ್ ಪರಿಶೀಲಿಸಲು ಸೂಚಿಸಿದೆ.", "नुडी ने इस वेबसाइट की जाँच करने को कहा है।"],
  approve: ["Approve", "ಅನುಮೋದಿಸಿ", "मंज़ूर करें"],
  block: ["Block", "ತಡೆಯಿರಿ", "रोकें"],
  trust: ["Yes, it’s genuine", "ಹೌದು, ಇದು ನಿಜವಾದ ವೆಬ್‌ಸೈಟ್", "हाँ, यह असली है"],
  keepWarning: ["Keep warning", "ಎಚ್ಚರಿಕೆ ಮುಂದುವರಿಸಿ", "चेतावनी जारी रखें"],
  decisionSaved: ["Decision saved.", "ನಿರ್ಧಾರವನ್ನು ಉಳಿಸಲಾಗಿದೆ.", "फ़ैसला सहेज लिया गया।"],
  checking: ["Checking for requests…", "ವಿನಂತಿಗಳಿಗಾಗಿ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…", "अनुरोध देख रहे हैं…"],
  updateError: ["Couldn’t update Family Link. Try again shortly.", "ಕುಟುಂಬದ ಸಂಪರ್ಕವನ್ನು ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಹೊತ್ತಿನ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.", "परिवार से संपर्क अपडेट नहीं हुआ। थोड़ी देर में फिर कोशिश करें।"],
  alreadyAnswered: ["Someone else in the family already answered, or sharing is paused.", "ಕುಟುಂಬದ ಬೇರೊಬ್ಬರು ಈಗಾಗಲೇ ಉತ್ತರಿಸಿದ್ದಾರೆ ಅಥವಾ ಹಂಚಿಕೆ ವಿರಾಮದಲ್ಲಿದೆ.", "परिवार के किसी और ने पहले ही जवाब दे दिया है, या शेयरिंग रुकी हुई है।"],
  history: ["Recent activity", "ಇತ್ತೀಚಿನ ಚಟುವಟಿಕೆ", "हाल की गतिविधि"],
  lastWeek: ["Last 7 days", "ಕಳೆದ 7 ದಿನಗಳು", "पिछले 7 दिन"],
  paymentsStopped: ["Payments stopped", "ನಿಲ್ಲಿಸಿದ ಪಾವತಿಗಳು", "रोके गए भुगतान"],
  moneySaved: ["Money saved", "ಉಳಿಸಿದ ಹಣ", "बचत"],
  emptyHistory: ["No activity to show yet.", "ತೋರಿಸಲು ಇನ್ನೂ ಚಟುವಟಿಕೆ ಇಲ್ಲ.", "अभी दिखाने के लिए कोई गतिविधि नहीं है।"],
  paymentApproved: ["{name} approved a payment on {site}", "{site} ನಲ್ಲಿ ಪಾವತಿಯನ್ನು {name} ಅನುಮೋದಿಸಿದರು", "{name} ने {site} पर भुगतान मंज़ूर किया"],
  paymentBlocked: ["{name} blocked a payment on {site}", "{site} ನಲ್ಲಿ ಪಾವತಿಯನ್ನು {name} ತಡೆದರು", "{name} ने {site} पर भुगतान रोका"],
  siteApproved: ["{name} said {site} is genuine", "{site} ನಿಜವಾದ ವೆಬ್‌ಸೈಟ್ ಎಂದು {name} ಹೇಳಿದರು", "{name} ने कहा कि {site} असली है"],
  siteBlocked: ["{name} kept the warning for {site}", "{site} ಗಾಗಿ ಎಚ್ಚರಿಕೆಯನ್ನು {name} ಮುಂದುವರಿಸಿದರು", "{name} ने {site} के लिए चेतावनी जारी रखी"],
  paymentStopped: ["Nudi stopped a payment", "ನುಡಿ ಪಾವತಿಯನ್ನು ನಿಲ್ಲಿಸಿತು", "नुडी ने एक भुगतान रोका"],
  paymentStoppedAmount: ["Nudi stopped a payment of {amount}", "ನುಡಿ {amount} ಪಾವತಿಯನ್ನು ನಿಲ್ಲಿಸಿತು", "नुडी ने {amount} का भुगतान रोका"],
  extraRemoved: ["Nudi removed an extra charge and saved {amount}", "ನುಡಿ ಹೆಚ್ಚುವರಿ ಶುಲ್ಕ ತೆಗೆದು {amount} ಉಳಿಸಿತು", "नुडी ने अतिरिक्त शुल्क हटाकर {amount} बचाए"],
  weeklyNote: ["This week’s note", "ಈ ವಾರದ ಟಿಪ್ಪಣಿ", "इस हफ़्ते का सारांश"],
  digest: ["Nudi helped with {tasks} tasks, stopped {stopped} payments and saved {amount} this week.", "ಈ ವಾರ ನುಡಿ {tasks} ಕೆಲಸಗಳಿಗೆ ನೆರವಾಯಿತು, {stopped} ಪಾವತಿಗಳನ್ನು ನಿಲ್ಲಿಸಿತು ಮತ್ತು {amount} ಉಳಿಸಿತು.", "इस हफ़्ते नुडी ने {tasks} कामों में मदद की, {stopped} भुगतान रोके और {amount} बचाए।"],
  callSettings: ["Phone number for the Call button", "ಕರೆ ಬಟನ್‌ಗಾಗಿ ಫೋನ್ ಸಂಖ್ಯೆ", "फ़ोन करें बटन के लिए नंबर"],
  phone: ["Your phone number", "ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆ", "आपका फ़ोन नंबर"],
  phoneHelp: ["Only the person you help sees this number, on the Call button. Include the country code, or leave it blank to remove it.", "ನೀವು ಸಹಾಯ ಮಾಡುವವರಿಗೆ ಮಾತ್ರ ಈ ಸಂಖ್ಯೆ ಕರೆ ಬಟನ್‌ನಲ್ಲಿ ಕಾಣುತ್ತದೆ. ದೇಶದ ಕೋಡ್ ಸೇರಿಸಿ ಅಥವಾ ಸಂಖ್ಯೆ ತೆಗೆದುಹಾಕಲು ಖಾಲಿ ಬಿಡಿ.", "यह नंबर सिर्फ़ उन्हें फ़ोन करें बटन पर दिखेगा जिनकी आप मदद करते हैं। देश का कोड लगाएँ या नंबर हटाने के लिए जगह खाली छोड़ दें।"],
  phoneInvalid: ["Enter a valid number with a country code, such as +91.", "+91 ನಂತಹ ದೇಶದ ಕೋಡ್‌ನೊಂದಿಗೆ ಸರಿಯಾದ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.", "+91 जैसे देश कोड के साथ सही नंबर डालें।"],
  saveNumber: ["Save phone number", "ಫೋನ್ ಸಂಖ್ಯೆ ಉಳಿಸಿ", "फ़ोन नंबर सहेजें"],
  phoneSaved: ["Phone number updated.", "ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ನವೀಕರಿಸಲಾಗಿದೆ.", "फ़ोन नंबर अपडेट हो गया।"],
  disconnect: ["Disconnect this phone", "ಈ ಫೋನ್‌ನ ಸಂಪರ್ಕ ಕಡಿತಗೊಳಿಸಿ", "यह फ़ोन डिस्कनेक्ट करें"],
  safetySettings: ["Safety settings","ಸುರಕ್ಷತಾ ಆಯ್ಕೆಗಳು","सुरक्षा सेटिंग"],
  safetyConsent: ["New blocks and lower limits take effect after your family member accepts them.","ಹೊಸ ನಿರ್ಬಂಧಗಳು ಮತ್ತು ಕಡಿಮೆ ಮಿತಿಗಳು ನಿಮ್ಮ ಕುಟುಂಬದ ಸದಸ್ಯರು ಒಪ್ಪಿದ ನಂತರ ಜಾರಿಗೆ ಬರುತ್ತವೆ.","नई रोक और कम सीमा आपके परिवार के सदस्य की सहमति के बाद लागू होती हैं।"],
  safetySite: ["Website domain","ವೆಬ್‌ಸೈಟ್ ಡೊಮೇನ್","वेबसाइट का डोमेन"],
  safetyBlock: ["Suggest a block","ನಿರ್ಬಂಧ ಸೂಚಿಸಿ","रोक लगाने का सुझाव दें"],
  safetyLimit: ["Spending limit in rupees","ರೂಪಾಯಿಗಳಲ್ಲಿ ಖರ್ಚಿನ ಮಿತಿ","रुपयों में खर्च की सीमा"],
  safetySaveLimit: ["Save spending limit","ಖರ್ಚಿನ ಮಿತಿ ಉಳಿಸಿ","खर्च की सीमा सहेजें"],
  safetyRemoveLimit: ["Remove spending limit","ಖರ್ಚಿನ ಮಿತಿ ತೆಗೆದುಹಾಕಿ","खर्च की सीमा हटाएँ"],
  safetyRemoveBlock: ["Remove {site} from the blocklist","ನಿರ್ಬಂಧ ಪಟ್ಟಿಯಿಂದ {site} ತೆಗೆದುಹಾಕಿ","{site} को रोक सूची से हटाएँ"],
  safetyOn: ["{setting} · On","{setting} · ಆನ್","{setting} · लागू"],
  safetyWaiting: ["{setting} · Waiting for approval","{setting} · ಒಪ್ಪಿಗೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ","{setting} · सहमति का इंतज़ार"],
  safetySaved: ["Safety settings updated.","ಸುರಕ್ಷತಾ ಆಯ್ಕೆಗಳನ್ನು ನವೀಕರಿಸಲಾಗಿದೆ.","सुरक्षा सेटिंग अपडेट हो गई।"],
  safetyInvalid: ["Enter a valid domain or a whole-rupee limit from ₹100 to ₹10,00,000.","ಸರಿಯಾದ ಡೊಮೇನ್ ಅಥವಾ ₹100 ರಿಂದ ₹10,00,000 ವರೆಗಿನ ಪೂರ್ಣ ರೂಪಾಯಿ ಮಿತಿಯನ್ನು ನಮೂದಿಸಿ.","सही डोमेन या ₹100 से ₹10,00,000 के बीच पूरे रुपयों में सीमा डालें।"],
  safetyBlocked: ["Nudi kept a family member off {site}","ನುಡಿ ಮನೆಯ ಸದಸ್ಯರನ್ನು {site} ಬಳಸದಂತೆ ತಡೆಯಿತು","नुडी ने परिवार के सदस्य को {site} से दूर रखा"],
  safetyReported: ["A family member reported {site}","ಮನೆಯ ಸದಸ್ಯರು {site} ಬಗ್ಗೆ ದೂರು ನೀಡಿದ್ದಾರೆ","परिवार के सदस्य ने {site} की रिपोर्ट की"],
  safetyReached: ["A {amount} payment on {site} was above the spending limit","{site} ನಲ್ಲಿ {amount} ಪಾವತಿ ಖರ್ಚಿನ ಮಿತಿಯನ್ನು ಮೀರಿದೆ","{site} पर {amount} का भुगतान खर्च की सीमा से ज़्यादा था"],
  safetyAccepted: ["A family member accepted a safety setting","ಮನೆಯ ಸದಸ್ಯರು ಸುರಕ್ಷತಾ ಆಯ್ಕೆಯನ್ನು ಒಪ್ಪಿದರು","परिवार के सदस्य ने सुरक्षा सेटिंग स्वीकार की"],
};

export let language = "en";
export let locale = "en-IN";

export function setLanguage(value) {
  language = ["en", "kn", "hi"].includes(value) ? value : "en";
  locale = language + "-IN";
  document.documentElement.lang = language;
  document.title = t("brand");
  document.querySelectorAll("[data-text]").forEach((node) => { node.textContent = t(node.dataset.text); });
}

export function t(key, values = {}) {
  const index = { en: 0, kn: 1, hi: 2 }[language];
  return (words[key]?.[index] ?? words[key]?.[0] ?? "").replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}
