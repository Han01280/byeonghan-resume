// 텍스트 번역: 입력과 동시에 번역 (디바운스 + 이전 요청 취소 + 스트리밍 표시)
import { streamTranslate, isAbort } from "./api.js";
import { speak, copyText } from "./speech.js";
import { addEntry, updateEntry } from "./history.js";

export function initText({ getLangs, toast }) {
  const $ = (id) => document.getElementById(id);
  const input = $("text-in");
  const out = $("text-out");
  const count = $("text-count");
  const status = $("text-status");
  let timer = null;
  let ctl = null;
  let seq = 0;
  let entryId = null; // 같은 입력 세션에서는 기록 한 줄을 계속 갱신 (지우기 전까지)

  function run() {
    ctl?.abort();
    const text = input.value.trim();
    const mySeq = ++seq;
    if (!text) {
      out.textContent = "";
      status.textContent = "";
      entryId = null;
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
      .then((full) => {
        if (mySeq !== seq) return;
        status.textContent = "";
        if (entryId) updateEntry(entryId, { from, to, src: text, dst: full, ts: Date.now() });
        else entryId = addEntry({ kind: "text", from, to, src: text, dst: full });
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
