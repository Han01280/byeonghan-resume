// 번역 기록 저장소 (localStorage). 최근 MAX 개까지 보관하고, 즐겨찾기(★)는 우선 보존한다.
//   entry: { id, ts, kind: 'live'|'convo'|'text'|'photo', from, to, src, dst, star }
const KEY = "history.v1";
const MAX = 500;
const subs = new Set();

function load() {
  try {
    const arr = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
let items = load(); // 최신이 앞

function persist() {
  // 개수 제한: 즐겨찾기가 아닌 오래된 항목부터 제거
  while (items.length > MAX) {
    const i = findLastIndex(items, (e) => !e.star);
    items.splice(i >= 0 ? i : items.length - 1, 1);
  }
  for (let tries = 0; tries < 5; tries++) {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
      break;
    } catch {
      // 저장 공간 부족 → 오래된 일반 항목을 덜어내고 재시도. 저장소를 못 쓰면 메모리에서만 유지
      const i = findLastIndex(items, (e) => !e.star);
      if (i < 0) break;
      items.splice(Math.max(0, items.length - 50), 50);
    }
  }
  subs.forEach((fn) => fn());
}
function findLastIndex(arr, pred) {
  for (let i = arr.length - 1; i >= 0; i--) if (pred(arr[i])) return i;
  return -1;
}

export const subscribe = (fn) => subs.add(fn);
export const list = () => items;

export function addEntry({ kind, from, to, src, dst }) {
  const entry = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), kind, from, to, src, dst, star: false };
  items.unshift(entry);
  persist();
  return entry.id;
}
export function updateEntry(id, patch) {
  const e = items.find((x) => x.id === id);
  if (!e) return;
  Object.assign(e, patch);
  persist();
}
export function removeEntry(id) {
  items = items.filter((x) => x.id !== id);
  persist();
}
export function toggleStar(id) {
  const e = items.find((x) => x.id === id);
  if (e) {
    e.star = !e.star;
    persist();
  }
}
export function clearAll({ keepStarred = true } = {}) {
  items = keepStarred ? items.filter((x) => x.star) : [];
  persist();
}
