(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const SVG_NS = "http://www.w3.org/2000/svg";
  const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z"/></svg>';

  const boothByNo = new Map(BOOTHS.map((b) => [b.no, b]));

  const els = {
    panel: $("#searchPanel"),
    input: $("#searchInput"),
    clear: $("#clearBtn"),
    results: $("#results"),
    resultHead: $("#resultHead"),
    viewport: $("#mapViewport"),
    inner: $("#mapInner"),
    svg: $("#map"),
    sheet: $("#sheet"),
    sheetHandle: $("#sheetHandle"),
    sheetAvatar: $("#sheetAvatar"),
    sheetTitle: $("#sheetTitle"),
    sheetLink: $("#sheetLink"),
    sheetBack: $("#sheetBack"),
    sheetTabs: $("#sheetTabs"),
    boothStar: $("#boothStar"),
    works: $("#works"),
    favBtn: $("#favBtn"),
    favPanel: $("#favPanel"),
    favSort: $("#favSort"),
    favList: $("#favList"),
    favClose: $("#favClose"),
    favBackdrop: $("#favBackdrop"),
    favSave: $("#favSave"),
    listBtn: $("#listBtn"),
    listPanel: $("#listPanel"),
    listBody: $("#listBody"),
    listSort: $("#listSort"),
    listClose: $("#listClose"),
  };

  /* =======================================================
   * 즐겨찾기 (localStorage)
   * ======================================================= */
  const FAV_KEY = "bookfair-favorites-v1";
  // bought: 즐겨찾기한 작품 중 "샀어요" 체크한 것 (작품 키)
  const fav = { booths: new Set(), works: new Set(), bought: new Set() };
  // 편집 사이트: 즐겨찾기는 눌러 보고 꺼 보는 테스트용 — 저장하지 않고 새로고침하면 비워짐
  const FAV_TEST_ONLY = !!window.FAV_TEST_ONLY;
  if (!FAV_TEST_ONLY) try {
    const saved = JSON.parse(localStorage.getItem(FAV_KEY) || "{}");
    (saved.booths || []).forEach((n) => fav.booths.add(n));
    (saved.works || []).forEach((k) => fav.works.add(k));
    (saved.bought || []).forEach((k) => fav.bought.add(k));
  } catch (_) { /* 저장소를 쓸 수 없어도 동작 */ }

  // 예전 버전이 주소에 붙여 두던 즐겨찾기(?fb=&fw=&fx=)는 읽지 않고 주소에서 지움
  //  - 주소를 공유해도 내 즐겨찾기가 남에게 옮겨 가지 않도록
  try {
    const u = new URL(location.href);
    if (["fb", "fw", "fx"].some((k) => u.searchParams.has(k))) {
      ["fb", "fw", "fx"].forEach((k) => u.searchParams.delete(k));
      history.replaceState(history.state, "", u.toString());
    }
  } catch (_) {}
  // 브라우저가 저장 공간을 임의로 비우지 않도록 요청 (지원하는 브라우저만)
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) {}

  function saveFav() {
    fav.bought.forEach((k) => { if (!fav.works.has(k)) fav.bought.delete(k); });   // 즐겨찾기에서 빠진 작품은 구매 체크도 지움
    if (FAV_TEST_ONLY) return;
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify({ booths: [...fav.booths], works: [...fav.works], bought: [...fav.bought] }));
    } catch (_) {}
  }
  const workKey = (no, i) => `${no}-${i}`;
  const isBoothFav = (no) => fav.booths.has(no);
  const hasAnyFav = (no) =>
    fav.booths.has(no) || (boothByNo.get(no)?.works || []).some((_, i) => fav.works.has(workKey(no, i)));

  /* =======================================================
   * 유틸
   * ======================================================= */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s).toLowerCase().replace(/\s+/g, "");
  const hueOf = (no) => (no * 47 + 200) % 360;
  const price = (n) => `${Number(n).toLocaleString("ko-KR")}원`;
  const isMobile = () => matchMedia("(max-width: 699px)").matches;
  // "가, 나 / 다" → ["가", "나", "다"] (공동 작가 구분)
  const splitAuthors = (s) => (s || "").split(/\s*[,/·&]\s*/).map((x) => x.trim()).filter(Boolean);

  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const choseong = (s) =>
    [...s].map((ch) => {
      const c = ch.charCodeAt(0) - 0xac00;
      return c >= 0 && c <= 11171 ? CHO[Math.floor(c / 588)] : ch;
    }).join("");
  const isChoQuery = (q) => /^[ㄱ-ㅎ]+$/.test(q);

  function svgEl(tag, attrs = {}, parent) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }

  function paintAvatar(el, booth) {
    if (booth.avatar) {
      el.style.backgroundImage = `url("${booth.avatar}")`;
      el.textContent = "";
    } else {
      const h = hueOf(booth.no);
      el.style.backgroundImage = `linear-gradient(140deg, hsl(${h} 55% 78%), hsl(${(h + 40) % 360} 45% 62%))`;
      el.textContent = booth.name.trim()[0] || "";
    }
  }

  /* =======================================================
   * 지도 그리기
   * ======================================================= */
  const boothEls = new Map();

  const pad2 = (n) => String(n).padStart(2, "0");
  // "12. 쩡찌" / 위탁판매 구역은 번호 없이 이름만
  const boothLabel = (b) => (b.special ? b.name : `${pad2(b.no)}. ${b.name}`);
  // 짧은 표기 "12" / 위탁판매 구역은 이름
  const boothShort = (no) => { const b = boothByNo.get(no); return b.special ? b.name : pad2(no); };
  // "12번 부스" / 위탁판매 구역은 이름
  const boothTag = (no) => { const b = boothByNo.get(no); return b.special ? b.name : `${pad2(no)}번 부스`; };
  // 번호 순, 위탁판매 같은 특별 구역은 맨 아래
  const BOOTHS_SORTED = [...BOOTHS].sort((a, b) => (!!a.special - !!b.special) || a.no - b.no);
  // 작가가 많으면 "가, 나 외 3명"
  const authorText = (b, max = 2) => {
    const a = b.authors || [];
    if (!a.length || (a.length === 1 && a[0] === b.name)) return "";
    return a.length > max ? `${a.slice(0, max).join(", ")} 외 ${a.length - max}명` : a.join(", ");
  };

  function buildMap() {
    const svg = els.svg;
    svg.setAttribute("viewBox", `${MAP.x} 0 ${MAP.width} ${MAP.height}`);
    svg.setAttribute("width", MAP.width);
    svg.setAttribute("height", MAP.height);

    // 행사장 지도 배경 (map.js 의 SVG: 벽, 동선, 출입구, 글자 등)
    svgEl("rect", { class: "m-bg", x: MAP.x, y: 0, width: MAP.width, height: MAP.height }, svg);
    const layer = svgEl("g", { class: "map-layer" }, svg);
    layer.innerHTML = MAP_LAYER;

    // 부스: 지도 위 같은 자리에 선명한 SVG 부스를 덮어 그림 (선택/즐겨찾기 색 표시용)
    BOOTHS.forEach(({ no, x, y, w, h, special, name }) => {
      const g = svgEl("g", { class: "booth" + (special ? " zone" : ""), "data-no": no, role: "button", tabindex: -1,
                             "aria-label": special ? name : `${pad2(no)}번 부스` }, svg);
      svgEl("rect", { x, y, width: w, height: h }, g);
      if (!special) {
        const label = svgEl("text", { x: x + w / 2, y: y + h / 2 + 1 }, g);
        label.textContent = pad2(no);
      }
      boothEls.set(no, { g, x, y, w, h });
    });

    // 선택 표시(붉은 화살표): 이웃 부스에 가리지 않도록 모든 부스 위 별도 층에 그림.
    // 부스의 통로 쪽(map.js BOOTH_AISLE)에 놓여 상하좌우 중 한 방향으로 부스를 가리킴. 모서리는 모두 뾰족하게.
    const aisleOf = new Map();
    Object.entries(BOOTH_AISLE).forEach(([side, nos]) => nos.forEach((n) => aisleOf.set(n, side)));
    const GAP = 3;   // 화살표 끝과 부스 상자 사이
    const ARROW_SCALE = 0.9;   // 화살표 크기 (끝 위치는 그대로, 끝을 기준으로 줄어듦)
    const ARROW_AT = {   // [끝 위치 x, y, 회전] — 기본 모양은 아래를 가리키고 몸통이 위로 뻗음
      up:    (b) => [b.x + b.w / 2, b.y - GAP, 0],
      down:  (b) => [b.x + b.w / 2, b.y + b.h + GAP, 180],
      left:  (b) => [b.x - GAP, b.y + b.h / 2, -90],
      right: (b) => [b.x + b.w + GAP, b.y + b.h / 2, 90],
    };
    const marks = svgEl("g", { class: "marks", "aria-hidden": "true" }, svg);
    // 작가 화면(작품 모두보기)에서 부스를 두르는 속이 빈 붉은 사각형
    const FRAME_PAD = 6;
    boothEls.forEach((b) => {
      b.frame = svgEl("rect", { class: "sel-frame", x: b.x - FRAME_PAD, y: b.y - FRAME_PAD,
                                width: b.w + FRAME_PAD * 2, height: b.h + FRAME_PAD * 2 }, marks);
    });
    boothEls.forEach((b, no) => {
      const [ax, ay, rot] = ARROW_AT[aisleOf.get(no) || "up"](b);
      const c = svgEl("g", { class: "sel-arrow" }, marks);
      const a = svgEl("g", { transform: `translate(${ax} ${ay}) rotate(${rot}) scale(${ARROW_SCALE})` }, c);
      svgEl("path", { d: "M0 0L-13 -18H-3.5V-46H3.5V-18H13Z" }, a);
      b.arrow = c;
    });
    refreshFavMarks();
  }

  function refreshFavMarks() {
    boothEls.forEach(({ g }, no) => g.classList.toggle("fav", hasAnyFav(no)));
  }

  function dimBooths(matchSet) {
    boothEls.forEach(({ g }, no) => g.classList.toggle("dim", !!matchSet && !matchSet.has(no)));
  }

  /* =======================================================
   * 지도 이동 / 확대 (드래그, 핀치, 휠)
   * ======================================================= */
  const view = { x: 0, y: 0, s: 1 };
  let fitScale = 1;

  // 편집 페이지(admin)는 왼쪽에 패널이 지도를 덮으므로, 그만큼을 뺀 영역 가운데에 맞춤 (본 사이트는 0)
  const leftInset = () => (window.MAP_LEFT_INSET ? window.MAP_LEFT_INSET() : 0);
  const vw = () => els.viewport.clientWidth;
  const vh = () => els.viewport.clientHeight;
  const headerH = () => els.panel.getBoundingClientRect().height;
  const sheetH = () => (els.sheet.classList.contains("open") ? els.sheet.getBoundingClientRect().height : 0);
  const minScale = () => fitScale * 0.8;
  const maxScale = () => Math.max(fitScale * 6, 2.5);
  const FOCUS_SCALE = 1.15;  // 부스를 선택했을 때 확대 배율 (부스 한 칸 ≈ 50px)

  function clampView() {
    view.s = Math.min(maxScale(), Math.max(minScale(), view.s));
    const W = MAP.width * view.s, H = MAP.height * view.s;
    view.x = Math.min(vw() * 0.5, Math.max(vw() * 0.5 - W, view.x));
    view.y = Math.min(vh() * 0.6, Math.max(vh() * 0.4 - H, view.y));
  }

  function applyView(animate = false) {
    clampView();
    els.inner.classList.toggle("animate", animate);
    els.inner.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
  }

  function zoomAt(px, py, newScale, animate = false) {
    const s = Math.min(maxScale(), Math.max(minScale(), newScale));
    const mx = (px - view.x) / view.s, my = (py - view.y) / view.s;
    view.s = s;
    view.x = px - mx * s;
    view.y = py - my * s;
    applyView(animate);
  }

  // 지도 전체가 검색창 아래 영역에 들어오는 배율
  function computeFit() {
    const top = headerH();
    return Math.min((vw() - leftInset() - 16) / MAP.width, (vh() - top - 16) / MAP.height);
  }

  function fitView(animate = false, initial = false) {
    fitScale = computeFit();
    const top = headerH();
    if (initial && vw() < 700) {
      // 세로 모바일 첫 화면: 전체를 넣으면 부스가 너무 작아서, 높이에 맞추고 왼쪽 홀부터 보여줌
      view.s = Math.max(fitScale, Math.min(0.62, (vh() - top - 16) / MAP.height));
      view.x = 8;
      view.y = top + 12;
    } else {
      view.s = fitScale;
      view.x = leftInset() + (vw() - leftInset() - MAP.width * view.s) / 2;
      view.y = top + (vh() - top - MAP.height * view.s) / 2;
    }
    applyView(animate);
  }

  function focusBooth(no) {
    const b = boothEls.get(no);
    if (!b) return;
    const s = Math.min(maxScale(), Math.max(view.s, FOCUS_SCALE));
    const top = headerH();
    let left = leftInset(), right = vw(), bottom = vh() - sheetH();
    // 편집 사이트: 부스 정보 창이 오른쪽 아래 일부만 덮으므로, 편집 패널과 그 창 사이 빈 곳(세로는 화면 아래까지) 가운데로
    const sr = window.MAP_LEFT_INSET && els.sheet.classList.contains("open") && els.sheet.getBoundingClientRect();
    if (sr && sr.left - left >= 320) { right = sr.left; bottom = vh() - 16; }
    const cx = b.x - MAP.x + b.w / 2, cy = b.y + b.h / 2;
    view.s = s;
    view.x = (left + right) / 2 - cx * s;
    view.y = (top + bottom) / 2 - cy * s;
    applyView(true);
  }

  // 여러 부스가 모두 보이도록 화면 맞추기 (검색창 아래 ~ 화면 아래)
  function focusBooths(nos) {
    const bs = nos.map((n) => boothEls.get(n)).filter(Boolean);
    if (!bs.length) return;
    const x0 = Math.min(...bs.map((b) => b.x)) - MAP.x, x1 = Math.max(...bs.map((b) => b.x + b.w)) - MAP.x;
    const y0 = Math.min(...bs.map((b) => b.y)), y1 = Math.max(...bs.map((b) => b.y + b.h));
    const top = headerH(), bottom = vh() - sheetH();
    const PAD = 48;   // 화면 가장자리와 부스 사이 여백(px)
    const s = Math.min(maxScale(), FOCUS_SCALE,
      (vw() - PAD * 2) / (x1 - x0), (bottom - top - PAD * 2) / (y1 - y0));
    view.s = Math.max(minScale(), s);
    view.x = vw() / 2 - ((x0 + x1) / 2) * view.s;
    view.y = (top + bottom) / 2 - ((y0 + y1) / 2) * view.s;
    applyView(true);
  }

  // 포인터 처리
  const pointers = new Map();
  let gesture = null;
  // 모바일: 검색창이나 목록 사이드바를 닫으려고 지도를 터치한 경우 그 터치는 닫기만 함 (부스 열기/선택 해제 안 함)
  let swallowMapTap = false;
  document.addEventListener("pointerdown", () => { swallowMapTap = false; });   // 지도 처리 뒤(버블)에서 초기화

  els.viewport.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    els.viewport.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    els.inner.classList.remove("animate");

    if (pointers.size === 1) {
      gesture = {
        type: "pan",
        sx: e.clientX, sy: e.clientY,
        vx: view.x, vy: view.y,
        moved: false,
        target: e.target.closest(".booth"),
        noTap: swallowMapTap,
      };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gesture = {
        type: "pinch",
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
        vx: view.x, vy: view.y, vs: view.s,
        moved: true,
      };
    }
  });

  els.viewport.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (gesture.type === "pan" && pointers.size === 1) {
      const dx = e.clientX - gesture.sx, dy = e.clientY - gesture.sy;
      if (!gesture.moved && Math.hypot(dx, dy) < 6) return;
      gesture.moved = true;
      els.viewport.classList.add("dragging");
      view.x = gesture.vx + dx;
      view.y = gesture.vy + dy;
      applyView();
    } else if (gesture.type === "pinch" && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const s = Math.min(maxScale(), Math.max(minScale(), gesture.vs * (dist / gesture.dist)));
      const mx = (gesture.cx - gesture.vx) / gesture.vs;
      const my = (gesture.cy - gesture.vy) / gesture.vs;
      view.s = s;
      view.x = cx - mx * s;
      view.y = cy - my * s;
      applyView();
    }
  });

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    els.viewport.classList.remove("dragging");

    if (gesture && gesture.type === "pan" && !gesture.moved && !gesture.noTap && e.type === "pointerup") {
      // 탭: 부스 선택 또는 선택 해제
      if (gesture.target) selectBooth(Number(gesture.target.dataset.no));
      else deselect();
    }
    if (pointers.size === 1) {
      // 핀치 후 손가락 하나 남으면 이어서 이동
      const [p] = [...pointers.values()];
      gesture = { type: "pan", sx: p.x, sy: p.y, vx: view.x, vy: view.y, moved: true, target: null };
    } else if (pointers.size === 0) {
      gesture = null;
    }
  }
  els.viewport.addEventListener("pointerup", endPointer);
  els.viewport.addEventListener("pointercancel", endPointer);

  els.viewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      // 트랙패드 핀치 (브라우저가 ctrlKey로 전달)
      zoomAt(e.clientX, e.clientY, view.s * Math.exp(-e.deltaY * 0.01));
    } else if (e.deltaY !== 0) {
      // 휠 스크롤(위/아래)은 항상 확대/축소. 줄·페이지 단위 휠은 픽셀로 환산
      const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? vh() : 1);
      zoomAt(e.clientX, e.clientY, view.s * Math.exp(-dy * 0.0018));
    } else {
      // 가로 스크롤만 있으면 좌우 이동
      view.x -= e.deltaX;
      applyView();
    }
  }, { passive: false });

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      fitScale = computeFit();
      syncSheetVars();
      if (selectedNo != null) focusBooth(selectedNo); else if (multiNos.length) focusBooths(multiNos); else applyView();
    }, 120);
  });

  /* =======================================================
   * 부스 선택 + 하단 시트
   * ======================================================= */
  let selectedNo = null;
  let multiNos = [];
  let authorKeys = null;   // 작가 시트에 보이는 작품들의 즐겨찾기 키 (부스 시트일 때는 null)
  let sheetTab = "all";    // 부스 시트 탭: all(전체 작품) / fav(즐겨찾기한 작품)

  // 부스 선택 표시 켜기/끄기 (연분홍 + 붉은 화살표)
  function markSelected(no, on) {
    const b = boothEls.get(no);
    if (!b) return;
    b.g.classList.toggle("selected", on);
    b.arrow?.classList.toggle("on", on);
  }

  function clearMulti() {
    multiNos.forEach((n) => {
      markSelected(n, false);
      const b = boothEls.get(n);
      b?.g.classList.remove("multi");
      b?.frame.classList.remove("on");
    });
    multiNos = [];
  }

  // 작가 화면에서 부스로 들어갔을 때 돌아갈 곳 { name, nos, scroll, expanded }
  let backTo = null;
  let authorName = null;

  // 작가 화면: 작가의 부스들을 모두 표시(붉은 사각형)하고 한 화면에 맞춘 뒤 작품을 모은 시트를 엶.
  // restore: 뒤로가기로 돌아올 때 보던 스크롤/확장 상태
  function selectMany(nos, name, restore) {
    deselect();
    authorName = name;
    multiNos = nos.slice();
    multiNos.forEach((n) => {
      markSelected(n, true);
      const b = boothEls.get(n);
      b?.g.classList.add("multi");   // multi: 즐겨찾기 부스도 연분홍
      b?.frame.classList.add("on");
    });
    if (name) {
      renderAuthorSheet(name, multiNos);
      setExpanded(!!(restore && restore.expanded));
      openSheet();
      els.works.scrollTop = restore ? restore.scroll : 0;   // 돌아왔을 때는 보던 위치 그대로
    }
    focusBooths(multiNos);
  }

  function selectBooth(no) {
    const booth = boothByNo.get(no);
    if (!booth) return;
    // 작가 화면에서 부스를 누르면 돌아갈 곳을 기억 (부스 → 다른 부스로 옮겨도 유지)
    if (authorKeys && authorName) {
      backTo = { name: authorName, nos: multiNos.slice(), scroll: els.works.scrollTop,
                 expanded: els.sheet.classList.contains("expanded") };
    }
    clearMulti();
    authorName = null;
    if (selectedNo != null) markSelected(selectedNo, false);
    selectedNo = no;
    markSelected(no, true);
    sheetTab = "all";   // 부스를 새로 열면 항상 전체 작품부터
    renderSheet(booth);
    els.sheetBack.hidden = !backTo;
    els.works.scrollTop = 0;
    setExpanded(false);
    openSheet();
    if (window.BOOTH_SELECT_HOOK) window.BOOTH_SELECT_HOOK(no);   // 편집 사이트: 부스 정보 창과 함께 편집 패널도 엶
    focusBooth(no);
    try { history.replaceState(null, "", `#${no}`); } catch (_) {}
  }

  function deselect() {
    clearMulti();
    backTo = null;
    authorName = null;
    els.sheetBack.hidden = true;
    if (selectedNo != null) markSelected(selectedNo, false);
    selectedNo = null;
    closeSheet();
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
    if (window.BOOTH_DESELECT_HOOK) window.BOOTH_DESELECT_HOOK();
  }

  // 시트 상태: 닫힘 / 기본(open) / 확장(expanded)
  const sheetMaxH = () => Math.max(240, vh() - headerH() - 8);   // 확장 시 검색창 바로 아래까지
  function syncSheetVars() {
    document.body.style.setProperty("--sheet-max", `${sheetMaxH()}px`);
  }
  function setExpanded(on) {
    const can = on && !els.sheet.classList.contains("compact");
    els.sheet.classList.toggle("expanded", can);
    els.sheet.style.height = "";
    requestAnimationFrame(syncSheetVars);
  }
  function openSheet() {
    els.sheet.classList.add("open");
    els.sheet.setAttribute("aria-hidden", "false");
    syncSheetVars();
  }
  function closeSheet() {
    els.sheet.classList.remove("open", "expanded");
    els.sheet.style.transform = "";
    els.sheet.style.height = "";
    els.sheet.setAttribute("aria-hidden", "true");
  }

  function renderSheet(booth) {
    paintAvatar(els.sheetAvatar, booth);
    const at = authorText(booth, 3);
    els.sheetTitle.innerHTML = `<span class="sheet-name">${esc(boothLabel(booth))}</span>` +
      (at ? `<span class="sheet-authors">${esc(at)}</span>` : "");
    els.sheetLink.hidden = !booth.url;
    if (booth.url) els.sheetLink.href = booth.url;
    authorKeys = null;
    els.boothStar.hidden = false;
    els.boothStar.setAttribute("aria-label", "부스 즐겨찾기");
    els.boothStar.innerHTML = STAR_SVG;
    els.boothStar.setAttribute("aria-pressed", String(isBoothFav(booth.no)));

    els.works.innerHTML = "";
    const hasWorks = !!(booth.works && booth.works.length);
    els.sheet.classList.toggle("compact", !hasWorks);   // 작품 정보가 없으면 헤더만 보이는 작은 시트
    els.sheetTabs.hidden = !hasWorks;
    if (!hasWorks) return;
    booth.works.forEach((w, i) => els.works.appendChild(workCard(booth, w, i)));
    arrangeWorks();
  }

  // 작품 칸 정렬
  //  - 부스 시트: 원래 순서대로. '즐겨찾기' 탭이면 즐겨찾기한 작품만 (탭 이름에 개수 표시)
  //  - 작가 시트(authorKeys): 부스별 칸에 원래 순서대로
  function arrangeWorks() {
    els.works.querySelectorAll(".works-head").forEach((h) => h.remove());
    const cards = [...els.works.querySelectorAll(".work")];
    const head = (text) => {
      const h = document.createElement("div");
      h.className = "works-head";
      h.textContent = text;
      return h;
    };

    if (authorKeys) {
      const byBooth = new Map();
      cards.forEach((c) => {
        const no = Number(c.dataset.booth);
        if (!byBooth.has(no)) byBooth.set(no, []);
        byBooth.get(no).push(c);
      });
      byBooth.forEach((list, no) => {
        const b = boothByNo.get(no);
        const h = head("");
        h.classList.add("booth-head");
        h.innerHTML = `<button type="button">${esc(boothLabel(b))} <span aria-hidden="true">›</span></button>`;
        h.querySelector("button").addEventListener("click", () => selectBooth(no));
        els.works.append(h, ...list);
      });
      return;
    }
    const favCount = cards.filter((c) => fav.works.has(c.dataset.key)).length;
    const countEl = els.sheetTabs.querySelector(".count");
    countEl.querySelector(".num").textContent = favCount;
    countEl.classList.toggle("zero", !favCount);   // 0개면 숫자만 감춤 (자리는 그대로)
    els.sheetTabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === sheetTab)));
    const onlyFav = sheetTab === "fav";
    cards.forEach((c) => c.classList.toggle("off", onlyFav && !fav.works.has(c.dataset.key)));
    if (onlyFav && !favCount) {
      const h = head("아직 즐겨찾기한 작품이 없어요. 작품 옆 ☆를 눌러 추가해 보세요.");
      h.classList.add("works-empty");
      els.works.append(h);
    }
  }

  els.sheetTabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b || b.dataset.tab === sheetTab) return;
    sheetTab = b.dataset.tab;
    arrangeWorks();
    els.works.scrollTop = 0;
  });

  // 작가 프로필: 작가 이름과 같은 부스가 있으면 그 부스 사진, 없으면 이름 첫 글자
  function paintAuthorAvatar(el, name, booths) {
    const own = booths.find((b) => norm(b.name) === norm(name));
    paintAvatar(el, own || { ...booths[0], name, avatar: null });
  }

  // 작가 한 명의 시트: 참여한 여러 부스의 작품을 모아서 보여 줌
  function renderAuthorSheet(name, nos) {
    const q = norm(name);
    const booths = nos.map((n) => boothByNo.get(n)).filter(Boolean);
    const own = booths.find((b) => norm(b.name) === q);   // 작가 본인 이름의 부스
    paintAuthorAvatar(els.sheetAvatar, name, booths);
    const where = booths.map((b) => boothShort(b.no)).join(" · ");
    els.sheetTitle.innerHTML = `<span class="sheet-name">${esc(name)}</span>` +
      `<span class="sheet-authors">참여 부스 ${esc(where)}</span>`;
    els.sheetLink.hidden = !(own && own.url);
    if (own && own.url) els.sheetLink.href = own.url;

    // 이 작가가 참여한 작품:
    //  - 작품의 작가 칸에 이름이 있음
    //  - 작가 칸이 비었거나 부스(단체) 이름인데, 이 작가가 그 부스 멤버임 (예: 단체 합동지)
    const isMine = (b, w) => {
      const member = norm(b.name) === q || (b.authors || []).some((a) => norm(a) === q);
      if (!w.author || norm(w.author) === norm(b.name)) return member;
      return splitAuthors(w.author).some((a) => norm(a) === q);
    };
    els.works.innerHTML = "";
    els.sheetTabs.hidden = true;   // 작가 시트에는 탭 없음
    authorKeys = [];
    booths.forEach((b) => (b.works || []).forEach((w, i) => {
      if (!isMine(b, w)) return;
      els.works.appendChild(workCard(b, w, i));
      authorKeys.push(workKey(b.no, i));
    }));
    els.sheet.classList.toggle("compact", !authorKeys.length);
    arrangeWorks();

    // 작가 옆 별: 이 작가의 작품 전체를 한꺼번에 즐겨찾기 (작품이 없으면 숨김)
    els.boothStar.hidden = !authorKeys.length;
    els.boothStar.innerHTML = STAR_SVG;
    els.boothStar.setAttribute("aria-label", `${name} 작품 모두 즐겨찾기`);
    syncAuthorStar();
  }

  const authorAllFav = () => !!authorKeys && authorKeys.length > 0 && authorKeys.every((k) => fav.works.has(k));
  function syncAuthorStar() {
    if (!authorKeys) return;
    const all = authorAllFav();
    els.boothStar.setAttribute("aria-pressed", String(all));
    // 작가 별이 켜지면 표시된 부스들도 연분홍 대신 원래 즐겨찾기 색(주황)으로
    multiNos.forEach((n) => boothEls.get(n)?.g.classList.toggle("multi", !all));
  }

  // 작품 카드
  function workCard(booth, w, i) {
    const key = workKey(booth.no, i);
    const item = document.createElement("article");
    item.className = "work";
    item.dataset.key = key;
    item.dataset.booth = booth.no;

    const cover = document.createElement("div");
    if (w.cover) {
      cover.className = "cover cover-img";
      const img = document.createElement("img");
      img.src = w.cover; img.alt = `${w.title} 표지`; img.loading = "lazy"; img.decoding = "async";
      cover.appendChild(img);
    } else {
      const h = (hueOf(booth.no) + i * 35) % 360;
      cover.className = "cover cover-gen";
      cover.innerHTML =
        `<div class="art" style="background:
           radial-gradient(circle at 35% 40%, hsl(${h} 70% 92%) 0 18%, transparent 19%),
           linear-gradient(165deg, hsl(${h} 55% 82%), hsl(${(h + 25) % 360} 45% 58%))"></div>
         <div class="spine${/[A-Za-z0-9]/.test(w.title) ? " latin" : ""}">${esc(/[A-Za-z0-9]/.test(w.title) ? w.title.slice(0, 12) : w.title.replace(/\s+/g, "").slice(0, 7))}</div>`;
    }

    const title = document.createElement("div");
    title.className = "work-title";
    title.innerHTML = `<span>&lt;${esc(w.title)}&gt;</span>`;
    const star = document.createElement("button");
    star.type = "button";
    star.className = "star small";
    star.innerHTML = STAR_SVG;
    star.setAttribute("aria-label", `${w.title} 즐겨찾기`);
    star.dataset.key = key;
    star.setAttribute("aria-pressed", String(fav.works.has(key)));
    star.addEventListener("click", () => {
      fav.works.has(key) ? fav.works.delete(key) : fav.works.add(key);
      onFavChange();
    });
    title.appendChild(star);

    const p = document.createElement("div");
    p.className = "work-price";
    p.textContent = w.price == null ? "가격 미정" : w.price === 0 ? "무료" : price(w.price);
    if (w.price == null) p.classList.add("muted");

    item.append(cover, title);
    if (w.author && w.author !== booth.name) {
      const a = document.createElement("div");
      a.className = "work-author";
      a.textContent = w.author;
      item.append(a);
    }
    item.append(p);
    return item;
  }

  // 뒤로가기: 부스 화면 → 작가 검색 결과(여러 부스 + 작품 목록)
  els.sheetBack.addEventListener("click", () => {
    if (!backTo) return;
    const { name, nos, scroll, expanded } = backTo;
    selectMany(nos, name, { scroll, expanded });
  });

  els.boothStar.addEventListener("click", () => {
    if (authorKeys) {   // 작가 시트: 모두 즐겨찾기 ↔ 모두 해제
      const on = !authorAllFav();
      authorKeys.forEach((k) => (on ? fav.works.add(k) : fav.works.delete(k)));
      onFavChange();
      return;
    }
    if (selectedNo == null) return;
    fav.booths.has(selectedNo) ? fav.booths.delete(selectedNo) : fav.booths.add(selectedNo);
    onFavChange();
  });

  /* =======================================================
   * 즐겨찾기 사이드바
   * ======================================================= */
  // 즐겨찾기가 바뀌면: 저장 → 지도 색 → 열린 패널의 별 → 상단 별 → 사이드바 목록
  function onFavChange() {
    saveFav();
    refreshFavMarks();
    if (selectedNo != null) els.boothStar.setAttribute("aria-pressed", String(fav.booths.has(selectedNo)));
    syncAuthorStar();
    els.works.querySelectorAll(".star[data-key]").forEach((b) => b.setAttribute("aria-pressed", String(fav.works.has(b.dataset.key))));
    arrangeWorks();
    els.favBtn.setAttribute("aria-pressed", String(fav.booths.size + fav.works.size > 0));
    if (els.favPanel.classList.contains("open")) renderFavPanel();
  }

  function favStar(label, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "star small";
    b.innerHTML = STAR_SVG;
    b.setAttribute("aria-pressed", "true");
    b.setAttribute("aria-label", `${label} 즐겨찾기 해제`);
    b.addEventListener("click", (e) => { e.stopPropagation(); onClick(); });
    return b;
  }

  // 즐겨찾기를 부스 번호 순으로 묶음: [{ no, booth, works: [{ key, i, w }] }]
  function favGroups() {
    const groups = new Map();
    fav.booths.forEach((no) => { if (boothByNo.has(no)) groups.set(no, []); });
    fav.works.forEach((key) => {
      const [no, i] = key.split("-").map(Number);
      const b = boothByNo.get(no), w = b && b.works[i];
      if (!w) return;
      if (!groups.has(no)) groups.set(no, []);
      groups.get(no).push({ key, i, w });
    });
    return [...groups.keys()].sort((a, b) => a - b)
      .map((no) => ({ no, booth: boothByNo.get(no), works: groups.get(no).sort((x, y) => x.i - y.i) }));
  }

  // 즐겨찾기 사이드바 정렬: "booth"(부스별) / "author"(작가별). 마지막 선택을 기억
  const SORT_KEY = "bookfair-fav-sort";
  let favSort = "booth";
  try { if (localStorage.getItem(SORT_KEY) === "author") favSort = "author"; } catch (_) {}
  function setFavSort(v) {
    favSort = v;
    try { localStorage.setItem(SORT_KEY, v); } catch (_) {}
    renderFavPanel();
    els.favList.scrollTop = 0;
  }
  els.favSort.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", () => setFavSort(btn.dataset.sort)));

  // 작품의 작가 묶음 이름: 작가 칸(공동 작품은 공동 작가 전체를 한 묶음으로)
  //  → 없거나 단체 이름이면 혼자 하는 부스의 작가, 아니면 부스(단체) 이름
  function workAuthor(b, w) {
    if (w.author && norm(w.author) !== norm(b.name)) {
      const names = splitAuthors(w.author);
      if (names.length) return names.join(", ");
    }
    if ((b.authors || []).length === 1) return b.authors[0];
    return b.name;
  }

  // 즐겨찾기한 책 한 줄 (withBooth: 작가별 보기에서 어느 부스인지 표시)
  function favBookRow(no, key, w, withBooth) {
    const b = boothByNo.get(no);
    const row = document.createElement("div");
    row.className = "sb-item book";
    row.dataset.key = key;
    const cv = document.createElement("div");
    cv.className = "sb-cover";
    if (w.cover) cv.innerHTML = `<img src="${esc(w.cover)}" alt="" loading="lazy">`;
    else cv.style.background = `linear-gradient(165deg, hsl(${hueOf(no)} 55% 82%), hsl(${(hueOf(no) + 25) % 360} 45% 58%))`;
    const t = document.createElement("div");
    t.className = "sb-text";
    const pr = w.price == null ? "" : w.price === 0 ? "무료" : price(w.price);
    const sub = withBooth ? boothTag(no) : (w.author && w.author !== b.name ? w.author : "");
    t.innerHTML = `<div class="sb-main">&lt;${esc(w.title)}&gt;</div>` +
      (sub ? `<div class="sb-sub">${esc(sub)}</div>` : "") +
      (pr ? `<div class="sb-price">${pr}</div>` : "");
    // 샀어요 체크박스: 체크하면 흐리게 + 취소선 (목록에서는 그대로 남음)
    const done = fav.bought.has(key);
    row.classList.toggle("done", done);
    const ck = document.createElement("label");
    ck.className = "bought";
    ck.innerHTML = `<input type="checkbox" aria-label="${esc(w.title)} 구매 완료"${done ? " checked" : ""}><span aria-hidden="true"></span>`;
    ck.addEventListener("click", (e) => e.stopPropagation());   // 체크해도 부스로 이동하지 않게
    ck.querySelector("input").addEventListener("change", (e) => {
      e.target.checked ? fav.bought.add(key) : fav.bought.delete(key);
      // 공동 작품은 작가별 보기에서 여러 곳에 나오므로 같은 책 줄을 모두 맞춤
      els.favList.querySelectorAll(`.sb-item.book[data-key="${key}"]`).forEach((r) => {
        r.classList.toggle("done", e.target.checked);
        r.querySelector(".bought input").checked = e.target.checked;
      });
      saveFav();
    });
    row.append(ck, cv, t, favStar(w.title, () => { fav.works.delete(key); onFavChange(); }));
    row.addEventListener("click", () => { closeFavPanel(); selectBooth(no); });
    return row;
  }

  // 부스 컨테이너 (머리: 부스 + 부스 즐겨찾기 별, 아래: 책들)
  function favBoothBox(no, works) {
    const b = boothByNo.get(no);
    const box = document.createElement("section");
    box.className = "sb-booth";
    const head = document.createElement("div");
    head.className = "sb-item";
    const av = document.createElement("div");
    av.className = "avatar";
    paintAvatar(av, b);
    const txt = document.createElement("div");
    txt.className = "sb-text";
    const at = authorText(b);
    txt.innerHTML = `<div class="sb-main">${esc(boothLabel(b))}</div>` + (at ? `<div class="sb-sub">${esc(at)}</div>` : "");
    const bs = favStar(boothLabel(b), () => {
      fav.booths.has(no) ? fav.booths.delete(no) : fav.booths.add(no);
      onFavChange();
    });
    bs.setAttribute("aria-pressed", String(fav.booths.has(no)));
    head.append(av, txt, bs);
    head.addEventListener("click", () => { closeFavPanel(); selectBooth(no); });
    box.appendChild(head);
    works.forEach(({ key, w }) => box.appendChild(favBookRow(no, key, w, false)));
    return box;
  }

  // 작가 컨테이너 (머리: 작가 + 참여 부스, 아래: 그 작가의 즐겨찾기한 책들)
  function favAuthorBox(name, items) {
    const booths = [...new Set(items.map((x) => x.no))].map((n) => boothByNo.get(n));
    const box = document.createElement("section");
    box.className = "sb-booth";
    const head = document.createElement("div");
    head.className = "sb-item";
    const av = document.createElement("div");
    av.className = "avatar";
    paintAuthorAvatar(av, name, booths);
    const all = authorBooths(name);   // 작가가 참여한 모든 부스
    const where = authorWhere(name, booths.map((b) => b.no));
    const txt = document.createElement("div");
    txt.className = "sb-text";
    txt.innerHTML = `<div class="sb-main">${esc(name)}</div><div class="sb-sub">참여 부스 ${esc(where)}</div>`;
    head.append(av, txt);
    head.addEventListener("click", () => {
      closeFavPanel();
      if (all.length >= 2) selectMany(all, name); else selectBooth(booths[0].no);
    });
    box.appendChild(head);
    items.forEach(({ no, key, w }) => box.appendChild(favBookRow(no, key, w, true)));
    return box;
  }

  // 작가별 묶음: 즐겨찾기한 책을 작가마다 모음 (공동 작품은 공동 작가 묶음 하나로), 이름 가나다순
  //  boothOnly: 부스 자체를 즐겨찾기한 부스들
  function favAuthorGroups() {
    const byAuthor = new Map();
    favGroups().forEach((g) => g.works.forEach(({ key, i, w }) => {
      const name = workAuthor(g.booth, w), k = norm(name);
      if (!byAuthor.has(k)) byAuthor.set(k, { name, items: [] });
      byAuthor.get(k).items.push({ no: g.no, key, i, w });
    }));
    return {
      authors: [...byAuthor.values()].sort((a, b) => a.name.localeCompare(b.name, "ko")),
      boothOnly: [...fav.booths].filter((no) => boothByNo.has(no)).sort((a, b) => a - b),
    };
  }

  // 작가가 참여한 부스 표시 "05 · 08 · 59" (정확히 일치하는 이름이 없으면 책이 있는 부스들)
  function authorWhere(name, nosFallback) {
    const all = authorBooths(name);
    return (all.length ? all : nosFallback).map(boothShort).join(" · ");
  }

  function renderFavPanel() {
    const list = els.favList;
    list.innerHTML = "";
    els.favSave.disabled = !(fav.booths.size + fav.works.size);
    els.favSort.querySelectorAll("button").forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.sort === favSort)));
    const groups = favGroups();

    if (favSort === "booth") {
      groups.forEach((g) => list.appendChild(favBoothBox(g.no, g.works)));
      return;
    }

    const { authors, boothOnly } = favAuthorGroups();
    authors.forEach(({ name, items }) => list.appendChild(favAuthorBox(name, items)));

    // 부스 자체를 즐겨찾기한 것은 아래에 부스로
    if (boothOnly.length) {
      const h = document.createElement("div");
      h.className = "sb-label";
      h.textContent = "즐겨찾기한 부스";
      list.appendChild(h);
      boothOnly.forEach((no) => list.appendChild(favBoothBox(no, [])));
    }
  }

  function openFavPanel() {
    els.input.blur();
    renderFavPanel();
    els.favPanel.classList.add("open");
    els.favPanel.setAttribute("aria-hidden", "false");
    els.favBackdrop.hidden = false;
    requestAnimationFrame(() => els.favBackdrop.classList.add("show"));
  }
  function closeFavPanel() {
    els.favPanel.classList.remove("open");
    els.favPanel.setAttribute("aria-hidden", "true");
    els.favBackdrop.classList.remove("show");
    setTimeout(() => { if (!els.favPanel.classList.contains("open")) els.favBackdrop.hidden = true; }, 250);
  }

  /* =======================================================
   * 사진으로 내려받기: 즐겨찾기 표시된 지도 + 즐겨찾기 목록을 한 장의 PNG로
   * ======================================================= */
  const loadImg = (src) => new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });

  // 화면의 지도 SVG를 색이 박힌 독립 SVG 이미지로 변환
  async function mapImage() {
    const css = getComputedStyle(document.documentElement);
    const v = (n, d) => (css.getPropertyValue(n) || d).trim();
    const ink = v("--map-ink", "#545A9E"), zone = v("--map-zone", "#C7C6DD"), bg = v("--map-bg", "#FFFFFF"), favC = v("--fav", "#ff8a3d");
    const font = `Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif`;
    const style = `
      .m-bg{fill:${bg}} .m-zone rect{fill:${zone}}
      .m-block path,.m-block rect,.m-block circle,.m-arrow polygon{fill:${ink}}
      .m-icon .wc-bg{fill:${ink}} .m-icon .wc-fig *{fill:${bg}}
      .m-line line,.m-line path{stroke:${ink};fill:none} .m-seat rect{fill:none;stroke:${ink};stroke-width:2}
      .m-text text{fill:${ink};font-weight:700;font-family:${font}}
      .booth rect{fill:${bg};stroke:${ink};stroke-width:2.6}
      .booth text{fill:${ink};font-size:21px;font-weight:600;text-anchor:middle;dominant-baseline:central;font-family:${font}}
      .booth.fav rect{fill:${favC}} .booth.fav text{fill:#6b3a17}
      .booth.zone rect{fill:transparent;stroke:none} .booth.zone.fav rect{fill:${favC};fill-opacity:.45}
      .sel-arrow,.sel-frame{display:none}`;
    const clone = els.svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", MAP.width);
    clone.setAttribute("height", MAP.height);
    clone.querySelectorAll(".booth").forEach((g) => g.classList.remove("dim", "selected"));
    const st = document.createElementNS(SVG_NS, "style");
    st.textContent = style;
    clone.insertBefore(st, clone.firstChild);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
    const im = await loadImg(url);
    URL.revokeObjectURL(url);
    return im;
  }

  function fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return t + "…";
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  async function buildFavImage() {
    // 칸 목록: 사이드바의 정렬(부스별/작가별)과 같게
    //  { avatar: 이미지 경로|null, hue, initial, title, sub, star, books: [{ w, sub }] } 또는 { label }
    const boothSection = (no, works) => {
      const b = boothByNo.get(no);
      return { avatar: b.avatar || null, hue: hueOf(no), initial: b.name.trim()[0] || "",
               title: boothLabel(b), sub: authorText(b, 3), star: fav.booths.has(no),
               books: works.map(({ w }) => ({ w, sub: w.author && w.author !== b.name ? w.author : "" })) };
    };
    let sections;
    if (favSort === "author") {
      const { authors, boothOnly } = favAuthorGroups();
      sections = authors.map(({ name, items }) => {
        const booths = [...new Set(items.map((x) => x.no))].map((n) => boothByNo.get(n));
        const own = booths.find((b) => norm(b.name) === norm(name));
        return { avatar: own ? own.avatar || null : null, hue: hueOf(own ? own.no : booths[0].no),
                 initial: name.trim()[0] || "", title: name,
                 sub: `참여 부스 ${authorWhere(name, booths.map((b) => b.no))}`, star: false,
                 books: items.map(({ no, w }) => ({ w, sub: boothTag(no) })) };
      });
      if (boothOnly.length) sections.push({ label: "즐겨찾기한 부스" }, ...boothOnly.map((no) => boothSection(no, [])));
    } else {
      sections = favGroups().map((g) => boothSection(g.no, g.works));
    }

    const W = 1080, PAD = 40, IW = W - PAD * 2, TOP = 96;   // TOP: 지도 위 여백
    const MAP_H = Math.round(IW * MAP.height / MAP.width);
    const BOOTH_H = 104, BOOK_H = 156, GAP = 22, LABEL_H = 50;
    let H = TOP + MAP_H + 36;
    sections.forEach((g) => { H += g.label ? LABEL_H : BOOTH_H + g.books.length * BOOK_H + 16 + GAP; });
    H += PAD - GAP;

    // 필요한 이미지 미리 불러오기
    const [mapIm, avatars, covers] = await Promise.all([
      mapImage(),
      Promise.all(sections.map((g) => (g.avatar ? loadImg(g.avatar) : null))),
      Promise.all(sections.map((g) => Promise.all((g.books || []).map(({ w }) => (w.cover ? loadImg(w.cover) : null))))),
    ]);

    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    const css = getComputedStyle(document.documentElement);
    const ink = (css.getPropertyValue("--ink") || "#575c9e").trim();
    const soft = (css.getPropertyValue("--ink-soft") || "#8a8fc2").trim();
    const line = (css.getPropertyValue("--line") || "#cfd1e6").trim();
    const favC = (css.getPropertyValue("--fav") || "#ff8a3d").trim();
    const F = (w, px) => `${w} ${px}px Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif`;

    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    if (mapIm) ctx.drawImage(mapIm, PAD, TOP, IW, MAP_H);

    const star = (x, y, r) => {   // 채워진 별
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r;
        ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
      }
      ctx.closePath(); ctx.fillStyle = favC; ctx.fill();
    };

    let y = TOP + MAP_H + 36;
    sections.forEach((g, gi) => {
      if (g.label) {   // 작가별 보기의 "즐겨찾기한 부스" 제목
        ctx.fillStyle = soft; ctx.font = F(700, 26);
        ctx.fillText(g.label, PAD + 8, y + 30);
        y += LABEL_H;
        return;
      }
      const boxH = BOOTH_H + g.books.length * BOOK_H + 16;
      roundRect(ctx, PAD, y, IW, boxH, 22);
      ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke();

      // 머리 줄 (부스 또는 작가)
      const ax = PAD + 24, ay = y + 20, AS = 64;
      ctx.save(); ctx.beginPath(); ctx.arc(ax + AS / 2, ay + AS / 2, AS / 2, 0, Math.PI * 2); ctx.clip();
      if (avatars[gi]) ctx.drawImage(avatars[gi], ax, ay, AS, AS);
      else {   // 프로필 이미지가 없으면 화면과 같은 색 + 첫 글자
        const hh = g.hue, gr = ctx.createLinearGradient(ax, ay, ax + AS, ay + AS);
        gr.addColorStop(0, `hsl(${hh} 55% 78%)`); gr.addColorStop(1, `hsl(${(hh + 40) % 360} 45% 62%)`);
        ctx.fillStyle = gr; ctx.fillRect(ax, ay, AS, AS);
        ctx.fillStyle = "#fff"; ctx.font = F(700, 28); ctx.textAlign = "center";
        ctx.fillText(g.initial, ax + AS / 2, ay + AS / 2 + 10); ctx.textAlign = "left";
      }
      ctx.restore();
      const tx = ax + AS + 22, tw = IW - (tx - PAD) - 80;
      ctx.fillStyle = ink; ctx.font = F(700, 32);
      ctx.fillText(fitText(ctx, g.title, tw), tx, g.sub ? ay + 30 : ay + 44);
      if (g.sub) { ctx.fillStyle = soft; ctx.font = F(500, 24); ctx.fillText(fitText(ctx, g.sub, tw), tx, ay + 64); }
      if (g.star) star(PAD + IW - 44, ay + AS / 2, 18);

      // 책 줄
      let by = y + BOOTH_H;
      g.books.forEach(({ w, sub }, wi) => {
        if (wi === 0) {   // 머리 아래 구분선만 (사이드바와 같게 책 사이에는 선 없음)
          ctx.strokeStyle = line; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(PAD + 24, by); ctx.lineTo(PAD + IW - 24, by); ctx.stroke();
        }
        const cx = PAD + 48, cy = by + 18, CW = 86, CH = 120;
        ctx.fillStyle = "#f3f3f8"; ctx.fillRect(cx, cy, CW, CH);
        const im = covers[gi][wi];
        if (im) {
          const s = Math.min(CW / im.width, CH / im.height), dw = im.width * s, dh = im.height * s;
          ctx.drawImage(im, cx + (CW - dw) / 2, cy + (CH - dh) / 2, dw, dh);
        }
        const bx = cx + CW + 26, bw = IW - (bx - PAD) - 80;
        ctx.fillStyle = "#222"; ctx.font = F(600, 30);
        ctx.fillText(fitText(ctx, `<${w.title}>`, bw), bx, cy + 36);
        let ly = cy + 74;
        if (sub) {
          ctx.fillStyle = soft; ctx.font = F(500, 24); ctx.fillText(fitText(ctx, sub, bw), bx, ly); ly += 36;
        }
        if (w.price != null) { ctx.fillStyle = "#222"; ctx.font = F(700, 26); ctx.fillText(w.price === 0 ? "무료" : price(w.price), bx, ly); }
        star(PAD + IW - 44, cy + CH / 2, 16);
        by += BOOK_H;
      });
      y += boxH + GAP;
    });
    return new Promise((res, rej) => {
      try { cv.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/png"); } catch (e) { rej(e); }
    });
  }

  // 저장: 모바일은 공유 시트(사진 앱에 저장), 그 외엔 파일 다운로드, 앱 안 브라우저는 길게 눌러 저장
  async function saveFavImage() {
    if (!(fav.booths.size + fav.works.size)) return;
    els.favSave.disabled = true;
    els.favSave.classList.add("busy");
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const blob = await buildFavImage();
      const name = "하만전-즐겨찾기.png";
      const file = new File([blob], name, { type: "image/png" });
      const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
      if (IN_APP) { showImageOverlay(blob); return; }
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          toast("사진을 저장했어요");   // 공유 시트에서 저장(또는 공유)을 마친 경우. 취소하면 알림 없음
          return;
        } catch (e) { if (e && e.name === "AbortError") return; }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      alert("이미지를 만들지 못했어요. 인터넷 주소(https)로 접속했는지 확인해 주세요.");
    } finally {
      els.favSave.disabled = !(fav.booths.size + fav.works.size);
      els.favSave.classList.remove("busy");
    }
  }

  // 화면 아래에 잠깐 떴다 사라지는 알림
  let toastTimer;
  function toast(msg) {
    let el = document.querySelector(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    requestAnimationFrame(() => el.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  // 앱 안 브라우저(인스타그램 등)는 파일 다운로드가 막혀 있어 이미지를 띄워 길게 눌러 저장하게 함
  function showImageOverlay(blob) {
    const url = URL.createObjectURL(blob);
    const ov = document.createElement("div");
    ov.className = "img-overlay";
    ov.innerHTML = `<p>이미지를 길게 눌러 저장하세요</p><img alt="즐겨찾기 이미지" src="${url}"><button type="button" aria-label="닫기">×</button>`;
    ov.querySelector("button").addEventListener("click", () => { ov.remove(); URL.revokeObjectURL(url); });
    document.body.appendChild(ov);
  }
  els.favSave.addEventListener("click", saveFavImage);

  /* =======================================================
   * 앱 안 브라우저(인스타그램·카카오톡 등) 안내
   *  - 이런 브라우저는 저장 공간이 따로라 즐겨찾기가 사라지기 쉬움
   * ======================================================= */
  const UA = navigator.userAgent || "";
  const IN_APP = /Instagram|FBAN|FBAV|KAKAOTALK|Line\/|NAVER\(inapp|DaumApps|Threads|everytimeApp/i.test(UA);
  const IS_ANDROID = /Android/i.test(UA);
  function openExternal() {
    const url = location.href;
    if (/KAKAOTALK/i.test(UA)) { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(url); return; }
    if (IS_ANDROID) {
      const u = new URL(url);
      location.href = `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;end`;
      return;
    }
    // iOS 인스타그램 등은 코드로 열 수 없어 주소 복사 + 안내
    const done = () => { banner.querySelector(".ia-msg").textContent = "주소를 복사했어요. 오른쪽 위 ··· 메뉴 → '외부 브라우저로 열기' 또는 Safari에 붙여넣기 해주세요."; };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, done); else done();
  }
  let banner = null;
  if (IN_APP) {
    let dismissed = false;
    try { dismissed = sessionStorage.getItem("ia-dismissed") === "1"; } catch (_) {}
    if (!dismissed) {
      banner = document.createElement("div");
      banner.className = "inapp-banner";
      banner.innerHTML = `<span class="ia-msg">앱 안에서 열면 즐겨찾기가 사라질 수 있어요. 브라우저에서 열어주세요.</span>
        <button type="button" class="ia-open">브라우저로 열기</button><button type="button" class="ia-close" aria-label="닫기">×</button>`;
      banner.querySelector(".ia-open").addEventListener("click", openExternal);
      banner.querySelector(".ia-close").addEventListener("click", () => {
        banner.remove();
        try { sessionStorage.setItem("ia-dismissed", "1"); } catch (_) {}
      });
      document.body.appendChild(banner);
    }
  }

  els.favBtn.innerHTML = STAR_SVG;
  els.favBtn.addEventListener("click", () => (els.favPanel.classList.contains("open") ? closeFavPanel() : openFavPanel()));
  els.favClose.addEventListener("click", closeFavPanel);
  els.favBackdrop.addEventListener("click", closeFavPanel);

  // 시트 손잡이(가로바) 드래그
  //  - 위로 당기면 확장(숨겨진 작품까지 보임), 아래로 내리면 기본 → 더 내리면 닫힘
  //  - 손잡이를 탭하면 확장/기본 전환
  (() => {
    let startY = null, startH = 0, baseH = 0, dy = 0;
    els.sheetHandle.addEventListener("pointerdown", (e) => {
      startY = e.clientY; dy = 0;
      startH = els.sheet.offsetHeight;
      // 기본 상태 높이: 확장 중이면 기본(--sheet-h) 높이를 잠깐 재서 사용
      baseH = startH;
      if (els.sheet.classList.contains("expanded")) {
        const probe = els.sheet.cloneNode(false);
        probe.className = "sheet open"; probe.style.visibility = "hidden";
        document.body.appendChild(probe); baseH = probe.offsetHeight; probe.remove();
      }
      try { els.sheetHandle.setPointerCapture(e.pointerId); } catch (_) {}
      els.sheet.classList.add("dragging");
    });
    els.sheetHandle.addEventListener("pointermove", (e) => {
      if (startY == null) return;
      dy = e.clientY - startY;
      const want = startH - dy;
      if (els.sheet.classList.contains("compact")) {          // 작품 없는 작은 시트는 닫기만
        els.sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
        return;
      }
      const h = Math.min(sheetMaxH(), Math.max(baseH, want));
      els.sheet.style.height = `${h}px`;
      els.sheet.style.transform = want < baseH ? `translateY(${baseH - want}px)` : "";
    });
    const end = () => {
      if (startY == null) return;
      const want = startH - dy;
      els.sheet.classList.remove("dragging");
      els.sheet.style.transform = "";
      startY = null;
      if (Math.abs(dy) < 5) { setExpanded(!els.sheet.classList.contains("expanded")); return; }   // 탭
      if (want < baseH - 70) { deselect(); return; }                                            // 많이 내림 → 닫기
      setExpanded(want > (baseH + sheetMaxH()) / 2);                                             // 절반 넘으면 확장
    };
    els.sheetHandle.addEventListener("pointerup", end);
    els.sheetHandle.addEventListener("pointercancel", end);
  })();

  /* =======================================================
   * 검색
   * ======================================================= */
  // 편집 사이트에서 이름을 고치면 APP.reindex() 로 다시 만듦
  const buildIndex = () => BOOTHS.map((b) => ({
    booth: b,
    no: String(b.no),
    name: norm(b.name),
    nameCho: choseong(norm(b.name)),
    authors: [...new Set([...(b.authors || []), ...(b.works || []).flatMap((w) => splitAuthors(w.author))])]
      .filter(Boolean).map((a) => ({ name: a, n: norm(a), cho: choseong(norm(a)) })),
    works: (b.works || []).map((w) => ({ title: w.title, n: norm(w.title), cho: choseong(norm(w.title)) })),
  }));
  let index = buildIndex();

  function search(raw) {
    const q = norm(raw);
    if (!q) return [];
    const cho = isChoQuery(q);
    const out = [];

    for (const it of index) {
      let score = 0;
      let workHit = null;
      const test = (field, choField, weightStart, weightIn) => {
        const f = cho ? choField : field;
        if (f.startsWith(q)) return weightStart;
        if (f.includes(q)) return weightIn;
        return 0;
      };

      if (/^\d+$/.test(q) && !it.booth.special) {
        const p2 = pad2(it.booth.no);
        if (it.no === q || p2 === q) score = 100;
        else if (it.no.startsWith(q) || p2.startsWith(q)) score = 60;
      }
      score = Math.max(score, test(it.name, it.nameCho, 50, 30));
      let authorHit = null;
      for (const a of it.authors) {
        const s = test(a.n, a.cho, 48, 28);
        if (s > (authorHit ? authorHit.s : 0)) authorHit = { s, name: a.name };
      }
      if (authorHit && authorHit.s > score) score = authorHit.s;
      for (const w of it.works) {
        const s = test(w.n, w.cho, 40, 20);
        if (s) {
          if (!workHit) workHit = w.title;
          if (score < s) score = s;
        }
      }
      if (score) out.push({ booth: it.booth, score, workHit, authorHit: authorHit && authorHit.name });
    }
    return out.sort((a, b) => b.score - a.score || a.booth.no - b.booth.no);
  }

  function highlight(text, raw) {
    const q = raw.trim();
    if (!q || isChoQuery(norm(q))) return esc(text);
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + "<mark>" + esc(text.slice(i, i + q.length)) + "</mark>" + esc(text.slice(i + q.length));
  }

  // 작가 이름 검색: 같은 이름(정규화 기준)을 하나로 묶어 참여 부스 번호를 모음
  const authorIndex = (() => {
    const m = new Map();
    for (const it of index) for (const a of it.authors) {
      if (!m.has(a.n)) m.set(a.n, { name: a.name, n: a.n, cho: a.cho, nos: new Set() });
      m.get(a.n).nos.add(it.booth.no);
    }
    // 작가 이름과 같은 이름의 부스도 그 작가의 부스로 봄
    for (const it of index) if (m.has(it.name)) m.get(it.name).nos.add(it.booth.no);
    return [...m.values()].map((a) => ({ ...a, nos: [...a.nos].sort((x, y) => x - y) }));
  })();
  // 이름이 작가명 또는 부스명과 정확히 같은 부스 번호들
  function authorBooths(name) {
    const q = norm(name);
    if (!q) return [];
    return index.filter((it) => it.name === q || it.authors.some((x) => x.n === q)).map((it) => it.booth.no);
  }
  const AUTHORS_SORTED = [...authorIndex].sort((a, b) => a.name.localeCompare(b.name, "ko"));   // 가나다순

  function searchAuthors(raw) {
    const q = norm(raw);
    if (!q) return [];
    const cho = isChoQuery(q);
    const out = [];
    for (const a of authorIndex) {
      const f = cho ? a.cho : a.n;
      const score = a.n === q ? 3 : f.startsWith(q) ? 2 : f.includes(q) ? 1 : 0;
      if (score) out.push({ author: { name: a.name, nos: a.nos }, score });
    }
    return out.sort((x, y) => y.score - x.score || x.author.name.localeCompare(y.author.name, "ko"));
  }

  let current = [];   // 현재 보이는 결과 (작가별 또는 부스별)
  let searchTab = null;   // 검색 결과 보기: null(자동) / "author" / "booth"
  let active = -1;    // 키보드 선택 인덱스

  function renderResults() {
    const raw = els.input.value;
    const q = raw.trim();
    els.clear.hidden = !raw;

    let list, mode, authors = [];
    if (q) {
      list = search(q);
      authors = searchAuthors(q);
      mode = "search";
    } else if (document.activeElement === els.input) {
      // 검색어 없이 검색창만 눌렀을 때: 전체 부스 / 전체 작가
      list = BOOTHS_SORTED.map((b) => ({ booth: b }));
      authors = AUTHORS_SORTED.map((a) => ({ author: { name: a.name, nos: a.nos } }));
      mode = "all";
    } else {
      list = [];
      mode = "none";
    }

    // 결과는 "부스별" / "작가별" 버튼으로 나눠 봄. 처음엔 자동 선택(작가 이름과 정확히 같으면 작가별,
    // 아니면 부스별), 버튼을 누르면 검색창을 닫을 때까지 유지
    if (mode === "none") searchTab = null;
    const tab = searchTab || (mode === "search" && authors.length && (authors[0].score === 3 || !list.length) ? "author" : "booth");
    current = tab === "author" ? authors : list;
    active = current.length ? 0 : -1;
    dimBooths(mode !== "search" ? null
      : new Set(tab === "author" ? authors.flatMap((r) => r.author.nos) : list.map((r) => r.booth.no)));

    if (mode === "none" || document.activeElement !== els.input) {
      els.results.hidden = els.resultHead.hidden = true;
      els.results.innerHTML = "";
      els.input.setAttribute("aria-expanded", "false");
      return;
    }

    els.results.hidden = els.resultHead.hidden = false;
    els.input.setAttribute("aria-expanded", "true");
    const counts = { booth: list.length, author: authors.length };
    els.resultHead.querySelectorAll("button").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.tab === tab));
      btn.querySelector(".count").textContent = counts[btn.dataset.tab];
    });

    els.results.innerHTML = "";
    if (!current.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = mode === "search" && !list.length && !authors.length ? `'${q}'에 대한 검색 결과가 없습니다.`
        : tab === "author" ? "일치하는 작가가 없습니다." : "일치하는 부스가 없습니다.";
      li.addEventListener("pointerdown", (e) => e.preventDefault());
      els.results.appendChild(li);
      return;
    }
    current.forEach((r, i) => {
      if (r.author) {
        const { name, nos } = r.author;
        const li = document.createElement("li");
        li.className = "result author-result" + (i === active ? " active" : "");
        li.setAttribute("role", "option");
        const av = document.createElement("div");
        av.className = "avatar";
        paintAuthorAvatar(av, name, nos.map((n) => boothByNo.get(n)));
        const txt = document.createElement("div");
        txt.className = "result-text";
        txt.innerHTML = `<div class="result-main">${highlight(name, q)}</div>` +
          `<div class="result-sub">작품 모두보기 <span aria-hidden="true">›</span></div>`;
        li.append(av, txt);
        li.addEventListener("pointerdown", (e) => e.preventDefault());   // 입력창 포커스 유지
        li.addEventListener("click", () => openAuthor(name, nos));
        li.addEventListener("pointerenter", () => setActive(i));
        els.results.appendChild(li);
        return;
      }
      const b = r.booth;
      const li = document.createElement("li");
      li.className = "result" + (i === active ? " active" : "") + (hasAnyFav(b.no) ? " fav" : "");
      li.setAttribute("role", "option");
      li.dataset.no = b.no;
      const av = document.createElement("div");
      av.className = "avatar";
      paintAvatar(av, b);
      const txt = document.createElement("div");
      txt.className = "result-text";
      txt.innerHTML =
        `<div class="result-main">${highlight(boothLabel(b), q)}${authorText(b) ? " | " + esc(authorText(b)) : ""}</div>` +
        (mode !== "search" ? "" :
          r.authorHit && r.authorHit !== b.name ? `<div class="result-sub">작가 · ${highlight(r.authorHit, q)}</div>` :
          r.workHit ? `<div class="result-sub">작품 · &lt;${highlight(r.workHit, q)}&gt;</div>` : "");
      li.append(av, txt);
      li.addEventListener("pointerdown", (e) => e.preventDefault()); // 입력창 포커스 유지
      li.addEventListener("click", () => choose(b.no));
      li.addEventListener("pointerenter", () => setActive(i));
      els.results.appendChild(li);
    });
    els.results.querySelector(".result.active")?.scrollIntoView({ block: "nearest" });
  }

  // 부스별 / 작가별 버튼 (입력창 포커스 유지)
  els.resultHead.addEventListener("pointerdown", (e) => e.preventDefault());
  els.resultHead.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", () => {
    searchTab = btn.dataset.tab;
    renderResults();
    els.results.scrollTop = 0;
  }));

  function setActive(i) {
    const items = els.results.querySelectorAll(".result");
    items.forEach((el, k) => el.classList.toggle("active", k === i));
    active = i;
    items[i]?.scrollIntoView({ block: "nearest" });
  }

  function choose(no) {
    els.input.value = "";
    els.input.blur();
    renderResults();
    // 결과 패널이 닫힌 뒤 헤더 높이 기준으로 위치 계산
    backTo = null;   // 새로 검색해서 고른 부스는 돌아갈 작가 화면이 없음
    requestAnimationFrame(() => selectBooth(no));
  }

  // 작가 화면 열기 (작가별 결과)
  function openAuthor(name, nos) {
    els.input.value = "";
    els.input.blur();
    renderResults();
    requestAnimationFrame(() => selectMany(nos, name));
  }

  // 엔터: 강조된 결과 열기 (작가 항목이면 작가 화면)
  function enter() {
    const r = current[active];
    if (!r) return;
    if (r.author) openAuthor(r.author.name, r.author.nos);
    else choose(r.booth.no);
  }

  els.input.addEventListener("input", renderResults);
  els.input.addEventListener("focus", renderResults);
  els.input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== els.input) renderResults(); }, 0));
  els.input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && current.length) { e.preventDefault(); setActive((active + 1) % current.length); }
    else if (e.key === "ArrowUp" && current.length) { e.preventDefault(); setActive((active - 1 + current.length) % current.length); }
    else if (e.key === "Enter" && e.isComposing === false && current.length) { e.preventDefault(); enter(); }
    else if (e.key === "Escape") { els.input.value = ""; els.input.blur(); renderResults(); }
  });
  els.clear.addEventListener("pointerdown", (e) => e.preventDefault());
  els.clear.addEventListener("click", () => { els.input.value = ""; renderResults(); els.input.focus(); });

  // 검색창·결과 목록 밖(지도, 부스 등)을 누르면 검색어는 그대로 두고 키보드와 결과 목록만 내림.
  // 지도는 포인터 캡처를 써서 탭해도 입력창 포커스가 풀리지 않으므로 직접 처리.
  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".search-box, #resultHead, #results")) return;
    if (document.activeElement === els.input) {
      if (isMobile()) swallowMapTap = true;
      els.input.blur();   // blur → renderResults 가 목록을 닫음
    }
  }, true);

  /* =======================================================
   * 부스·작가 목록 사이드바 (오른쪽): 부스별 / 작가별 전체 목록
   * ======================================================= */
  const LIST_SORT_KEY = "bookfair-list-sort";
  let listSort = "booth";
  try { if (localStorage.getItem(LIST_SORT_KEY) === "author") listSort = "author"; } catch (_) {}

  // 목록 한 줄. 넓은 화면은 목록을 열어 둔 채로 이동, 모바일은 목록을 닫고 이동
  function listItem(paint, main, sub, onClick) {
    const row = document.createElement("div");
    row.className = "sb-item list-item";
    const av = document.createElement("div");
    av.className = "avatar";
    paint(av);
    const t = document.createElement("div");
    t.className = "sb-text";
    t.innerHTML = `<div class="sb-main">${esc(main)}</div>` + (sub ? `<div class="sb-sub">${esc(sub)}</div>` : "");
    row.append(av, t);
    row.addEventListener("click", () => {
      if (isMobile()) closeListPanel();
      onClick();
    });
    return row;
  }

  function renderListPanel() {
    const body = els.listBody;
    body.innerHTML = "";
    els.listSort.querySelectorAll("button").forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.sort === listSort)));
    if (listSort === "booth") {
      BOOTHS_SORTED.forEach((b) => {
        const row = listItem((av) => paintAvatar(av, b), boothLabel(b), authorText(b, 3),
          () => { backTo = null; selectBooth(b.no); });
        row.classList.toggle("fav", hasAnyFav(b.no));
        body.appendChild(row);
      });
      return;
    }
    // 작가: 누르면 작품 모두보기(작가 화면)
    AUTHORS_SORTED.forEach((a) => {
      const where = a.nos.map(boothShort).join(" · ");
      body.appendChild(listItem((av) => paintAuthorAvatar(av, a.name, a.nos.map((n) => boothByNo.get(n))),
        a.name, `참여 부스 ${where}`, () => { backTo = null; selectMany(a.nos, a.name); }));
    });
  }

  function setListSort(v) {
    listSort = v;
    try { localStorage.setItem(LIST_SORT_KEY, v); } catch (_) {}
    renderListPanel();
    els.listBody.scrollTop = 0;
  }

  function openListPanel() {
    els.input.blur();
    if (els.favPanel.classList.contains("open")) closeFavPanel();
    renderListPanel();
    els.listPanel.classList.add("open");
    els.listPanel.setAttribute("aria-hidden", "false");
  }
  function closeListPanel() {
    els.listPanel.classList.remove("open");
    els.listPanel.setAttribute("aria-hidden", "true");
  }
  els.listBtn.addEventListener("click", () => (els.listPanel.classList.contains("open") ? closeListPanel() : openListPanel()));
  els.listClose.addEventListener("click", closeListPanel);
  // 모바일: 목록 바깥을 터치하면 목록을 닫음 (지도를 터치했으면 닫기만 하고 부스는 열지 않음)
  document.addEventListener("pointerdown", (e) => {
    if (!els.listPanel.classList.contains("open") || !isMobile()) return;
    if (e.target.closest("#listPanel, #listBtn")) return;
    swallowMapTap = true;
    closeListPanel();
  }, true);
  els.listSort.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", () => setListSort(btn.dataset.sort)));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && els.listPanel.classList.contains("open")) { closeListPanel(); return; }
    if (e.key === "Escape" && els.favPanel.classList.contains("open")) { closeFavPanel(); return; }
    if (e.key === "Escape" && document.activeElement !== els.input && selectedNo != null) deselect();
    if (e.key === "/" && document.activeElement !== els.input) { e.preventDefault(); els.input.focus(); }
  });

  /* =======================================================
   * 시작
   * ======================================================= */
  // 편집 사이트: 열린 부스 정보 창을 고친 데이터로 다시 그림 (보던 탭·스크롤은 그대로)
  function refreshSheet() {
    if (!els.sheet.classList.contains("open")) return;
    const keep = els.works.scrollTop;
    if (authorName && multiNos.length) renderAuthorSheet(authorName, multiNos);
    else if (selectedNo != null) renderSheet(boothByNo.get(selectedNo));
    else return;
    els.works.scrollTop = keep;
  }
  window.APP = { selectBooth, deselect, refreshSheet, reindex: () => { index = buildIndex(); } };   // 편집 사이트(admin)에서 씀
  buildMap();
  onFavChange();
  fitView(false, true);
  const fromHash = location.hash.length > 1 ? Number(location.hash.slice(1)) : NaN;
  if (boothByNo.has(fromHash)) requestAnimationFrame(() => selectBooth(fromHash));
})();
