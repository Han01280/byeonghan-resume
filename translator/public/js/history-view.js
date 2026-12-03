// 기록 탭: 검색 · 즐겨찾기 · 다시 듣기/복사 · 삭제
import { LANGS } from "./languages.js";
import { list, subscribe, removeEntry, toggleStar, clearAll } from "./history.js";
import { speak, copyText } from "./speech.js";

const KIND_LABEL = { live: "실시간", convo: "대화", text: "텍스트", photo: "사진" };
const short = (code) => (code === "auto" ? "자동" : LANGS[code]?.label.split(" ")[0] ?? code);

function dayLabel(ts) {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return "오늘";
  if (d.toDateString() === yesterday.toDateString()) return "어제";
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
}

export function initHistoryView({ toast }) {
  const $ = (id) => document.getElementById(id);
  const listEl = $("hist-list");
  const search = $("hist-search");
  const starOnly = $("hist-star-only");
  let visible = false;

  function render() {
    const q = search.value.trim().toLowerCase();
    const items = list().filter((e) => (!starOnly.checked || e.star) && (!q || e.src.toLowerCase().includes(q) || e.dst.toLowerCase().includes(q)));
    $("hist-empty").hidden = items.length > 0;
    const frag = document.createDocumentFragment();
    let lastDay = "";
    for (const e of items) {
      const day = dayLabel(e.ts);
      if (day !== lastDay) {
        const h = document.createElement("li");
        h.className = "hist-day";
        h.textContent = day;
        frag.append(h);
        lastDay = day;
      }
      const li = document.createElement("li");
      li.className = "hist-item";
      li.dataset.id = e.id;
      const time = new Date(e.ts).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
      li.innerHTML = `<div class="hist-meta"><span class="badge"></span><span class="muted"></span></div>
        <p class="hist-src"></p><p class="hist-dst"></p>
        <div class="hist-actions">
          <button class="chip" type="button" data-act="speak">듣기</button>
          <button class="chip" type="button" data-act="copy">복사</button>
          <button class="chip star" type="button" data-act="star" aria-pressed="${e.star}">${e.star ? "★" : "☆"}</button>
          <button class="chip danger" type="button" data-act="del">삭제</button>
        </div>`;
      li.querySelector(".badge").textContent = KIND_LABEL[e.kind] || e.kind;
      li.querySelector(".muted").textContent = `${short(e.from)} → ${short(e.to)} · ${time}`;
      li.querySelector(".hist-src").textContent = e.src;
      li.querySelector(".hist-dst").textContent = e.dst;
      frag.append(li);
    }
    listEl.replaceChildren(frag);
  }

  listEl.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("button[data-act]");
    if (!btn) return;
    const id = btn.closest(".hist-item").dataset.id;
    const entry = list().find((e) => e.id === id);
    if (!entry) return;
    if (btn.dataset.act === "speak") speak(entry.dst, entry.to);
    else if (btn.dataset.act === "copy") toast((await copyText(entry.dst)) ? "복사했어요." : "복사에 실패했어요.");
    else if (btn.dataset.act === "star") toggleStar(id);
    else if (btn.dataset.act === "del") removeEntry(id);
  });

  $("hist-clear").addEventListener("click", () => {
    const n = list().filter((e) => !e.star).length;
    if (!n) return toast("지울 기록이 없어요. (즐겨찾기는 유지돼요)");
    if (confirm(`즐겨찾기를 제외한 기록 ${n}개를 모두 지울까요?`)) clearAll({ keepStarred: true });
  });

  search.addEventListener("input", render);
  starOnly.addEventListener("change", render);
  subscribe(() => visible && render());

  return {
    onEnter() {
      visible = true;
      render();
    },
    onLeave() {
      visible = false;
    },
  };
}
