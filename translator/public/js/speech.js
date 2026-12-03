// 음성 출력(TTS) 헬퍼 — 브라우저 내장 speechSynthesis 사용
import { LANGS } from "./languages.js";

let pending = 0;
const listeners = new Set();

/** 읽기가 시작/끝날 때 알림. busy=true면 재생 중(마이크는 잠시 멈춰야 함) */
export function onSpeakingChange(fn) {
  listeners.add(fn);
}
const notify = () => listeners.forEach((fn) => fn(pending > 0));

/** iOS Safari 는 사용자 터치 안에서 한 번 소리를 재생해야 이후 자동 읽기가 허용된다 → 마이크 버튼 터치 때 호출 */
export function unlockSpeech() {
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance("");
  u.volume = 0;
  window.speechSynthesis.speak(u);
}

export function speak(text, langCode) {
  if (!text || !("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANGS[langCode].speech;
  const done = () => {
    pending = Math.max(0, pending - 1);
    notify();
  };
  u.onend = done;
  u.onerror = done;
  pending += 1;
  notify();
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  pending = 0;
  notify();
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
