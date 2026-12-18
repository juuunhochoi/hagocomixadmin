/* =========================================================
 * 부스 정보 편집 페이지
 *  - 지도·검색·부스 정보 창은 본 사이트의 app.js 사본을 씀. 부스를 누르면 왼쪽에 편집 패널,
 *    오른쪽 아래에 본 사이트와 같은 부스 정보 창이 열리고 편집하는 대로 바로 다시 그려짐
 *  - 상단부 오른쪽: 사이트 색(지도 핵심색 / 즐겨찾기 / 선택 / 화살표). 즐겨찾기는 눌러 보기만 하는 테스트용(저장 안 함)
 *  - 기준본(base): 마지막으로 '저장'한 상태. 붉은 점은 기준본과 편집본(draft)이 다른 곳에 찍힘
 *  - 편집본은 입력할 때마다 이 브라우저(IndexedDB)에 임시 저장 → 새로고침해도 이어서 편집
 *  - 저장 버튼: 바뀐 내용을 zip 으로 내려받고(data.js + theme.css + 새 사진) 편집본을 기준본으로 삼음 → 붉은 점이 사라짐
 *    zip 은 본 사이트(practice) 저장소 맨 위 폴더와 같은 구조 → 거기에 풀어 덮어쓰고 커밋하면 반영
 *  - 뒤로가기 버튼: 마지막 편집을 하나씩 되돌림 (저장하면 그 전으로는 못 돌아감)
 *  - 사진은 본 사이트와 같은 크기로 자동으로 줄여 저장
 *    (부스 대표사진 144×144, 작품 표지 300×450, WebP 품질 0.8 / WebP를 못 만드는 브라우저는 JPEG)
 * ========================================================= */
(async () => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const pad2 = (n) => String(n).padStart(2, "0");
  const AVATAR_SIZE = { w: 144, h: 144 };
  const COVER_SIZE = { w: 300, h: 450 };
  const QUALITY = 0.8;

  /* ---------- IndexedDB (키-값) ---------- */
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open("bookfair-admin", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch(() => null);
  const idb = (mode, fn) => new Promise((res, rej) => {
    if (!db) { res(undefined); return; }
    const tx = db.transaction("kv", mode);
    const req = fn(tx.objectStore("kv"));
    tx.oncomplete = () => res(req && req.result);
    tx.onerror = () => rej(tx.error);
  });
  const idbGet = (k) => idb("readonly", (s) => s.get(k));
  const idbSet = (k, v) => idb("readwrite", (s) => s.put(v, k));
  const idbDel = (k) => idb("readwrite", (s) => s.delete(k));
  const idbKeys = () => idb("readonly", (s) => s.getAllKeys());

  /* ---------- 데이터 ----------
   * draft: data.js 의 BOOTHS 와 같은 모양. 이미지 경로는 저장소 기준("assets/...")이고,
   *        새로 올린 사진은 "img:아이디" (실제 파일은 IndexedDB 의 같은 키에 Blob 으로)
   * BOOTHS(화면용): app.js 가 읽는 배열. draft 를 이 페이지 기준 주소(assets/…, blob:)로 바꿔 넣음 */
  // 기준본: 마지막으로 저장(zip 내려받기)한 상태. 이 브라우저에 두며, 없으면 data.js.
  let base = (await idbGet("base").catch(() => null)) || JSON.parse(JSON.stringify(BOOTHS));
  let draft = (await idbGet("draft").catch(() => null)) || JSON.parse(JSON.stringify(base));
  // 작품마다 _o: 기준본에서 몇 번째 작품이었는지 (새로 추가한 작품은 -1). 순서를 바꿔도 원래 작품과 비교하려고 씀.
  // 편집 페이지 안에서만 쓰고, 비교·내보낼 때는 빼고 다룸(clean)
  const resetOrigins = () => draft.forEach((b) => (b.works || []).forEach((w, i) => { w._o = i; }));
  draft.forEach((b) => (b.works || []).forEach((w, i) => { if (w._o === undefined) w._o = i; }));
  const clean = (x) => JSON.stringify(x, (k, v) => (k === "_o" ? undefined : v));

  /* ---------- 사이트 색: 지도 핵심색 / 즐겨찾기 / 선택 / 화살표 ----------
   * 기준본·편집본이 부스 데이터와 따로 있고(themeBase / theme), 저장·뒤로가기·붉은 점은 부스 데이터와 똑같이 동작.
   * 화면에는 CSS 변수로 바로 반영. 처음 값: 저장한 적 있으면 그 값 → theme.css(본 사이트와 같은 파일) 값
   * 저장하면 theme.css 로 내보냄 → 본 사이트가 styles.css 다음에 읽어 색을 덮어씀 */
  const THEME_KEYS = [
    { key: "mapInk", css: "--map-ink", label: "지도" },
    { key: "fav", css: "--fav", label: "즐겨찾기" },
    { key: "selectFill", css: "--select-fill", label: "선택" },
    { key: "selectMark", css: "--select-mark", label: "화살표" },   // 선택한 부스를 가리키는 화살표
  ];
  // "#545A9E", "545a9e", "#abc", "rgb(84, 90, 158)", "84, 90, 158", "84 90 158" → "#545A9E" (아니면 null)
  function parseColor(str) {
    const v = String(str || "").trim();
    let m = /^#?([0-9a-f]{3})$/i.exec(v);
    if (m) return "#" + m[1].split("").map((c) => c + c).join("").toUpperCase();
    m = /^#?([0-9a-f]{6})$/i.exec(v);
    if (m) return "#" + m[1].toUpperCase();
    m = /^(?:rgb\s*\()?\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*\)?$/i.exec(v);
    if (m && m.slice(1).every((x) => Number(x) <= 255)) {
      return "#" + m.slice(1).map((x) => Number(x).toString(16).padStart(2, "0")).join("").toUpperCase();
    }
    return null;
  }
  const rootCss = getComputedStyle(document.documentElement);
  const cssTheme = Object.fromEntries(THEME_KEYS.map((t) => [t.key, parseColor(rootCss.getPropertyValue(t.css)) || "#000000"]));
  // 예전에 저장한 값에 없는 색(나중에 추가한 화살표 등)은 theme.css 값으로 채움
  let baseTheme = { ...cssTheme, ...((await idbGet("themeBase").catch(() => null)) || {}) };
  let theme = { ...baseTheme, ...((await idbGet("themeDraft").catch(() => null)) || {}) };
  // 지도 핵심색에서 나머지 화면 색(검색창·편집 패널·버튼 등의 글씨·선·바탕)을 흰색과 섞어 만듦.
  //  기본색(#545A9E)일 때는 styles.css 의 원래 값을 그대로 씀 → 색을 안 바꾸면 화면이 전과 똑같음
  const DEFAULT_INK = "#545A9E";
  const DEFAULT_THEME = { mapInk: DEFAULT_INK, fav: "#FF8A3D", selectFill: "#FFE1E6", selectMark: "#E5322D" };   // 처음 보라색 사이트 색 (styles.css)
  const DERIVED = [   // [CSS 변수, 핵심색 비율, 기본색일 때 원래 값]
    ["--ink", 1, "#575C9E"],
    ["--ink-soft", 0.66, "#8A8FC2"],
    ["--avatar", 0.29, "#CDD0E3"],
    ["--line", 0.28, "#CFD1E6"],
    ["--chip", 0.2, "#DCDEEE"],
    ["--map-zone", 0.34, "#C7C6DD"],
    ["--ad-tint", 0.08, "#F1F2FA"],   // 편집 사이트: 마우스를 올렸을 때 옅은 바탕
    ["--ad-faint", 0.04, "#F7F7FC"],  // 편집 사이트: 빈 사진 칸 바탕
    ["--ad-over", 0.12, "#ECEEFA"],   // 편집 사이트: 사진을 끌어 올렸을 때 바탕
    ["--ad-hint", 0.4, "#B9BCDB"],    // 편집 사이트: 입력칸 안내 글씨
  ];
  const mixWhite = (hex, t) => "#" + [1, 3, 5].map((i) =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * t + 255 * (1 - t)).toString(16).padStart(2, "0")).join("").toUpperCase();
  const derived = (ink) => DERIVED.map(([v, t, orig]) => [v, ink === DEFAULT_INK ? orig : mixWhite(ink, t)]);
  const themeVars = () => [...THEME_KEYS.map((t) => [t.css, theme[t.key]]), ...derived(theme.mapInk)];
  const applyTheme = () => themeVars().forEach(([v, c]) => document.documentElement.style.setProperty(v, c));
  applyTheme();
  const themeDirty = () => THEME_KEYS.some((t) => theme[t.key] !== baseTheme[t.key]);

  const dirty = () => clean(draft) !== clean(base) || themeDirty();
  const blobUrls = new Map();   // "img:..." → blob: 주소
  for (const k of (await idbKeys().catch(() => [])) || []) {
    if (typeof k !== "string" || !k.startsWith("img:")) continue;
    const b = await idbGet(k);
    if (b) blobUrls.set(k, URL.createObjectURL(b));
  }
  const resolve = (p) => (!p ? p : p.startsWith("img:") ? blobUrls.get(p) || null : p);
  const toDisplay = (b) => ({
    ...b,
    avatar: resolve(b.avatar),
    works: (b.works || []).map((w) => ({ ...w, cover: resolve(w.cover) })),
  });
  // app.js 가 처음 만든 부스 객체를 그대로 고쳐 써야 화면에 바로 반영됨
  const displayByNo = new Map();
  BOOTHS.forEach((b, i) => {
    const d = draft.find((x) => x.no === b.no);
    if (d) Object.assign(b, toDisplay(d));
    displayByNo.set(b.no, BOOTHS[i]);
  });
  const draftByNo = (no) => draft.find((b) => b.no === no);
  function syncDisplay(no) {
    const d = draftByNo(no), b = displayByNo.get(no);
    if (!d || !b) return;
    for (const k of Object.keys(b)) if (!(k in d)) delete b[k];
    Object.assign(b, toDisplay(d));
  }

  /* ---------- 임시 저장 (입력 후 잠깐 쉬면 자동) + 되돌리기 기록 ---------- */
  const els = {
    rail: $("#adRail"),
    panel: $("#adPanel"),
    title: $("#adTitle"),
    status: $("#adStatus"),
    body: $("#adBody"),
    close: $("#adClose"),
  };
  let saveTimer = null;
  function setStatus(t) { els.status.textContent = t; }
  let refreshMarks = null;   // 열린 패널의 '바뀐 항목' 점 다시 칠하기 (renderPanel 이 채움)
  function persistDraft() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { await idbSet("draft", draft); await idbSet("themeDraft", theme); setStatus(dirty() ? "임시 저장됨" : ""); }
      catch (_) { setStatus("임시 저장 실패"); }
    }, 400);
  }

  // 되돌리기 기록: 바뀌기 직전 편집본+색(JSON). 0.8초 안에 이어진 입력(타자, 색 고르기 등)은 한 번으로 묶음
  const undoStack = [];
  const UNDO_MAX = 200;
  const snap = () => JSON.stringify({ d: draft, t: theme });
  let lastSnap = snap(), lastAt = 0;
  function record() {
    const now = Date.now();
    if (now - lastAt > 800) {
      undoStack.push(lastSnap);
      if (undoStack.length > UNDO_MAX) undoStack.shift();
    }
    lastAt = now;
    lastSnap = snap();
  }

  function changed(no) {
    record();
    syncDisplay(no);
    if (window.APP) { window.APP.refreshSheet(); window.APP.reindex(); }   // 부스 정보 창·검색에 바로 반영
    markEdited(no);
    if (refreshMarks) refreshMarks();
    setStatus("임시 저장 중…");
    persistDraft();
    syncTools();
  }

  // 색을 바꿨을 때
  function themeChanged() {
    record();
    applyTheme();
    syncColors();
    setStatus("임시 저장 중…");
    persistDraft();
    syncTools();
  }

  // 화면 전체를 편집본에 다시 맞춤 (되돌리기·저장 뒤)
  function refreshAll() {
    applyTheme();
    syncColors();
    draft.forEach((b) => { syncDisplay(b.no); markEdited(b.no); });
    if (window.APP) { window.APP.refreshSheet(); window.APP.reindex(); }
    if (openNo != null) {
      const keep = els.body.scrollTop;
      renderPanel(openNo);
      els.body.scrollTop = keep;
    }
    syncTools();
  }

  /* ---------- 수정한 부스 표시: 지도 부스 왼쪽 위 작은 붉은 점 ----------
   * 기준본과 편집본이 다르면 표시. 점은 지도 맨 위 별도 층에 그려 다른 요소에 영향 없음 */
  const baseOf = (no) => base.find((b) => b.no === no);
  const isEdited = (no) => clean(baseOf(no)) !== clean(draftByNo(no));
  let dotLayer = null;
  const dots = new Map();
  function markEdited(no) {
    const on = isEdited(no);
    els.rail.querySelector(`.ad-num[data-no="${no}"]`)?.classList.toggle("ad-changed", on);   // 왼쪽 번호 상자
    if (!dotLayer) return;
    if (on && !dots.has(no)) {
      const b = draftByNo(no);
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("class", "ad-dot");
      c.setAttribute("cx", b.x + 7);
      c.setAttribute("cy", b.y + 7);
      c.setAttribute("r", 4.5);
      dotLayer.appendChild(c);
      dots.set(no, c);
    } else if (!on && dots.has(no)) {
      dots.get(no).remove();
      dots.delete(no);
    }
  }
  function initDots() {
    const svg = document.getElementById("map");
    dotLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    dotLayer.setAttribute("class", "ad-dots");
    dotLayer.setAttribute("aria-hidden", "true");
    svg.appendChild(dotLayer);
    draft.forEach((b) => markEdited(b.no));   // 지도 점 + 번호 상자 점
    addColorSamples(svg);
  }

  // 지도 오른쪽 위 빈 곳(벽 안, 59번·위탁판매 구역 위)에 색 미리보기용 00번 부스 두 개:
  // 즐겨찾기한 부스 / 선택한 부스(+화살표). 본 부스와 같은 클래스라 사이트 색을 바꾸면 바로 같이 바뀜. 누를 수 없음
  function addColorSamples(svg) {
    const NS = "http://www.w3.org/2000/svg";
    const el = (tag, attrs, parent) => {
      const e = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
      parent.appendChild(e);
      return e;
    };
    const W = 73, H = 43, Y = 150;   // 보통 부스와 같은 크기
    const g = el("g", { class: "ad-samples", "aria-hidden": "true" }, svg);
    [[1425, "fav", "즐겨찾기"], [1545, "selected", "선택"]].forEach(([x, state, label]) => {
      const b = el("g", { class: `booth ${state}` }, g);
      el("rect", { x, y: Y, width: W, height: H }, b);
      el("text", { x: x + W / 2, y: Y + H / 2 + 1 }, b).textContent = "00";
      el("text", { class: "ad-sample-label", x: x + W / 2, y: Y + H + 22 }, g).textContent = label;
      if (state === "selected") {   // 본 지도와 같은 화살표 (위에서 아래를 가리킴)
        const a = el("g", { class: "sel-arrow on" }, g);
        el("path", { d: "M0 0L-13 -18H-3.5V-46H3.5V-18H13Z" },
          el("g", { transform: `translate(${x + W / 2} ${Y - 3}) scale(0.9)` }, a));
      }
    });
  }

  /* ---------- 사진 줄이기 ---------- */
  // 가운데를 기준으로 비율에 맞게 잘라 정해진 크기로 줄임
  async function shrink(file, { w, h }) {
    let src;
    try { src = await createImageBitmap(file); }
    catch (_) {
      const url = URL.createObjectURL(file);
      src = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error("decode"));
        img.src = url;
      }).finally(() => URL.revokeObjectURL(url));
    }
    const sw = src.width, sh = src.height;
    const scale = Math.max(w / sw, h / sh);
    const cw = w / scale, ch = h / scale;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
    const toBlob = (type) => new Promise((res) => canvas.toBlob(res, type, QUALITY));
    let blob = await toBlob("image/webp");
    if (!blob || blob.type !== "image/webp") blob = await toBlob("image/jpeg");   // 예: 일부 Safari
    return blob;
  }
  const newImgId = () => "img:" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  async function putImage(blob) {
    const id = newImgId();
    await idbSet(id, blob);
    blobUrls.set(id, URL.createObjectURL(blob));
    return id;
  }
  // 새 사진은 바꾸거나 지워도 바로 버리지 않음 (뒤로가기로 되살릴 수 있게).
  // 저장할 때와 페이지를 열 때, 편집본·기준본·되돌리기 기록 어디에도 없는 사진만 지움
  function gcImages() {
    const used = JSON.stringify([draft, base]) + undoStack.join("");
    for (const id of [...blobUrls.keys()]) {
      if (used.includes(`"${id}"`)) continue;
      idbDel(id).catch(() => {});
      URL.revokeObjectURL(blobUrls.get(id));
      blobUrls.delete(id);
    }
  }

  // 사진 칸: 눌러서 고르기, 끌어다 놓기, × 로 지우기
  function dropZone(kind, getPath, setPath) {
    const zone = document.createElement("label");
    zone.className = `ad-drop ${kind}`;
    zone.innerHTML = `<span class="ad-drop-hint">${kind === "avatar" ? "대표사진<br>끌어다 놓기<br>또는 누르기" : "표지<br>끌어다 놓기<br>또는 누르기"}</span>` +
      `<input type="file" accept="image/*"><button type="button" class="ad-img-del" aria-label="사진 지우기">×</button>`;
    const paint = () => {
      const url = resolve(getPath());
      zone.style.backgroundImage = url ? `url("${url}")` : "";
      zone.classList.toggle("has-img", !!url);
    };
    const take = async (file) => {
      if (!file || !/^image\//.test(file.type)) { alert("사진 파일만 올릴 수 있어요."); return; }
      zone.classList.add("busy");
      try {
        const blob = await shrink(file, kind === "avatar" ? AVATAR_SIZE : COVER_SIZE);
        setPath(await putImage(blob));
        paint();
      } catch (_) {
        alert("이 사진은 읽을 수 없어요. JPG·PNG·WebP 사진으로 다시 올려 주세요.");
      } finally {
        zone.classList.remove("busy");
      }
    };
    const input = zone.querySelector("input");
    input.addEventListener("change", () => { take(input.files[0]); input.value = ""; });
    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("over"));
    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      zone.classList.remove("over");
      take(e.dataTransfer.files[0]);
    });
    zone.querySelector(".ad-img-del").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      setPath(null);
      paint();
    });
    paint();
    return zone;
  }
  // 사진 칸 밖에 떨어뜨렸을 때 브라우저가 파일을 열어 버리지 않게
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => e.preventDefault());

  /* ---------- 편집 패널 ---------- */
  let openNo = null;
  const boothName = (no) => (no === 0 ? "위탁판매" : `${pad2(no)}번 부스`);

  // 가격: 숫자만 남기고 천 단위 쉼표 (예: 10000 → "10,000", 앞의 0은 지움, 최대 9자리)
  const priceDigits = (v) => {
    const d = String(v ?? "").replace(/\D/g, "").slice(0, 9);
    return d === "" ? "" : String(Number(d));
  };
  const priceText = (d) => d.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  // type "price": 숫자 아닌 글자는 입력하자마자 경고 없이 지우고 쉼표를 다시 찍음. 커서는 같은 숫자 뒤에 그대로.
  //  onInput 에는 쉼표 없는 숫자 문자열("" 이면 비움)을 넘김
  function input(value, placeholder, onInput, type = "text") {
    const el = document.createElement("input");
    el.className = "ad-input";
    el.placeholder = placeholder;
    if (type === "price") {
      el.type = "text";
      el.inputMode = "numeric";
      el.autocomplete = "off";
      el.value = priceText(priceDigits(value));
      el.addEventListener("input", () => {
        const raw = el.value.replace(/\D/g, "");
        const zeros = raw.length - raw.replace(/^0+(?=\d)/, "").length;   // 지워질 앞자리 0 개수
        const before = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/\D/g, "").length;
        const d = priceDigits(el.value);
        const text = priceText(d);
        if (el.value !== text) {
          el.value = text;
          // 커서 앞에 있던 숫자 개수만큼 지난 자리로 커서를 돌려 놓음 (지워진 앞자리 0만큼은 당김)
          const want = Math.min(d.length, Math.max(0, before - zeros));
          let pos = 0, seen = 0;
          while (pos < text.length && seen < want) { if (/\d/.test(text[pos])) seen++; pos++; }
          el.setSelectionRange(pos, pos);
        }
        onInput(d);
      });
      return el;
    }
    el.type = type;
    el.value = value ?? "";
    el.addEventListener("input", () => onInput(el.value));
    return el;
  }
  function section(label, addLabel, onAdd) {
    const sec = document.createElement("section");
    sec.className = "ad-sec";
    const head = document.createElement("div");
    head.className = "ad-sec-head";
    head.innerHTML = `<span class="ad-label">${label}</span>`;
    if (addLabel) {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "ad-add";
      add.textContent = addLabel;
      add.addEventListener("click", onAdd);
      head.appendChild(add);
    }
    sec.appendChild(head);
    return sec;
  }
  function delBtn(label, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ad-del";
    b.setAttribute("aria-label", label);
    b.textContent = "×";
    b.addEventListener("click", onClick);
    return b;
  }

  function renderPanel(no) {
    const b = draftByNo(no);
    if (!b) return;
    els.title.textContent = boothName(no);
    els.body.innerHTML = "";

    // 바뀐 항목 왼쪽 위 붉은 점: 기준본(마지막 저장)과 비교. 작가·작품은 같은 순서 자리끼리 비교
    //  (점은 늘 relative 인 칸 위에 absolute 로 얹기만 해서, 생기고 없어져도 크기·위치가 변하지 않음)
    const orig = baseOf(no) || {};
    const same = (x, y) => clean(x) === clean(y);
    const val = (v) => (v == null ? "" : String(v));
    refreshMarks = () => {
      nameWrap.classList.toggle("ad-changed", val(b.name) !== val(orig.name));
      avWrap.classList.toggle("ad-changed", val(b.avatar) !== val(orig.avatar));
      els.body.querySelectorAll(".ad-authors .ad-author").forEach((row, i) =>
        row.querySelector(".ad-mark").classList.toggle("ad-changed", (b.authors || [])[i] !== (orig.authors || [])[i]));
      // 작품은 자리(i)가 아니라 원래 작품(_o)과 비교:
      //  - 순서만 바뀜 → 카드(가장 바깥)에만 점 / 내용이 바뀜 → 카드 + 바뀐 칸 / 새 작품 → 카드 + 모든 칸
      els.body.querySelectorAll(".ad-works .ad-work").forEach((card, i) => {
        const w = (b.works || [])[i];
        const o = w && w._o >= 0 ? (orig.works || [])[w._o] : null;
        card.classList.toggle("ad-changed", !o || w._o !== i || !same(w, o));
        card.querySelectorAll(".ad-mark[data-f]").forEach((m) =>
          m.classList.toggle("ad-changed", !o || val(w[m.dataset.f]) !== val(o[m.dataset.f])));
      });
    };
    // 점을 얹을 틀로 감싸기 (f: 작품 칸 이름)
    const mark = (el, f) => {
      const m = document.createElement("div");
      m.className = "ad-mark";
      if (f) m.dataset.f = f;
      m.appendChild(el);
      return m;
    };

    // 부스명
    const nameSec = section("부스명");
    const nameWrap = mark(input(b.name, "부스 이름", (v) => { b.name = v; changed(no); }));
    nameSec.appendChild(nameWrap);
    els.body.appendChild(nameSec);

    // 대표사진
    const avSec = section("대표사진");
    const avWrap = mark(dropZone("avatar", () => b.avatar, (p) => { b.avatar = p; changed(no); }));
    avWrap.classList.add("ad-mark-avatar");
    avSec.appendChild(avWrap);
    const hint = document.createElement("p");
    hint.className = "ad-hint";
    hint.textContent = "가운데를 기준으로 정사각형으로 잘라 144×144로 줄여 저장해요.";
    avSec.appendChild(hint);
    els.body.appendChild(avSec);

    // 작가
    const auSec = section("작가", "+ 작가 추가", () => {
      (b.authors = b.authors || []).push("");
      changed(no);
      renderAuthors();
      auList.lastElementChild?.querySelector("input")?.focus();
    });
    const auList = document.createElement("div");
    auList.className = "ad-authors";
    auSec.appendChild(auList);
    function renderAuthors() {
      auList.innerHTML = "";
      const list = b.authors || [];
      if (!list.length) auList.innerHTML = `<p class="ad-empty">등록된 작가가 없어요.</p>`;
      list.forEach((a, i) => {
        const row = document.createElement("div");
        row.className = "ad-author";
        row.append(
          mark(input(a, "작가명", (v) => { b.authors[i] = v; changed(no); })),
          delBtn(`${a || "작가"} 지우기`, () => { b.authors.splice(i, 1); changed(no); renderAuthors(); }),
        );
        auList.appendChild(row);
      });
      refreshMarks();
    }
    renderAuthors();
    els.body.appendChild(auSec);

    // 작품
    const wkSec = section("작품", "+ 작품 추가", () => {
      (b.works = b.works || []).push({ title: "", _o: -1 });
      changed(no);
      renderWorks();
      wkList.lastElementChild?.querySelector("input")?.focus();
    });
    const wkList = document.createElement("div");
    wkList.className = "ad-works";
    wkSec.appendChild(wkList);
    function renderWorks() {
      wkList.innerHTML = "";
      const list = b.works || [];
      if (!list.length) wkList.innerHTML = `<p class="ad-empty">등록된 작품이 없어요.</p>`;
      list.forEach((w, i) => {
        const card = document.createElement("div");
        card.className = "ad-work";
        const fields = document.createElement("div");
        fields.className = "ad-work-fields";
        const top = document.createElement("div");
        top.className = "ad-work-top";
        top.innerHTML = `<span class="ad-label">작품 ${i + 1}</span>`;
        top.appendChild(delBtn(`${w.title || "작품"} 지우기`, () => {
          if (!confirm(`'${w.title || `작품 ${i + 1}`}'을(를) 지울까요?`)) return;
          b.works.splice(i, 1);
          changed(no);
          renderWorks();
        }));
        const price = document.createElement("div");
        price.className = "ad-price";
        price.appendChild(input(w.price, "가격 (비우면 가격 미정)", (d) => {
          if (d === "") delete w.price; else w.price = Number(d);
          changed(no);
        }, "price"));
        fields.append(
          top,
          mark(input(w.title, "작품명", (v) => { w.title = v; changed(no); }), "title"),
          mark(price, "price"),
          mark(input(w.author, "참여 작가 (여러 명이면 쉼표로)", (v) => {
            if (v.trim()) w.author = v; else delete w.author;
            changed(no);
          }), "author"),
        );
        card.append(dropZone("cover", () => w.cover, (p) => {
          if (p) w.cover = p; else delete w.cover;
          changed(no);
        }), fields);
        // 위쪽 가로바를 잡고 끌어 순서 바꾸기
        card.dataset.i = i;
        const grip = document.createElement("div");
        grip.className = "ad-grip";
        grip.title = "끌어서 순서 바꾸기";
        grip.setAttribute("aria-hidden", "true");
        grip.addEventListener("pointerdown", (e) => startDrag(e, card, grip));
        card.prepend(grip);
        wkList.appendChild(card);
      });
      refreshMarks();
    }
    // 아이폰 사진 순서 바꾸기처럼:
    //  - 잡으면 카드가 살짝 커지며 떠오르고, 손가락(마우스)을 그대로 따라다님
    //  - 끄는 카드의 가운데가 다른 카드의 가운데를 넘으면 그 카드들이 부드럽게 미끄러져 자리를 비켜 줌
    //  - 놓으면 비워 둔 자리로 부드럽게 내려앉고 그 순서로 저장
    //  (끄는 카드는 원래 흐름 속 자리를 그대로 차지 → 목록 높이·다른 요소 크기는 변하지 않음)
    function startDrag(e, card, grip) {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      // 움직임·놓기는 창 전체에서 받음: 카드를 목록 안에서 옮기면 브라우저가 카드의 포인터 캡처를 풀어 버려
      // 카드에만 걸어 두면 놓았다는 신호를 놓치고 계속 잡힌 상태로 남음
      const pid = e.pointerId;
      const SLIDE = "transform .22s cubic-bezier(.2, .8, .3, 1)";
      const cards = () => [...wkList.querySelectorAll(".ad-work")];
      const grab = e.clientY - card.getBoundingClientRect().top;   // 카드 안에서 잡은 위치
      let lastY = e.clientY, timer = null, done = false;
      cards().forEach((c) => { if (c !== card) c.style.transition = SLIDE; });
      card.classList.add("dragging");
      card.style.transition = "box-shadow .2s, border-color .2s";

      const follow = () => {
        const listTop = wkList.getBoundingClientRect().top;
        const ty = lastY - grab - (listTop + card.offsetTop);   // 흐름 속 자리에서 손가락 위치까지
        card.style.transform = `translate3d(0, ${ty}px, 0) scale(1.03)`;
        return lastY - grab - listTop + card.offsetHeight / 2;   // 끄는 카드 가운데 (목록 기준)
      };
      const place = () => {
        const center = follow();
        const others = cards().filter((c) => c !== card);
        const before = others.find((c) => center < c.offsetTop + c.offsetHeight / 2) || null;
        if (before === card.nextElementSibling || (!before && wkList.lastElementChild === card)) return;
        // FLIP: 옮기기 전 위치 → 옮긴 뒤 위치 차이만큼 되돌려 놓고 0으로 미끄러지게
        const prev = new Map(others.map((c) => [c, c.offsetTop]));
        if (before) wkList.insertBefore(card, before); else wkList.appendChild(card);
        others.forEach((c) => {
          const d = prev.get(c) - c.offsetTop;
          if (!d) return;
          c.style.transition = "none";
          c.style.transform = `translate3d(0, ${d}px, 0)`;
          c.getBoundingClientRect();   // 위 상태를 먼저 그리게
          c.style.transition = SLIDE;
          c.style.transform = "";
        });
        follow();
      };
      // 패널 위·아래 끝 가까이 끌면 저절로 스크롤
      const autoScroll = () => {
        const r = els.body.getBoundingClientRect();
        const d = lastY < r.top + 48 ? -10 : lastY > r.bottom - 48 ? 10 : 0;
        if (d) els.body.scrollTop += d;
        place();
      };
      const move = (ev) => { if (ev.pointerId !== pid) return; ev.preventDefault(); lastY = ev.clientY; place(); };
      const end = (ev) => {
        if (done || (ev && ev.pointerId !== pid)) return;
        done = true;
        clearInterval(timer);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        // 비워 둔 자리로 내려앉기
        card.style.transition = `${SLIDE}, box-shadow .2s, border-color .2s`;
        card.style.transform = "";
        card.classList.remove("dragging");
        setTimeout(() => {
          const order = cards().map((c) => Number(c.dataset.i));
          if (order.some((v, k) => v !== k)) {
            b.works = order.map((k) => b.works[k]);
            changed(no);
          }
          const keep = els.body.scrollTop;
          renderWorks();   // "작품 N" 번호를 새 순서로
          els.body.scrollTop = keep;
        }, 230);
      };
      timer = setInterval(autoScroll, 16);
      window.addEventListener("pointermove", move, { passive: false });
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    }

    renderWorks();
    els.body.appendChild(wkSec);
  }

  function openPanel(no) {
    if (openNo !== no) {
      openNo = no;
      renderPanel(no);
      els.body.scrollTop = 0;
    }
    els.panel.classList.add("open");
    els.panel.setAttribute("aria-hidden", "false");
    els.rail.querySelectorAll(".ad-num").forEach((n) => n.setAttribute("aria-pressed", String(Number(n.dataset.no) === no)));
  }
  function closePanel() {
    openNo = null;
    refreshMarks = null;
    els.panel.classList.remove("open");
    els.panel.setAttribute("aria-hidden", "true");
    els.rail.querySelectorAll(".ad-num").forEach((n) => n.setAttribute("aria-pressed", "false"));
  }

  /* ---------- 왼쪽 번호 탭 ---------- */
  const nums = document.createElement("div");
  nums.className = "ad-nums";
  [...draft].sort((a, b) => (a.no === 0) - (b.no === 0) || a.no - b.no).forEach((b) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ad-num" + (b.no === 0 ? " zone" : "");
    btn.dataset.no = b.no;
    btn.textContent = b.no === 0 ? "위탁판매" : b.no;
    btn.setAttribute("aria-label", boothName(b.no));
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => {
      if (openNo === b.no) { window.APP.deselect(); return; }   // 열린 부스를 다시 누르면 닫기
      window.APP.selectBooth(b.no);
    });
    nums.appendChild(btn);
  });
  const tools = document.createElement("div");
  tools.className = "ad-tools";
  tools.innerHTML =
    `<button type="button" class="ad-tool save" id="adSave" aria-label="저장하기" title="저장하기">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h7V4"/><rect x="8" y="13" width="8" height="5" rx="1"/></svg></button>` +
    `<button type="button" class="ad-tool" id="adUndo" aria-label="뒤로가기 (마지막 편집 되돌리기)" title="뒤로가기">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>`;
  // 위/아래 화살표: 더 있는 쪽을 알려 줌. 끝에 가까울수록 흐려져 끝에서는 사라짐 (누르면 그쪽으로 넘김)
  const scroll = document.createElement("div");
  scroll.className = "ad-scroll";
  const ARROW_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
  const arrow = (dir) => {
    const a = document.createElement("button");
    a.type = "button";
    a.className = `ad-arrow ${dir}`;
    a.tabIndex = -1;
    a.setAttribute("aria-label", dir === "up" ? "위로" : "아래로");
    a.innerHTML = ARROW_SVG;
    a.addEventListener("click", () => nums.scrollBy({ top: (dir === "up" ? -1 : 1) * nums.clientHeight * 0.7, behavior: "smooth" }));
    return a;
  };
  const up = arrow("up"), down = arrow("down");
  const FADE = 40;   // 끝에서 이만큼(px) 안쪽부터 흐려지기 시작
  function syncArrows() {
    const top = nums.scrollTop;
    const rest = nums.scrollHeight - nums.clientHeight - top;
    const o1 = Math.max(0, Math.min(1, top / FADE)), o2 = Math.max(0, Math.min(1, rest / FADE));
    up.style.opacity = o1;
    down.style.opacity = o2;
    up.style.pointerEvents = o1 > 0.2 ? "auto" : "none";
    down.style.pointerEvents = o2 > 0.2 ? "auto" : "none";
  }
  nums.addEventListener("scroll", syncArrows, { passive: true });
  window.addEventListener("resize", syncArrows);
  scroll.append(nums, up, down);
  els.rail.append(scroll, tools);
  requestAnimationFrame(syncArrows);
  els.close.addEventListener("click", () => window.APP.deselect());

  /* ---------- 저장하기 / 뒤로가기 버튼 ---------- */
  const saveBtn = $("#adSave"), undoBtn = $("#adUndo");
  let saving = false;
  // 저장할 것이 있으면 저장 버튼이 붉은색, 되돌릴 것이 없으면 뒤로가기 버튼이 흐림 (색만 바뀌고 크기는 그대로)
  function syncTools() {
    saveBtn.classList.toggle("dirty", dirty());
    saveBtn.disabled = saving;
    undoBtn.disabled = saving || !undoStack.length;
  }

  // 뒤로가기: 바로 전 편집으로
  undoBtn.addEventListener("click", () => {
    if (!undoStack.length) return;
    const st = JSON.parse(undoStack.pop());
    draft = st.d;
    theme = st.t;
    lastSnap = snap();
    lastAt = 0;
    refreshAll();
    setStatus("임시 저장 중…");
    persistDraft();
  });

  // 저장하기: zip 을 내려받고, 지금 편집본을 기준본으로 → 붉은 점이 모두 사라짐
  saveBtn.addEventListener("click", async () => {
    if (saving || !dirty()) return;
    saving = true;
    syncTools();
    setStatus("저장 중…");
    try {
      await downloadZip(await buildFiles());
      base = JSON.parse(clean(draft));
      resetOrigins();   // 이제 기준본의 순서가 곧 원래 순서
      baseTheme = { ...theme };
      await idbSet("base", base);
      await idbSet("draft", draft);
      await idbSet("themeBase", baseTheme);
      await idbSet("themeDraft", theme);
      undoStack.length = 0;   // 저장한 시점 이전으로는 되돌리지 않음
      lastSnap = snap();
      lastAt = 0;
      gcImages();
      setStatus("저장됨");
    } catch (err) {
      setStatus("저장 실패");
      alert("저장에 실패했어요: " + (err && err.message ? err.message : err));
    } finally {
      saving = false;
      refreshAll();
    }
  });

  // 저장(zip 내려받기)하지 않은 변경사항이 있는데 탭을 닫거나 새로고침·다른 주소로 가려 하면 확인 창을 띄움
  //  (요즘 브라우저는 보안상 글을 직접 정하지 못하고 "변경사항이 저장되지 않을 수 있습니다" 같은 자체 문구를 보여 줌)
  window.addEventListener("beforeunload", (e) => {
    if (!dirty() || saving) return;
    e.preventDefault();
    e.returnValue = "저장되지 않을 수 있습니다.";   // 예전 브라우저용
    return e.returnValue;
  });

  /* ---------- 저장 zip 에 넣을 파일 만들기 ----------
   * 본 사이트(practice) 저장소 맨 위 폴더 기준 경로로 만듦 → 거기에 풀어 덮어쓰면 그대로 적용
   *  - data.js: 부스 데이터 전체 (지금 data.js 와 같은 모양: 한 줄에 부스 하나, ", " / ": " 띄어쓰기)
   *  - theme.css: 사이트 색 (지도 핵심색 / 즐겨찾기 / 선택 / 화살표)
   *  - 새로 올린 사진만: assets/booths/NN-아이디.webp, assets/covers/NN-아이디.webp (위탁판매는 NN 자리에 c)
   *    이미 저장소에 있는 사진은 경로를 그대로 두므로 넣지 않음 */
  const ser = (v) => Array.isArray(v) ? `[${v.map(ser).join(", ")}]`
    : v && typeof v === "object" ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${ser(x)}`).join(", ")}}`
    : JSON.stringify(v);
  const extOf = (blob) => (blob.type === "image/jpeg" ? "jpg" : blob.type === "image/png" ? "png" : "webp");

  async function buildFiles() {
    const files = [];   // { name, blob }
    const placed = new Map();   // img:아이디 → 경로 (같은 사진은 한 번만)
    const place = async (ref, dir, tag) => {
      if (!ref || !ref.startsWith("img:")) return ref;
      if (placed.has(ref)) return placed.get(ref);
      const blob = await idbGet(ref);
      if (!blob) throw new Error("사진을 찾을 수 없어요 (" + ref + ")");
      const name = `assets/${dir}/${tag}-${ref.slice(4)}.${extOf(blob)}`;
      files.push({ name, blob });
      placed.set(ref, name);
      return name;
    };
    const out = [];
    for (const b of draft) {
      const nb = JSON.parse(clean(b));
      const tag = b.no === 0 ? "c" : pad2(b.no);
      nb.name = (nb.name || "").trim();
      nb.authors = (nb.authors || []).map((a) => a.trim()).filter(Boolean);
      if (nb.avatar) nb.avatar = await place(nb.avatar, "booths", tag);
      else delete nb.avatar;
      nb.works = (nb.works || []).filter((w) => (w.title || "").trim() || w.cover);   // 제목도 표지도 없는 빈 작품은 뺌
      for (const w of nb.works) {
        w.title = (w.title || "").trim();
        if (w.author != null) { w.author = w.author.trim(); if (!w.author) delete w.author; }
        if (w.cover) w.cover = await place(w.cover, "covers", tag);
      }
      out.push(nb);
    }
    const header = (await (await fetch("data.js")).text()).split("const BOOTHS")[0]
      .replace(/\n\/\/ 편집 페이지에서 (내보냄|저장함):.*$/gm, "").trimEnd();
    const dataJs = `${header}\n// 편집 페이지에서 저장함: ${new Date().toLocaleString("ko-KR")}\n\nconst BOOTHS = [\n${out.map((b) => `  ${ser(b)},`).join("\n")}\n];\n`;
    const themeCss =
`/* =========================================================
 * 사이트 색 — 편집 사이트(hagocomixadmin)에서 저장함: ${new Date().toLocaleString("ko-KR")}
 *  - styles.css 다음에 읽어서 같은 이름의 색을 덮어씀
 *  - --map-ink: 지도 핵심색 / --fav: 즐겨찾기 / --select-fill: 선택한 부스 / --select-mark: 선택한 부스 화살표
 * ========================================================= */
:root {
${THEME_KEYS.map((t) => `  ${t.css}: ${theme[t.key]};`).join("\n")}
  /* 아래는 지도 핵심색에서 자동으로 만든 화면 색 (검색창·목록·버튼 등) */
${derived(theme.mapInk).filter(([v]) => !v.startsWith("--ad-")).map(([v, c]) => `  ${v}: ${c};`).join("\n")}
}
`;
    files.unshift(
      { name: "data.js", blob: new Blob([dataJs], { type: "text/javascript" }) },
      { name: "theme.css", blob: new Blob([themeCss], { type: "text/css" }) },
    );
    return files;
  }

  async function downloadZip(files) {
    const zip = await makeZip(files);
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(zip);
    a.download = `hagocomix-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // 압축 없이 묶기만 하는 zip (사진은 이미 압축돼 있음). 파일 이름은 UTF-8
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function makeZip(files) {
    const enc = new TextEncoder();
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = new Uint8Array(await f.blob.arrayBuffer());
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
      local.setUint16(8, 0, true); local.setUint16(10, time, true); local.setUint16(12, date, true);
      local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
      parts.push(local, name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(c, name);
      offset += 30 + name.length + data.length;
    }
    const csize = central.reduce((s, p) => s + p.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: "application/zip" });
  }

  /* ---------- 상단부(검색창 줄) 오른쪽 색 고르기 ----------
   * 정사각형을 누르면 색 고르기 창, 아래 입력칸에는 RGB 코드(#545A9E 또는 84, 90, 158)를 직접 입력
   * 고르는 대로 지도에 바로 반영. 기준본과 다르면 정사각형 안쪽 왼쪽 위에 붉은 점 */
  const colorBox = document.createElement("div");
  colorBox.className = "ad-colors";
  colorBox.setAttribute("aria-label", "사이트 색");
  // 맨 왼쪽: 처음 보라색 값으로 되돌리기 (뒤로가기로 다시 되돌릴 수 있음)
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "ad-color-reset";
  resetBtn.title = "처음 색으로";
  resetBtn.setAttribute("aria-label", "사이트 색을 처음 보라색으로 되돌리기");
  resetBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>';
  resetBtn.addEventListener("click", () => {
    if (THEME_KEYS.every((t) => theme[t.key] === DEFAULT_THEME[t.key])) return;
    theme = { ...theme, ...DEFAULT_THEME };
    themeChanged();
  });
  colorBox.appendChild(resetBtn);
  const colorEls = THEME_KEYS.map((t) => {
    const item = document.createElement("div");
    item.className = "ad-color";
    item.innerHTML = `<span class="ad-color-label">${t.label}</span>` +
      `<label class="ad-swatch" title="${t.label} 색 고르기"><input type="color" aria-label="${t.label} 색 고르기"></label>` +
      `<input class="ad-color-code" type="text" spellcheck="false" autocomplete="off" maxlength="24" aria-label="${t.label} 색 RGB 코드">`;
    const swatch = item.querySelector(".ad-swatch");
    const picker = item.querySelector('input[type="color"]');
    const code = item.querySelector(".ad-color-code");
    picker.addEventListener("input", () => {
      theme[t.key] = parseColor(picker.value);
      code.value = theme[t.key];
      themeChanged();
    });
    // 입력하는 동안: 올바른 코드가 되는 순간 바로 반영 (글은 그대로 둠). 다 쓰고 나가면 #RRGGBB 로 정리
    //  세 자리(#abc)는 여섯 자리를 치는 도중에도 맞아 버리므로, 입력을 마칠 때만 받음
    const short = (v) => /^#?[0-9a-f]{3}$/i.test(v.trim());
    const take = (hex) => {
      if (!hex || hex === theme[t.key]) return;
      theme[t.key] = hex;
      themeChanged();
    };
    code.addEventListener("input", () => {
      const hex = short(code.value) ? null : parseColor(code.value);
      code.classList.toggle("bad", !hex && !short(code.value) && code.value.trim() !== "");
      take(hex);
    });
    const tidy = () => {
      take(parseColor(code.value));
      code.value = theme[t.key];
      code.classList.remove("bad");
    };
    code.addEventListener("blur", tidy);
    code.addEventListener("keydown", (e) => { if (e.key === "Enter") { tidy(); code.blur(); } });
    colorBox.appendChild(item);
    return { t, swatch, picker, code };
  });
  function syncColors() {
    resetBtn.disabled = THEME_KEYS.every((t) => theme[t.key] === DEFAULT_THEME[t.key]);
    colorEls.forEach(({ t, swatch, picker, code }) => {
      const v = theme[t.key];
      swatch.style.background = v;
      picker.value = v.toLowerCase();
      if (document.activeElement !== code) { code.value = v; code.classList.remove("bad"); }
      swatch.classList.toggle("ad-changed", v !== baseTheme[t.key]);
    });
  }
  $("#searchPanel").appendChild(colorBox);   // 검색창이 있는 상단부 안, 오른쪽
  syncColors();

  /* ---------- 위치 맞추기 + app.js 시작 ---------- */

  // 지도는 번호 탭(+열린 편집 패널)을 뺀 오른쪽 영역 가운데에 맞춤
  window.MAP_LEFT_INSET = () => {
    const rail = els.rail.offsetWidth;
    const panel = els.panel.classList.contains("open") ? els.panel.offsetWidth : 0;
    const vw = document.documentElement.clientWidth;
    return rail + panel > vw * 0.6 ? rail : rail + panel;   // 모바일처럼 패널이 화면 대부분을 덮으면 탭만큼만
  };
  window.BOOTH_SELECT_HOOK = openPanel;
  window.FAV_TEST_ONLY = true;   // 즐겨찾기는 눌러 보기만 (저장 안 함)
  window.BOOTH_DESELECT_HOOK = closePanel;

  const s = document.createElement("script");
  s.src = "app.js";
  s.addEventListener("load", initDots);   // 지도가 그려진 뒤 점 표시
  document.body.appendChild(s);
  gcImages();
  syncTools();
  if (dirty()) setStatus("임시 저장됨");
})();
