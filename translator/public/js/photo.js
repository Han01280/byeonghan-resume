// 사진 번역: 카메라 촬영(getUserMedia) 또는 앨범 선택 → 서버에서 문자 인식 + 번역
// 결과는 사진 위에 번역문을 덮어서(오버레이) 보여 주고, 아래에 목록으로도 보여 준다.
import { translateImage, isAbort } from "./api.js";
import { speak, copyText } from "./speech.js";
import { addEntry } from "./history.js";

const MAX_SIDE = 1600; // 업로드 전 축소(문자 인식에 충분하면서 전송량·비용 절약)

export function initPhoto({ getLangs, toast }) {
  const $ = (id) => document.getElementById(id);
  const viewfinder = $("viewfinder");
  const video = $("cam");
  const frame = $("shot-frame");
  const shot = $("shot");
  const overlay = $("overlay");
  const ovToggle = $("ov-toggle");
  const camMsg = $("cam-msg");
  const busy = $("busy");
  const shutter = $("shutter");
  const retake = $("retake");
  const spacer = $("photo-spacer");
  const resultBox = $("photo-result");
  const outEl = $("photo-out");
  const origEl = $("photo-orig");

  let stream = null;
  let ctl = null;
  let lastImage = null; // 마지막 촬영본(언어 변경 시 재번역용)
  let imgW = 0;
  let imgH = 0;
  let blocks = [];
  let sampler = null; // 박스 아래 배경색을 샘플링하기 위한 작은 캔버스

  // ---------- 카메라 ----------
  async function startCamera() {
    if (stream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      showCamMessage("이 환경에서는 카메라를 쓸 수 없어요.\n'앨범'에서 사진을 선택해 주세요.\n(카메라는 HTTPS 또는 localhost에서만 동작해요)");
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      video.srcObject = stream;
      camMsg.hidden = true;
      shutter.disabled = false;
    } catch (err) {
      const denied = err.name === "NotAllowedError";
      showCamMessage(denied ? "카메라 권한이 필요해요.\n브라우저에서 카메라를 허용하거나 '앨범'에서 사진을 선택해 주세요." : "카메라를 시작할 수 없어요.\n'앨범'에서 사진을 선택해 주세요.");
    }
  }
  function stopCamera() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }
  function showCamMessage(msg) {
    camMsg.textContent = msg;
    camMsg.hidden = false;
    shutter.disabled = true;
  }

  // 이미지 소스를 축소해 JPEG data URL 로 변환
  function toDataUrl(source, w, h) {
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
    return { url: canvas.toDataURL("image/jpeg", 0.85), w: canvas.width, h: canvas.height };
  }

  // ---------- 번역 ----------
  async function translate(url, w, h) {
    lastImage = { url, w, h };
    imgW = w;
    imgH = h;
    blocks = [];
    shot.src = url;
    video.hidden = true;
    frame.hidden = false;
    overlay.replaceChildren();
    ovToggle.hidden = true;
    shutter.hidden = true;
    retake.hidden = false;
    spacer.hidden = true;
    resultBox.hidden = true;
    busy.hidden = false;
    fitFrame();
    buildSampler();

    ctl?.abort();
    ctl = new AbortController();
    try {
      const res = await translateImage({ image: url, to: getLangs().to, signal: ctl.signal });
      blocks = res.blocks || [];
      outEl.textContent = res.translation || "사진에서 글자를 찾지 못했어요.";
      origEl.textContent = res.original || "";
      resultBox.hidden = false;
      renderOverlay();
      if (res.translation) {
        const { to } = getLangs();
        addEntry({ kind: "photo", from: "auto", to, src: res.original || "(사진)", dst: res.translation });
      }
    } catch (err) {
      if (!isAbort(err)) toast(err.message);
    } finally {
      busy.hidden = true;
    }
  }

  // ---------- 오버레이 ----------
  // 프레임을 사진 비율에 맞춰 뷰파인더 안에 꽉 차게 배치
  function fitFrame() {
    if (frame.hidden || !imgW) return;
    const cw = viewfinder.clientWidth;
    const ch = viewfinder.clientHeight;
    const scale = Math.min(cw / imgW, ch / imgH);
    frame.style.width = `${Math.round(imgW * scale)}px`;
    frame.style.height = `${Math.round(imgH * scale)}px`;
    fitText();
  }

  function buildSampler() {
    sampler = null;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 200;
      c.height = Math.max(1, Math.round((200 * imgH) / imgW));
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, c.width, c.height);
      sampler = { ctx, w: c.width, h: c.height };
      colorBoxes();
    };
    img.src = lastImage.url;
  }

  // 박스 영역의 평균 색을 배경으로, 밝기에 따라 글자색을 정한다 (원본 글자를 가리면서 자연스럽게)
  function averageColor([x1, y1, x2, y2]) {
    const sx = Math.floor((x1 / 1000) * sampler.w);
    const sy = Math.floor((y1 / 1000) * sampler.h);
    const sw = Math.max(1, Math.ceil(((x2 - x1) / 1000) * sampler.w));
    const sh = Math.max(1, Math.ceil(((y2 - y1) / 1000) * sampler.h));
    const { data } = sampler.ctx.getImageData(sx, sy, Math.min(sw, sampler.w - sx), Math.min(sh, sampler.h - sy));
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
    return n ? [r / n, g / n, b / n].map(Math.round) : [255, 255, 255];
  }

  function colorBoxes() {
    if (!sampler) return;
    overlay.querySelectorAll(".ov-box").forEach((el, i) => {
      const b = blocks.filter((x) => x.box && x.translation)[i];
      if (!b) return;
      const [r, g, bl] = averageColor(b.box);
      const lum = (0.299 * r + 0.587 * g + 0.114 * bl) / 255;
      el.style.background = `rgba(${r}, ${g}, ${bl}, 0.93)`;
      el.style.color = lum > 0.55 ? "#111" : "#fff";
    });
  }

  function renderOverlay() {
    overlay.replaceChildren();
    const placed = blocks.filter((b) => b.box && b.translation);
    for (const b of placed) {
      const [x1, y1, x2, y2] = b.box;
      const el = document.createElement("div");
      el.className = "ov-box";
      el.style.left = `${x1 / 10}%`;
      el.style.top = `${y1 / 10}%`;
      el.style.width = `${(x2 - x1) / 10}%`;
      el.style.height = `${(y2 - y1) / 10}%`;
      el.textContent = b.translation;
      overlay.append(el);
    }
    overlay.hidden = false;
    ovToggle.hidden = placed.length === 0;
    ovToggle.textContent = "원본 보기";
    fitText();
    colorBoxes();
  }

  // 박스 안에 글자가 딱 맞도록 글자 크기를 이진 탐색
  function fitText() {
    overlay.querySelectorAll(".ov-box").forEach((el) => {
      let lo = 6;
      let hi = 36;
      while (hi - lo > 0.5) {
        const mid = (lo + hi) / 2;
        el.style.fontSize = `${mid}px`;
        if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) lo = mid;
        else hi = mid;
      }
      el.style.fontSize = `${lo}px`;
    });
  }

  ovToggle.addEventListener("click", () => {
    overlay.hidden = !overlay.hidden;
    ovToggle.textContent = overlay.hidden ? "번역 보기" : "원본 보기";
  });
  window.addEventListener("resize", fitFrame);

  // ---------- 초기화 / 이벤트 ----------
  function reset() {
    ctl?.abort();
    lastImage = null;
    blocks = [];
    frame.hidden = true;
    overlay.replaceChildren();
    ovToggle.hidden = true;
    video.hidden = false;
    shutter.hidden = false;
    retake.hidden = true;
    spacer.hidden = false;
    resultBox.hidden = true;
    busy.hidden = true;
  }

  shutter.addEventListener("click", () => {
    if (!stream || !video.videoWidth) return;
    const { url, w, h } = toDataUrl(video, video.videoWidth, video.videoHeight);
    translate(url, w, h);
  });

  $("file-in").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      const { url, w, h } = toDataUrl(bmp, bmp.width, bmp.height);
      bmp.close?.();
      stopCamera();
      translate(url, w, h);
    } catch {
      toast("이미지를 열 수 없어요.");
    }
  });

  retake.addEventListener("click", () => {
    reset();
    startCamera();
  });

  $("photo-speak").addEventListener("click", () => speak(outEl.textContent, getLangs().to));
  $("photo-copy").addEventListener("click", async () => {
    toast((await copyText(outEl.textContent)) ? "복사했어요." : "복사에 실패했어요.");
  });

  return {
    onEnter() {
      if (frame.hidden) startCamera();
      else fitFrame();
    },
    onLeave: stopCamera,
    // 번역 언어를 바꾸면 이미 찍은 사진을 새 언어로 다시 번역
    onLanguageChange() {
      if (lastImage && !frame.hidden) translate(lastImage.url, lastImage.w, lastImage.h);
    },
  };
}
