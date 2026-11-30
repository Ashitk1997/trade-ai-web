export type IndianTtsLang = 'mr-IN' | 'en-IN';

const DEVANAGARI = /[\u0900-\u097F]/;
const ROMAN_MR =
  /\b(ahe|zale|zala|adhic|kele|nahi|trail zala ahe|stop loss ha|price la|pahije)\b/i;

export function resolveIndianTtsLang(text: string): IndianTtsLang {
  const sample = text.trim();
  if (!sample) return 'en-IN';
  if (DEVANAGARI.test(sample)) return 'mr-IN';
  if (ROMAN_MR.test(sample)) return 'mr-IN';
  return 'en-IN';
}

export function isLatinTitle(text: string): boolean {
  return text.trim().length > 0 && !DEVANAGARI.test(text);
}

export function pickWebVoice(
  lang: IndianTtsLang,
  voices: SpeechSynthesisVoice[],
): SpeechSynthesisVoice | undefined {
  if (lang === 'mr-IN') {
    return (
      voices.find((v) => v.lang.startsWith('mr')) ??
      voices.find((v) => /marathi/i.test(v.name)) ??
      voices.find((v) => v.lang.startsWith('hi')) ??
      voices.find((v) => v.lang.startsWith('en-IN')) ??
      voices.find((v) => v.default)
    );
  }
  return (
    voices.find((v) => v.lang.startsWith('en-IN')) ??
    voices.find((v) => v.lang.startsWith('en-GB')) ??
    voices.find((v) => v.lang.startsWith('en')) ??
    voices.find((v) => v.default)
  );
}