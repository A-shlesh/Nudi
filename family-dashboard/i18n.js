// English, Kannada and Hindi copy for the Family Link dashboard.

const words = {
  brand: ["Nudi Family", "ನುಡಿ ಕುಟುಂಬ", "नुडी परिवार"],
  language: ["Language", "ಭಾಷೆ", "भाषा"],
  connectTitle: ["Connect to your family member", "ನಿಮ್ಮ ಮನೆಯವರನ್ನು ಸಂಪರ್ಕಿಸಿ", "अपने परिवार के सदस्य से जुड़ें"],
  pairInstructions: ["Ask them to open Family in Nudi and choose Connect family. Enter the six-digit code they see.", "ನುಡಿಯಲ್ಲಿ ಕುಟುಂಬವನ್ನು ತೆರೆದು ಕುಟುಂಬವನ್ನು ಸಂಪರ್ಕಿಸಿ ಆಯ್ಕೆ ಮಾಡಲು ಹೇಳಿ. ಅಲ್ಲಿ ಕಾಣುವ ಆರು ಅಂಕಿಯ ಕೋಡ್ ನಮೂದಿಸಿ.", "उनसे नुडी में परिवार खोलकर परिवार से जुड़ें चुनने को कहें। वहाँ दिखने वाला छह अंकों का कोड डालें।"],
  name: ["Your name", "ನಿಮ್ಮ ಹೆಸರು", "आपका नाम"],
  code: ["Six-digit code", "ಆರು ಅಂಕಿಯ ಕೋಡ್", "छह अंकों का कोड"],
  connect: ["Connect", "ಸಂಪರ್ಕಿಸಿ", "जुड़ें"],
  pairPrivacy: ["You’ll see the questions they send, their approval requests and their Nudi activity.", "ಅವರು ಕಳುಹಿಸಿದ ಪ್ರಶ್ನೆಗಳು, ಅನುಮತಿ ವಿನಂತಿಗಳು ಮತ್ತು ನುಡಿ ಚಟುವಟಿಕೆಗಳು ನಿಮಗೆ ಕಾಣುತ್ತವೆ.", "आपको उनके भेजे सवाल, मंज़ूरी के अनुरोध और नुडी की गतिविधि दिखेगी।"],
  badCode: ["Check the six digits. The code may have expired.", "ಆರು ಅಂಕಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ. ಕೋಡ್ ಅವಧಿ ಮುಗಿದಿರಬಹುದು.", "छह अंक जाँचें। हो सकता है कोड की समय-सीमा खत्म हो गई हो।"],
  tooMany: ["Too many attempts. Try again in 10 minutes.", "ಹಲವು ಬಾರಿ ಪ್ರಯತ್ನಿಸಲಾಗಿದೆ. 10 ನಿಮಿಷಗಳ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", "बहुत बार कोशिश की गई। 10 मिनट बाद फिर कोशिश करें।"],
  disconnected: ["The connection ended. Enter a new code to reconnect.", "ಸಂಪರ್ಕ ಮುಗಿದಿದೆ. ಮತ್ತೆ ಸಂಪರ್ಕಿಸಲು ಹೊಸ ಕೋಡ್ ನಮೂದಿಸಿ.", "कनेक्शन खत्म हो गया। फिर जुड़ने के लिए नया कोड डालें।"],
  waiting: ["Waiting for {name} to allow", "{name} ಅವರ ಅನುಮತಿಗಾಗಿ ಕಾಯುತ್ತಿದ್ದೇವೆ", "{name} की अनुमति का इंतज़ार है"],
  waitInstructions: ["Ask them to tap Allow in the Nudi side panel.", "ನುಡಿ ಪಕ್ಕದ ಫಲಕದಲ್ಲಿ ಅನುಮತಿಸಿ ಒತ್ತಲು ಹೇಳಿ.", "उनसे नुडी के साइड पैनल में अनुमति दें दबाने को कहें।"],
  cancelPair: ["Back to pairing", "ಸಂಪರ್ಕ ಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ", "कनेक्शन पेज पर लौटें"],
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
  alreadyAnswered: ["That request is no longer open, or sharing is paused.", "ಆ ವಿನಂತಿ ಈಗ ಬಾಕಿ ಇಲ್ಲ ಅಥವಾ ಹಂಚಿಕೆ ವಿರಾಮದಲ್ಲಿದೆ.", "वह अनुरोध अब लंबित नहीं है या शेयरिंग रुकी हुई है।"],
  history: ["Recent activity", "ಇತ್ತೀಚಿನ ಚಟುವಟಿಕೆ", "हाल की गतिविधि"],
  lastWeek: ["Last 7 days", "ಕಳೆದ 7 ದಿನಗಳು", "पिछले 7 दिन"],
  paymentsStopped: ["Payments stopped", "ನಿಲ್ಲಿಸಿದ ಪಾವತಿಗಳು", "रोके गए भुगतान"],
  moneySaved: ["Money saved", "ಉಳಿಸಿದ ಹಣ", "बचत"],
  emptyHistory: ["No activity to show yet.", "ತೋರಿಸಲು ಇನ್ನೂ ಚಟುವಟಿಕೆ ಇಲ್ಲ.", "अभी दिखाने के लिए कोई गतिविधि नहीं है।"],
  paymentApproved: ["Approved a payment on {site}", "{site} ನಲ್ಲಿ ಪಾವತಿಯನ್ನು ಅನುಮೋದಿಸಲಾಗಿದೆ", "{site} पर भुगतान मंज़ूर हुआ"],
  paymentBlocked: ["Blocked a payment on {site}", "{site} ನಲ್ಲಿ ಪಾವತಿಯನ್ನು ತಡೆಯಲಾಗಿದೆ", "{site} पर भुगतान रोका गया"],
  siteApproved: ["Approved {site} as genuine", "{site} ನಿಜವಾದ ವೆಬ್‌ಸೈಟ್ ಎಂದು ಅನುಮೋದಿಸಲಾಗಿದೆ", "{site} को असली वेबसाइट माना गया"],
  siteBlocked: ["Kept the warning for {site}", "{site} ಗಾಗಿ ಎಚ್ಚರಿಕೆ ಮುಂದುವರಿಸಲಾಗಿದೆ", "{site} के लिए चेतावनी जारी है"],
  paymentStopped: ["Nudi stopped a payment", "ನುಡಿ ಪಾವತಿಯನ್ನು ನಿಲ್ಲಿಸಿತು", "नुडी ने एक भुगतान रोका"],
  paymentStoppedAmount: ["Nudi stopped a payment of {amount}", "ನುಡಿ {amount} ಪಾವತಿಯನ್ನು ನಿಲ್ಲಿಸಿತು", "नुडी ने {amount} का भुगतान रोका"],
  extraRemoved: ["Nudi removed an extra charge and saved {amount}", "ನುಡಿ ಹೆಚ್ಚುವರಿ ಶುಲ್ಕ ತೆಗೆದು {amount} ಉಳಿಸಿತು", "नुडी ने अतिरिक्त शुल्क हटाकर {amount} बचाए"],
  weeklyNote: ["This week’s note", "ಈ ವಾರದ ಟಿಪ್ಪಣಿ", "इस हफ़्ते का सारांश"],
  digest: ["Nudi helped with {tasks} tasks, stopped {stopped} payments and saved {amount} this week.", "ಈ ವಾರ ನುಡಿ {tasks} ಕೆಲಸಗಳಿಗೆ ನೆರವಾಯಿತು, {stopped} ಪಾವತಿಗಳನ್ನು ನಿಲ್ಲಿಸಿತು ಮತ್ತು {amount} ಉಳಿಸಿತು.", "इस हफ़्ते नुडी ने {tasks} कामों में मदद की, {stopped} भुगतान रोके और {amount} बचाए।"],
  callSettings: ["Phone number for the Call button", "ಕರೆ ಬಟನ್‌ಗಾಗಿ ಫೋನ್ ಸಂಖ್ಯೆ", "फ़ोन करें बटन के लिए नंबर"],
  phone: ["Your phone number", "ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆ", "आपका फ़ोन नंबर"],
  phoneHelp: ["This number is shared with your paired family member. Include the country code, or leave it blank to remove it.", "ಈ ಸಂಖ್ಯೆಯನ್ನು ಸಂಪರ್ಕಗೊಂಡ ಮನೆಯವರೊಂದಿಗೆ ಹಂಚಲಾಗುತ್ತದೆ. ದೇಶದ ಕೋಡ್ ಸೇರಿಸಿ ಅಥವಾ ಸಂಖ್ಯೆ ತೆಗೆದುಹಾಕಲು ಖಾಲಿ ಬಿಡಿ.", "यह नंबर आपसे जुड़े परिवार के सदस्य को दिखेगा। देश का कोड लगाएँ या नंबर हटाने के लिए जगह खाली छोड़ दें।"],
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
