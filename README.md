# 이병한 포트폴리오

정적 HTML/CSS/JS 원페이지 포트폴리오. 빌드 과정 없이 `index.html`을 바로 여는 구조라 GitHub Pages / Vercel 모두 그대로 배포할 수 있습니다.

## 로컬 확인
`index.html`을 브라우저로 열거나, 다음 중 하나로 로컬 서버를 띄워서 확인하세요.

```bash
npx serve .
```

## GitHub Pages 배포
1. 이 폴더를 GitHub 저장소로 push
2. 저장소 Settings → Pages → Source에서 배포 브랜치(main)와 루트(`/`)를 선택
3. 몇 분 후 `https://<username>.github.io/<repo>/` 에서 확인

```bash
git init
git add .
git commit -m "portfolio site"
git branch -M main
git remote add origin <저장소 URL>
git push -u origin main
```

## Vercel 배포
빌드 명령 없이 정적 파일만 서빙하면 되므로 프로젝트 설정에서 Framework Preset을 **Other**로 두면 됩니다.

```bash
npm i -g vercel
vercel
```

또는 Vercel 대시보드에서 이 저장소를 Import 하기만 하면 됩니다 (Build Command 비워두기, Output Directory `.`).

## 파일 구조
```
index.html      메인 페이지 (Hero / 핵심역량 / 프로젝트 / 경력 / 자격 / 연락처)
css/style.css   스타일 (네이비+그레이 톤, 반응형)
js/main.js      모바일 메뉴 토글, 스크롤 진입 시 성과 바 애니메이션
```

## 내용 업데이트
경력·프로젝트 내용은 `index.html` 안의 각 `<section>` 블록에서 직접 텍스트를 수정하면 됩니다. 별도 데이터 파일이나 빌드 단계는 없습니다.
