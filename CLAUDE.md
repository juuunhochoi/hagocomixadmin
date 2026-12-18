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
- app.js 연결 고리: `window.BOOTH_SELECT_HOOK`(있으면 하단 시트 대신 호출), `window.BOOTH_DESELECT_HOOK`, `window.MAP_LEFT_INSET`(지도 가운데 맞춤에서 왼쪽 패널 폭 제외), `window.APP = { selectBooth, deselect }`.
- 기준본(`base`, 마지막 저장 상태)과 편집본(`draft`)을 비교해 붉은 점(지도·번호 상자·편집 칸)을 찍음. 작품은 `_o`(기준본에서의 순서, 새 작품 -1)로 원래 작품과 비교하며, `_o`는 `clean()`으로 비교·저장 때 뺌.
- 저장 버튼: `buildPayload()`(data.js 글 + 새 사진 `uploads`) → `saveToServer()` → 성공하면 편집본이 기준본이 됨. **`saveToServer`는 아직 비어 있음(서버 없음)**: 기준본은 지금 IndexedDB `base`에만 저장됨.
- 뒤로가기 버튼: `undoStack`(0.8초 안 연속 입력은 하나로 묶음). 저장하면 비움. 새 사진은 되살릴 수 있게 바로 지우지 않고 `gcImages()`가 저장·시작 때 정리.
- 사진은 144×144 / 300×450, WebP 0.8(안 되면 JPEG)로 줄임. 새 사진 경로는 `assets/{booths|covers}/NN-아이디.webp`(위탁은 `c-…`).

## 작업 규칙

- 상태가 바뀔 때(점 표시, 버튼 색 등) 요청한 것 외의 요소 크기·위치·글씨가 변하면 안 됨: 상태별 요소는 처음부터 자리를 잡아 두고 보이기/숨기기·색만 바꿀 것.
