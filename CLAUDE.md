# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 개요

2026 하고싶은 만화전(하만전) 부스 안내도의 **부스 정보 편집 사이트**. 본 사이트(`../practice`)와 독립된 폴더로, 빌드 도구·패키지·테스트 없이 정적 파일만으로 동작. 코드 주석과 UI 문구는 모두 한국어.

- 로컬 확인: `python3 -m http.server` 후 `http://localhost:8000`
- 문법 검사: `node --check admin.js`

## 파일

- `index.html`, `admin.js`, `admin.css`: 편집 사이트 자체.
- `app.js`, `map.js`, `styles.css`, `data.js`, `assets/`: 본 사이트에서 **복사해 온 것**. 지도·검색은 본 사이트의 `app.js`를 그대로 쓰고, 이 사본의 `app.js`에만 편집용 연결 고리가 들어 있음. 본 사이트에서 다시 복사해 올 때는 아래 연결 고리를 다시 넣어야 함.
- `index.html`은 본 사이트 `index.html`을 바탕으로 만들어 **app.js가 찾는 id가 모두 있어야 함**.

## 구조

- `admin.js`가 IndexedDB(`bookfair-admin`)의 편집본으로 `BOOTHS`를 고친 뒤 `app.js`를 동적으로 불러옴(먼저 데이터를 바꿔야 지도·검색이 그 내용으로 만들어짐). 이미지 경로는 편집본에서 `assets/...` 또는 새 사진 `img:아이디`(Blob은 IndexedDB), 화면용 `BOOTHS`에는 `blob:` 주소로 바꿔 넣음.
- app.js 연결 고리: `window.BOOTH_SELECT_HOOK`(부스 정보 창을 연 뒤 편집 패널도 열기), `window.BOOTH_DESELECT_HOOK`, `window.MAP_LEFT_INSET`(지도 가운데 맞춤에서 왼쪽 패널 폭 제외), `window.FAV_TEST_ONLY`(즐겨찾기를 저장하지 않음, 테스트용), `window.APP = { selectBooth, deselect, refreshSheet }`.
- 부스 정보 창(본 사이트 하단 시트)은 오른쪽 아래에 미리 보기로 뜨고, 편집할 때마다 `APP.refreshSheet()`로 다시 그림.
- 기준본(`base`, 마지막 저장 상태)과 편집본(`draft`)을 비교해 붉은 점(지도·번호 상자·편집 칸)을 찍음. 작품은 `_o`(기준본에서의 순서, 새 작품 -1)로 원래 작품과 비교하며, `_o`는 `clean()`으로 비교·저장 때 뺌.
- 저장 버튼(서버 없음): `buildFiles()` → `downloadZip()`으로 zip을 내려받고 편집본이 기준본이 됨(IndexedDB `base`/`themeBase`). zip은 **본 사이트(practice) 저장소 맨 위 폴더 기준 경로**: `data.js` 전체, `theme.css`, 새로 올린 사진만(`assets/{booths|covers}/NN-아이디.webp`). 본 사이트에 풀어 덮어쓰고 커밋하면 반영.
- 뒤로가기 버튼: `undoStack`(0.8초 안 연속 입력은 하나로 묶음). 저장하면 비움. 새 사진은 되살릴 수 있게 바로 지우지 않고 `gcImages()`가 저장·시작 때 정리.
- 사이트 색: `theme`/`baseTheme`(`mapInk`=--map-ink, `fav`=--fav, `selectFill`=--select-fill, `selectMark`=--select-mark 선택 화살표)을 CSS 변수로 바로 적용. 지도 핵심색에서 `--ink`·`--ink-soft`·`--line`·`--chip`·`--avatar`·`--map-zone`(+편집 사이트 전용 `--ad-*`)을 흰색과 섞어 만듦(`DERIVED`, 기본색 #545A9E면 원래 값). 색 고르기는 검색창이 있는 상단부 오른쪽(검색창 줄과 같은 높이). 지도 오른쪽 위에 색 미리보기용 00번 부스 두 개(즐겨찾기 / 선택+화살표, `addColorSamples`, 누를 수 없음). 붉은 점·저장 버튼은 화살표 색과 별개인 `--ad-red`. 저장·뒤로가기·붉은 점은 부스 데이터와 같이 동작(되돌리기 기록은 `{d: draft, t: theme}`). 처음 값은 `theme.css`(본 사이트와 같은 파일, styles.css 다음에 읽음)에서 읽고, 저장하면 `theme.css`로 내보냄.
- 사진은 144×144 / 300×450, WebP 0.8(안 되면 JPEG)로 줄임. 새 사진 경로는 `assets/{booths|covers}/NN-아이디.webp`(위탁은 `c-…`).

## 작업 규칙

- 상태가 바뀔 때(점 표시, 버튼 색 등) 요청한 것 외의 요소 크기·위치·글씨가 변하면 안 됨: 상태별 요소는 처음부터 자리를 잡아 두고 보이기/숨기기·색만 바꿀 것.
