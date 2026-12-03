// 말하는 도중(중간 결과)의 번역을 비용 효율적으로 요청하는 도우미
//  - 250ms 디바운스 + 최소 600ms 간격으로 요청 수를 제한 (API 비용 절감)
//  - 새 입력이 오면 이전 요청은 취소
//  - 확정 문장이 방금 번역한 중간 결과와 같으면 재요청 없이 재사용
import { streamTranslate, isAbort } from "./api.js";

const DEBOUNCE_MS = 250;
const MIN_INTERVAL_MS = 600;

export function createInterim({ onDst, onError }) {
  let timer = null;
  let ctl = null;
  let seq = 0;
  let lastSentAt = 0;
  let cache = { src: "", from: "", to: "", dst: "", done: false };

  function run(text, from, to) {
    if (cache.src === text && cache.from === from && cache.to === to) return;
    ctl?.abort();
    const mine = ++seq;
    ctl = new AbortController();
    lastSentAt = Date.now();
    cache = { src: text, from, to, dst: "", done: false };
    streamTranslate({
      text,
      from,
      to,
      signal: ctl.signal,
      onDelta: (t) => {
        if (mine !== seq) return;
        cache.dst = t;
        onDst(t);
      },
    })
      .then(() => {
        if (mine === seq) cache.done = true;
      })
      .catch((err) => {
        if (!isAbort(err) && mine === seq) onError?.(err);
      });
  }

  return {
    /** 중간 결과 텍스트가 바뀔 때마다 호출 */
    update(text, from, to) {
      clearTimeout(timer);
      if (text.length < 2) return this.cancel();
      const wait = Math.max(DEBOUNCE_MS, lastSentAt + MIN_INTERVAL_MS - Date.now());
      timer = setTimeout(() => run(text, from, to), wait);
    },
    /** 확정 문장: 이미 끝난 같은 문장의 번역이 있으면 돌려주고(없으면 null), 진행 중 요청은 정리 */
    take(text, from, to) {
      const hit = cache.done && cache.src === text && cache.from === from && cache.to === to ? cache.dst : null;
      this.cancel();
      return hit;
    },
    cancel() {
      clearTimeout(timer);
      ctl?.abort();
      ctl = null;
      seq++;
      cache = { src: "", from: "", to: "", dst: "", done: false };
    },
  };
}
