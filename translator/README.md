# 번역 (웹 번역 앱)

한국어를 기본으로 **영어 · 스페인어 · 일본어 · 중국어**를 지원하는 웹 번역 앱입니다.
핵심은 **실시간 음성 번역**이고, 텍스트 번역과 **사진 번역**도 같은 앱에서 쓸 수 있습니다.

## 실행

```bash
cd translator
npm install
export ANTHROPIC_API_KEY=sk-ant-...   # 서버에만 저장됩니다 (브라우저로 나가지 않음)
npm start                             # http://localhost:3000
```

- 마이크/카메라는 브라우저 보안 정책상 **HTTPS 또는 localhost**에서만 동작합니다. 휴대폰에서 테스트하려면 HTTPS 터널(예: `cloudflared`, `ngrok`)이나 배포가 필요합니다.
- 실시간 음성 인식은 브라우저 내장 Web Speech API를 씁니다 → **Chrome / Edge / Safari** 권장 (Firefox 미지원). 텍스트·사진 번역은 모든 브라우저에서 동작합니다.
- 서버가 필요하므로 GitHub Pages 같은 정적 호스팅에는 올릴 수 없습니다 (Render, Fly.io, Railway, Cloud Run 등 Node 호스팅 사용).

## 환경변수

| 이름 | 기본값 | 설명 |
|---|---|---|
| `ANTHROPIC_API_KEY` | - | Claude API 키 |
| `TRANSLATE_MODEL` | `claude-opus-5-5` | 번역 모델. 지연시간·비용을 줄이려면 `claude-haiku-5-5` |
| `PORT` | `3000` | 서버 포트 |
| `TRUST_PROXY` | - | 프록시 뒤에서 `x-forwarded-for`로 IP를 판별하려면 `1` |

## 구성

```
translator/
├── server.js            Node 서버: 정적 파일 + /api/translate(스트리밍) + /api/translate-image
└── public/
    ├── index.html       3개 탭(실시간·텍스트·사진) + 상단 언어 바
    ├── css/style.css    모바일 우선, 다크모드 지원
    └── js/
        ├── main.js      언어 선택, 탭 전환, 모듈 연결
        ├── languages.js 지원 언어 정의
        ├── api.js       서버 호출 (NDJSON 스트림 파싱)
        ├── live.js      실시간 음성 번역
        ├── text.js      텍스트 번역
        ├── photo.js     사진 번역
        └── speech.js    읽어주기(TTS), 복사
```

## 실시간 번역 동작 방식

1. 마이크 → `SpeechRecognition` (`continuous`, `interimResults`)
2. **말하는 도중(interim)** 250ms 디바운스로 번역을 요청하고, 새 입력이 오면 이전 요청은 취소(서버도 모델 호출 중단)
3. 번역은 **스트리밍**으로 도착해 글자가 나오는 대로 화면에 표시
4. 문장이 확정(final)되면 기록 카드로 이동. 직전 중간 번역과 같은 문장이면 재요청 없이 재사용
5. "번역 자동 읽기"를 켜면 번역문을 읽어주고, 그동안 마이크를 잠시 멈춰 스피커 소리를 다시 인식하지 않게 함

## 사진 번역

카메라 촬영(`getUserMedia`, 후면 카메라 우선) 또는 앨범 선택 → 긴 변 1600px로 축소 → 서버에서 Claude 비전으로 글자 인식과 번역을 한 번에 처리. 원문은 "원문 보기"에서 확인합니다. 번역 언어를 바꾸면 찍은 사진을 새 언어로 다시 번역합니다.

## 공개 배포 전에 할 것

- 지금은 IP당 분당 요청 수 제한(`server.js`의 `RATE_LIMITS`)만 있습니다. 불특정 다수에게 열 거라면 로그인/접근 코드와 사용량 제한을 추가하세요 (API 요금이 서버 키로 청구됩니다).
