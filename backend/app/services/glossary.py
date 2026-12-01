"""
"Explain this" without AI: a small glossary of words that confuse people,
in English, Kannada and Hindi.
"""

from ..schemas import SpeechLanguage

GLOSSARY: dict[str, dict[str, str]] = {
    "otp": {
        "en": "An OTP is a one-time code sent to your phone to confirm it is really you. Never tell it to anyone, not even someone who says they are from the bank.",
        "kn": "OTP ಎಂದರೆ ನೀವೇ ಎಂದು ಖಚಿತಪಡಿಸಲು ನಿಮ್ಮ ಫೋನ್‌ಗೆ ಬರುವ ಒಂದು ಬಾರಿಯ ಸಂಖ್ಯೆ. ಬ್ಯಾಂಕಿನಿಂದ ಎಂದು ಹೇಳುವವರಿಗೂ ಅದನ್ನು ಹೇಳಬೇಡಿ.",
        "hi": "OTP एक बार काम आने वाला कोड है, जो आपके फ़ोन पर यह पक्का करने के लिए आता है कि यह आप ही हैं। इसे किसी को न बताएं, बैंक से होने का दावा करने वाले को भी नहीं।",
    },
    "kyc": {
        "en": "KYC means 'Know Your Customer': your bank checking your identity. Banks never ask you to update KYC through a link or a phone call. Visit the branch instead.",
        "kn": "KYC ಎಂದರೆ ಬ್ಯಾಂಕ್ ನಿಮ್ಮ ಗುರುತನ್ನು ಪರಿಶೀಲಿಸುವುದು. ಲಿಂಕ್ ಅಥವಾ ಫೋನ್ ಕರೆ ಮೂಲಕ KYC ನವೀಕರಿಸಲು ಬ್ಯಾಂಕ್ ಎಂದಿಗೂ ಕೇಳುವುದಿಲ್ಲ. ಬದಲಿಗೆ ಶಾಖೆಗೆ ಹೋಗಿ.",
        "hi": "KYC का मतलब है बैंक का आपकी पहचान जाँचना। बैंक कभी लिंक या फ़ोन कॉल से KYC अपडेट करने को नहीं कहते। इसके बजाय शाखा जाएँ।",
    },
    "cvv": {
        "en": "The CVV is the 3-digit number on the back of your card. Never share it with anyone.",
        "kn": "CVV ನಿಮ್ಮ ಕಾರ್ಡ್‌ನ ಹಿಂಭಾಗದಲ್ಲಿರುವ 3 ಅಂಕಿಗಳ ಸಂಖ್ಯೆ. ಅದನ್ನು ಯಾರಿಗೂ ಹೇಳಬೇಡಿ.",
        "hi": "CVV आपके कार्ड के पीछे लिखा 3 अंकों का नंबर है। इसे कभी किसी को न बताएं।",
    },
    "upi pin": {
        "en": "Your UPI PIN is your secret number for sending money. You never need it to RECEIVE money.",
        "kn": "UPI PIN ಹಣ ಕಳುಹಿಸಲು ಬಳಸುವ ನಿಮ್ಮ ರಹಸ್ಯ ಸಂಖ್ಯೆ. ಹಣ ಪಡೆಯಲು ಅದು ಎಂದಿಗೂ ಬೇಕಾಗುವುದಿಲ್ಲ.",
        "hi": "UPI PIN पैसे भेजने का आपका गुप्त नंबर है। पैसे पाने के लिए इसकी कभी ज़रूरत नहीं होती।",
    },
    "convenience fee": {
        "en": "A convenience fee is an extra charge for paying online. Check the total before you pay.",
        "kn": "ಕನ್ವೀನಿಯನ್ಸ್ ಫೀ ಎಂದರೆ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಪಾವತಿಸುವುದಕ್ಕೆ ಹೆಚ್ಚುವರಿ ಶುಲ್ಕ. ಪಾವತಿಸುವ ಮೊದಲು ಒಟ್ಟು ಮೊತ್ತ ನೋಡಿ.",
        "hi": "कन्वीनियंस फ़ीस ऑनलाइन भुगतान का अतिरिक्त शुल्क है। भुगतान से पहले कुल रकम देख लें।",
    },
    "processing fee": {
        "en": "A processing fee is an extra charge added to the price. Check the total before you pay.",
        "kn": "ಪ್ರೊಸೆಸಿಂಗ್ ಫೀ ಎಂದರೆ ಬೆಲೆಗೆ ಸೇರಿಸಿದ ಹೆಚ್ಚುವರಿ ಶುಲ್ಕ. ಪಾವತಿಸುವ ಮೊದಲು ಒಟ್ಟು ಮೊತ್ತ ನೋಡಿ.",
        "hi": "प्रोसेसिंग फ़ीस कीमत में जोड़ा गया अतिरिक्त शुल्क है। भुगतान से पहले कुल रकम देख लें।",
    },
    "gst": {
        "en": "GST is a government tax added to the price. It is normal on most bills.",
        "kn": "GST ಬೆಲೆಗೆ ಸೇರಿಸುವ ಸರ್ಕಾರಿ ತೆರಿಗೆ. ಹೆಚ್ಚಿನ ಬಿಲ್‌ಗಳಲ್ಲಿ ಇದು ಸಾಮಾನ್ಯ.",
        "hi": "GST कीमत में जुड़ने वाला सरकारी टैक्स है। ज़्यादातर बिलों पर यह सामान्य है।",
    },
    "emi": {
        "en": "EMI means paying in monthly parts instead of all at once. It often costs more in total because of interest.",
        "kn": "EMI ಎಂದರೆ ಒಮ್ಮೆಲೇ ಕಟ್ಟುವ ಬದಲು ತಿಂಗಳ ಕಂತುಗಳಲ್ಲಿ ಕಟ್ಟುವುದು. ಬಡ್ಡಿಯಿಂದಾಗಿ ಒಟ್ಟು ಮೊತ್ತ ಹೆಚ್ಚಾಗುವುದು ಸಾಮಾನ್ಯ.",
        "hi": "EMI का मतलब है पूरी रकम एक साथ देने के बजाय हर महीने किस्तों में देना। ब्याज के कारण कुल रकम अक्सर ज़्यादा हो जाती है।",
    },
    "auto-debit": {
        "en": "Auto-debit means money is taken from your account every month without asking you again. Only allow it if you are sure.",
        "kn": "ಆಟೋ-ಡೆಬಿಟ್ ಎಂದರೆ ಪ್ರತಿ ತಿಂಗಳು ನಿಮ್ಮನ್ನು ಮತ್ತೆ ಕೇಳದೆ ಖಾತೆಯಿಂದ ಹಣ ತೆಗೆಯಲಾಗುತ್ತದೆ. ಖಚಿತವಿದ್ದರೆ ಮಾತ್ರ ಅನುಮತಿಸಿ.",
        "hi": "ऑटो-डेबिट का मतलब है कि हर महीने आपसे दोबारा पूछे बिना खाते से पैसे कट जाते हैं। पक्का हो तभी इसकी अनुमति दें।",
    },
    "autopay": {
        "en": "Autopay means money is taken from your account automatically, again and again. Only allow it if you are sure.",
        "kn": "ಆಟೋಪೇ ಎಂದರೆ ನಿಮ್ಮ ಖಾತೆಯಿಂದ ಮತ್ತೆ ಮತ್ತೆ ತಾನಾಗಿಯೇ ಹಣ ತೆಗೆಯಲಾಗುತ್ತದೆ. ಖಚಿತವಿದ್ದರೆ ಮಾತ್ರ ಅನುಮತಿಸಿ.",
        "hi": "ऑटोपे का मतलब है कि आपके खाते से बार-बार अपने आप पैसे कटते हैं। पक्का हो तभी इसकी अनुमति दें।",
    },
    "subscription": {
        "en": "A subscription charges you again every month or year until you cancel it.",
        "kn": "ಚಂದಾದಾರಿಕೆ ಎಂದರೆ ನೀವು ರದ್ದು ಮಾಡುವವರೆಗೆ ಪ್ರತಿ ತಿಂಗಳು ಅಥವಾ ವರ್ಷ ಮತ್ತೆ ಹಣ ತೆಗೆಯಲಾಗುತ್ತದೆ.",
        "hi": "सब्सक्रिप्शन में जब तक आप रद्द न करें, हर महीने या साल फिर से पैसे कटते हैं।",
    },
    "protection plan": {
        "en": "A protection plan is an extra you pay for. It is usually optional; you can untick it.",
        "kn": "ಪ್ರೊಟೆಕ್ಷನ್ ಪ್ಲಾನ್ ನೀವು ಹೆಚ್ಚುವರಿಯಾಗಿ ಹಣ ಕೊಡುವ ಸೇವೆ. ಸಾಮಾನ್ಯವಾಗಿ ಇದು ಐಚ್ಛಿಕ; ನೀವು ಅದನ್ನು ತೆಗೆಯಬಹುದು.",
        "hi": "प्रोटेक्शन प्लान एक अतिरिक्त चीज़ है जिसके पैसे लगते हैं। यह आमतौर पर ज़रूरी नहीं होता; आप इसे हटा सकते हैं।",
    },
    "free trial": {
        "en": "A free trial often starts charging you automatically when it ends. Note the date so you can cancel.",
        "kn": "ಉಚಿತ ಪ್ರಯೋಗ ಮುಗಿದಾಗ ಆಗಾಗ ತಾನಾಗಿಯೇ ಹಣ ತೆಗೆಯಲು ಶುರುವಾಗುತ್ತದೆ. ರದ್ದು ಮಾಡಲು ದಿನಾಂಕವನ್ನು ಬರೆದಿಟ್ಟುಕೊಳ್ಳಿ.",
        "hi": "फ़्री ट्रायल खत्म होने पर अक्सर अपने आप पैसे कटने लगते हैं। रद्द करने के लिए तारीख याद रखें।",
    },
    "consumer number": {
        "en": "The consumer number is the ID of your electricity or gas connection. It is printed at the top of your paper bill.",
        "kn": "ಕನ್ಸ್ಯೂಮರ್ ನಂಬರ್ ನಿಮ್ಮ ವಿದ್ಯುತ್ ಅಥವಾ ಗ್ಯಾಸ್ ಸಂಪರ್ಕದ ಗುರುತಿನ ಸಂಖ್ಯೆ. ಅದು ನಿಮ್ಮ ಕಾಗದದ ಬಿಲ್‌ನ ಮೇಲ್ಭಾಗದಲ್ಲಿ ಇರುತ್ತದೆ.",
        "hi": "कंज़्यूमर नंबर आपके बिजली या गैस कनेक्शन की पहचान है। यह आपके कागज़ी बिल में सबसे ऊपर छपा होता है।",
    },
    "anydesk": {
        "en": "AnyDesk lets someone else control your computer. Never install it because a caller or a website tells you to.",
        "kn": "AnyDesk ಇನ್ನೊಬ್ಬರಿಗೆ ನಿಮ್ಮ ಕಂಪ್ಯೂಟರ್ ನಿಯಂತ್ರಿಸಲು ಬಿಡುತ್ತದೆ. ಕರೆ ಮಾಡಿದವರು ಅಥವಾ ವೆಬ್‌ಸೈಟ್ ಹೇಳಿದರೆಂದು ಅದನ್ನು ಎಂದಿಗೂ ಸ್ಥಾಪಿಸಬೇಡಿ.",
        "hi": "AnyDesk से कोई दूसरा आपका कंप्यूटर चला सकता है। किसी कॉल करने वाले या वेबसाइट के कहने पर इसे कभी इंस्टॉल न करें।",
    },
    "refund": {
        "en": "Real refunds never need your OTP or PIN. If someone asks for one to 'send you a refund', it is a scam.",
        "kn": "ನಿಜವಾದ ರೀಫಂಡ್‌ಗೆ ನಿಮ್ಮ OTP ಅಥವಾ PIN ಎಂದಿಗೂ ಬೇಕಾಗುವುದಿಲ್ಲ. 'ರೀಫಂಡ್ ಕಳುಹಿಸಲು' ಯಾರಾದರೂ ಅದನ್ನು ಕೇಳಿದರೆ, ಅದು ವಂಚನೆ.",
        "hi": "असली रिफ़ंड के लिए कभी आपका OTP या PIN नहीं चाहिए। अगर कोई 'रिफ़ंड भेजने' के लिए इसे माँगे, तो यह धोखा है।",
    },
}

UNKNOWN = {
    "en": "I cannot explain this one without my AI helper. If it asks for money, an OTP or a password, stop and ask a family member first.",
    "kn": "AI ಸಹಾಯವಿಲ್ಲದೆ ಇದನ್ನು ವಿವರಿಸಲು ಆಗುವುದಿಲ್ಲ. ಇದು ಹಣ, OTP ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ಕೇಳಿದರೆ, ನಿಲ್ಲಿಸಿ ಮತ್ತು ಮೊದಲು ಮನೆಯವರನ್ನು ಕೇಳಿ.",
    "hi": "AI की मदद के बिना इसे समझाना अभी संभव नहीं है। अगर यह पैसे, OTP या पासवर्ड माँगे, तो रुकें और पहले परिवार से पूछें।",
}


def explain(text: str, language: SpeechLanguage = "en") -> str:
    """The glossary meaning of the first known word in the text, or a safe general answer."""
    lowered = text.lower()
    for word, meanings in GLOSSARY.items():
        if word in lowered:
            return meanings[language]
    return UNKNOWN[language]
