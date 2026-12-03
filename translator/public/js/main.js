import { LANGS, DEFAULTS } from "./languages.js";
import { initLive } from "./live.js";
import { initConvo } from "./convo.js";
import { initText } from "./text.js";
import { initPhoto } from "./photo.js";
import { initHistoryView } from "./history-view.js";
import { stopSpeaking } from "./speech.js";
import { setInterimInterval } from "./interim.js";
import { fetchHealth, getAccessCode, saveAccessCode, setAccessPrompt } from "./api.js";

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
const tabs = {
  live: initLive(ctx),
  convo: initConvo(ctx),
  text: initText(ctx),
  photo: initPhoto(ctx),
  history: initHistoryView(ctx),
};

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
  // 사진 탭은 원문 언어를 자동 감지하므로 원문 선택/교체 버튼을 숨기고, 기록 탭은 언어 바 자체가 필요 없다
  const isPhoto = name === "photo";
  fromSel.hidden = isPhoto;
  $("swap").hidden = isPhoto;
  $("auto-label").hidden = !isPhoto;
  document.querySelector(".topbar").hidden = name === "history";
  tabs[name].onEnter?.();
}
for (const btn of document.querySelectorAll(".tab-btn")) btn.addEventListener("click", () => showTab(btn.dataset.tab));

// 앱이 백그라운드로 가면 카메라/마이크를 정리
document.addEventListener("visibilitychange", () => {
  if (document.hidden) tabs[current].onLeave?.();
  else if (current === "photo") tabs.photo.onEnter();
});

// ---------- 접근 코드 (서버에 ACCESS_CODE 가 설정된 경우) ----------
const dialog = $("access-dialog");
let pendingPrompt = null;
function askAccessCode() {
  if (pendingPrompt) return pendingPrompt; // 동시에 여러 요청이 실패해도 입력창은 하나만
  pendingPrompt = new Promise((resolve) => {
    $("access-input").value = "";
    $("access-error").hidden = !getAccessCode();
    dialog.returnValue = "";
    dialog.showModal();
    dialog.addEventListener(
      "close",
      () => {
        pendingPrompt = null;
        const code = $("access-input").value.trim();
        if (dialog.returnValue === "ok" && code) {
          saveAccessCode(code);
          resolve(true);
        } else resolve(false);
      },
      { once: true },
    );
  });
  return pendingPrompt;
}
setAccessPrompt(askAccessCode);

let needsCode = false;
fetchHealth()
  .then((h) => {
    needsCode = h.needsCode;
    setInterimInterval(h.interimMs);
    $("change-code").hidden = !needsCode;
    if (needsCode && !getAccessCode()) askAccessCode();
  })
  .catch(() => {});
$("change-code").addEventListener("click", askAccessCode);

// ---------- PWA: 서비스 워커 / 설치 ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
let installEvent = null;
const banner = $("install-banner");

function dismissedBefore() {
  try {
    return localStorage.getItem("install-dismissed") === "1";
  } catch {
    return false;
  }
}
function showInstallUi() {
  if (standalone) return;
  $("install-btn").hidden = false;
  if (!dismissedBefore()) banner.hidden = false;
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
  showInstallUi();
});
window.addEventListener("appinstalled", () => {
  installEvent = null;
  banner.hidden = true;
  $("install-btn").hidden = true;
  toast("홈 화면에 설치했어요.");
});
if (isIos && !standalone) {
  // iOS Safari 는 설치 팝업이 없어 안내 문구를 보여 준다
  $("install-text").textContent = "공유 버튼(□↑)을 누르고 '홈 화면에 추가'를 선택하세요.";
  $("install-go").hidden = true;
  showInstallUi();
}
async function install() {
  if (installEvent) {
    installEvent.prompt();
    await installEvent.userChoice.catch(() => {});
    installEvent = null;
    banner.hidden = true;
  } else {
    toast(isIos ? "공유 버튼(□↑) → '홈 화면에 추가'를 눌러 주세요." : "브라우저 메뉴에서 '앱 설치' 또는 '홈 화면에 추가'를 선택하세요.");
  }
}
$("install-go").addEventListener("click", install);
$("install-btn").addEventListener("click", install);
$("install-close").addEventListener("click", () => {
  banner.hidden = true;
  try {
    localStorage.setItem("install-dismissed", "1");
  } catch {
    /* ignore */
  }
});

// ---------- 앱 내장 브라우저(카카오톡 등) 경고 ----------
if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent)) {
  toast("앱 안의 브라우저에서는 마이크·카메라가 막힐 수 있어요. Chrome/Safari로 열어 주세요.");
}

// ---------- 바로가기(?tab=convo 등) ----------
{
  const wanted = new URLSearchParams(location.search).get("tab");
  if (wanted && tabs[wanted]) showTab(wanted);
}
