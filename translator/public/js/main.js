import { LANGS, DEFAULTS } from "./languages.js";
import { initLive } from "./live.js";
import { initText } from "./text.js";
import { initPhoto } from "./photo.js";
import { stopSpeaking } from "./speech.js";

const $ = (id) => document.getElementById(id);
const fromSel = $("from");
const toSel = $("to");

// ---------- 토스트 ----------
let toastTimer;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3500);
}

// ---------- 언어 선택 (localStorage 는 실패할 수 있으므로 try/catch) ----------
function loadLangs() {
  try {
    const saved = JSON.parse(localStorage.getItem("langs") || "{}");
    if (LANGS[saved.from] && LANGS[saved.to] && saved.from !== saved.to) return saved;
  } catch {
    /* ignore */
  }
  return { ...DEFAULTS };
}
function saveLangs() {
  try {
    localStorage.setItem("langs", JSON.stringify(getLangs()));
  } catch {
    /* ignore */
  }
}

for (const sel of [fromSel, toSel]) {
  for (const [code, { label }] of Object.entries(LANGS)) sel.add(new Option(label, code));
}
const initial = loadLangs();
fromSel.value = initial.from;
toSel.value = initial.to;

const getLangs = () => ({ from: fromSel.value, to: toSel.value });

// ---------- 기능 모듈 ----------
const ctx = { getLangs, toast };
const live = initLive(ctx);
const text = initText(ctx);
const photo = initPhoto(ctx);
const tabs = { live, text, photo };

let prev = { ...initial };
function onLangChange(changed) {
  // 양쪽에 같은 언어를 둘 수 없으므로, 겹치면 반대쪽이 직전 언어로 바뀐다 (= 교체)
  if (fromSel.value === toSel.value) {
    if (changed === fromSel) toSel.value = prev.from;
    else fromSel.value = prev.to;
  }
  prev = getLangs();
  saveLangs();
  stopSpeaking();
  Object.values(tabs).forEach((t) => t.onLanguageChange?.());
}
fromSel.addEventListener("change", () => onLangChange(fromSel));
toSel.addEventListener("change", () => onLangChange(toSel));
$("swap").addEventListener("click", () => {
  [fromSel.value, toSel.value] = [toSel.value, fromSel.value];
  onLangChange(fromSel);
});

// ---------- 탭 ----------
let current = "live";
function showTab(name) {
  if (name === current) return;
  tabs[current].onLeave?.();
  current = name;
  document.body.dataset.tab = name;
  for (const btn of document.querySelectorAll(".tab-btn")) btn.setAttribute("aria-selected", String(btn.dataset.tab === name));
  for (const sec of document.querySelectorAll(".tab")) sec.hidden = sec.id !== `tab-${name}`;
  // 사진 탭은 원문 언어를 자동 감지하므로 원문 선택/교체 버튼을 숨긴다
  const isPhoto = name === "photo";
  fromSel.hidden = isPhoto;
  $("swap").hidden = isPhoto;
  $("auto-label").hidden = !isPhoto;
  tabs[name].onEnter?.();
}
for (const btn of document.querySelectorAll(".tab-btn")) btn.addEventListener("click", () => showTab(btn.dataset.tab));

// 탭이 백그라운드로 가면 카메라/마이크를 정리
document.addEventListener("visibilitychange", () => {
  if (document.hidden) tabs[current].onLeave?.();
  else if (current === "photo") tabs.photo.onEnter();
});
