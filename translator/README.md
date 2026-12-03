# 번역 (웹 번역 앱 / PWA)

한국어를 기본으로 **영어 · 스페인어 · 일본어 · 중국어**를 지원하는 번역 웹앱입니다.
휴대폰 브라우저에서 쓰고, 홈 화면에 설치해 앱처럼 열 수 있습니다.

| 탭 | 기능 |
|---|---|
| 실시간 | 마이크로 말하면 말하는 도중에 번역이 글자 단위로 나타남 (통역) |
| 대화 | 두 사람이 마주 보고 번갈아 말하기. 상대 쪽 화면은 180° 회전 |
| 텍스트 | 입력과 동시에 번역 |
| 사진 | 카메라/앨범 사진 속 글자를 인식해 **사진 위에 번역문을 덮어서** 표시 |
| 기록 | 모든 번역 자동 저장, 검색·★즐겨찾기·다시 듣기·삭제 |

## 휴대폰에서 쓰기

마이크·카메라는 **HTTPS**에서만 동작하므로, 휴대폰에서는 아래 둘 중 하나로 HTTPS 주소를 만들어야 합니다.

### A. 내 PC에서 실행 + 임시 HTTPS 터널 (가장 빠른 테스트, 무료)
```bash
cd translator && npm install
ANTHROPIC_API_KEY=sk-ant-... ACCESS_CODE=내코드 npm start     # 터미널 1
cloudflared tunnel --url http://localhost:3000                  # 터미널 2 → https://xxxx.trycloudflare.com 출력
```
출력된 주소를 휴대폰 Chrome/Safari로 열면 됩니다. PC가 켜져 있는 동안만 동작하고, 터널 주소는 실행할 때마다 바뀝니다.
([cloudflared 설치](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/))

### B. 클라우드에 배포 (항상 접속 가능)
저장소 루트의 `render.yaml`이 [Render](https://render.com) Blueprint입니다.
1. Render 대시보드 → New → Blueprint → 이 저장소 선택
2. `ANTHROPIC_API_KEY`, `ACCESS_CODE` 값을 입력하고 배포
3. 발급된 `https://….onrender.com` 주소를 휴대폰에서 열기

`Dockerfile`도 있어서 Fly.io, Cloud Run 등 컨테이너를 받는 호스팅이면 어디든 올릴 수 있습니다.
GitHub Pages 같은 정적 호스팅에는 서버가 없어서 올릴 수 없습니다.

### 홈 화면에 설치 (PWA)
- **Android Chrome**: 접속하면 상단에 "설치" 배너가 뜹니다 (또는 메뉴 → 앱 설치).
- **iPhone Safari**: 공유 버튼(□↑) → "홈 화면에 추가".
- 카카오톡·인스타그램 같은 **앱 내장 브라우저**에서는 마이크/카메라가 막힐 수 있으니 Chrome/Safari로 열어 주세요.

## 환경변수

| 이름 | 기본값 | 설명 |
|---|---|---|
| `TRANSLATE_ENGINE` | `claude` | 텍스트·음성 번역 엔진: `claude` / `deepl`(무료) / `azure`(무료) |
| `ANTHROPIC_API_KEY` | - | Claude API 키. `claude` 엔진과 **사진 번역**에 필요 (서버에만 저장) |
| `TRANSLATE_MODEL` | `claude-haiku-5-5` | Claude 모델. 품질을 더 원하면 `claude-sonnet-5-5` / `claude-opus-5-5` |
| `IMAGE_MODEL` | `TRANSLATE_MODEL` | 사진 번역에 쓸 Claude 모델 |
| `DEEPL_API_KEY` | - | DeepL API 키 (무료 키는 `:fx`로 끝남) |
| `AZURE_TRANSLATOR_KEY`, `AZURE_TRANSLATOR_REGION` | - | Azure AI Translator 키와 지역 |
| `MONTHLY_CHAR_LIMIT` | deepl 450000 / azure 1800000 | 무료 엔진의 월 글자 수 한도 (무료 한도 직전에 멈춤) |
| `ACCESS_CODE` | 없음 | 설정하면 모든 API 호출에 이 코드가 필요. 공개 URL이면 **반드시 설정** |
| `DAILY_BUDGET_USD` | 제한 없음 | Claude 하루 추정 비용 한도 (서버 재시작 시 0부터 다시 집계) |
| `PORT`, `TRUST_PROXY` | `3000`, - | 포트 / 프록시(Render 등) 뒤에서 실제 IP로 속도 제한하려면 `1` |

## 비용

음성 인식·음성 읽기는 브라우저 내장 기능이라 서버 비용이 없습니다. 비용은 **번역**과 **호스팅**뿐입니다.

| 구성 | 텍스트·음성·대화 | 사진 | 월 비용(매일 1시간 + 사진 5장 가정) |
|---|---|---|---|
| Claude Opus 5.5 | 약 $4~12/시간 | 장당 약 $0.02 | $120~360 |
| **Claude Haiku 5.5 (기본)** | 약 $0.10/시간 | 장당 약 $0.0006 | 약 $3 |
| **DeepL 무료 + 사진은 Haiku** | 무료 (월 50만 자 ≈ 연속 18시간) | 장당 약 1원 | 약 $0.1 |
| **Azure 무료 + 사진은 Haiku** | 무료 (월 200만 자 ≈ 연속 70시간) | 장당 약 1원 | 약 $0.1 |
| DeepL/Azure 무료 + 사진 기능 끔 | 무료 | 사용 불가 | $0 |

- 수치는 문장 1개 ≈ 요청 9회(말하는 도중 번역 포함)로 잡은 **추정치**입니다. `GET /api/usage`(헤더 `x-access-code`)와 서버 로그의 `[usage]` 줄에서 실제 사용량을 볼 수 있습니다.
- 무료 엔진은 글자 수로 한도가 정해져서 말하는 도중 번역 요청 간격을 1.5초로 넓힙니다 (Claude는 0.6초). 그래서 실시간 표시는 Claude보다 약간 덜 매끄럽습니다.
- 호스팅: 내 PC + `cloudflared` 터널은 무료, Render 무료 플랜은 15분 무요청 시 잠들고(재기동 약 1분) 항상 켜 두려면 월 $7.

### 무료 엔진 설정
```bash
# DeepL 무료 (https://www.deepl.com/pro-api 에서 "API Free" 가입 → 키 발급)
TRANSLATE_ENGINE=deepl DEEPL_API_KEY=xxxxxxxx:fx ACCESS_CODE=내코드 npm start

# Azure AI Translator 무료(F0)
TRANSLATE_ENGINE=azure AZURE_TRANSLATOR_KEY=... AZURE_TRANSLATOR_REGION=koreacentral ACCESS_CODE=내코드 npm start
```
`ANTHROPIC_API_KEY`를 함께 넣으면 사진 번역이 켜지고, 없으면 사진 탭만 오류 메시지가 나옵니다.

## 구성

```
translator/
├── server.js            Node 서버: 정적 파일 + /api/translate(스트리밍) + /api/translate-image + /api/usage
├── Dockerfile
└── public/
    ├── index.html, css/style.css
    ├── manifest.webmanifest, sw.js, icons/    PWA (설치, 오프라인 화면 캐시)
    └── js/
        ├── main.js          언어 선택, 탭, 접근 코드 입력창, PWA 설치 UI
        ├── live.js          실시간(통역)
        ├── convo.js         대화 모드
        ├── text.js          텍스트
        ├── photo.js         사진 + 번역 오버레이
        ├── history.js       기록 저장소(localStorage)   history-view.js  기록 화면
        ├── recognizer.js    음성 인식 래퍼(자동 재시작, 화면 꺼짐 방지)
        ├── interim.js       말하는 도중 번역(디바운스·간격 제한·취소·재사용)
        ├── speech.js        읽어주기(TTS), 복사
        └── api.js, languages.js
```

## 동작 방식 요약

- **실시간**: 음성 인식의 중간 결과를 250ms 디바운스(최소 600ms 간격)로 번역 요청 → 스트리밍으로 표시, 새 입력이 오면 이전 요청 취소(서버도 모델 호출 중단). 문장이 확정되면 직전 중간 번역과 같을 때 재요청 없이 재사용.
- **대화**: 아래(나, 원문 언어) / 위(상대, 번역 언어, 180° 회전). 각자 자기 마이크를 누르면 상대 화면에 실시간 번역이 뜨고, 마이크를 누르면 말하는 사람이 전환됩니다. 번역 읽기를 켜면 읽는 동안 마이크를 잠시 멈춰 스피커 소리를 다시 인식하지 않습니다.
- **사진**(항상 Claude 비전 사용): 긴 변 1600px로 축소 → Claude가 글자를 인식해 블록별 번역과 위치(0~1000 정규화 좌표)를 반환 → 클라이언트가 사진 위에 박스를 그리고, 박스 아래 배경색을 샘플링해 자연스럽게 덮고 글자 크기를 박스에 맞춤. "원본 보기" 버튼으로 오버레이를 끌 수 있고, 위치를 못 얻은 경우엔 아래 목록으로만 표시합니다.

## 알려진 한계

- 음성 인식은 Chrome / Edge / Safari만 지원 (Firefox 불가). Chrome은 인식을 위해 음성을 Google 서버로 보냅니다.
- 모바일 브라우저마다 음성 인식 동작이 조금씩 달라 실제 기기 테스트가 필요합니다 (특히 iOS Safari, 삼성 인터넷).
- 사진 오버레이의 박스 위치는 모델이 추정한 좌표라 약간 어긋날 수 있습니다.
- 기록은 그 기기·브라우저에만 저장됩니다 (계정 동기화 없음).
