// 서버(/api/*) 호출. 번역 텍스트는 NDJSON 스트림으로 도착하며 onDelta(누적텍스트)로 전달된다.
async function errorFrom(res) {
  const body = await res.json().catch(() => ({}));
  return new Error(body.error || `서버 오류 (${res.status})`);
}

export async function streamTranslate({ text, from, to, signal, onDelta }) {
  if (from === to) {
    onDelta?.(text);
    return text;
  }
  const res = await fetch("/api/translate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, from, to }),
    signal,
  });
  if (!res.ok) throw await errorFrom(res);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.error) throw new Error(msg.error);
      if (msg.t) {
        full += msg.t;
        onDelta?.(full);
      }
    }
  }
  return full;
}

export async function translateImage({ image, to, signal }) {
  const res = await fetch("/api/translate-image", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image, to }),
    signal,
  });
  if (!res.ok) throw await errorFrom(res);
  return res.json(); // { original, translation }
}

export const isAbort = (err) => err?.name === "AbortError";
