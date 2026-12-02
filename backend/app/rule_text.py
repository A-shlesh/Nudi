"""
The sentences of Nudi's fixed rules (scam warnings, website checks, the offline
summary) in English, Kannada and Hindi. Website and brand names are filled in as they are.
"""

from .schemas import SpeechLanguage

TEXT: dict[str, dict[str, str]] = {
    "en": {
        "rush": "This page is rushing you. Take your time. Real offers do not disappear in minutes.",
        "prize": "This looks like a prize scam. You cannot win something you did not enter.",
        "kyc": "Banks never ask you to update KYC through a link. Call your bank on its official number.",
        "otp_receive": "Never share an OTP to RECEIVE money. An OTP is only for sending money.",
        "screen_share": "Never install screen-sharing apps because a website or caller tells you to.",
        "extra": "Something extra may have been added to your order. Check the total before paying.",
        "guilt": "This page uses guilt words to push you. It is fine to say no.",
        "no_https_page": "This website is not secure (no https). Do not pay here.",
        "AGE_UNKNOWN": "I couldn't check how old this website is.",
        "AGE_NEW": "This website was made only {days} days ago. Scam websites are often brand new.",
        "AGE_YOUNG": "This website is less than 6 months old.",
        "OFFICIAL_BRAND": "This is the official {brand} website.",
        "BRAND_IN_NAME": "This website uses the name {brand}, but it is not the real {brand} website ({real}).",
        "NEAR_MISS": "This website name looks like {real} with a small change. Scammers do this to trick you.",
        "LOCAL": "This is a test page on your own computer.",
        "NO_HTTPS_SENSITIVE": "This website is not secure (no https), but it asks for a payment or a password.",
        "NO_HTTPS": "This website is not secure (no https).",
        "summary": "You are on {title}. Here are the main things you can do.",
        "summary_untitled": "You are on this website. Here are the main things you can do.",
        "type_field": "Type your {label}",
        "choose_field": "Choose: {label}",
    },
    "kn": {
        "rush": "ಈ ಪುಟ ನಿಮ್ಮನ್ನು ಅವಸರಪಡಿಸುತ್ತಿದೆ. ನಿಧಾನವಾಗಿ ನೋಡಿ. ನಿಜವಾದ ಕೊಡುಗೆಗಳು ಕೆಲವೇ ನಿಮಿಷಗಳಲ್ಲಿ ಮಾಯವಾಗುವುದಿಲ್ಲ.",
        "prize": "ಇದು ಬಹುಮಾನದ ಹೆಸರಿನ ವಂಚನೆಯಂತೆ ಕಾಣುತ್ತಿದೆ. ನೀವು ಭಾಗವಹಿಸದೇ ಇದ್ದ ಸ್ಪರ್ಧೆಯಲ್ಲಿ ಗೆಲ್ಲಲು ಸಾಧ್ಯವಿಲ್ಲ.",
        "kyc": "ಲಿಂಕ್ ಮೂಲಕ KYC ನವೀಕರಿಸುವಂತೆ ಬ್ಯಾಂಕ್ ಕೇಳುವುದಿಲ್ಲ. ಬ್ಯಾಂಕಿನ ಅಧಿಕೃತ ಸಂಖ್ಯೆಗೆ ಕರೆ ಮಾಡಿ.",
        "otp_receive": "ಹಣ ಪಡೆಯಲು OTP ಅನ್ನು ಎಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ. ಹಣ ಕಳುಹಿಸುವಾಗ ಮಾತ್ರ OTP ಬೇಕಾಗುತ್ತದೆ.",
        "screen_share": "ವೆಬ್‌ಸೈಟ್ ಅಥವಾ ಕರೆ ಮಾಡಿದವರು ಹೇಳಿದರೆಂದು ಸ್ಕ್ರೀನ್ ಹಂಚುವ ಆ್ಯಪ್‌ಗಳನ್ನು ಎಂದಿಗೂ ಸ್ಥಾಪಿಸಬೇಡಿ.",
        "extra": "ನಿಮ್ಮ ಆರ್ಡರ್‌ಗೆ ಹೆಚ್ಚುವರಿ ಅಂಶ ಸೇರಿಸಿರಬಹುದು. ಪಾವತಿಸುವ ಮೊದಲು ಒಟ್ಟು ಮೊತ್ತವನ್ನು ಪರಿಶೀಲಿಸಿ.",
        "guilt": "ಈ ಪುಟ ನಿಮ್ಮ ಮೇಲೆ ಒತ್ತಡ ತರಲು ಪ್ರಯತ್ನಿಸುತ್ತಿದೆ. ಬೇಡ ಎನ್ನುವುದು ಸರಿ.",
        "no_https_page": "ಈ ವೆಬ್‌ಸೈಟ್ ಸುರಕ್ಷಿತವಲ್ಲ (https ಇಲ್ಲ). ಇಲ್ಲಿ ಹಣ ಪಾವತಿಸಬೇಡಿ.",
        "AGE_UNKNOWN": "ಈ ವೆಬ್‌ಸೈಟ್ ಎಷ್ಟು ಹಳೆಯದು ಎಂದು ಪರಿಶೀಲಿಸಲು ಆಗಲಿಲ್ಲ.",
        "AGE_NEW": "ಈ ವೆಬ್‌ಸೈಟ್ ಅನ್ನು ಕೇವಲ {days} ದಿನಗಳ ಹಿಂದೆ ಮಾಡಲಾಗಿದೆ. ವಂಚನೆಯ ವೆಬ್‌ಸೈಟ್‌ಗಳು ಹೆಚ್ಚಾಗಿ ಹೊಸದಾಗಿರುತ್ತವೆ.",
        "AGE_YOUNG": "ಈ ವೆಬ್‌ಸೈಟ್ 6 ತಿಂಗಳಿಗಿಂತ ಕಡಿಮೆ ಹಳೆಯದು.",
        "OFFICIAL_BRAND": "ಇದು {brand} ನ ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್.",
        "BRAND_IN_NAME": "ಈ ವೆಬ್‌ಸೈಟ್ {brand} ಹೆಸರನ್ನು ಬಳಸುತ್ತಿದೆ, ಆದರೆ ಇದು ನಿಜವಾದ {brand} ವೆಬ್‌ಸೈಟ್ ({real}) ಅಲ್ಲ.",
        "NEAR_MISS": "ಈ ವೆಬ್‌ಸೈಟ್ ಹೆಸರು ಸ್ವಲ್ಪ ಬದಲಾವಣೆಯೊಂದಿಗೆ {real} ನಂತೆಯೇ ಇದೆ. ವಂಚಕರು ಮೋಸಗೊಳಿಸಲು ಹೀಗೆ ಮಾಡುತ್ತಾರೆ.",
        "LOCAL": "ಇದು ನಿಮ್ಮ ಕಂಪ್ಯೂಟರ್‌ನಲ್ಲೇ ಇರುವ ಪರೀಕ್ಷಾ ಪುಟ.",
        "NO_HTTPS_SENSITIVE": "ಈ ವೆಬ್‌ಸೈಟ್ ಸುರಕ್ಷಿತವಲ್ಲ (https ಇಲ್ಲ), ಆದರೂ ಹಣ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ಕೇಳುತ್ತಿದೆ.",
        "NO_HTTPS": "ಈ ವೆಬ್‌ಸೈಟ್ ಸುರಕ್ಷಿತವಲ್ಲ (https ಇಲ್ಲ).",
        "summary": "ನೀವು {title} ನಲ್ಲಿದ್ದೀರಿ. ನೀವು ಮಾಡಬಹುದಾದ ಮುಖ್ಯ ಕೆಲಸಗಳು ಇಲ್ಲಿವೆ.",
        "summary_untitled": "ಈ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ನೀವು ಮಾಡಬಹುದಾದ ಮುಖ್ಯ ಕೆಲಸಗಳು ಇಲ್ಲಿವೆ.",
        "type_field": "ನಿಮ್ಮ {label} ನಮೂದಿಸಿ",
        "choose_field": "{label} ಆಯ್ಕೆಮಾಡಿ",
    },
    "hi": {
        "rush": "यह पेज आपको जल्दी करने के लिए कह रहा है। आराम से देखें। असली ऑफ़र कुछ मिनट में गायब नहीं होते।",
        "prize": "यह इनाम के नाम पर धोखाधड़ी जैसी लगती है। जिस प्रतियोगिता में हिस्सा नहीं लिया, उसमें जीत नहीं सकते।",
        "kyc": "बैंक किसी लिंक से KYC अपडेट करने को नहीं कहते। बैंक के आधिकारिक नंबर पर फ़ोन करें।",
        "otp_receive": "पैसे पाने के लिए कभी OTP साझा न करें। OTP केवल पैसे भेजने के लिए होता है।",
        "screen_share": "किसी वेबसाइट या कॉल करने वाले के कहने पर स्क्रीन साझा करने वाला ऐप कभी इंस्टॉल न करें।",
        "extra": "हो सकता है आपके ऑर्डर में कुछ अतिरिक्त जोड़ दिया गया हो। भुगतान से पहले कुल रकम जाँच लें।",
        "guilt": "यह पेज आप पर दबाव डाल रहा है। मना करना ठीक है।",
        "no_https_page": "यह वेबसाइट सुरक्षित नहीं है (https नहीं है)। यहाँ पैसे न दें।",
        "AGE_UNKNOWN": "यह वेबसाइट कितनी पुरानी है, इसकी जाँच नहीं हो सकी।",
        "AGE_NEW": "यह वेबसाइट सिर्फ़ {days} दिन पहले बनी है। धोखाधड़ी वाली वेबसाइटें अक्सर बिल्कुल नई होती हैं।",
        "AGE_YOUNG": "यह वेबसाइट 6 महीने से भी कम पुरानी है।",
        "OFFICIAL_BRAND": "यह {brand} की आधिकारिक वेबसाइट है।",
        "BRAND_IN_NAME": "यह वेबसाइट {brand} का नाम इस्तेमाल करती है, पर यह असली {brand} वेबसाइट ({real}) नहीं है।",
        "NEAR_MISS": "इस वेबसाइट का नाम {real} जैसा है, बस थोड़ा बदला हुआ। धोखेबाज़ फँसाने के लिए ऐसा करते हैं।",
        "LOCAL": "यह आपके अपने कंप्यूटर पर एक टेस्ट पेज है।",
        "NO_HTTPS_SENSITIVE": "यह वेबसाइट सुरक्षित नहीं है (https नहीं है), फिर भी पैसे या पासवर्ड माँग रही है।",
        "NO_HTTPS": "यह वेबसाइट सुरक्षित नहीं है (https नहीं है)।",
        "summary": "आप {title} पर हैं। आप यहाँ ये मुख्य काम कर सकते हैं।",
        "summary_untitled": "इस वेबसाइट पर आप ये मुख्य काम कर सकते हैं।",
        "type_field": "अपना {label} लिखें",
        "choose_field": "{label} चुनें",
    },
}


def say(language: SpeechLanguage, key: str, **values: object) -> str:
    """The sentence for `key` in the chosen language, with values such as {brand} filled in."""
    return TEXT[language][key].format(**values)
