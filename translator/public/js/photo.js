// 사진 번역: 카메라 촬영(getUserMedia) 또는 앨범 선택 → 서버에서 문자 인식 + 번역
import { translateImage, isAbort } from "./api.js";
import { speak, copyText } from "./speech.js";

const MAX_SIDE = 1600; // 업로드 전 축소(문자 인식에 충분하면서 전송량 절약)

export function initPhoto({ getLangs, toast }) {
  const $ = (id) => document.getElementById(id);
  const video = $("cam");
  const shot = $("shot");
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

  async function startCamera() {
    if (stream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      showCamMessage("이 환경에서는 카메라를 쓸 수 없어요.\n'앨범'에서 사진을 선택해 주세요. (카메라는 HTTPS 또는 localhost에서만 동작해요)");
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
    camMsg.style.whiteSpace = "pre-line";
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
    return canvas.toDataURL("image/jpeg", 0.85);
  }

  async function translate(dataUrl) {
    lastImage = dataUrl;
    shot.src = dataUrl;
    shot.hidden = false;
    video.hidden = true;
    shutter.hidden = true;
    retake.hidden = false;
    spacer.hidden = true;
    resultBox.hidden = true;
    busy.hidden = false;

    ctl?.abort();
    ctl = new AbortController();
    try {
      const { original, translation } = await translateImage({ image: dataUrl, to: getLangs().to, signal: ctl.signal });
      outEl.textContent = translation || "사진에서 글자를 찾지 못했어요.";
      origEl.textContent = original;
      resultBox.hidden = false;
      resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      if (!isAbort(err)) toast(err.message);
    } finally {
      busy.hidden = true;
    }
  }

  function reset() {
    ctl?.abort();
    lastImage = null;
    shot.hidden = true;
    video.hidden = false;
    shutter.hidden = false;
    retake.hidden = true;
    spacer.hidden = false;
    resultBox.hidden = true;
    busy.hidden = true;
  }

  shutter.addEventListener("click", () => {
    if (!stream || !video.videoWidth) return;
    translate(toDataUrl(video, video.videoWidth, video.videoHeight));
  });

  $("file-in").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      const url = toDataUrl(bmp, bmp.width, bmp.height);
      bmp.close?.();
      translate(url);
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
      if (shot.hidden) startCamera();
    },
    onLeave() {
      stopCamera();
    },
    // 번역 언어를 바꾸면 이미 찍은 사진을 새 언어로 다시 번역
    onLanguageChange() {
      if (lastImage && !shot.hidden) translate(lastImage);
    },
  };
}
