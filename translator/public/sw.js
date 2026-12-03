// 서비스 워커: 앱 화면(정적 파일)을 캐시해 설치형 앱처럼 빠르게 열고, 오프라인에서도 화면은 뜨게 한다.
// 번역은 서버가 필요하므로 /api/* 는 절대 캐시하지 않는다.
// 정적 파일은 "네트워크 우선, 실패하면 캐시" → 새 버전이 배포되면 바로 반영된다.
const CACHE = "translator-v2";
const SHELL = [
  "/", "/index.html", "/css/style.css", "/manifest.webmanifest",
  "/js/main.js", "/js/api.js", "/js/languages.js", "/js/speech.js", "/js/recognizer.js", "/js/interim.js",
  "/js/history.js", "/js/history-view.js", "/js/live.js", "/js/convo.js", "/js/text.js", "/js/photo.js",
  "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname === "/healthz") return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(req)) || (req.mode === "navigate" ? caches.match("/index.html") : Response.error())),
  );
});
