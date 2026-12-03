// 서버(/api/*) 호출. 번역 텍스트는 NDJSON 스트림으로 도착하며 onDelta(누적텍스트)로 전달된다.
const CODE_KEY = "access-code";

// 접근 코드가 필요할 때 main.js 가 등록한 입력창을 띄운다 (true 반환 시 재시도)
let accessPrompt = null;
export const setAccessPrompt = (fn) => (accessPrompt = fn);

export function getAccessCode() {
  try {
    return localStorage.getItem(CODE_KEY) || "";
  } catch {
    return "";
  }
}
export function saveAccessCode(code) {
  try {
    localStorage.setItem(CODE_KEY, code);
  } catch {
    /* ignore */
  }
}

async function apiFetch(url, init = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { ...init, headers: { ...init.headers, "x-access-code": getAccessCode() } });
    if (res.status !== 401 || !accessPrompt || attempt >= 1) return res;
    if (!(await accessPrompt())) return res;
  }
}

async function errorFrom(res) {
  const body = await res.json().catch(() => ({}));
  return new Error(body.error || `서버 오류 (${res.status})`);
}

export async function fetchHealth() {
  const res = await fetch("/api/health");
  return res.json();
}

export async function streamTranslate({ text, from, to, signal, onDelta }) {
  if (from === to) {
    onDelta?.(text);
    return text;
  }
  const res = await apiFetch("/api/translate", {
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
  const res = await apiFetch("/api/translate-image", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image, to }),
    signal,
  });
  if (!res.ok) throw await errorFrom(res);
  return res.json(); // { original, translation, blocks }
}

export const isAbort = (err) => err?.name === "AbortError";
