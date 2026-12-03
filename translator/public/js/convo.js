// 대화 모드: 두 사람이 마주 보고 번갈아 말한다.
//  - 아래 화면 = 나(원문 언어), 위 화면(180° 회전) = 상대(번역 언어)
//  - 각자 자기 마이크를 눌러 말하면, 상대 화면에 상대 언어로 번역이 실시간으로 나타난다
//  - 누가 말하든 두 화면 모두 "내 언어로 된 대화"를 본다
import { LANGS } from "./languages.js";
import { streamTranslate } from "./api.js";
import { speak, stopSpeaking, onSpeakingChange, unlockSpeech } from "./speech.js";
import { createRecognizer, speechSupported } from "./recognizer.js";
import { createInterim } from "./interim.js";
import { addEntry } from "./history.js";

export function initConvo({ getLangs, toast }) {
  const $ = (id) => document.getElementById(id);
  const side = {
    a: { panel: $("cv-a"), list: $("cv-a-list"), live: $("cv-a-live"), mic: $("cv-a-mic"), lang: $("cv-a-lang") },
    b: { panel: $("cv-b"), list: $("cv-b-list"), live: $("cv-b-live"), mic: $("cv-b-mic"), lang: $("cv-b-lang") },
  };
  const autoSpeak = $("cv-auto-speak");
  const other = (s) => (s === "a" ? "b" : "a");
  const langOf = (s) => (s === "a" ? getLangs().from : getLangs().to);

  let speaker = null; // 지금 말하고 있는 쪽 'a' | 'b' | null
  const messages = []; // { side, src, dst, from, to, pending, error }

  // ---------- 인식 / 중간 번역 ----------
  const interim = createInterim({
    onDst: (t) => {
      if (speaker) side[other(speaker)].live.textContent = t;
    },
    onError: (err) => toast(err.message),
  });

  const recognizer = createRecognizer({
    onInterim(text) {
      if (!speaker) return;
      side[speaker].live.textContent = text;
      if (!text) {
        side[other(speaker)].live.textContent = "";
        interim.cancel();
        return;
      }
      interim.update(text, langOf(speaker), langOf(other(speaker)));
    },
    onFinal: (text) => speaker && commit(speaker, text),
    onError(code) {
      if (code === "network") toast("음성 인식 서버에 연결할 수 없어요.");
      else toast("마이크 권한이 필요해요. 브라우저 설정에서 마이크를 허용해 주세요.");
    },
    onStop: () => setSpeaker(null),
  });

  function setSpeaker(s) {
    speaker = s;
    for (const k of ["a", "b"]) {
      const on = k === s;
      side[k].mic.setAttribute("aria-pressed", String(on));
      side[k].panel.classList.toggle("speaking", on);
      if (!on) side[k].live.textContent = "";
    }
  }

  function toggle(s) {
    if (!speechSupported) {
      toast("이 브라우저는 음성 인식을 지원하지 않아요. Chrome, Edge, Safari를 사용해 주세요.");
      return;
    }
    unlockSpeech();
    interim.cancel();
    if (speaker === s) {
      recognizer.stop();
      setSpeaker(null);
      return;
    }
    setSpeaker(s);
    const lang = LANGS[langOf(s)];
    recognizer.start(lang.speech, lang.spaced); // 이미 켜져 있으면 상대 언어로 전환
  }
  side.a.mic.addEventListener("click", () => toggle("a"));
  side.b.mic.addEventListener("click", () => toggle("b"));

  // ---------- 확정 문장 ----------
  function commit(s, text) {
    const from = langOf(s);
    const to = langOf(other(s));
    const reuse = interim.take(text, from, to);
    side[s].live.textContent = "";
    side[other(s)].live.textContent = "";

    const msg = { side: s, src: text, dst: reuse ?? "", from, to, pending: !reuse };
    messages.push(msg);
    render();
    if (reuse) return done(msg);

    streamTranslate({
      text,
      from,
      to,
      onDelta: (t) => {
        msg.dst = t;
        render();
      },
    })
      .then((full) => {
        msg.dst = full;
        done(msg);
      })
      .catch((err) => {
        msg.pending = false;
        msg.error = err.message;
        render();
      });
  }

  function done(msg) {
    msg.pending = false;
    render();
    addEntry({ kind: "convo", from: msg.from, to: msg.to, src: msg.src, dst: msg.dst });
    if (autoSpeak.checked) speak(msg.dst, msg.to); // 듣는 사람의 언어로 읽어 준다
  }

  // ---------- 화면 ----------
  // 각 화면은 자기 언어로 된 대화만 보여 준다: 내가 한 말은 원문, 상대가 한 말은 번역문.
  function render() {
    for (const k of ["a", "b"]) {
      const frag = document.createDocumentFragment();
      for (const m of messages) {
        const mine = m.side === k;
        const div = document.createElement("div");
        div.className = "bubble " + (mine ? "mine" : "theirs");
        const main = document.createElement("p");
        main.className = "bubble-main" + (!mine && m.pending ? " pending" : "");
        main.textContent = mine ? m.src : m.error || m.dst;
        if (!mine && m.error) main.classList.add("error");
        div.append(main);
        if (!mine) {
          const sub = document.createElement("p");
          sub.className = "bubble-sub";
          sub.textContent = m.src;
          div.append(sub);
        }
        frag.append(div);
      }
      side[k].list.replaceChildren(frag);
      side[k].list.scrollTop = side[k].list.scrollHeight;
    }
  }

  function updateLabels() {
    side.a.lang.textContent = LANGS[getLangs().from].label;
    side.b.lang.textContent = LANGS[getLangs().to].label;
  }
  updateLabels();

  $("cv-clear").addEventListener("click", () => {
    messages.length = 0;
    render();
  });

  onSpeakingChange((busy) => {
    if (!recognizer.active) return;
    if (busy) recognizer.pause();
    else recognizer.resume();
  });

  return {
    onLanguageChange() {
      // 인식 언어가 바뀌므로 진행 중인 말하기는 끝내고 라벨만 갱신
      if (speaker) {
        recognizer.stop();
        setSpeaker(null);
      }
      interim.cancel();
      updateLabels();
    },
    onEnter: updateLabels,
    onLeave() {
      if (speaker) {
        recognizer.stop();
        setSpeaker(null);
      }
      stopSpeaking();
      interim.cancel();
    },
  };
}
