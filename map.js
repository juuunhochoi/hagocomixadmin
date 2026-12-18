/* =========================================================
 * 행사장 지도 배경 (SVG)
 *  - 하만전 지도/map.png 를 선·면·글자로 따서 만든 벡터입니다.
 *  - 색은 styles.css 의 --map-ink / --map-zone / --map-bg 로 바꿉니다.
 *  - 그룹: m-zone(연보라 영역) m-block(벽·채워진 면, 하나의 path) m-line(사선 벽: 옆 벽과 겹치게 이어 그려 모서리를 깔끔하게)
 *          m-seat(좌석) m-arrow(동선 화살표) m-text(글자) m-icon(화장실)
 *  - 같은 내용의 독립 SVG 파일: assets/map.svg
 * ========================================================= */
// x: 왼쪽 여백(음수) — 왼쪽 출입구 옆 화장실 아이콘 자리
const MAP = { x: -64, width: 1744, height: 1020 };
// 부스마다 통로(동선)가 있는 쪽. 선택 표시 화살표가 이 쪽 통로에 놓여 부스를 가리킴.
// 붙어 있는 부스 묶음은 같은 쪽을 보도록 맞춤.
const BOOTH_AISLE = {
  up: [7, 8, 9, 10, 11, 12, 31, 32, 33, 34, 35, 36, 47, 48, 49, 50],
  down: [1, 2, 16, 17, 18, 25, 26, 27, 28, 29, 30, 44, 45, 46, 51, 52, 53],
  left: [0, 13, 14, 15, 39, 40, 41, 42, 43, 57, 58, 59],   // 0: 위탁판매 팝업
  right: [3, 4, 5, 6, 19, 20, 21, 22, 23, 24, 37, 38, 54, 55, 56],
};
const MAP_LAYER = `
<g class="m-zone">
<rect x="1261" y="261" width="399" height="177"/>
</g>
<g class="m-block">
<path d="M17 19H20V484H17zM17 548H20V676H17zM341 673H344V762H341zM679 19H682V344H679zM755 19H758V261H755zM901 727H904V1005H901zM1021 19H1024V261H1021zM1163 933H1166V1006H1163zM1201 438H1204V591H1201zM1201 642H1204V676H1201zM1201 786H1204V936H1201zM1281 786H1284V936H1281zM1281 438H1284V676H1281zM1315 933H1318V1006H1315zM1369 19H1372V261H1369zM1659 258H1662V730H1659zM17 19H690V22H17zM747 19H1372V22H747zM755 258H778V261H755zM1001 258H1024V261H1001zM1261 258H1662V261H1261zM17 341H35V344H17zM81 341H452V344H81zM498 341H682V344H498zM1346 413H1662V416H1346zM1082 438H1204V441H1082zM1281 438H1348V441H1281zM341 673H1204V676H341zM1281 673H1338V676H1281zM17 673H231V676H17zM680 727H1146V730H680zM1338 727H1662V730H1338zM310 759H344V762H310zM1163 933H1204V936H1163zM1281 933H1318V936H1281zM1163 1003H1204V1006H1163zM1280 1003H1318V1006H1280zM1261 20H1370V117H1261zM1261 117H1289V260H1261zM994 328H1011V344H994zM1171 328H1201V344H1171zM1571 328H1660V344H1571zM1346 414H1365V431H1346zM1443 414H1462V431H1443zM1537 414H1556V431H1537zM1629 344H1660V431H1629zM1346 431H1660V441H1346zM524 438H1084V675H524zM342 675H904V701H342zM680 701H904V728H680zM680 728H904V1005H680z"/>
<rect x="1548" y="493" width="44" height="129" rx="9"/>
<circle cx="1616.5" cy="518.5" r="8.5"/>
<circle cx="1616.5" cy="544.5" r="8.5"/>
<circle cx="1616.0" cy="570.5" r="8.0"/>
<circle cx="1616.0" cy="597.0" r="8.0"/>
</g>
<g class="m-line">
<path d="M226 674.5H231L310 760.5H315" stroke-width="3" stroke-linejoin="miter"/>
<path d="M1141 728.5H1146L1202.5 786V791" stroke-width="3" stroke-linejoin="miter"/>
<path d="M1343 728.5H1338L1282.5 786V791" stroke-width="3" stroke-linejoin="miter"/>
<line x1="498" y1="356" x2="471" y2="429" stroke-width="3"/>
</g>
<g class="m-seat">
<rect x="1386" y="455" width="16" height="16"/>
<rect x="1436" y="455" width="16" height="16"/>
<rect x="1486" y="455" width="17" height="16"/>
<rect x="1386" y="476" width="16" height="17"/>
<rect x="1436" y="476" width="17" height="17"/>
<rect x="1486" y="476" width="17" height="17"/>
<rect x="1386" y="498" width="16" height="16"/>
<rect x="1436" y="498" width="16" height="16"/>
<rect x="1486" y="498" width="16" height="16"/>
<rect x="1386" y="519" width="16" height="16"/>
<rect x="1436" y="519" width="16" height="16"/>
<rect x="1486" y="519" width="17" height="16"/>
<rect x="1386" y="541" width="16" height="16"/>
<rect x="1436" y="541" width="16" height="16"/>
<rect x="1486" y="541" width="16" height="16"/>
<rect x="1386" y="574" width="16" height="17"/>
<rect x="1436" y="574" width="16" height="17"/>
<rect x="1486" y="574" width="16" height="17"/>
<rect x="1386" y="596" width="16" height="16"/>
<rect x="1436" y="596" width="16" height="16"/>
<rect x="1486" y="596" width="16" height="16"/>
<rect x="1386" y="617" width="16" height="16"/>
<rect x="1436" y="617" width="16" height="16"/>
<rect x="1486" y="617" width="16" height="16"/>
<rect x="1386" y="638" width="16" height="17"/>
<rect x="1436" y="638" width="16" height="17"/>
<rect x="1486" y="638" width="16" height="17"/>
<rect x="1386" y="660" width="16" height="16"/>
<rect x="1436" y="660" width="16" height="16"/>
<rect x="1486" y="660" width="16" height="16"/>
</g>
<g class="m-arrow">
<polygon points="709,42 727,42 718,26"/>
<polygon points="466,348 484,348 475,333"/>
<polygon points="232,381 232,399 247,390"/>
<polygon points="1234,467 1252,467 1243,452"/>
<polygon points="54,519 71,519 62.5,504"/>
<polygon points="488,506 505,506 496.5,521"/>
<polygon points="237,619 237,636 222,627.5"/>
<polygon points="1234,674 1251,674 1242.5,658"/>
<polygon points="1307,695 1307,713 1322,704"/>
<polygon points="1233,933 1251,933 1242,918"/>
</g>
<g class="m-icon" transform="translate(-51.6 494.4) scale(0.9)" aria-label="화장실">
<rect class="wc-bg" width="48" height="48" rx="8"/>
<g class="wc-fig">
<circle cx="13" cy="10.5" r="4"/>
<rect x="8" y="16.5" width="10" height="13" rx="2"/>
<rect x="8.6" y="28" width="3.8" height="12" rx="1.2"/>
<rect x="13.6" y="28" width="3.8" height="12" rx="1.2"/>
<rect x="23.4" y="8" width="1.2" height="32"/>
<circle cx="35" cy="10.5" r="4"/>
<path d="M32 16.5h6l5 14H27z"/>
<rect x="31.4" y="30" width="3" height="10" rx="1"/>
<rect x="35.6" y="30" width="3" height="10" rx="1"/>
</g>
</g>
<g class="m-text">
<text x="718" y="80" font-size="17" text-anchor="middle">출구</text>
<text x="1241" y="975" font-size="17" text-anchor="middle">입구</text>
<text x="1460" y="358" font-size="20" text-anchor="middle">위탁판매 팝업</text>
<text x="1142" y="548" font-size="15" text-anchor="middle">택배</text>
<text x="1142" y="567" font-size="15" text-anchor="middle">서비스</text>
<text x="1142" y="586" font-size="15" text-anchor="middle">접수</text>
<text x="1330" y="532" font-size="16" text-anchor="middle">공</text>
<text x="1330" y="553" font-size="16" text-anchor="middle">개</text>
<text x="1330" y="574" font-size="16" text-anchor="middle">방</text>
<text x="1330" y="595" font-size="16" text-anchor="middle">송</text>
</g>
`;
