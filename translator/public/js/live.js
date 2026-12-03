// 실시간 음성 번역 (통역 모드: 한쪽이 말하고 → 번역을 본다)
//   interim(말하는 중) → 스트리밍 번역을 즉시 표시 / final(문장 확정) → 기록 카드로 확정
import { LANGS } from "./languages.js";
import { streamTranslate } from "./api.js";
import { speak, stopSpeaking, onSpeakingChange, copyText, unlockSpeech } from "./speech.js";
import { createRecognizer, speechSupported } from "./recognizer.js";
import { createInterim } from "./interim.js";
import { addEntry, updateEntry } from "./history.js";

export function initLive({ getLangs, toast }) {
  const $ = (id) => document.getElementById(id);
  const micBtn = $("mic");
  const liveSrc = $("live-src");
  const liveDst = $("live-dst");
  const historyEl = $("history");
  const autoSpeak = $("auto-speak");

  const interim = createInterim({
    onDst: (t) => (liveDst.textContent = t),
    onError: (err) => toast(err.message),
  });

  const recognizer = createRecognizer({
    onInterim(text) {
      liveSrc.textContent = text;
      if (!text) {
        liveDst.textContent = "";
        interim.cancel();
        return;
      }
      const { from, to } = getLangs();
      interim.update(text, from, to);
    },
    onFinal: (text) => commit(text),
    onError(code) {
      if (code === "network") toast("음성 인식 서버에 연결할 수 없어요. 네트워크를 확인해 주세요.");
      else if (code === "audio-capture") toast("마이크를 찾을 수 없어요.");
      else toast("마이크 권한이 필요해요. 브라우저 설정에서 마이크를 허용해 주세요.");
    },
    onStop: () => setMicUi(false),
  });

  function setMicUi(on) {
    micBtn.setAttribute("aria-pressed", String(on));
    micBtn.setAttribute("aria-label", on ? "마이크 끄기" : "마이크 켜기");
  }

  function startMic() {
    const { from } = getLangs();
    recognizer.start(LANGS[from].speech, LANGS[from].spaced);
    setMicUi(true);
  }
  function stopMic() {
    recognizer.stop();
    stopSpeaking();
    interim.cancel();
    clearStage();
    setMicUi(false);
  }

  micBtn.addEventListener("click", () => {
    if (!speechSupported) {
      toast("이 브라우저는 음성 인식을 지원하지 않아요. Chrome, Edge, Safari를 사용해 주세요.");
      return;
    }
    unlockSpeech();
    if (recognizer.active) stopMic();
    else startMic();
  });

  function clearStage() {
    liveSrc.textContent = "";
    liveDst.textContent = "";
  }

  // ---------- 확정 문장 → 기록 카드 ----------
  function commit(text) {
    const { from, to } = getLangs();
    const reuse = interim.take(text, from, to);
    clearStage();

    const card = addCard(text, to);
    if (reuse) return finishCard(card, reuse, text, from, to);
    streamTranslate({ text, from, to, onDelta: (t) => (card.querySelector(".hist-dst").textContent = t) })
      .then((full) => finishCard(card, full, text, from, to))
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

  function finishCard(card, dst, src, from, to) {
    const el = card.querySelector(".hist-dst");
    el.classList.remove("pending");
    el.textContent = dst;
    card.querySelector(".hist-actions").hidden = false;
    addEntry({ kind: "live", from, to, src, dst });
    if (autoSpeak.checked) speak(dst, to);
  }

  function failCard(card, message) {
    const el = card.querySelector(".hist-dst");
    el.classList.remove("pending");
    el.classList.add("error");
    el.textContent = message;
  }

  historyEl.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const card = btn.closest(".hist-item");
    const text = card.querySelector(".hist-dst").textContent;
    if (btn.dataset.act === "speak") speak(text, card.dataset.to);
    else toast((await copyText(text)) ? "복사했어요." : "복사에 실패했어요.");
  });

  $("clear-history").addEventListener("click", () => historyEl.replaceChildren());

  // 번역문 읽는 동안에는 마이크를 잠시 멈춘다
  onSpeakingChange((busy) => {
    if (!recognizer.active) return;
    if (busy) recognizer.pause();
    else recognizer.resume();
  });

  return {
    onLanguageChange() {
      interim.cancel();
      clearStage();
      if (recognizer.active) startMic(); // 새 인식 언어로 다시 시작
    },
    onLeave() {
      if (recognizer.active) stopMic();
    },
  };
}
