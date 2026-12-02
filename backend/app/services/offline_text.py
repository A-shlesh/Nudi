"""
The sentences of Nudi's offline answers (no AI), in English, Kannada and Hindi.
Amounts, dates and page labels are filled in exactly as they are on the page.
"""

from ..schemas import SpeechLanguage

TEXT: dict[str, dict[str, str]] = {
    "en": {
        "otp": "Never share your OTP, PIN or password with anyone. Not even with me. Nudi never reads them.",
        "danger": "Be careful. {message}",
        "caution": "Mostly fine, but {message}",
        "safe": "I did not find anything suspicious on this page. Still, never share your OTP.",
        "total": "The total to pay is {amount}. Please check it matches your bill.",
        "amounts": "The page shows {amounts}.",
        "no_amount": "I cannot see any amount of money on this page.",
        "due": "It is due on {date}.",
        "no_due": "I cannot find a due date on this page.",
        "not_sure": "Sorry, I am not sure. I can help with questions like: How much do I pay? When is it due? Is this page safe?",
    },
    "kn": {
        "otp": "ನಿಮ್ಮ OTP, PIN ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ಅನ್ನು ಯಾರಿಗೂ ಹೇಳಬೇಡಿ. ನನಗೂ ಹೇಳಬೇಡಿ. Nudi ಅವುಗಳನ್ನು ಎಂದಿಗೂ ಓದುವುದಿಲ್ಲ.",
        "danger": "ಜಾಗ್ರತೆ. ಈ ಪುಟದಲ್ಲಿ ಮೋಸದ ಲಕ್ಷಣಗಳಿವೆ. ಹಣ ಕಟ್ಟುವ ಮೊದಲು ಮನೆಯವರನ್ನು ಕೇಳಿ.",
        "caution": "ಬಹುತೇಕ ಸರಿ ಇದೆ, ಆದರೆ ಎಚ್ಚರಿಕೆಯಿಂದ ಮುಂದುವರಿಯಿರಿ.",
        "safe": "ಈ ಪುಟದಲ್ಲಿ ಅನುಮಾನಾಸ್ಪದವಾದದ್ದು ಏನೂ ಕಾಣಲಿಲ್ಲ. ಆದರೂ ನಿಮ್ಮ OTP ಯಾರಿಗೂ ಹೇಳಬೇಡಿ.",
        "total": "ಒಟ್ಟು ಕಟ್ಟಬೇಕಾದ ಮೊತ್ತ {amount}. ಇದು ನಿಮ್ಮ ಬಿಲ್‌ಗೆ ಹೊಂದುತ್ತದೆಯೇ ನೋಡಿ.",
        "amounts": "ಈ ಪುಟದಲ್ಲಿ {amounts} ಎಂದು ಇದೆ.",
        "no_amount": "ಈ ಪುಟದಲ್ಲಿ ಯಾವುದೇ ಹಣದ ಮೊತ್ತ ಕಾಣುತ್ತಿಲ್ಲ.",
        "due": "ಕೊನೆಯ ದಿನಾಂಕ {date}.",
        "no_due": "ಈ ಪುಟದಲ್ಲಿ ಕೊನೆಯ ದಿನಾಂಕ ಕಾಣುತ್ತಿಲ್ಲ.",
        "not_sure": "ಕ್ಷಮಿಸಿ, ನನಗೆ ಖಚಿತವಿಲ್ಲ. ಈ ರೀತಿ ಕೇಳಬಹುದು: ಎಷ್ಟು ಕಟ್ಟಬೇಕು? ಕೊನೆಯ ದಿನಾಂಕ ಯಾವಾಗ? ಈ ಪುಟ ಸುರಕ್ಷಿತವೇ?",
    },
    "hi": {
        "otp": "अपना OTP, PIN या पासवर्ड किसी को न बताएं। मुझे भी नहीं। Nudi को इनकी कभी ज़रूरत नहीं होती।",
        "danger": "सावधान। इस पेज पर धोखे के निशान हैं। पैसे देने से पहले परिवार से पूछें।",
        "caution": "ज़्यादातर ठीक है, पर सावधानी से आगे बढ़ें।",
        "safe": "इस पेज पर कुछ संदिग्ध नहीं दिखा। फिर भी अपना OTP किसी को न बताएं।",
        "total": "कुल भुगतान {amount} है। देख लें कि यह आपके बिल से मिलता है।",
        "amounts": "इस पेज पर {amounts} दिख रहा है।",
        "no_amount": "इस पेज पर कोई रकम नहीं दिख रही।",
        "due": "आखिरी तारीख {date} है।",
        "no_due": "इस पेज पर आखिरी तारीख नहीं दिख रही।",
        "not_sure": "माफ़ कीजिए, मुझे पक्का नहीं पता। आप ऐसे पूछ सकते हैं: कितना देना है? आखिरी तारीख कब है? क्या यह पेज सुरक्षित है?",
    },
}


def say(language: SpeechLanguage, key: str, **values: str) -> str:
    """The sentence for `key` in the chosen language, with values filled in."""
    return TEXT[language][key].format(**values)
