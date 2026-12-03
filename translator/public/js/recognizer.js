// 브라우저 음성 인식(Web Speech API) 래퍼
//  - Chrome 이 침묵 후 스스로 종료해도 켜 둔 동안은 자동으로 다시 시작
//  - pause()/resume(): 번역문을 읽어 주는 동안 스피커 소리를 다시 인식하지 않도록 잠시 멈춤
//  - 화면 꺼짐 방지(Wake Lock): 휴대폰에서 대화 중 화면이 꺼지지 않게 함
export const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const speechSupported = Boolean(SR);

export function createRecognizer({ onInterim, onFinal, onError, onStop }) {
  let rec = null;
  let wanted = false;
  let paused = false;
  let lang = "en-US";
  let spaced = true;
  let restartTimer = null;
  let lastFinal = { text: "", at: 0 };
  let wakeLock = null;

  async function lockScreen() {
    try {
      wakeLock = await navigator.wakeLock?.request("screen");
    } catch {
      /* 지원하지 않거나 거부됨 */
    }
  }
  function unlockScreen() {
    wakeLock?.release?.().catch?.(() => {});
    wakeLock = null;
  }
  // 탭이 다시 보이면 Wake Lock 은 풀려 있으므로 재요청
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && wanted) lockScreen();
  });

  function teardown() {
    clearTimeout(restartTimer);
    if (!rec) return;
    const old = rec;
    rec = null;
    old.onend = old.onresult = old.onerror = null;
    try {
      old.abort();
    } catch {
      /* noop */
    }
  }

  function build() {
    teardown();
    if (!wanted || paused) return;
    rec = new SR();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0].transcript.trim();
        if (r.isFinal) {
          // 일부 모바일 브라우저는 같은 확정 결과를 반복해서 보낸다 → 짧은 시간 내 동일 문장은 무시
          const now = Date.now();
          if (text && !(text === lastFinal.text && now - lastFinal.at < 2000)) onFinal(text);
          lastFinal = { text, at: now };
        } else {
          interim += (interim ? (spaced ? " " : "") : "") + text;
        }
      }
      onInterim(interim);
    };
    rec.onerror = (e) => {
      const fatal = ["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error);
      if (fatal) {
        wanted = false;
        teardown();
        unlockScreen();
      }
      if (fatal || e.error === "network") onError?.(e.error);
      if (fatal) onStop?.();
    };
    rec.onend = () => {
      if (wanted && !paused) restartTimer = setTimeout(build, 250);
    };
    try {
      rec.start();
    } catch {
      /* 이미 시작됨 */
    }
  }

  return {
    /** speechLang: 'ko-KR' 등. spacedLang: 단어 사이 공백 여부(일본어/중국어는 false) */
    start(speechLang, spacedLang = true) {
      lang = speechLang;
      spaced = spacedLang;
      wanted = true;
      paused = false;
      lockScreen();
      build();
    },
    stop() {
      wanted = false;
      teardown();
      unlockScreen();
    },
    pause() {
      paused = true;
      teardown();
    },
    resume() {
      paused = false;
      if (wanted) build();
    },
    get active() {
      return wanted;
    },
  };
}
