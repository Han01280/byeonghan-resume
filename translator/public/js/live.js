// 실시간 음성 번역
//
// 흐름: 마이크 → SpeechRecognition(중간 결과 interim / 확정 결과 final)
//   · interim: 말하는 도중 250ms 디바운스로 번역 요청, 새 입력이 오면 이전 요청은 취소 (스트리밍으로 즉시 표시)
//   · final  : 기록 카드로 확정, 번역 후 (선택 시) 자동 읽기
// 자동 읽기 중에는 스피커 소리를 다시 인식하지 않도록 마이크를 잠시 멈춘다.
import { LANGS } from "./languages.js";
import { streamTranslate, isAbort } from "./api.js";
import { speak, stopSpeaking, onSpeakingChange, copyText } from "./speech.js";

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const INTERIM_DEBOUNCE_MS = 250;

export function initLive({ getLangs, toast }) {
  const $ = (id) => document.getElementById(id);
  const micBtn = $("mic");
  const liveSrc = $("live-src");
  const liveDst = $("live-dst");
  const historyEl = $("history");
  const autoSpeak = $("auto-speak");

  let wanted = false; // 사용자가 마이크를 켜 둔 상태
  let rec = null;
  let speaking = false; // TTS 재생 중이면 인식 일시정지
  let restartTimer = null;

  // interim 번역 상태
  let interimTimer = null;
  let interimCtl = null;
  let interimSeq = 0;
  let interimCache = { src: "", dst: "", done: false };

  // ---------- 마이크 UI ----------
  function setMicUi(on) {
    micBtn.setAttribute("aria-pressed", String(on));
    micBtn.setAttribute("aria-label", on ? "마이크 끄기" : "마이크 켜기");
  }

  // ---------- 음성 인식 ----------
  function startRecognition() {
    clearTimeout(restartTimer);
    if (!wanted || speaking) return;
    stopRecognition();
    const { from } = getLangs();
    rec = new SR();
    rec.lang = LANGS[from].speech;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (e) => {
      let interim = "";
      const joiner = LANGS[from].spaced ? " " : "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0].transcript.trim();
        if (r.isFinal) commit(text, from);
        else interim += (interim ? joiner : "") + text;
      }
      showInterim(interim);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        wanted = false;
        setMicUi(false);
        toast("마이크 권한이 필요해요. 브라우저 주소창에서 마이크를 허용해 주세요.");
      } else if (e.error === "network") {
        toast("음성 인식 서버에 연결할 수 없어요. 네트워크를 확인해 주세요.");
      } else if (e.error === "audio-capture") {
        wanted = false;
        setMicUi(false);
        toast("마이크를 찾을 수 없어요.");
      }
      // no-speech / aborted 는 무시 (onend 에서 자동 재시작)
    };
    rec.onend = () => {
      // Chrome 은 침묵이 이어지면 스스로 종료하므로, 켜 둔 상태면 다시 시작
      if (wanted && !speaking) restartTimer = setTimeout(startRecognition, 250);
    };
    try {
      rec.start();
    } catch {
      /* 이미 시작된 경우 */
    }
  }

  function stopRecognition() {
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

  function toggleMic() {
    if (!SR) {
      toast("이 브라우저는 음성 인식을 지원하지 않아요. Chrome, Edge, Safari를 사용해 주세요.");
      return;
    }
    wanted = !wanted;
    setMicUi(wanted);
    if (wanted) {
      startRecognition();
    } else {
      clearTimeout(restartTimer);
      stopRecognition();
      stopSpeaking();
      cancelInterim();
      clearStage();
    }
  }

  // ---------- 중간 결과(interim) 번역 ----------
  function showInterim(text) {
    liveSrc.textContent = text;
    if (!text) {
      liveDst.textContent = "";
      cancelInterim();
      return;
    }
    clearTimeout(interimTimer);
    interimTimer = setTimeout(() => runInterim(text), INTERIM_DEBOUNCE_MS);
  }

  function runInterim(text) {
    if (text === interimCache.src) return;
    interimCtl?.abort();
    const ctl = (interimCtl = new AbortController());
    const seq = ++interimSeq;
    const { from, to } = getLangs();
    interimCache = { src: text, dst: "", done: false };
    streamTranslate({
      text,
      from,
      to,
      signal: ctl.signal,
      onDelta: (t) => {
        if (seq !== interimSeq) return;
        interimCache.dst = t;
        liveDst.textContent = t;
      },
    })
      .then(() => {
        if (seq === interimSeq) interimCache.done = true;
      })
      .catch((err) => {
        if (!isAbort(err) && seq === interimSeq) toast(err.message);
      });
  }

  function cancelInterim() {
    clearTimeout(interimTimer);
    interimCtl?.abort();
    interimCtl = null;
    interimSeq++;
    interimCache = { src: "", dst: "", done: false };
  }

  function clearStage() {
    liveSrc.textContent = "";
    liveDst.textContent = "";
  }

  // ---------- 확정 문장 → 기록 카드 ----------
  function commit(text, from) {
    if (!text) return;
    const { to } = getLangs();
    // 방금 끝난 interim 번역과 같은 문장이면 재요청 없이 재사용
    const reuse = interimCache.done && interimCache.src === text ? interimCache.dst : null;
    cancelInterim();
    clearStage();

    const card = addCard(text, to);
    if (reuse) return finishCard(card, reuse, to);

    streamTranslate({ text, from, to, onDelta: (t) => setCardText(card, t) })
      .then((full) => finishCard(card, full, to))
      .catch((err) => failCard(card, err.message));
  }

  function addCard(src, to) {
    const li = document.createElement("li");
    li.className = "hist-item";
    li.innerHTML = `<p class="hist-src"></p><p class="hist-dst pending"></p>
      <div class="hist-actions" hidden>
        <button class="chip" type="button" data-act="speak">듣기</button>
        <button class="chip" type="button" data-act="copy">복사</button>
      </div>`;
    li.querySelector(".hist-src").textContent = src;
    li.dataset.to = to;
    historyEl.prepend(li);
    return li;
  }

  function setCardText(card, text) {
    card.querySelector(".hist-dst").textContent = text;
  }

  function finishCard(card, text, to) {
    const dst = card.querySelector(".hist-dst");
    dst.classList.remove("pending");
    dst.textContent = text;
    card.querySelector(".hist-actions").hidden = false;
    if (autoSpeak.checked) speak(text, to);
  }

  function failCard(card, message) {
    const dst = card.querySelector(".hist-dst");
    dst.classList.remove("pending");
    dst.classList.add("error");
    dst.textContent = message;
  }

  historyEl.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const card = btn.closest(".hist-item");
    const text = card.querySelector(".hist-dst").textContent;
    if (btn.dataset.act === "speak") speak(text, card.dataset.to);
    else toast((await copyText(text)) ? "복사했어요." : "복사에 실패했어요.");
  });

  $("clear-history").addEventListener("click", () => {
    historyEl.replaceChildren();
  });

  // ---------- TTS 중에는 마이크 일시정지 ----------
  onSpeakingChange((busy) => {
    speaking = busy;
    if (busy) stopRecognition();
    else if (wanted) startRecognition();
  });

  micBtn.addEventListener("click", toggleMic);

  return {
    /** 언어가 바뀌면 호출: 인식 언어를 새로 적용 */
    onLanguageChange() {
      cancelInterim();
      clearStage();
      if (wanted) startRecognition();
    },
    /** 다른 탭으로 이동하면 마이크를 끈다 */
    onLeave() {
      if (!wanted) return;
      toggleMic();
    },
  };
}
