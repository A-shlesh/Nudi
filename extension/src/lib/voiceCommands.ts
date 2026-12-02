// Matches short spoken commands and leaves other speech as a question.

import type { SpeechLanguage } from "../types";

export type Command =
  | { type: "action"; index: number }
  | { type: "pay" }
  | { type: "yes" }
  | { type: "read" }
  | { type: "close" }
  | { type: "ask"; text: string };

const commands = {
  en: {
    numbers: ["one first", "two second", "three third", "four fourth", "five fifth"],
    option: /^(?:option|number)\s+(.+)$/u,
    read: /^(?:read(?: it| the page)?(?: aloud| again)?|repeat(?: it)?|again)$/u,
    pay: /^(?:pay(?: the bill| now)?|make (?:a|the) payment|payment|buy|checkout)$/u,
    close: /^(?:stop(?: reading)?|close(?: nudi)?|exit|bye|goodbye)$/u,
    yes: /^(?:yes|yeah|yes please|ok(?:ay)?|open it|please open it)$/u,
    ask: /^ask(?: nudi)?\s+(.+)$/iu,
  },
  kn: {
    numbers: ["ಒಂದು ಮೊದಲ ಮೊದಲನೆಯ", "ಎರಡು ಎರಡನೇ ಎರಡನೆಯ", "ಮೂರು ಮೂರನೇ ಮೂರನೆಯ", "ನಾಲ್ಕು ನಾಲ್ಕನೇ ನಾಲ್ಕನೆಯ", "ಐದು ಐದನೇ ಐದನೆಯ"],
    option: /^(?:(?:ಆಯ್ಕೆ|ನಂಬರ್|ಸಂಖ್ಯೆ)\s+(.+)|(.+)\s+ಆಯ್ಕೆ)$/u,
    read: /^(?:ಮತ್ತೆ ಓದಿ|ಮತ್ತೊಮ್ಮೆ ಓದಿ|ಪುನಃ ಓದಿ|ಓದಿ)$/u,
    pay: /^(?:ಪಾವತಿಸಿ|ಪಾವತಿ ಮಾಡಿ|ಹಣ ಪಾವತಿಸಿ|ಹಣ ಕೊಡಿ|ಬಿಲ್ ಪಾವತಿಸಿ)$/u,
    close: /^(?:ನಿಲ್ಲಿಸಿ|ನಿಲ್ಲಿಸು|ಮುಚ್ಚಿ|ಸಾಕು)$/u,
    yes: /^(?:ಹೌದು|ಸರಿ|ಆಯ್ತು|ತೆರೆಯಿರಿ|ತೆರೆಯಿರಿ ದಯವಿಟ್ಟು)$/u,
    ask: /^(?:ನುಡಿಗೆ\s+)?ಕೇಳಿ\s+(.+)$/u,
  },
  hi: {
    numbers: ["एक पहला", "दो दूसरा दूसरी", "तीन तीसरा तीसरी", "चार चौथा चौथी", "पाँच पांच पाँचवां पांचवां"],
    option: /^(?:(?:विकल्प|ऑप्शन|नंबर|संख्या)\s+(.+)|(.+)\s+(?:विकल्प|ऑप्शन))$/u,
    read: /^(?:फिर(?: से)? पढ़ो|फिर(?: से)? पढ़िए|दोबारा पढ़ो|दोबारा पढ़िए|पढ़ो|पढ़िए)$/u,
    pay: /^(?:भुगतान (?:करो|करें|कीजिए)|पैसे (?:दो|दीजिए)|बिल (?:भरो|भरें))$/u,
    close: /^(?:रुको|रुकिए|रुक जाइए|बंद करो|बंद करें|बस)$/u,
    yes: /^(?:हाँ|हां|हाँ जी|हां जी|ठीक है|खोलो|खोलिए|खोल दो)$/u,
    ask: /^(?:नुडी से\s+)?(?:पूछो|पूछिए|पूछें)\s+(.+)$/u,
  },
} satisfies Record<SpeechLanguage, {
  numbers: string[];
  option: RegExp;
  read: RegExp;
  pay: RegExp;
  close: RegExp;
  yes: RegExp;
  ask: RegExp;
}>;

/** Turns spoken words into a command: read, stop, a choice number, or a question to ask. */
export function parseCommand(spoken: string, actionCount: number, language: SpeechLanguage): Command {
  const original = spoken.normalize("NFC").trim().replace(/[.!?।]+$/u, "").trim();
  const text = original.toLowerCase().replace(/\s+/gu, " ");
  const rules = commands[language];
  const question = rules.ask.exec(original)?.[1];
  if (question) return { type: "ask", text: question };
  if (rules.close.test(text)) return { type: "close" };
  if (rules.read.test(text)) return { type: "read" };
  if (rules.pay.test(text)) return { type: "pay" };
  if (rules.yes.test(text)) return { type: "yes" };

  const option = rules.option.exec(text);
  const number = option?.[1] ?? option?.[2] ?? text;
  const digit = ["12345", "೧೨೩೪೫", "१२३४५"].map((digits) => number.length === 1 ? digits.indexOf(number) : -1);
  const index = digit.find((value) => value >= 0) ?? rules.numbers.findIndex((words) => words.split(" ").includes(number));
  if (index >= 0 && index < actionCount) return { type: "action", index };
  return { type: "ask", text: spoken };
}
