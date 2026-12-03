// 텍스트 번역: 입력과 동시에 번역 (디바운스 + 이전 요청 취소 + 스트리밍 표시)
import { streamTranslate, isAbort } from "./api.js";
import { speak, copyText } from "./speech.js";

export function initText({ getLangs, toast }) {
  const $ = (id) => document.getElementById(id);
  const input = $("text-in");
  const out = $("text-out");
  const count = $("text-count");
  const status = $("text-status");
  let timer = null;
  let ctl = null;
  let seq = 0;

  function run() {
    ctl?.abort();
    const text = input.value.trim();
    const mySeq = ++seq;
    if (!text) {
      out.textContent = "";
      status.textContent = "";
      return;
    }
    const { from, to } = getLangs();
    ctl = new AbortController();
    status.textContent = "번역 중…";
    streamTranslate({
      text,
      from,
      to,
      signal: ctl.signal,
      onDelta: (t) => {
        if (mySeq === seq) out.textContent = t;
      },
    })
      .then(() => {
        if (mySeq === seq) status.textContent = "";
      })
      .catch((err) => {
        if (isAbort(err) || mySeq !== seq) return;
        status.textContent = "";
        toast(err.message);
      });
  }

  input.addEventListener("input", () => {
    count.textContent = `${input.value.length} / ${input.maxLength}`;
    clearTimeout(timer);
    timer = setTimeout(run, 400);
  });

  $("text-clear").addEventListener("click", () => {
    input.value = "";
    count.textContent = `0 / ${input.maxLength}`;
    clearTimeout(timer);
    run();
    input.focus();
  });
  $("text-speak").addEventListener("click", () => speak(out.textContent, getLangs().to));
  $("text-copy").addEventListener("click", async () => {
    if (!out.textContent) return;
    toast((await copyText(out.textContent)) ? "복사했어요." : "복사에 실패했어요.");
  });

  return { onLanguageChange: run };
}
