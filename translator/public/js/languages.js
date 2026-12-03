// 지원 언어. 새 언어를 추가하려면 여기와 server.js의 LANG_NAMES에 같이 추가하세요.
export const LANGS = {
  ko: { label: "한국어", speech: "ko-KR", spaced: true },
  en: { label: "영어 (English)", speech: "en-US", spaced: true },
  es: { label: "스페인어 (Español)", speech: "es-ES", spaced: true },
  ja: { label: "일본어 (日本語)", speech: "ja-JP", spaced: false },
  zh: { label: "중국어 (中文)", speech: "zh-CN", spaced: false },
};
export const DEFAULTS = { from: "ko", to: "en" };
