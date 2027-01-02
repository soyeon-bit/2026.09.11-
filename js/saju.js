/* 사주 계산 + 풀이 엔진
 * 만세력(절기·음력 변환·대운)은 lunar-javascript(MIT)를 사용하고,
 * 십신·오행·용신·풀이 문구는 이 파일에서 직접 계산한다. */
(function (global) {
  'use strict';

  const STEMS = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  const STEMS_KO = ['갑','을','병','정','무','기','경','신','임','계'];
  const BRANCHES = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  const BRANCHES_KO = ['자','축','인','묘','진','사','오','미','신','유','술','해'];
  const ANIMALS = ['쥐','소','호랑이','토끼','용','뱀','말','양','원숭이','닭','개','돼지'];

  // 오행: 0목 1화 2토 3금 4수
  const EL = ['목','화','토','금','수'];
  const EL_HANJA = ['木','火','土','金','水'];
  const EL_NAME = ['목','화','토','금','수'];
  const EL_KEY = ['wood','fire','earth','metal','water'];
  const STEM_EL = [0,0,1,1,2,2,3,3,4,4];
  const BRANCH_EL = [4,2,0,0,2,1,1,2,3,3,2,4];
  const BRANCH_YANG = [1,0,1,0,1,0,1,0,1,0,1,0];
  // 지장간 본기
  const BRANCH_MAIN_STEM = [9,5,0,1,4,2,3,5,6,7,4,8];

  const TG_DESC = {
    '비견':'나와 같은 기운. 자존심, 독립심, 동료와 경쟁자.',
    '겁재':'나와 비슷하지만 다른 기운. 승부욕, 추진력, 나눠 쓰는 재물.',
    '식신':'내가 낳는 기운. 표현력, 먹을 복, 여유와 재능.',
    '상관':'내가 낳는 날카로운 기운. 말솜씨, 끼, 틀을 깨는 힘.',
    '편재':'내가 다스리는 큰 재물. 사업 감각, 활동성, 통 큰 씀씀이.',
    '정재':'내가 다스리는 꾸준한 재물. 성실함, 알뜰함, 안정된 수입.',
    '편관':'나를 강하게 누르는 기운. 카리스마, 책임감, 압박을 견디는 힘.',
    '정관':'나를 바르게 다스리는 기운. 명예, 규칙, 직장운.',
    '편인':'나를 돕는 독특한 기운. 직관, 영감, 남다른 공부.',
    '정인':'나를 돕는 따뜻한 기운. 배움, 어머니, 문서·자격.',
    '본인':'바로 나 자신을 뜻하는 일간. 사주 풀이의 중심이에요.'
  };
  const PILLAR_DESC = {
    '시주':'태어난 시. 말년운, 자녀, 속마음과 미래를 봐요.',
    '일주':'태어난 날. 나 자신과 배우자 자리예요.',
    '월주':'태어난 달. 부모·형제, 사회생활, 타고난 환경이에요.',
    '연주':'태어난 해. 조상과 어린 시절, 첫인상을 봐요.'
  };
  const EL_DESC = [
    '목(木) · 나무. 성장, 시작, 인자함. 봄과 동쪽.',
    '화(火) · 불. 열정, 표현, 예의. 여름과 남쪽.',
    '토(土) · 흙. 믿음, 중재, 안정. 환절기와 중앙.',
    '금(金). 결단, 의리, 원칙. 가을과 서쪽.',
    '수(水) · 물. 지혜, 유연함, 저장. 겨울과 북쪽.'
  ];

  function tenGod(dayStem, otherStem) {
    const d = STEM_EL[dayStem], o = STEM_EL[otherStem];
    const same = (dayStem % 2) === (otherStem % 2);
    const rel = (o - d + 5) % 5; // 0같음 1내가생함 2내가극함 3나를극함 4나를생함
    return [
      same ? '비견' : '겁재',
      same ? '식신' : '상관',
      same ? '편재' : '정재',
      same ? '편관' : '정관',
      same ? '편인' : '정인'
    ][rel];
  }

  function ganzhiIndex(gz) {
    return { s: STEMS.indexOf(gz[0]), b: BRANCHES.indexOf(gz[1]) };
  }

  // 분 단위로 시각 옮기기 (날짜가 넘어가도 정확하게)
  function shiftSolar(solar, h, mi, deltaMin) {
    const t = new Date(Date.UTC(solar.getYear(), solar.getMonth() - 1, solar.getDay(), h, mi) + deltaMin * 60000);
    return global.Solar.fromYmdHms(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes(), 0);
  }
  // 그때 한국 시계가 UTC보다 몇 분 빨랐는지 (서머타임·옛 표준시 포함)
  const KOREA_DST = [
    [194806010000, 194809130000], [194904030000, 194909110000], [195004010000, 195009100000], [195105060000, 195109090000],
    [195505050000, 195509090000], [195605200000, 195609300000], [195705050000, 195709220000], [195805040000, 195809210000],
    [195905030000, 195909200000], [196005010000, 196009180000], [198705100200, 198710110300], [198805080200, 198810090300]
  ];
  function koreaClockOffset(y, m, d, h, mi) {
    const v = y * 1e8 + m * 1e6 + d * 1e4 + h * 100 + mi;
    let tz = 540;
    if ((v >= 190804010000 && v < 191201010000) || (v >= 195403210000 && v < 196108100000)) tz = 510;
    for (const [a, b] of KOREA_DST) if (v >= a && v < b) { tz += 60; break; }
    return tz;
  }

  /* 입력: {name, gender:'F'|'M', calendar:'solar'|'lunar'|'leap', y,m,d, hour:null|0-23, minute} */
  function compute(input) {
    const L = global.Lunar, S = global.Solar;
    const hasTime = input.hour !== null && input.hour !== undefined && input.hour !== '';
    const h = hasTime ? +input.hour : 12;
    const mi = hasTime ? (+input.minute || 0) : 0;
    let lunar;
    if (input.calendar === 'solar') {
      lunar = S.fromYmdHms(+input.y, +input.m, +input.d, h, mi, 0).getLunar();
    } else {
      const month = input.calendar === 'leap' ? -Math.abs(+input.m) : +input.m;
      lunar = L.fromYmdHms(+input.y, month, +input.d, h, mi, 0);
    }
    const solar = lunar.getSolar();
    // 한국 시간 보정: 라이브러리는 중국 표준시(UTC+8) 기준이라 그대로 넣으면 1시간 어긋남
    //  · 연주·월주·대운: 절기는 '같은 순간'으로 비교 → 한국 시계 시각을 중국 시각으로 바꿔서 계산
    //  · 일주·시주: 한국 만세력 관례대로 동경 127.5도 기준 지방시(표준시 -30분)로 계산
    //  · 서머타임(1948~51, 1955~60, 1987~88)과 UTC+8:30 시절(1908~11, 1954~61)도 반영
    let ecTerm, ecLocal;
    if (hasTime) {
      const tz = koreaClockOffset(solar.getYear(), solar.getMonth(), solar.getDay(), h, mi);
      ecTerm = shiftSolar(solar, h, mi, -(tz - 480)).getLunar().getEightChar();
      ecLocal = shiftSolar(solar, h, mi, -(tz - 510)).getLunar().getEightChar();
    } else {
      ecTerm = ecLocal = lunar.getEightChar();
    }
    ecTerm.setSect(2); ecLocal.setSect(2);
    const ec = ecTerm;
    const gz = [hasTime ? ecLocal.getTime() : null, ecLocal.getDay(), ecTerm.getMonth(), ecTerm.getYear()];
    const labels = ['시주','일주','월주','연주'];
    const dayStem = STEMS.indexOf(gz[1][0]);

    const pillars = gz.map((g, i) => {
      if (!g) return { label: labels[i], unknown: true };
      const { s, b } = ganzhiIndex(g);
      return {
        label: labels[i],
        stem: { hz: STEMS[s], ko: STEMS_KO[s], el: STEM_EL[s], tg: i === 1 ? '본인' : tenGod(dayStem, s), idx: s },
        branch: { hz: BRANCHES[b], ko: BRANCHES_KO[b], el: BRANCH_EL[b], tg: tenGod(dayStem, BRANCH_MAIN_STEM[b]), idx: b }
      };
    });

    // 오행 개수
    const counts = [0,0,0,0,0];
    pillars.forEach(p => { if (!p.unknown) { counts[p.stem.el]++; counts[p.branch.el]++; } });

    // 신강/신약 (월지 가중)
    const me = STEM_EL[dayStem], mother = (me + 4) % 5;
    let support = 0, total = 0;
    pillars.forEach((p, i) => {
      if (p.unknown) return;
      [['stem', 1], ['branch', i === 2 ? 3 : 1.2]].forEach(([k, w]) => {
        if (i === 1 && k === 'stem') return;
        total += w;
        if (p[k].el === me || p[k].el === mother) support += w;
      });
    });
    const ratio = support / total;
    const strength = ratio >= 0.47 ? '신강' : '신약'; // 많이 알려진 말로만 (태강·태약은 쓰지 않아요)
    const strong = ratio >= 0.47;
    let yong, gi;
    if (strong) {
      yong = [(me + 1) % 5, (me + 2) % 5, (me + 3) % 5]; // 식상·재·관
      gi = [mother];
    } else {
      yong = [mother, me];
      gi = [(me + 3) % 5];
    }
    // 조후: 겨울생은 불, 여름생은 물
    const mb = pillars[2].branch.idx;
    const winter = [11, 0, 1].includes(mb), summer = [5, 6, 7].includes(mb);
    let johu = null;
    if (winter) johu = 1; if (summer) johu = 4;
    if (johu !== null) { yong = [johu, ...yong.filter(x => x !== johu)]; gi = gi.filter(x => x !== johu); }
    if (!gi.length) gi = [(johu + 3) % 5];
    yong = yong.filter(x => !gi.includes(x));
    // 핵심 용신: 가장 부족한 용신 오행
    const core = johu !== null ? johu : yong.slice().sort((a, b) => counts[a] - counts[b])[0];

    // 대운
    const yun = ec.getYun(input.gender === 'M' ? 1 : 0);
    const daYun = yun.getDaYun().slice(1, 9).map(d => ({ start: d.getStartAge(), end: d.getEndAge(), gz: d.getGanZhi(), ko: gzKo(d.getGanZhi()), year: d.getStartYear() }));
    const now = new Date();
    const age = now.getFullYear() - solar.getYear() + 1; // 한국 나이(대운 표기 기준)
    const manAge = calcManAge(solar, now);

    // 십신 개수 (본인 제외)
    const tgCount = {};
    pillars.forEach(p => { if (p.unknown) return; [p.stem, p.branch].forEach(x => { if (x.tg !== '본인') tgCount[x.tg] = (tgCount[x.tg] || 0) + 1; }); });

    const season = [11,0,1].includes(mb) ? 3 : [2,3,4].includes(mb) ? 0 : [5,6,7].includes(mb) ? 1 : 2;

    return {
      input, hasTime, pillars, counts, dayStem, me, strength, strong, ratio,
      strengthTxt: strength + (strength === '신강' ? ' · 내 기운이 센 편' : ' · 주변 도움을 받으면 커지는 편'),
      yong, gi, core, johu, daYun, age, manAge, tgCount, season,
      yearBranch: pillars[3].branch.idx,
      dayBranch: pillars[1].branch.idx,
      solarStr: `${solar.getYear()}.${pad(solar.getMonth())}.${pad(solar.getDay())}`,
      lunarStr: `${lunar.getYear()}.${pad(Math.abs(lunar.getMonth()))}.${pad(lunar.getDay())}${lunar.getMonth() < 0 ? '(윤)' : ''}`,
      forward: yun.isForward()
    };
  }

  function calcManAge(solar, now) {
    let a = now.getFullYear() - solar.getYear();
    if (now.getMonth() + 1 < solar.getMonth() || (now.getMonth() + 1 === solar.getMonth() && now.getDate() < solar.getDay())) a--;
    return a;
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function gzKo(gz) { return STEMS_KO[STEMS.indexOf(gz[0])] + BRANCHES_KO[BRANCHES.indexOf(gz[1])]; }

  /* ---------- 유형 ---------- */
  const DAY_TYPES = [
    { nm: '소나무', em: '🌲', line: '곧게 뻗어 기댈 그늘이 되어주는' },
    { nm: '들꽃', em: '🌼', line: '어디서든 뿌리내리고 피어나는' },
    { nm: '햇살', em: '☀️', line: '있기만 해도 주변이 환해지는' },
    { nm: '촛불', em: '🕯️', line: '조용히 한 사람을 끝까지 비춰주는' },
    { nm: '큰 산', em: '⛰️', line: '흔들리지 않고 묵묵히 품어주는' },
    { nm: '텃밭', em: '🌾', line: '정성껏 가꾸고 알뜰하게 거두는' },
    { nm: '바위', em: '🪨', line: '한 번 정하면 끝까지 지키는' },
    { nm: '보석', em: '💎', line: '섬세하게 다듬어져 빛나는' },
    { nm: '큰 강', em: '🌊', line: '넓게 흐르며 다 받아들이는' },
    { nm: '이슬비', em: '🌧️', line: '촉촉하게 스며들어 살피는' }
  ];
  const SEASONS = ['봄', '여름', '가을', '겨울'];
  const SEASON_NOTE = [
    '시작하는 힘이 넘치는 계절에 태어나 새 판을 잘 벌려요.',
    '열기가 가득한 계절에 태어나 에너지가 뜨거운 편이에요.',
    '거두는 계절에 태어나 결과를 챙기고 정리하는 힘이 있어요.',
    '차가운 계절에 태어나 겉은 차분해도 속은 따뜻함을 그리워해요.'
  ];

  // 일지(태어난 날의 땅)를 그림으로: 계절 이름은 넣지 않아요 (절기와 체감 계절이 달라 헷갈리니까)
  // 일주 60가지마다 다른 이름 (60갑자 순서)
  const TYPE_NAMES = ['물을 머금은 큰 나무', '꽁꽁 언 땅을 뚫고 핀 꽃', '숲 위로 떠오르는 아침 해', '꽃밭을 비추는 등불', '용이 깃든 큰 산', '햇살이 내리쬐는 기름진 밭', '불 속에서 단련되는 강철', '뜨거운 모래 속에 숨은 보석', '바위 틈에서 솟는 큰 물줄기', '보석 위에 맺힌 맑은 이슬', '언덕에 홀로 선 큰 나무', '호수 위에 떠 있는 연꽃', '밤바다 위로 떠오르는 해', '눈 덮인 밤의 화롯불', '호랑이가 사는 산', '들판에 돋아난 새싹', '용의 기운을 품은 강철', '햇빛 아래 빛나는 보석', '햇살을 품고 흐르는 큰 강', '메마른 땅을 적시는 단비', '바위를 쪼개고 자란 고목', '칼끝 위에 핀 꽃', '산 너머로 지는 노을', '바다를 비추는 등대', '호수를 품은 큰 산', '들판에 쌓인 곡식 창고', '숲을 지키는 강철 호랑이', '꽃 사이에서 빛나는 보석', '바다에서 솟구치는 흑룡', '햇살 속에 내리는 소나기', '한여름 햇볕에 무성한 나무', '언덕에 핀 들꽃', '가을 바위산을 물들이는 노을빛', '보석을 다듬는 대장간 불꽃', '산을 지키는 큰 바위', '호수를 품은 기름진 들판', '얼음 강물 속의 강철', '얼어붙은 땅 속에 묻힌 보석', '숲을 적시며 흐르는 강', '꽃을 적시는 이슬비', '용이 사는 숲의 큰 나무', '햇살 아래 핀 꽃', '한낮의 이글거리는 태양', '밤 들판을 밝히는 모닥불', '보물을 품은 산', '들판에 익은 황금 곡식', '산을 지키는 강철 갑옷', '맑은 물에 씻긴 보석', '깊고 넓은 바다', '언 땅 속에 흐르는 지하수', '숲의 왕인 거대한 소나무', '들판을 덮은 꽃 넝쿨', '비구름 사이로 비치는 햇살', '밤을 밝히는 횃불', '속에 용암이 끓는 화산', '알알이 무르익은 넉넉한 들판', '바위산 위에 선 강철 기둥', '두 번 다듬어 더 빛나는 보석', '산을 휘감는 큰 물', '모든 물이 모이는 바다']; // 일주 타이틀(data/ilju/titles.json)과 같게
  const BRANCH_SCENE = ['고요한 샘물', '촉촉한 흙', '울창한 숲', '여린 풀밭', '넓은 들판', '따스한 햇볕', '뜨거운 불꽃', '메마른 흙', '단단한 바위', '빛나는 보석', '너른 언덕', '깊은 바다'];
  function typeOf(r) {
    const t = DAY_TYPES[r.dayStem];
    let k = 0; while (k < 60 && !(k % 10 === r.dayStem && k % 12 === r.dayBranch)) k++;
    return { name: TYPE_NAMES[k] || `${BRANCH_SCENE[r.dayBranch]} 위의 ${t.nm}`, em: t.em, line: `${t.line} 사주` };
  }
  // 절기상 계절 + 끝자락 달은 체감 계절도 함께 (예: 8월생 → 여름 끝자락, 절기로는 가을)
  function seasonName(r) {
    const mb = r.pillars[2].branch.idx, S = ['봄', '여름', '가을', '겨울'];
    const edge = { 8: [1, 2], 2: [3, 0], 5: [0, 1], 11: [2, 3] }[mb];
    return edge ? `${S[edge[0]]} 끝자락·절기로는 ${S[edge[1]]}` : S[r.season];
  }

  const STEM_TRAITS = [
    { good: '밀고 나가는 추진력', care: '고집으로 굽히지 않기', charge: '새로운 걸 배우며 성장하기', word: '곧은 줄기처럼 원칙이 분명한 사람이구먼. 한번 마음먹으면 위로위로 뻗어가니 큰 그늘이 될 상일세.' },
    { good: '어디서든 적응하는 유연함', care: '남 눈치 보다 지치기', charge: '좋아하는 사람들과 수다', word: '부드러워 보여도 생명력이 질긴 사람일세. 바위틈에서도 꽃 피우는 재주가 있구먼.' },
    { good: '사람을 밝히는 에너지', care: '한꺼번에 타오르고 금방 지치기', charge: '사람들 앞에 서서 인정받기', word: '숨기는 게 서툰 사람이구먼. 웃으면 다 보이고 화나도 다 보이지. 그 솔직함이 사람을 모은다네.' },
    { good: '한 사람을 깊게 챙기는 정', care: '속으로만 끙끙 앓기', charge: '조용한 밤, 혼자만의 시간', word: '겉으론 잔잔해도 안에 불씨가 꺼지지 않는 사람일세. 정 준 사람한텐 끝까지 따뜻하구먼.' },
    { good: '믿음직한 버팀목 역할', care: '변화를 너무 미루기', charge: '익숙한 공간에서 푹 쉬기', word: '말수는 적어도 다들 결국 자네한테 기대지. 산처럼 듬직하니 사람이 모이는 상일세.' },
    { good: '세심하게 챙기고 가꾸기', care: '걱정을 사서 하기', charge: '정리정돈, 소소한 살림', word: '꼼꼼하게 챙기다 보니 걱정도 많구먼. 그래도 자네 손 거친 건 다 잘 자란다네.' },
    { good: '결단력과 의리', care: '말이 너무 직설적이기', charge: '몸 쓰는 운동, 땀 흘리기', word: '겉은 단단하고 속은 의리로 꽉 찬 사람일세. 아니다 싶으면 칼같이 끊는 결단력이 있구먼.' },
    { good: '디테일과 미적 감각', care: '예민함에 스스로 상처받기', charge: '예쁜 것 보고 나를 꾸미기', word: '섬세하고 기준이 높은 사람이구먼. 다듬을수록 빛나는 보석 같은 사주일세.' },
    { good: '큰 그림을 보는 지혜', care: '생각이 많아 실행이 늦기', charge: '여행, 물가 산책', word: '머리 회전이 빠르고 품이 넓은 사람일세. 이것저것 다 받아들이지만 흐름은 놓치지 않는구먼.' },
    { good: '분위기를 읽는 감수성', care: '혼자 상상하며 불안해하기', charge: '잠 푹 자고 음악 듣기', word: '말 안 해도 분위기를 먼저 읽는 사람이구먼. 조용히 스며들어 사람 마음을 적시는 재주가 있네.' }
  ];

  function manual(r) {
    const t = STEM_TRAITS[r.dayStem];
    const helpEl = r.core, badEl = r.gi[0];
    const helpPerson = ['새 판을 벌여 키워주는', '나를 표현하게 북돋는', '든든하게 중심 잡아주는', '정리해주고 결단 내려주는', '차분하게 생각을 깊게 해주는'][helpEl];
    const badPerson = ['고집 세서 판을 흔드는', '욱해서 불부터 지르는', '답답하게 발목 잡는', '말로 상처 주는 냉정한', '이랬다저랬다 흐리게 만드는'][badEl];
    return [
      ['✅', '잘하는 것', t.good],
      ['⚠️', '조심할 것', t.care],
      ['⚡', '충전법', t.charge],
      ['💖', '귀인', `${EL_NAME[helpEl]}(${EL_HANJA[helpEl]}) 기운, ${helpPerson} 사람`],
      ['💔', '조심할 사람', `${EL_NAME[badEl]}(${EL_HANJA[badEl]}) 기운, ${badPerson} 사람`]
    ];
  }

  function headline(r) {
    const lines = [
      '남 챙기느라 정작 자기는 뒷전인 사람이구먼. 이제 자네 차례도 챙기게.',
      '기대고 싶은데 기대는 법을 모르는 사람이구먼. 그래도 품은 누구보다 넓다네.',
      '웃음 뒤에 생각이 많은 사람일세. 그 생각이 결국 자네를 멀리 데려간다네.',
      '혼자서도 잘하지만 사실은 함께일 때 더 빛나는 사람이구먼.',
      '한번 정 주면 끝까지 가는 사람일세. 그러니 아무한테나 주지 말게.'
    ];
    const strongPart = r.strong ? '기운이 단단해서 밀어붙이면 되는 사주' : '주변 기운을 잘 받아 함께할수록 커지는 사주';
    return { main: lines[(r.dayStem + r.dayBranch) % lines.length], sub: strongPart };
  }

  /* ---------- 8가지 주제 ---------- */
  function topics(r) {
    const tc = r.tgCount;
    const n = k => (tc[k] || 0);
    const out = n('식신') + n('상관'), wealth = n('편재') + n('정재'), officer = n('편관') + n('정관'), res = n('편인') + n('정인'), peer = n('비견') + n('겁재');
    const t = STEM_TRAITS[r.dayStem];
    const T = DAY_TYPES[r.dayStem];
    const female = r.input.gender === 'F';
    const loveStar = female ? officer : wealth;
    const most = r.counts.indexOf(Math.max(...r.counts));
    const missing = r.counts.map((c, i) => c === 0 ? i : -1).filter(i => i >= 0);
    const spouseTg = r.pillars[1].branch.tg;

    const list = [];
    list.push({ em: '🌱', title: '타고난 성향', hl: `${T.em} ${T.line} 사람`, ps: [
      t.word,
      `일간은 ${STEMS_KO[r.dayStem]}${EL[r.me]}(${STEMS[r.dayStem]}${EL_HANJA[r.me]})이고, 사주 전체에서 ${EL_NAME[most]}(${EL_HANJA[most]}) 기운이 가장 많아요. ${['성장 욕구가 강하고 계획을 세우는 걸 좋아해요.', '감정 표현이 풍부하고 반응이 빨라요.', '신중하고 쉽게 흔들리지 않아요.', '맺고 끊음이 분명하고 원칙을 중시해요.', '생각이 깊고 상황 판단이 빨라요.'][most]}`,
      `기운 세기는 「${r.strengthTxt}」 쪽이에요. ${r.strong ? '자기 주관이 뚜렷해서 남의 말에 쉽게 휘둘리지 않는 대신, 고집으로 보일 때가 있어요.' : '주변 사람과 환경의 영향을 많이 받아요. 좋은 사람 곁에 있을 때 능력이 배로 나와요.'}`,
      missing.length ? `${missing.map(i => EL_NAME[i] + '(' + EL[i] + ')').join(', ')} 기운이 사주에 없어요. ${missing.map(i => ['새로 시작하는 힘', '표현하고 드러내는 힘', '중심 잡고 버티는 힘', '끊고 정리하는 힘', '쉬고 저장하는 힘'][i]).join(', ')}은 일부러 채워주면 좋아요.` : '다섯 가지 기운이 고루 있어서 어떤 환경에도 적응을 잘해요.'
    ]});

    const SW = strengthsOf(r);
    list.push({ em: '⚖️', title: '강점과 약점', hl: '잘 쓰면 무기, 모르면 발목', ps: [
      ...SW.good.map(x => `✅ ${x}`), ...SW.bad.map(x => `⚠️ ${x}`),
      `약점은 고치기보다 알아두는 게 먼저예요. ${r.strong ? '내 방식이 맞더라도 한 번은 상대 말을 끝까지 들어보세요.' : '결정이 어려울 땐 믿는 사람 한 명에게 먼저 물어보세요.'}`
    ]});

    const DY = daeunReading(r), love = loveMode(r);
    const loveEl = female ? (r.me + 3) % 5 : (r.me + 2) % 5;
    const loveDy = DY.filter(d => d.end >= r.age && (STEM_EL[STEMS.indexOf(d.gz[0])] === loveEl || BRANCH_EL[BRANCHES.indexOf(d.gz[1])] === loveEl)).slice(0, 2);
    const moneyDy = DY.filter(d => d.end >= r.age && (STEM_EL[STEMS.indexOf(d.gz[0])] === (r.me + 2) % 5 || BRANCH_EL[BRANCHES.indexOf(d.gz[1])] === (r.me + 2) % 5)).slice(0, 2);
    list.push({ em: '💗', title: love === 'married' || love === 'home' ? '부부와 가정' : '연애와 결혼', hl: loveStar >= 2 ? '인연이 많은 편, 고르는 눈이 중요해요' : loveStar === 1 ? '한 사람을 깊게 만나는 연애' : '천천히 오지만 오래가는 인연', ps: [
      loveStar >= 2 ? `${female ? '관성' : '재성'}이 ${loveStar}개라 이성 인연이 자주 들어와요. 대신 비슷한 사람에게 반복해서 끌리는 패턴이 없는지 살펴보세요.` : loveStar === 1 ? `${female ? '관성' : '재성'}이 하나라 마음이 한 곳으로 모여요. 한번 좋아하면 오래 가는 순정파예요.` : `${female ? '관성' : '재성'}이 드러나 있지 않아 연애가 늦게 풀리거나, 친구에서 연인이 되는 경우가 많아요. 대운에서 들어올 때 인연이 확 붙어요.`,
      `배우자 자리(일지)에 ${r.pillars[1].branch.ko}(${r.pillars[1].branch.hz}) · ${jo(spouseTg, '이')} 앉아 있어요. ${{
        '비견': '친구 같은 동등한 관계를 원해요. 서로의 영역을 존중하는 게 핵심이에요.',
        '겁재': '밀당보다 직진형 연애를 해요. 다만 경쟁심이 연애에 섞이지 않게 조심하세요.',
        '식신': '같이 맛있는 거 먹고 편하게 웃는 관계가 최고예요. 다정한 상대와 잘 맞아요.',
        '상관': '말이 잘 통하는 사람이 1순위예요. 상대에게 바라는 기준이 높아 잔소리가 늘 수 있어요.',
        '편재': '활동적이고 재미있는 연애를 해요. 함께 여행하고 새로운 걸 해보는 상대가 좋아요.',
        '정재': '안정적이고 성실한 관계를 원해요. 생활력 있는 상대와 오래 갑니다.',
        '편관': '강렬하게 끌리는 사람에게 약해요. 나를 존중해주는 사람인지 꼭 보세요.',
        '정관': '예의 바르고 책임감 있는 사람을 만나요. 결혼으로 이어지기 좋은 자리예요.',
        '편인': '혼자만의 시간이 꼭 필요한 연애 스타일이에요. 이해해주는 상대가 귀인이에요.',
        '정인': '챙겨주고 보살펴주는 사람에게 마음이 가요. 따뜻한 가정을 꾸릴 자리예요.'
      }[spouseTg] || ''}`,
      `잘 맞는 상대: ${EL_NAME[r.core]}(${EL_HANJA[r.core]}) 기운이 강한 사람. 내게 부족한 걸 채워줘서 같이 있으면 편해요.`,
      `${love === 'married' || love === 'home' ? '부부 사이에서' : '연애할 때'} 조심할 점: ${['혼자 계획을 다 세워두고 상대가 따라오길 기다리는 것', '서운함을 그 자리에서 터뜨리는 것', '참다가 한 번에 정리해버리는 것', '옳고 그름으로 따지는 것', '속마음을 끝까지 말하지 않는 것'][r.me]}. 이것만 조심해도 ${love === 'married' || love === 'home' ? '집안이 훨씬 편해져요' : '연애가 훨씬 편해져요'}.`,
      (love === 'married' || love === 'home') ? (loveDy.length ? `부부 정이 깊어지는 시기: ${loveDy.map(d => `${d.start}~${d.end}세(${d.year}년~)`).join(', ')}. 배우자 덕을 보고 집안에 웃을 일이 늘어요.` : '큰 굴곡 없이 고르게 흐르는 가정운이에요. 작은 표현 하나가 정을 깊게 해요.')
        : love === 'dating' ? (loveDy.length ? `지금 인연이 깊어지는 시기: ${loveDy.map(d => `${d.start}~${d.end}세(${d.year}년~)`).join(', ')}. 이때 결혼 이야기를 꺼내면 잘 풀려요.` : '시기보다 두 사람의 속도가 중요한 사주예요. 서로 준비됐을 때가 결혼 시기예요.')
        : loveDy.length ? `인연이 강해지는 시기: ${loveDy.map(d => `${d.start}~${d.end}세(${d.year}년~)`).join(', ')}. 이때 들어오는 인연은 결혼으로 이어지기 쉬워요.` : '대운에 배우자 별이 크게 들어오진 않아요. 대신 해마다 들어오는 운에서 인연을 잡는 타입이에요.'
    ]});

    list.push({ em: '💰', title: '일과 돈', hl: wealth >= 2 ? '돈 들어오는 길이 여러 갈래' : out >= 2 ? '재능이 곧 돈이 되는 사주' : officer >= 2 ? '조직에서 인정받아 커지는 사주' : '모으는 힘이 강한 알뜰 사주', ps: [
      wealth >= 2 ? '재성이 넉넉해서 돈 감각이 좋아요. 부업이나 투자에도 관심이 많은데, 벌리는 판이 많을수록 관리가 핵심이에요.' : wealth === 1 ? '재성이 하나 있어 꾸준한 수입 구조가 잘 맞아요. 한 번에 크게보다 차곡차곡 쌓는 게 체질이에요.' : '재성이 숨어 있어요. 돈 자체를 좇기보다 실력과 이름을 쌓으면 돈이 따라오는 구조예요.',
      out >= 2 ? '식상(표현·재능)이 강해서 말하고 만들고 가르치는 일에서 빛나요. 콘텐츠, 기획, 교육, 영업, 서비스직이 잘 맞아요.' : officer >= 2 ? '관성이 강해 조직 안에서 직급과 책임이 따라와요. 공공기관, 대기업, 관리직, 전문직이 잘 맞아요.' : res >= 2 ? '인성이 강해 배우고 자격을 따는 데 유리해요. 연구, 상담, 의료, 교육, 문서 다루는 일이 좋아요.' : peer >= 2 ? '비겁이 강해 남 밑보다 내 이름 걸고 하는 일이 맞아요. 프리랜서, 창업, 동업에 기회가 있어요(계약서는 꼼꼼히).' : '두루 잘하는 균형형이라 환경이 맞는 곳에서 오래 다닐수록 빛을 봐요.',
      `돈 새는 구멍: ${['충동적인 새 출발 비용', '기분 따라 쓰는 지출', '사람 좋아서 빌려주는 돈', '체면 때문에 쓰는 돈', '이것저것 알아보다 쌓이는 구독·소소한 지출'][r.gi[0]]}을 조심하세요.`,
      `돈 버는 방식: ${r.strong ? '내가 직접 뛰어서 버는 구조가 맞아요. 성과급·사업·프리랜서처럼 노력한 만큼 가져가는 곳이 좋아요.' : '조직이나 사람의 힘을 빌려 버는 구조가 맞아요. 안정된 월급에 부수입을 더하는 방식이 좋아요.'}`,
      moneyDy.length ? `재물운이 커지는 시기: ${moneyDy.map(d => `${d.start}~${d.end}세(${d.year}년~)`).join(', ')}. 이때 모은 돈이 평생의 밑천이 돼요.` : '큰 재물 대운보다는 꾸준히 모으는 운이에요. 자동이체 저축이 가장 잘 맞아요.'
    ]});

    list.push({ em: '🩺', title: '건강', hl: `${EL_NAME[most]} 기운 과다 · ${missing.length ? EL_NAME[missing[0]] + ' 기운 부족' : '균형형'}`, ps: [
      `${['간·담, 눈, 근육과 관절(특히 목·어깨)', '심장·혈관, 혈압, 수면', '위장·소화기, 피부', '폐·대장, 호흡기, 피부 건조', '신장·방광, 허리, 냉증과 부종'][most]} 쪽을 먼저 챙기세요. 기운이 많은 곳이 과로하기 쉬워요.`,
      missing.length ? `부족한 ${EL_NAME[missing[0]]} 기운은 ${['초록색 채소, 아침 산책, 스트레칭', '햇볕 쬐기, 따뜻한 음식, 유산소 운동', '규칙적인 식사, 맨발 걷기, 뿌리채소', '호흡 운동, 흰색 음식(무·배·도라지), 정리정돈', '충분한 물, 족욕, 일찍 자기'][missing[0]]}로 채워주세요.` : '오행이 고루 있어 큰 탈은 적어요. 다만 무리하는 시기(대운 바뀔 때)에는 쉬어가세요.',
      '※ 사주 건강 풀이는 생활 습관 참고용이에요. 증상이 있으면 꼭 전문의와 상담하세요.'
    ]});

    list.push({ em: '🤝', title: '인간관계', hl: peer >= 2 ? '사람 많고 의리 있는 사주' : res >= 2 ? '윗사람 복이 있는 사주' : '좁고 깊은 관계형', ps: [
      peer >= 2 ? '친구·동료가 많고 사람 사이에서 에너지를 얻어요. 다만 돈 거래와 동업은 문서로 남겨두세요.' : peer === 0 ? '혼자서도 잘 지내는 독립형이에요. 사람을 고르는 기준이 분명해서 소수 정예로 오래 가요.' : '적당한 거리를 둘 줄 아는 사람이에요. 필요할 때 손 내미는 친구가 꼭 있어요.',
      res >= 2 ? '선배·상사·스승 같은 윗사람에게 도움 받을 일이 많아요. 먼저 조언을 구하면 길이 열려요.' : out >= 2 ? '아랫사람이나 후배를 잘 챙기고 따르는 사람도 많아요. 대신 내 말이 세게 들릴 수 있으니 부드럽게 전해보세요.' : '관계에서 받는 것보다 주는 게 익숙해요. 가끔은 기대도 괜찮아요.',
      `특히 ${ANIMALS[[1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2][r.yearBranch]]}띠와는 서로 합이 좋아 편하게 지낼 수 있어요.`
    ]});

    list.push({ em: '🎯', title: '적성과 진로', hl: ['기획·교육·성장 분야', '표현·홍보·뷰티·엔터 분야', '부동산·중개·관리 분야', '금융·법·기술·의료 분야', '연구·IT·유통·무역 분야'][r.core], ps: [
      `용신인 ${EL_NAME[r.core]}(${EL_HANJA[r.core]}) 기운이 들어간 일을 하면 운이 같이 움직여요. 예: ${['교육, 출판, 디자인, 의류, 원예, 스타트업', '마케팅, 방송, 뷰티, 요식업, 조명·전기, 강연', '부동산, 건축, 컨설팅, 중개, 인사·총무, 농업', '금융, 회계, 법률, 엔지니어, 의료, 군·경찰', 'IT, 연구, 무역, 물류, 상담, 수산·음료, 여행'][r.core]}.`,
      out >= 2 ? '말과 재능을 쓰는 일이 체질이에요. 나만의 콘텐츠나 브랜드를 가지면 오래 갑니다.' : officer >= 2 ? '체계가 있는 곳에서 성과가 잘 보여요. 승진과 자격 취득을 목표로 잡으면 좋아요.' : '한 우물을 오래 팔수록 전문가로 인정받는 타입이에요.'
    ]});

    const ny = nextYearReading(r);
    list.push({ em: '🎊', title: `${ny.year}년 신년운세`, hl: ny.hl, ps: ny.ps });
    const MO = monthlyReading(r, ny.year);
    list.push({ em: '📅', title: `${ny.year}년 월별 운세`, hl: `좋은 달 ${MO.slice().sort((a, b) => b.sc - a.sc).slice(0, 3).map(x => x.m + '월').join('·')} · 조심할 달 ${MO.slice().sort((a, b) => a.sc - b.sc)[0].m}월`, kind: 'months', data: MO, ps: [] });
    list.push({ em: '🛤️', title: '대운 풀이, 10년씩 보는 인생 흐름', hl: (DY.find(d => d.now) || DY[0]).title + ' 한가운데', kind: 'daeun', data: DY, ps: [] });
    list.push({ em: '🍀', title: '나만의 개운법', hl: `${EL_NAME[r.core]}(${EL_HANJA[r.core]}) 기운을 채우면 운이 열려요`, kind: 'luck', data: luckGuide(r), ps: [] });

    list.push({ em: '🐯', title: '범선생의 한마디', hl: '자네한테 꼭 해주고 싶은 말', ps: [
      r.strong ? '혼자 다 짊어지지 말게. 자네가 잘하는 건 알지만, 맡기는 것도 실력이라네.' : '자네는 약한 게 아니라 섬세한 거라네. 좋은 사람 곁에 두는 게 가장 큰 개운법일세.',
      `행운 색: ${['초록·청록', '빨강·주황', '노랑·베이지', '흰색·은색', '검정·남색'][r.core]} · 행운 방향: ${['동쪽', '남쪽', '중앙(집 근처)', '서쪽', '북쪽'][r.core]} · 행운 숫자: ${[[3, 8], [2, 7], [5, 10], [4, 9], [1, 6]][r.core].join(', ')}`,
      '사주는 정해진 답이 아니라 날씨 예보 같은 걸세. 비 온다 하면 우산 챙기면 그만이지.'
    ]});
    return list;
  }

  function yearGz(y) { const i = ((y - 4) % 60 + 60) % 60; return { s: i % 10, b: i % 12 }; }

  function nextYearReading(r) {
    const now = new Date();
    const year = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
    const g = yearGz(year);
    const sEl = STEM_EL[g.s], bEl = BRANCH_EL[g.b];
    const tg = tenGod(r.dayStem, g.s);
    let score = 0;
    if (r.yong.includes(sEl)) score++; if (r.yong.includes(bEl)) score++;
    if (r.gi.includes(sEl)) score--; if (r.gi.includes(bEl)) score--;
    const clash = (r.dayBranch + 6) % 12 === g.b;
    const name = STEMS_KO[g.s] + BRANCHES_KO[g.b] + '년';
    const hl = score >= 1 ? `${name}, 바람이 등 뒤에서 부는 해` : score <= -1 ? `${name}, 내실을 다지는 해` : `${name}, 하던 걸 꾸준히 밀고 가는 해`;
    const tgMeaning = {
      '비견': '내 사람, 내 편이 늘어나요. 독립·창업 생각이 커지는 해예요.',
      '겁재': '경쟁이 붙고 지출도 늘어요. 대신 추진력은 최고라 승부를 걸 만해요.',
      '식신': '먹을 복, 놀 복이 들어와요. 하고 싶던 걸 시작하기 좋아요.',
      '상관': '말과 아이디어가 터지는 해. 다만 윗사람과의 말다툼은 조심하세요.',
      '편재': '큰돈이 오가는 해예요. 기회가 크게 오지만 무리한 투자는 금물.',
      '정재': '월급·수입이 안정되는 해. 저축과 자산 정리에 좋아요.',
      '편관': '책임과 압박이 커지지만, 버티면 자리가 올라가는 해예요.',
      '정관': '승진·합격·결혼 같은 공식적인 좋은 일이 생기기 쉬워요.',
      '편인': '공부, 자격증, 이직 고민이 많아지는 해. 직감이 잘 맞아요.',
      '정인': '도와주는 사람이 나타나요. 문서·계약운이 좋아요.'
    }[tg];
    return { year, hl, ps: [
      `${year}년은 ${STEMS[g.s]}${BRANCHES[g.b]}(${name}) — 자네에게는 「${tg}」의 해일세. ${tgMeaning}`,
      score >= 1 ? `올해 기운이 용신(${EL_NAME[r.core]})과 손발이 맞아요. 미뤄둔 일을 꺼내서 실행하기 좋은 해예요.` : score <= -1 ? `올해는 기신 기운이 섞여 있어요. 큰 결정은 상반기보다 하반기로, 새로 벌리기보다 정리에 힘을 쓰면 좋아요.` : '좋은 기운과 조심할 기운이 반반이에요. 무리하지 않고 꾸준함으로 승부하세요.',
      clash ? `일지와 ${jo(BRANCHES_KO[g.b], '가')} 충(沖)이라 이사·이직·관계 변화가 생기기 쉬워요. 변화를 겁내기보다 준비해서 맞이하세요.` : '큰 충돌 없이 흐름이 무난해요. 건강 루틴 하나만 새로 만들어보세요.'
    ]};
  }

  /* ---------- 심화 풀이: 대운 · 월별 운세 · 강점약점 · 개운법 · 요약 ---------- */
  const TG_LIFE = {
    '비견': ['내 힘으로 서는 10년', '독립·창업 생각이 커지고 내 편이 늘어나요. 남의 밑보다 내 판을 짤 때 운이 붙어요.'],
    '겁재': ['경쟁 속에 크는 10년', '승부를 걸 일이 많아요. 추진력은 최고지만 돈이 새기 쉬우니 동업·보증은 조심하세요.'],
    '식신': ['재능이 꽃피는 10년', '하고 싶은 걸 하며 먹고사는 길이 열려요. 취미가 일이 되기도 하고 몸과 마음이 넉넉해져요.'],
    '상관': ['틀을 깨고 나가는 10년', '말과 아이디어로 이름을 알려요. 다만 윗사람·조직과 부딪히기 쉬우니 표현을 다듬으세요.'],
    '편재': ['큰돈이 오가는 10년', '사업·투자·이동이 많아요. 기회가 크게 오지만 벌린 만큼 관리가 따라가야 해요.'],
    '정재': ['차곡차곡 쌓는 10년', '수입이 안정되고 자산이 모여요. 저축·내 집 마련처럼 오래 가는 목표가 잘 이뤄져요.'],
    '편관': ['무게를 견디고 오르는 10년', '책임과 압박이 커지지만 버티면 자리와 권한이 생겨요. 건강 관리가 필수예요.'],
    '정관': ['인정받고 자리 잡는 10년', '승진·합격·결혼처럼 공식적인 좋은 일이 많아요. 규칙 안에서 성과가 잘 보여요.'],
    '편인': ['나만의 길을 찾는 10년', '공부·자격·전문 분야에 깊이 들어가요. 직감이 잘 맞고 이직·전공 변경 고민도 생겨요.'],
    '정인': ['도움 받고 배우는 10년', '귀인과 윗사람의 도움이 들어와요. 문서·계약·시험운이 좋고 마음이 안정돼요.']
  };
  const TG_MONTH = {
    '비견': '친구·동료 일로 바빠요, 내 몫은 내가 챙기세요',
    '겁재': '지출과 경쟁이 늘어요, 큰 결제는 한 번 더 생각',
    '식신': '먹을 복·놀 복, 새로 시작하기 좋아요',
    '상관': '말이 잘 통하지만 말실수도 쉬워요',
    '편재': '돈이 크게 움직여요, 기회와 유혹이 같이 와요',
    '정재': '수입이 안정돼요, 정리·저축하기 좋아요',
    '편관': '일이 몰리고 압박이 커요, 무리하지 마세요',
    '정관': '인정받고 공식적인 일이 잘 풀려요',
    '편인': '생각이 많아져요, 공부·계획 세우기 좋아요',
    '정인': '도와주는 사람이 나타나요, 계약·문서 좋아요'
  };
  const elScore = (r, el) => (r.yong.includes(el) ? 1 : 0) - (r.gi.includes(el) ? 1 : 0);

  function daeunReading(r) {
    return r.daYun.map(d => {
      const s = STEMS.indexOf(d.gz[0]), b = BRANCHES.indexOf(d.gz[1]);
      const tg = tenGod(r.dayStem, s);
      const sc = elScore(r, STEM_EL[s]) + elScore(r, BRANCH_EL[b]) - ((r.dayBranch + 6) % 12 === b ? 1 : 0);
      const now = r.age >= d.start && r.age <= d.end;
      return { ...d, tg, sc, now, title: TG_LIFE[tg][0], body: TG_LIFE[tg][1],
        mood: sc >= 1 ? '좋은 흐름' : sc <= -1 ? '조심할 흐름' : '무난한 흐름' };
    });
  }

  function monthlyReading(r, year) {
    const out = [];
    for (let m = 1; m <= 12; m++) {
      const b = m % 12; // 양력 1월≈축, 2월≈인 … 12월≈자
      const ys = yearGz(m === 1 ? year - 1 : year).s;
      const s = (((ys % 5) * 2 + 2) + ((b - 2 + 12) % 12)) % 10; // 월간(오호둔)
      const tg = tenGod(r.dayStem, s);
      let sc = elScore(r, STEM_EL[s]) + elScore(r, BRANCH_EL[b]);
      if ((r.dayBranch + 6) % 12 === b) sc--;
      if (BRANCH_HAP[r.dayBranch] === b) sc++;
      out.push({ m, tg, sc, stars: sc >= 2 ? 5 : sc === 1 ? 4 : sc === 0 ? 3 : sc === -1 ? 2 : 1, line: TG_MONTH[tg] + ((r.dayBranch + 6) % 12 === b ? ' · 이동·변화 수' : '') + (sc >= 2 ? ' · 기운이 좋아 밀고 가도 돼요' : sc <= -1 ? ' · 다만 기운이 약하니 무리는 금물' : '') });
    }
    return out;
  }

  function strengthsOf(r) {
    const tc = r.tgCount, n = k => tc[k] || 0;
    const S = {
      peer: ['자기 주관이 뚜렷하고 쉽게 꺾이지 않아요', '고집 때문에 도움을 못 받을 때가 있어요'],
      out: ['말·글·손재주로 사람을 움직여요', '하고 싶은 말을 참기 어려워요'],
      wealth: ['현실 감각과 돈 감각이 좋아요', '결과에 조급해지기 쉬워요'],
      officer: ['책임감 있고 믿음직해요', '스스로를 너무 몰아붙여요'],
      res: ['배우는 속도가 빠르고 생각이 깊어요', '생각만 하다 타이밍을 놓쳐요']
    };
    const g = { peer: n('비견') + n('겁재'), out: n('식신') + n('상관'), wealth: n('편재') + n('정재'), officer: n('편관') + n('정관'), res: n('편인') + n('정인') };
    const order = Object.keys(g).sort((a, b) => g[b] - g[a]);
    const weakEl = r.counts.indexOf(Math.min(...r.counts));
    return {
      good: [S[order[0]][0], S[order[1]][0], `${STEMS_KO[r.dayStem]}${EL[r.me]} 일간답게 ${['새 일을 벌이는 시작의 힘', '분위기를 띄우는 밝은 힘', '흔들림 없이 버티는 힘', '맺고 끊는 결단의 힘', '상황을 읽는 유연한 힘'][r.me]}이 있어요`],
      bad: [S[order[0]][1], S[order[1]][1], `${EL_NAME[weakEl]} 기운이 약해 ${['시작이 늦어지거나', '표현을 아끼거나', '중심이 흔들리거나', '정리를 미루거나', '쉬지 못하거나'][weakEl]} 할 때가 있어요`]
    };
  }

  function luckGuide(r) {
    const c = r.core;
    return [
      ['🎨', '행운 색', ['초록·청록', '빨강·주황', '노랑·베이지', '흰색·은색', '검정·남색'][c]],
      ['🧭', '행운 방향', ['동쪽', '남쪽', '중앙(집 근처)', '서쪽', '북쪽'][c]],
      ['🔢', '행운 숫자', [[3, 8], [2, 7], [5, 10], [4, 9], [1, 6]][c].join(', ')],
      ['🍲', '도움 되는 음식', ['신맛·푸른 채소·새싹', '쓴맛·붉은 과일·따뜻한 차', '단맛·뿌리채소·잡곡', '매운맛·무·배·도라지', '짠맛·해조류·검은콩'][c]],
      ['🏞️', '좋은 장소', ['숲·공원·식물 많은 카페', '햇볕 드는 창가·전망 좋은 곳', '산·흙길·오래된 동네', '정돈된 미술관·조용한 도서관', '바다·강·온천'][c]],
      ['🔑', '지니면 좋은 것', ['나무 소재 소품·화분', '향초·붉은 지갑', '도자기·황토 소품', '금속 액세서리·시계', '물병·수정·검은 소품'][c]],
      ['🌀', '생활 습관', ['아침에 새로운 걸 하나 시작하기', '하루 20분 햇볕 쬐기', '같은 시간에 밥 먹고 자기', '주 1회 물건 하나 버리기', '잠들기 전 휴대폰 내려놓기'][c]],
      ['🤝', '귀인 띠', [[1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2][r.yearBranch], ...SAMHAP.find(g => g.includes(r.yearBranch)).filter(x => x !== r.yearBranch)].map(i => ANIMALS[i] + '띠').join(' · ')]
    ];
  }

  function summaryOf(r) {
    const T = DAY_TYPES[r.dayStem], ny = nextYearReading(r), mon = monthlyReading(r, ny.year);
    const best = mon.slice().sort((a, b) => b.sc - a.sc).slice(0, 3).map(x => x.m + '월').join(' · ');
    const worst = mon.slice().sort((a, b) => a.sc - b.sc)[0].m + '월';
    const cur = daeunReading(r).find(d => d.now);
    const yearScore = Math.max(35, Math.min(95, 65 + Math.round(mon.reduce((t, x) => t + x.sc, 0) * 2.5)));
    return {
      type: `${T.em} ${T.line} 사람`, year: ny.year, yearScore, best, worst,
      daeun: cur ? `${cur.ko}대운 · ${cur.title}` : '대운 준비 중',
      keys: [STEMS_KO[r.dayStem] + EL[r.me] + ' 일간', r.strength, EL_NAME[r.core] + ' 기운이 보약'],
      color: luckGuide(r)[0][2], one: r.strong ? '혼자 다 짊어지지 말고 맡기게' : '좋은 사람 곁에 두는 게 최고의 개운법일세'
    };
  }


  /* ---------- 내 사주 속 살·귀인 (무료 카드) — 쉬운 말 한 줄씩 ---------- */
  const SG_SAMHAP_SAL = { 2: [3, 8, 10], 6: [3, 8, 10], 10: [3, 8, 10], 8: [9, 2, 4], 0: [9, 2, 4], 4: [9, 2, 4], 5: [6, 11, 1], 9: [6, 11, 1], 1: [6, 11, 1], 11: [0, 5, 7], 3: [0, 5, 7], 7: [0, 5, 7] }; // [도화, 역마, 화개]
  const SG_CHEONEUL = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [2, 6], [5, 3], [5, 3]];
  const SG_MUNCHANG = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3];
  const SG_YANGIN = { 0: 3, 2: 6, 4: 6, 6: 9, 8: 0 };
  const SG_HONGYEOM = [6, 6, 2, 7, 4, 4, 10, 9, 0, 8];
  const SG_BAEKHO = ['0-4', '1-7', '2-10', '3-1', '4-4', '8-10', '9-1'];
  const SG_GOEGANG = ['6-4', '6-10', '8-4', '8-10', '4-10'];
  const SG_CHEONDEOK = [['b', 5], ['s', 6], ['s', 3], ['b', 8], ['s', 8], ['s', 7], ['b', 11], ['s', 0], ['s', 9], ['b', 2], ['s', 2], ['s', 1]]; // 월지별 [천간s/지지b, 값] (자월=사, 축월=경, 인월=정 …)
  const SG_WOLDEOK = [8, 6, 2, 0, 8, 6, 2, 0, 8, 6, 2, 0]; // 월지별 천간 (신자진 임 · 사유축 경 · 인오술 병 · 해묘미 갑)
  const SG_BOKSEONG = [[2], [1, 11], [0, 10], [9], [8], [7], [6], [5], [4], [3]];
  const SG_TAEGEUK = [[0, 6], [0, 6], [3, 9], [3, 9], [4, 10, 1, 7], [4, 10, 1, 7], [2, 11], [2, 11], [5, 8], [5, 8]];
  const SG_HAKDANG = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];
  const SG_MUNGOK = [11, 0, 2, 3, 2, 3, 5, 6, 8, 9];
  const SG_GEUMYEO = [4, 5, 7, 8, 7, 8, 10, 11, 1, 2];
  const SG_AMROK = [11, 10, 8, 7, 8, 7, 5, 4, 2, 1];
  const SG_WONJIN = { 0: 7, 7: 0, 1: 6, 6: 1, 2: 9, 9: 2, 3: 8, 8: 3, 4: 11, 11: 4, 5: 10, 10: 5 };
  const SG_GWIMUN = { 0: 9, 9: 0, 1: 6, 6: 1, 2: 7, 7: 2, 3: 8, 8: 3, 4: 11, 11: 4, 5: 10, 10: 5 };
  const SG_GORAN = ['0-2', '1-5', '3-5', '7-11', '4-8'];
  const SG_GOSIN = { 11: 2, 0: 2, 1: 2, 2: 5, 3: 5, 4: 5, 5: 8, 6: 8, 7: 8, 8: 11, 9: 11, 10: 11 };
  const SG_GWASUK = { 11: 10, 0: 10, 1: 10, 2: 1, 3: 1, 4: 1, 5: 4, 6: 4, 7: 4, 8: 7, 9: 7, 10: 7 };
  const SG_POS_NAME = ['말년기', '중년기', '청년기', '초년기'];
  // 살은 이 일곱 가지만 써요 (무료 카드 · 리포트 모두)
  const SAL7 = ['도화살', '역마살', '화개살', '홍염살', '양인살', '백호살', '괴강살'];
  function salGwi(r) {
    const P = r.pillars, out = [];
    const where = idxs => [...idxs].sort((a, b) => b - a).map(i => SG_POS_NAME[i]).join('·');
    const findB = targets => P.map((p, i) => (!p.unknown && targets.includes(p.branch.idx)) ? i : -1).filter(i => i >= 0);
    // 도화·역마·화개는 연지·일지 기준으로, 기준이 된 기둥 자신은 빼고 다른 기둥에서 찾아요
    const samhap = k => [...new Set([[3, r.yearBranch], [1, r.dayBranch]].flatMap(([bi, b]) => P.map((p, i) => (i !== bi && !p.unknown && p.branch.idx === SG_SAMHAP_SAL[b][k]) ? i : -1).filter(i => i >= 0)))].sort();
    const add = (em, name, hj, kind, idxs, easy) => { if (idxs.length) out.push({ em, name, hj, kind, where: where(idxs), easy }); };
    add('🌟', '천을귀인', '天乙貴人', '귀인', findB(SG_CHEONEUL[r.dayStem]), '어려울 때 꼭 누군가 손을 내밀어주는, 사주에서 가장 좋은 귀인이네. 혼자 끙끙대지 말고 도움을 청하면 길이 열리지.');
    add('📚', '문창귀인', '文昌貴人', '귀인', findB([SG_MUNCHANG[r.dayStem]]), '머리가 좋고 글·말·공부에 재주가 있는 별이네. 배운 것을 남에게 알려주는 일에서 빛나지.');
    add('🌸', '도화살', '桃花煞', '살', samhap(0), '사람을 끄는 매력의 별이네. 인기·홍보·예술에 유리하고, 이성 인연이 많은 만큼 선을 잘 지키면 복이 되지.');
    add('🐎', '역마살', '驛馬煞', '살', samhap(1), '한곳에 머물기보다 움직일 때 운이 트이는 별이네. 이사·출장·여행·해외와 인연이 깊지.');
    add('🎨', '화개살', '華蓋煞', '살', samhap(2), '혼자 깊이 파고드는 예술·종교·학문의 별이네. 겉은 화려해도 속은 고독을 즐기는 편이지.');
    add('💋', '홍염살', '紅艶煞', '살', findB([SG_HONGYEOM[r.dayStem]]), '은근하게 끌리는 매력의 별이네. 말투와 분위기만으로도 사람 마음을 움직이지.');
    if (SG_YANGIN[r.dayStem] !== undefined) add('🗡️', '양인살', '羊刃煞', '살', findB([SG_YANGIN[r.dayStem]]), '칼처럼 날카로운 추진력의 별이네. 승부욕과 결단력이 강하니 급한 성격만 다스리면 크게 쓰이지.');
    const bk = P.map((p, i) => (!p.unknown && SG_BAEKHO.includes(p.stem.idx + '-' + p.branch.idx)) ? i : -1).filter(i => i >= 0);
    add('🐯', '백호살', '白虎煞', '살', bk, '호랑이처럼 강한 기운의 별이네. 위기에 강하고 카리스마가 있지만, 몸 다치는 일과 급한 결정은 조심하게.');
    if (SG_GOEGANG.includes(r.dayStem + '-' + r.dayBranch)) add('⚡', '괴강살', '魁罡煞', '살', [1], '우두머리 기질이 강한 별이네. 리더십과 배짱이 크니, 고집만 조금 내려놓으면 큰일을 해내지.');
    // ---- 귀인 더 ----
    const findS = targets => P.map((p, i) => (!p.unknown && targets.includes(p.stem.idx)) ? i : -1).filter(i => i >= 0);
    const mb = P[2].branch.idx, cd = SG_CHEONDEOK[mb];
    add('🙏', '천덕귀인', '天德貴人', '귀인', cd[0] === 's' ? findS([cd[1]]) : findB([cd[1]]), '하늘이 덕을 베풀어주는 귀인이네. 큰일이 닥쳐도 결국 좋게 풀리고, 남을 도운 만큼 복이 돌아오지.');
    add('🌙', '월덕귀인', '月德貴人', '귀인', findS([SG_WOLDEOK[mb]]), '달처럼 은은하게 지켜주는 귀인이네. 성품이 온화해 사람이 따르고, 위기 때 조용히 도움이 들어오지.');
    add('🍀', '복성귀인', '福星貴人', '귀인', findB(SG_BOKSEONG[r.dayStem]), '타고난 복의 별이네. 먹고사는 걱정이 덜하고, 큰 욕심 안 부려도 필요한 만큼은 채워지는 사주지.');
    add('☯️', '태극귀인', '太極貴人', '귀인', findB(SG_TAEGEUK[r.dayStem]), '처음과 끝을 잘 맺는 귀인이네. 한번 시작한 일은 끝을 보고, 나이 들수록 지혜와 복이 깊어지지.');
    add('🎓', '학당귀인', '學堂貴人', '귀인', findB([SG_HAKDANG[r.dayStem]]), '배움의 별이네. 공부·자격증·전문 기술에 운이 따르니, 평생 무언가를 배우는 사람이 크게 되지.');
    add('✒️', '문곡귀인', '文曲貴人', '귀인', findB([SG_MUNGOK[r.dayStem]]), '말과 글로 사람을 움직이는 별이네. 기획·강의·글쓰기처럼 생각을 표현하는 일에서 이름을 얻지.');
    add('👑', '금여록', '金輿祿', '귀인', findB([SG_GEUMYEO[r.dayStem]]), '황금 수레를 탄다는 별이네. 좋은 배우자나 든든한 동반자를 만나 생활이 넉넉해지는 복이 있지.');
    add('🤫', '암록', '暗祿', '귀인', findB([SG_AMROK[r.dayStem]]), '보이지 않는 곳에서 들어오는 재물의 별이네. 생각지 못한 도움이나 숨은 수입이 생기기 쉽지.');
    out.sort((a, b) => (a.kind === '귀인' ? 0 : 1) - (b.kind === '귀인' ? 0 : 1));
    return out;
  }
  /*@report-start — 여기부터 @report-end까지는 서버에서만 쓰는 1닢 리포트 원고예요. 배포할 때 공개 파일에서는 빠지네 */
  const SAL7_JOB = { '도화살': '사람 앞에 서는 일, 홍보·방송·뷰티·예술에서 인기가 실력이 돼요.', '역마살': '출장·무역·여행·운전·해외처럼 움직이는 일에서 기회가 열려요.', '화개살': '연구·종교·상담·예술처럼 깊이 파고드는 일에서 이름을 얻어요.', '홍염살': '사람의 마음을 움직이는 영업·서비스·연예·디자인에 강해요.', '양인살': '경쟁이 센 분야, 스포츠·의료·군경·기술직에서 돌파력이 빛나요.', '백호살': '위기 대응이 필요한 의료·보안·법·현장 관리에서 강점이 돼요.', '괴강살': '조직을 이끄는 리더·창업·관리직에서 큰 힘을 써요.' };
  const SAL7_MS = {
    '도화살': '도화살은 복숭아꽃처럼 사람을 끄는 매력의 별이에요. 가만히 있어도 눈길이 가고, 말 한마디에도 호감을 사는 힘이 있어요. 인기와 사람 복으로 쓰면 큰 무기가 되지만, 인연이 많은 만큼 선을 분명히 지키는 게 중요해요. 내 매력을 일과 관계에 건강하게 쓰면 복이 돼요.',
    '역마살': '역마살은 말을 타고 달리는 별이에요. 한곳에 머물면 답답하고, 움직일 때 운이 트여요. 이사·출장·여행·해외와 인연이 깊고, 새로운 곳에서 기회를 잡는 힘이 커요. 정착이 늦어질 수 있으니, 움직이면서도 돌아올 베이스캠프 하나는 꼭 만들어두세요.',
    '화개살': '화개살은 꽃으로 덮인 지붕이라는 뜻으로, 혼자 깊이 파고드는 별이에요. 예술·종교·학문처럼 정신을 다루는 일에 재능이 있고, 겉으로 화려해 보여도 속은 고독을 즐겨요. 혼자 몰입하는 시간이 곧 충전이니, 내 공간과 취미를 꼭 지켜주세요.',
    '홍염살': '홍염살은 은근하게 끌리는 매력의 별이에요. 화려하게 드러내지 않아도 말투와 분위기만으로 사람 마음을 움직여요. 연애에서는 인기가 많고, 일에서는 설득력과 친화력이 돼요. 내 매력이 오해를 사지 않도록 표현의 선만 잘 지키면 돼요.',
    '양인살': '양인살은 칼처럼 날카로운 추진력의 별이에요. 승부욕과 결단력이 강해 남들이 포기하는 일도 끝까지 밀어붙여요. 다만 급하게 터뜨리면 사람을 다치게 할 수 있으니, 한 박자 쉬고 말하는 습관이 이 별을 복으로 바꿔줘요.',
    '백호살': '백호살은 흰 호랑이처럼 강한 기운의 별이에요. 위기에 강하고 카리스마가 있어 어려운 상황일수록 빛나요. 대신 몸을 다치는 일과 급한 결정은 조심해야 해요. 운동으로 기운을 풀고, 큰 결정은 하루 자고 내리면 좋아요.',
    '괴강살': '괴강살은 우두머리 기질이 강한 별이에요. 배짱과 리더십이 커서 남 밑에 있기보다 앞에서 이끌 때 힘이 나요. 고집이 세다는 말을 들을 수 있으니, 내 생각과 다른 의견도 한 번 들어주면 큰일을 해내는 사람이 돼요.'
  };
  /* ---------- 프리미엄 리포트: 14장 심층 풀이 (상담 리포트 구성) ---------- */
  const UNSEONG = ['장생', '목욕', '관대', '건록', '제왕', '쇠', '병', '사', '묘', '절', '태', '양'];
  const UNSEONG_HJ = ['長生', '沐浴', '冠帶', '建祿', '帝旺', '衰', '病', '死', '墓', '絶', '胎', '養'];
  const UNSEONG_START = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];
  // 십이운성 이름 옆 한자: 쇠(衰)는 오행 금과 헷갈리지 않게 쉬운 말을 붙여요
  // 십이운성 이름 옆에는 한자 대신 사람의 한평생에 빗댄 쉬운 별명을 붙여요
  const UNSEONG_NICK = ['갓 태어난 아기', '처음 씻는 아이', '어른 옷 입은 청년', '첫 월급 받는 직장인', '왕좌에 오른 왕', '노련해진 어른', '쉬어가는 어른', '조용히 생각에 잠긴 할아버지', '곳간을 지키는 때', '다시 태어나기 전 쉼', '엄마 뱃속 아기', '태어날 준비하는 아기'];
  const unHj = u => UNSEONG_NICK[u];
  function unseong(stem, b) { const st = UNSEONG_START[stem]; return stem % 2 === 0 ? (b - st + 12) % 12 : (st - b + 12) % 12; }
  const UNSEONG_DESC = [
    ['막 태어난 아기처럼 새 출발의 기운', '호기심이 많고 사랑받는 힘이 있어요. 새로운 환경에서 금방 자리를 잡고, 주변의 도움을 자연스럽게 끌어와요.'],
    ['처음 몸을 씻는 아이처럼 자유롭고 들뜬 기운', '감수성과 매력이 넘치지만 마음이 자주 바뀌어요. 유행·예술·꾸미는 일에 감각이 좋고, 이성 인기도 있는 편이에요.'],
    ['성인식을 치르는 청년의 기운', '자존심과 의욕이 하늘을 찔러요. 남에게 지기 싫어하고, 경험을 쌓을수록 실력이 빠르게 올라가요.'],
    ['스스로 벌어 먹고사는 직장인의 기운', '자립심이 강하고 성실해요. 내 힘으로 자리를 잡는 타입이라 안정적인 수입과 전문성을 갖추기 좋아요.'],
    ['왕좌에 오른 왕의 기운', '에너지가 정점이라 리더십이 강하고 고집도 세요. 크게 성공할 힘이 있지만 혼자 다 하려다 지칠 수 있어요.'],
    ['정점을 지나 노련해진 기운', '경험이 많은 어른처럼 차분하고 신중해요. 무리하지 않고 실속을 챙기며, 조언자 역할을 잘해요.'],
    ['몸이 약해져 쉬어가는 기운', '마음이 여리고 남의 아픔에 공감을 잘해요. 돌봄·상담·치유 분야에 재능이 있고, 체력 관리가 중요해요.'],
    ['멈춰서 깊이 생각하는 기운', '겉으로는 조용해도 생각이 깊고 정신세계가 풍부해요. 연구·철학·기획처럼 깊이 파고드는 일에 강해요.'],
    ['창고에 저장하는 기운', '모으고 아끼는 힘이 있어요. 겉으로 드러내지 않아도 알차게 쌓아두는 타입이라 말년이 든든해요.'],
    ['끊어지고 다시 시작하는 기운', '변화가 많고 결단이 빨라요. 한 곳에 머무르기보다 새 판을 짜는 힘이 있고, 인생의 전환점이 여러 번 와요.'],
    ['엄마 배 속에 잉태된 기운', '새로운 가능성과 아이디어가 많아요. 순수하고 낙천적이지만, 계획을 현실로 옮기는 데 시간이 걸려요.'],
    ['배 속에서 길러지는 기운', '보살핌을 받고 자라는 복이 있어요. 온화하고 사람을 편하게 해주며, 윗사람·가족의 도움을 많이 받아요.']
  ];
  const SINSAL12 = ['겁살', '재살', '천살', '지살', '년살(도화)', '월살', '망신살', '장성살', '반안살', '역마살', '육해살', '화개살'];
  const SINSAL12_HJ = ['劫煞', '災煞', '天煞', '地煞', '年煞', '月煞', '亡身煞', '將星煞', '攀鞍煞', '驛馬煞', '六害煞', '華蓋煞'];
  const SINSAL12_DESC = [
    '빼앗기거나 빼앗는 기운이에요. 요즘 말로는 “승부욕과 돌파력”. 경쟁이 센 곳에서 힘을 쓰지만, 돈·물건 관리는 꼼꼼히 해야 해요.',
    '갑작스러운 사고·구설을 조심하라는 별이에요. 반대로 위기 대처 능력과 순발력이 뛰어나 응급·보안·법 분야에서 빛나요.',
    '하늘의 뜻, 내 힘으로 어쩔 수 없는 일을 뜻해요. 종교·철학·정신세계에 관심이 많고, 겸손할수록 하늘이 돕는 사주예요.',
    '땅을 밟고 움직이는 별이에요. 이사·이동·새 출발이 잦고, 한곳에 매이지 않을 때 기회가 열려요.',
    '사람을 끄는 매력의 별(도화)이에요. 인기·홍보·영업·예술에 유리하고, 이성 인연이 많은 만큼 선을 지키는 지혜가 필요해요.',
    '달빛처럼 은은하게 고생 뒤에 성장하는 별이에요. 기반이 늦게 잡히는 대신, 한 번 자리 잡으면 오래 가요.',
    '체면을 잃기 쉽다는 별이지만, 요즘에는 “나를 드러내는 용기”예요. 솔직함이 무기가 되지만 말실수는 조심하세요.',
    '장군의 별이에요. 리더십과 책임감이 강해 조직의 중심이 돼요. 자존심이 세니 아랫사람을 품는 연습이 운을 키워요.',
    '말 안장에 오르는 출세의 별이에요. 승진·합격·명예운이 좋고, 안정된 자리에서 꾸준히 올라가요.',
    '말을 타고 달리는 이동의 별(역마)이에요. 출장·해외·여행·무역과 인연이 깊고, 움직일수록 돈과 기회가 따라와요.',
    '가까운 사이에서 오해가 생기기 쉬운 별이에요. 대신 눈치와 감각이 뛰어나 의료·서비스·상담에서 재능을 보여요.',
    '꽃 덮개, 예술과 학문의 별(화개)이에요. 감수성과 깊이가 남다르고, 혼자만의 시간에 재충전해요. 종교·예술·연구와 인연이 있어요.'
  ];
  const SINSAL_JISAL = b => [8, 0, 4].includes(b) ? 8 : [2, 6, 10].includes(b) ? 2 : [5, 9, 1].includes(b) ? 5 : 11;
  function sinsal12(yearB, b) { return (b - (SINSAL_JISAL(yearB) - 3) + 12) % 12; }
  const GWIIN = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [2, 6], [5, 3], [5, 3]];
  const MUNCHANG = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3];
  const CHUNG = [[0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11]];
  const LIUHE = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];
  const POS = [
    { k: '시주', hj: '時柱', area: '자녀 · 아랫사람 · 말년', life: '말년기(60세 이후)' },
    { k: '일주', hj: '日柱', area: '나 자신 · 배우자', life: '중년기(40~60세)' },
    { k: '월주', hj: '月柱', area: '부모 · 형제 · 사회', life: '청년기(20~40세)' },
    { k: '연주', hj: '年柱', area: '조상 · 어린 시절', life: '초년기(0~20세)' }
  ];
  const TG_HJ = { 비견: '比肩', 겁재: '劫財', 식신: '食神', 상관: '傷官', 편재: '偏財', 정재: '正財', 편관: '偏官', 정관: '正官', 편인: '偏印', 정인: '正印' };
  const TG_FULL = {
    비견: '나와 같은 오행, 같은 음양의 글자예요. 형제·친구·동료처럼 “나와 어깨를 나란히 하는 힘”이라 자존심과 독립심을 키워줘요.',
    겁재: '나와 같은 오행이지만 음양이 다른 글자예요. 경쟁자·라이벌의 기운이라 승부욕과 추진력이 강해지고, 재물이 나가기도 쉬워요.',
    식신: '내가 낳는 오행, 같은 음양이에요. 먹고 즐기고 만드는 힘이라 재능·여유·건강·의식주 복을 뜻해요.',
    상관: '내가 낳는 오행, 다른 음양이에요. 말과 표현, 틀을 깨는 창의력이에요. 똑똑하고 재치 있지만 윗사람과 부딪히기 쉬워요.',
    편재: '내가 다스리는 오행, 같은 음양이에요. 크게 벌고 크게 쓰는 돈, 사업·투자·유통의 감각이에요. 남자에게는 아버지·이성 인연도 뜻해요.',
    정재: '내가 다스리는 오행, 다른 음양이에요. 성실하게 모으는 돈, 월급·저축·살림의 감각이에요. 남자에게는 아내 자리예요.',
    편관: '나를 다스리는 오행, 같은 음양이에요. 나를 단련시키는 압박과 시련, 카리스마와 권력이에요. 여자에게는 이성 인연이에요.',
    정관: '나를 다스리는 오행, 다른 음양이에요. 명예·직장·규칙·책임이에요. 반듯한 사회생활을 뜻하고, 여자에게는 남편 자리예요.',
    편인: '나를 낳는 오행, 같은 음양이에요. 독특한 지혜와 직관, 전문 기술과 연구의 힘이에요. 생각이 깊지만 고독해지기 쉬워요.',
    정인: '나를 낳는 오행, 다른 음양이에요. 어머니의 사랑, 배움·자격·문서의 복이에요. 마음이 안정되고 윗사람의 도움을 받아요.'
  };
  // 연애 상태: single 솔로 · dating 연애 중 · married 기혼 · home(안 고름 + 45세 이상: 결혼 시기 대신 가정의 때)
  function loveMode(r) { const v = r.input.love; return ['single', 'dating', 'married'].includes(v) ? v : (r.age >= 45 ? 'home' : 'single'); }
  const TG_NICK = { 비견: '나와 닮은 친구 같은', 겁재: '경쟁심 강한 형제 같은', 식신: '재능과 즐거움을 나누는', 상관: '재치 있는 말솜씨의', 편재: '큰 기회와 돈을 잡는', 정재: '차곡차곡 모으는 살림꾼 같은', 편관: '압박을 이겨내는 강한', 정관: '규칙과 책임을 지키는', 편인: '남다른 아이디어의', 정인: '배우고 보살핌 받는' };
  const TG_AT = {
    비견: ['말년에도 친구·동료와 어울리며 활발하게 지내요. 자녀와는 친구 같은 사이가 돼요.', '배우자와 대등한 관계를 원해요. 서로의 영역을 지켜줄 때 오래 가요.', '사회에서 동료·경쟁자가 많아요. 혼자보다 팀으로 움직일 때 성과가 커요.', '형제나 또래의 영향을 많이 받으며 자랐어요. 일찍 독립심이 생겼어요.'],
    겁재: ['노후 자금은 사람에게 빌려주지 말고 따로 지켜두는 게 좋아요.', '배우자와 주도권 다툼이 생기기 쉬워요. 돈 관리는 함께 투명하게 하세요.', '경쟁이 치열한 곳에서 오히려 힘이 나요. 다만 동업·보증은 신중하게.', '어린 시절 형제 사이 경쟁이 있었거나, 일찍 스스로 챙겨야 했어요.'],
    식신: ['말년 복이 좋은 자리예요. 취미가 일이 되고, 자녀 덕을 볼 수 있어요.', '함께 먹고 웃는 편안한 결혼 생활을 해요. 배우자가 나를 즐겁게 해줘요.', '재능과 손재주로 사회생활을 해요. 전문 기술이 곧 밥그릇이에요.', '어릴 때 먹을 복·사랑 복이 있었어요. 낙천적인 성격의 뿌리예요.'],
    상관: ['말년에도 하고 싶은 말은 하고 사는 자유로운 노후예요. 자녀가 개성이 강해요.', '배우자에게 기대가 높아 잔소리가 늘 수 있어요. 칭찬을 먼저 하면 술술 풀려요.', '틀을 깨는 아이디어로 인정받아요. 윗사람과 부딪히지 않게 말의 온도만 조절하세요.', '어릴 때부터 똑똑하고 말이 빨랐어요. 규칙보다 이유를 먼저 물었을 거예요.'],
    편재: ['말년에 사업·투자로 판을 벌일 수 있어요. 큰돈은 문서로 확실히.', '배우자가 활동적이고 사교적이에요. 함께 여행하고 새로운 걸 해볼수록 좋아요.', '사회에서 돈 흐름을 잘 읽어요. 영업·유통·사업 감각이 좋아요.', '어린 시절 아버지의 영향이 컸거나, 집안 형편에 기복이 있었을 수 있어요.'],
    정재: ['노후가 안정적인 자리예요. 꾸준히 모은 돈이 말년을 지켜줘요.', '알뜰하고 성실한 배우자 인연이에요. 살림이 차곡차곡 불어나요.', '월급처럼 꾸준한 수입 구조가 잘 맞아요. 성실함이 최고의 무기예요.', '어린 시절 비교적 안정된 환경에서 자랐고, 돈 개념이 일찍 생겼어요.'],
    편관: ['말년까지 책임질 일이 많을 수 있어요. 건강 관리를 미리 해두세요.', '카리스마 있는 배우자에게 끌려요. 존중받는 관계인지 꼭 확인하세요.', '압박이 큰 환경에서 단련되며 성장해요. 위기 대응 능력이 남달라요.', '어린 시절 엄격한 환경이었거나 일찍 철이 들었어요.'],
    정관: ['자녀가 반듯하게 자라고, 말년에 명예가 따라와요.', '예의 바르고 책임감 있는 배우자 인연이에요. 결혼운이 안정적이에요.', '조직에서 인정받고 승진하는 자리예요. 공직·대기업과 인연이 깊어요.', '반듯한 집안 분위기에서 자랐어요. 규칙을 잘 지키는 모범생이었을 거예요.'],
    편인: ['말년에 공부·종교·예술 쪽으로 깊어져요. 혼자만의 시간이 보약이에요.', '배우자와 각자의 시간이 꼭 필요해요. 간섭보다 이해가 사랑이에요.', '남들이 안 하는 분야에서 전문가가 돼요. 자격증·연구·기술직이 좋아요.', '어린 시절 생각이 많고 혼자 노는 걸 좋아했어요. 독특한 감수성의 뿌리예요.'],
    정인: ['말년에 자녀·제자에게 존경받아요. 배움을 나누는 노후예요.', '나를 챙겨주는 배우자 인연이에요. 따뜻한 가정을 꾸려요.', '윗사람·스승 덕을 많이 봐요. 공부하고 자격을 갖출수록 길이 열려요.', '어머니의 사랑과 보살핌을 많이 받았어요. 배움 복이 있는 자리예요.']
  };
  // 일간별 심층 성격 [기본, 긍정, 부정, 대인, 업무·학업, 선천 기질]
  const STEM_DEEP = [
    ['갑목(甲木)은 하늘을 향해 곧게 자라는 큰 나무예요. 십간(十干)의 첫 글자라 “시작”과 “우두머리”의 기운을 갖고 있어요. 위로 뻗으려는 성질 때문에 목표가 생기면 돌아가지 않고 정면으로 밀고 나가요.',
      '정직하고 원칙이 분명해요. 약한 사람을 보면 그냥 지나치지 못하는 의협심이 있고, 한번 맡은 일은 책임지고 끝까지 키워내요. 큰 그림을 그리고 사람들을 이끄는 리더의 자질이 타고났어요.',
      '부러질지언정 휘지 않는 성격이라 고집이 세다는 말을 들어요. 자존심이 상하면 관계를 단칼에 정리하기도 하고, 융통성이 부족해 손해를 보기도 해요.',
      '사람을 가리지 않고 넓게 사귀지만, 속마음은 쉽게 보여주지 않아요. 아랫사람을 잘 챙기는 큰형·큰언니 스타일이라 따르는 사람이 많아요.',
      '목표가 분명할 때 집중력이 최고예요. 계획을 세우고 체계적으로 공부하는 편이고, 새로운 분야를 개척하는 데 강해요. 단, 관심 없는 과목은 아예 손을 놓기도 해요.',
      '새싹처럼 성장 욕구가 본능이에요. 정체되면 답답해서 견디지 못하고, 계속 배우고 확장해야 살아 있다고 느껴요.'],
    ['을목(乙木)은 덩굴과 화초, 부드러운 풀이에요. 약해 보이지만 바위틈에서도 꽃을 피우는 끈질긴 생명력이 있어요. 환경에 맞춰 몸을 굽혀 결국 원하는 곳에 닿는 지혜로운 기운이에요.',
      '적응력과 생활력이 뛰어나요. 사람의 마음을 부드럽게 열고, 분위기를 편하게 만드는 재주가 있어요. 섬세하고 손재주가 좋으며, 현실 감각이 뛰어나 실속을 챙겨요.',
      '남의 눈치를 많이 보고, 싫어도 거절을 못 해 속으로 지쳐요. 불안할 때 기댈 곳을 찾다가 의존적으로 보일 수 있고, 질투심이 생기면 오래 마음에 담아둬요.',
      '친화력이 좋아 누구와도 금방 친해져요. 인맥을 엮고 소개하는 능력이 뛰어나서, 사람 덕에 기회를 얻는 경우가 많아요.',
      '꼼꼼하고 성실하게 따라가는 학습 스타일이에요. 실용적인 기술·자격을 익히는 데 강하고, 협업 프로젝트에서 빛나요.',
      '바람이 불면 눕고 그치면 일어나는 풀처럼, 꺾이지 않는 유연함이 타고난 힘이에요.'],
    ['병화(丙火)는 하늘의 태양이에요. 세상을 골고루 비추는 밝고 뜨거운 기운이라, 있는 것만으로 주변이 환해져요. 숨기는 것 없이 드러내고 표현하는 게 본성이에요.',
      '열정적이고 낙천적이에요. 말과 행동이 시원시원하고 사람을 끌어당기는 카리스마가 있어요. 정의감이 강하고 뒤끝이 없어 사람들이 편하게 다가와요.',
      '급하고 화끈해서 감정이 얼굴에 바로 드러나요. 시작은 뜨겁지만 끝맺음이 약할 수 있고, 과시하거나 일을 크게 벌리다 수습이 어려워지기도 해요.',
      '모임의 분위기 메이커예요. 사람을 차별 없이 대하고 베푸는 걸 좋아해요. 다만 무심한 한마디로 상처를 줄 수 있으니 섬세함을 더하면 좋아요.',
      '흥미가 붙으면 폭발적으로 몰입해요. 발표·토론·실습처럼 드러나는 공부에 강하고, 반복 암기는 지루해해요.',
      '태양처럼 “인정받고 빛나고 싶은 욕구”가 타고났어요. 무대가 주어지면 실력 이상을 해내요.'],
    ['정화(丁火)는 촛불, 등불, 별빛이에요. 어둠 속에서 한 사람을 끝까지 비춰주는 따뜻하고 집중된 불이에요. 겉은 잔잔해도 속은 꺼지지 않는 열정이 있어요.',
      '배려심이 깊고 정이 많아요. 한번 마음을 준 사람에게는 끝까지 헌신해요. 섬세한 감각과 집중력이 좋아 예술·기술·연구에서 깊이 있는 결과를 내요.',
      '속으로 끙끙 앓는 타입이라 서운함이 쌓이면 한 번에 터져요. 예민하고 걱정이 많으며, 감정 기복이 겉으로 안 보여 오해를 받기도 해요.',
      '넓게보다 깊게 사귀어요. 소수의 사람과 진한 관계를 맺고, 상대의 마음을 섬세하게 읽어줘서 상담자 역할을 많이 해요.',
      '한 분야를 깊이 파고드는 집중형이에요. 조용한 환경에서 효율이 높고, 세밀한 작업·분석에 강해요.',
      '어둠을 밝히는 등불처럼 “누군가에게 꼭 필요한 사람”이 되고 싶은 마음이 타고났어요.'],
    ['무토(戊土)는 큰 산, 넓은 대지예요. 모든 것을 품고 받쳐주는 듬직한 기운이에요. 쉽게 흔들리지 않고 중심을 지키는 것이 본성이에요.',
      '믿음직하고 포용력이 커요. 말수가 적어도 행동으로 보여주고, 어려울 때 사람들이 결국 찾아오는 버팀목이에요. 신용을 목숨처럼 지켜요.',
      '변화를 싫어하고 결정이 느려요. 한번 정한 건 잘 바꾸지 않아 고지식해 보이고, 속마음을 표현하지 않아 무뚝뚝하다는 말을 들어요.',
      '사람을 넓게 품고 중재를 잘해요. 갈등이 생기면 가운데서 정리하는 역할을 맡고, 오래된 인연을 소중히 여겨요.',
      '느리지만 확실하게 쌓는 타입이에요. 기초를 탄탄히 다지고, 한번 익힌 건 오래 기억해요. 관리·운영 업무에 강해요.',
      '산처럼 “지키고 품는 책임감”이 타고났어요. 내 사람과 내 영역을 지킬 때 가장 힘이 나요.'],
    ['기토(己土)는 논밭, 정원의 흙이에요. 씨앗을 받아 길러내는 부드럽고 비옥한 기운이에요. 꼼꼼하게 가꾸고 알뜰하게 거두는 것이 본성이에요.',
      '세심하고 다정해요. 남을 잘 챙기고 살림·관리 능력이 뛰어나요. 현실적이고 계획적이라 돈과 시간을 알뜰하게 써요.',
      '걱정을 사서 하고 의심이 많아요. 생각이 많아 결정을 미루고, 속마음을 잘 드러내지 않아 답답해 보일 수 있어요.',
      '누구에게나 친절하고 예의 바르지만, 진짜 속을 터놓는 사람은 몇 안 돼요. 돌봐주는 역할에서 관계가 깊어져요.',
      '꼼꼼한 정리와 반복 학습에 강해요. 실무·행정·교육처럼 사람과 일을 함께 길러내는 일에 잘 맞아요.',
      '밭을 일구는 농부처럼 “기르고 가꾸는 정성”이 타고났어요.'],
    ['경금(庚金)은 바위, 원석, 큰 금속이에요. 단단하고 강직한 기운이라 옳고 그름이 분명하고 결단이 빨라요. 다듬어지면 큰 칼이 되는 원석 같은 사주예요.',
      '의리가 있고 시원시원해요. 한번 약속한 건 끝까지 지키고, 위기 앞에서 흔들리지 않아요. 추진력과 실행력이 강해 결과로 말하는 타입이에요.',
      '말이 직설적이라 상처를 주기 쉬워요. 자존심이 강하고 지기 싫어해서 충돌이 생기고, 아니다 싶으면 관계를 칼같이 끊어요.',
      '내 편에게는 끝까지 의리를 지키는 형님·언니 스타일이에요. 다만 내 사람과 남을 확실히 나누는 편이에요.',
      '목표를 정하면 몰아서 해내는 승부사 스타일이에요. 체력·실전·현장 중심의 일에 강하고, 경쟁이 있을수록 성적이 올라요.',
      '금(金)처럼 “맺고 끊는 결단력”이 타고났어요. 화(火)로 단련될수록 큰 그릇이 돼요.'],
    ['신금(辛金)은 보석, 다듬어진 금은이에요. 섬세하고 빛나는 기운이라 미적 감각과 기준이 높아요. 다듬을수록 가치가 올라가는 사주예요.',
      '깔끔하고 세련됐어요. 디테일을 놓치지 않고 완성도가 높아요. 자기 관리가 철저하고 품위를 지켜서 사람들에게 신뢰를 줘요.',
      '예민하고 자존심이 강해 작은 말에도 상처를 받아요. 완벽주의 때문에 스스로를 몰아붙이고, 비판적으로 보일 수 있어요.',
      '첫인상은 차가워 보여도 친해지면 다정해요. 격이 맞는 사람과 오래 가고, 무례한 사람과는 거리를 둬요.',
      '정확하고 꼼꼼한 공부를 해요. 디자인·금융·의료·법처럼 정밀함이 필요한 분야에서 빛나요.',
      '보석처럼 “인정받고 빛나고 싶은 마음”이 타고났어요. 수(水)로 씻어줄 때 더 반짝여요.'],
    ['임수(壬水)는 큰 강, 바다예요. 넓게 흐르며 모든 것을 받아들이는 지혜로운 기운이에요. 머리 회전이 빠르고 스케일이 커요.',
      '지혜롭고 포용력이 넓어요. 상황 판단이 빠르고 아이디어가 풍부해요. 어디든 흘러가 적응하고, 큰 그림을 보는 전략가예요.',
      '생각이 많아 실행이 늦거나, 이것저것 벌려 마무리가 약할 수 있어요. 속을 알 수 없다는 말을 듣고, 자유를 너무 좋아해 구속을 못 견뎌요.',
      '사람을 가리지 않고 넓게 사귀어요. 정보와 사람을 연결하는 허브 역할을 잘하고, 대화가 재미있어요.',
      '이해력이 빨라 벼락치기에도 강해요. 기획·전략·무역·IT처럼 넓은 흐름을 다루는 일에 잘 맞아요.',
      '바다처럼 “넓은 세상으로 흐르려는 욕구”가 타고났어요. 여행과 새로운 경험이 운을 키워요.'],
    ['계수(癸水)는 이슬, 빗물, 샘물이에요. 조용히 스며들어 생명을 적시는 섬세한 기운이에요. 감수성이 깊고 직감이 뛰어나요.',
      '배려심 깊고 눈치가 빨라요. 말하지 않아도 상대의 마음을 먼저 알아채고, 부드럽게 사람을 감싸요. 아이디어와 상상력이 풍부해요.',
      '불안과 걱정이 많아 혼자 상상하며 지쳐요. 우유부단해 보일 수 있고, 서운한 마음을 표현하지 않아 쌓아두는 편이에요.',
      '조용하지만 한번 친해지면 깊이 마음을 나눠요. 상대의 이야기를 잘 들어줘서 고민 상담을 많이 받아요.',
      '꾸준히 스며드는 공부를 해요. 연구·상담·예술·기획처럼 감각과 깊이가 필요한 분야에 잘 맞아요.',
      '빗물처럼 “조용히 세상을 적시는 섬세함”이 타고났어요. 충분한 잠과 휴식이 최고의 보약이에요.']
  ];
  const BRANCH_DESC = [['자수(子水)', '밤의 물처럼 지혜와 비밀'], ['축토(丑土)', '얼어붙은 땅처럼 인내와 저장'], ['인목(寅木)', '큰 나무처럼 시작과 용기'], ['묘목(卯木)', '꽃과 풀처럼 성장과 매력'], ['진토(辰土)', '비 머금은 땅처럼 변화와 포부'], ['사화(巳火)', '불처럼 열정과 재치'], ['오화(午火)', '정오의 태양처럼 활력과 표현'], ['미토(未土)', '뜨거운 땅처럼 끈기와 정'], ['신금(申金)', '단단한 금속처럼 실행과 기술'], ['유금(酉金)', '보석처럼 섬세함과 완성'], ['술토(戌土)', '마른 땅처럼 의리와 신념'], ['해수(亥水)', '바다처럼 포용과 직관']];
  const GROUP_SHORT = ['독립·주도형', '표현·창작형', '사업·재물형', '조직·관리형', '전문·지식형'];
  const GROUP_OF = { 비견: 0, 겁재: 0, 식신: 1, 상관: 1, 편재: 2, 정재: 2, 편관: 3, 정관: 3, 편인: 4, 정인: 4 };
  const GROUP_NAME = ['비겁(比劫)', '식상(食傷)', '재성(財星)', '관성(官星)', '인성(印星)'];
  const GROUP_MONEY = ['내 힘으로 버는 돈이에요. 남과 나누거나 경쟁하며 들어오니, 동업·보증은 조심해야 해요.', '재능과 기술이 돈이 되는 기운이에요. 콘텐츠·서비스·손재주로 수입이 생겨요.', '돈 그 자체의 기운이에요. 재물 감각이 좋고 돈 흐름이 직접 들어와요.', '직장·명예를 통해 돈이 들어오는 기운이에요. 월급·직함이 재산을 지켜줘요.', '문서·자격·부동산으로 돈이 지켜지는 기운이에요. 계약과 공부가 재물로 이어져요.'];
  const GROUP_JOB = ['독립·자영업·프리랜서, 스포츠·영업처럼 내가 주도하는 일', '강사·작가·크리에이터·요리·디자인처럼 표현하고 만드는 일', '사업·금융·유통·부동산·영업처럼 돈을 굴리는 일', '공무원·대기업·법·군경·관리직처럼 조직과 규칙 안에서 오르는 일', '교육·연구·상담·의료·자격 기반 전문직처럼 지식을 쓰는 일'];
  const EL_ORGAN = ['간·담낭, 눈, 근육·힘줄, 목과 어깨', '심장·소장, 혈관·혈압, 수면, 눈의 충혈', '위장·비장, 소화기, 피부 트러블, 입술', '폐·대장, 기관지, 피부 건조, 코', '신장·방광, 허리, 생식기, 귀, 몸의 냉기'];
  const EL_CARE = ['스트레칭과 숲길 산책, 눈 휴식, 신맛 나는 과일과 푸른 채소', '하루 20분 햇볕, 유산소 운동, 늦게 자지 않기, 쓴맛 나는 차', '규칙적인 식사 시간, 맨발 걷기, 단맛은 적당히, 뿌리채소와 잡곡', '깊은 호흡과 가습, 매운맛은 적당히, 무·배·도라지', '따뜻한 물 자주 마시기, 반신욕, 허리 근력 운동, 검은콩·해조류'];
  const TG_YEAR = {
    비견: '내 편이 늘고 독립심이 커지는 해예요. 혼자보다 동료와 손잡을 때 성과가 나요.',
    겁재: '경쟁이 붙고 지출이 늘지만 추진력은 최고예요. 큰돈 거래는 문서로 남기세요.',
    식신: '먹을 복·놀 복이 들어와요. 새 취미나 부업을 시작하기 좋고 몸과 마음이 편안해요.',
    상관: '아이디어와 말이 터지는 해예요. 이름을 알리기 좋지만 윗사람과 말다툼은 조심하세요.',
    편재: '돈이 크게 움직이는 해예요. 사업·투자 기회가 오지만 욕심을 줄여야 남아요.',
    정재: '수입이 안정되고 자산이 쌓이는 해예요. 저축·대출 정리·내 집 계획에 좋아요.',
    편관: '책임과 압박이 커지는 해예요. 버티면 자리가 올라가니 건강을 먼저 챙기세요.',
    정관: '승진·합격·결혼 같은 공식적인 좋은 일이 생기기 쉬운 해예요.',
    편인: '공부·자격증·이직 고민이 많아지는 해예요. 직감이 잘 맞으니 메모해두세요.',
    정인: '귀인이 나타나고 문서·계약운이 좋은 해예요. 배우고 준비하면 결실이 와요.'
  };


  /* ---------- 상세판 원고: 십성 10종 · 신살 12종 · 대운 10종 ---------- */
  const TG_MS = {
    비견: '비견(比肩)은 “어깨를 나란히 하는 사람”이라는 뜻이에요. 나와 같은 오행, 같은 음양이라 거울 속의 나처럼 닮은 기운이에요. 비견이 있는 사람은 자존심이 강하고, 남에게 기대기보다 스스로 해내려는 마음이 커요. 형제·친구·동료 운을 뜻해서, 함께 뛰는 사람이 있을 때 힘이 두 배가 돼요. 다만 비견이 많으면 고집이 세지고, 내 몫을 나눠야 하는 일이 생기기 쉬워요. 공동 투자나 돈 거래에서 손해를 보지 않도록 처음부터 몫을 분명히 나눠두는 것이 중요해요. 비견을 잘 쓰는 법은 “경쟁자”가 아니라 “동료”를 만드는 거예요. 같은 목표를 가진 사람들과 팀을 이루면, 혼자서는 닿지 못할 곳까지 갈 수 있어요.',
    겁재: '겁재(劫財)는 “재물을 빼앗는다”는 무서운 이름을 가졌지만, 요즘 말로는 “승부욕과 돌파력”이에요. 나와 같은 오행이지만 음양이 달라서, 나를 자극하는 라이벌 같은 기운이에요. 겁재가 있는 사람은 경쟁이 붙으면 오히려 힘이 나고, 남들이 포기하는 상황에서 밀어붙이는 배짱이 있어요. 영업, 스포츠, 창업처럼 승부가 분명한 곳에서 크게 성공하는 경우가 많아요. 다만 돈이 들어오는 만큼 나가기도 쉬워서, 충동적인 지출과 동업·보증은 특히 조심해야 해요. 겁재를 잘 쓰는 법은 “목표를 분명히 정하는 것”이에요. 승부욕이 향할 과녁이 있으면 그 에너지가 엄청난 성과로 바뀌지만, 과녁이 없으면 사람과의 다툼으로 새어나가요.',
    식신: '식신(食神)은 “먹을 복을 주는 신”이라는 뜻이에요. 내가 낳는 기운이라 재능, 표현, 여유, 건강을 상징해요. 식신이 있는 사람은 좋아하는 일을 할 때 저절로 실력이 늘고, 먹고 사는 걱정을 재능으로 풀어가는 복이 있어요. 성격이 낙천적이고 너그러워서 주변 사람을 편안하게 해주고, 요리·예술·교육·서비스처럼 무언가를 만들어 나누는 일에 소질이 있어요. 여성에게는 자녀 복을 뜻하기도 해요. 다만 식신이 많으면 편한 것만 찾다가 도전을 미루거나, 먹는 것으로 스트레스를 풀어 체중이 늘 수 있어요. 식신을 잘 쓰는 법은 “취미를 기록하는 것”이에요. 즐겁게 하는 일을 꾸준히 쌓아두면 그것이 결국 나만의 직업이자 수입원이 돼요.',
    상관: '상관(傷官)은 “관을 다치게 한다”는 뜻으로, 규칙과 권위에 질문을 던지는 기운이에요. 내가 낳는 기운 중 음양이 다른 것이라 식신보다 더 날카롭고 화려해요. 상관이 있는 사람은 말솜씨와 아이디어가 뛰어나고, “이건 왜 이렇게 해야 하지?”라는 질문으로 세상을 바꾸는 힘이 있어요. 강의, 방송, 마케팅, 예술, 창업처럼 나를 드러내는 일에서 크게 빛나요. 다만 윗사람이나 조직의 규칙과 부딪히기 쉽고, 말 한마디로 손해를 보는 일이 생길 수 있어요. 상관을 잘 쓰는 법은 “비판을 제안으로 바꾸는 것”이에요. 불만을 말하는 대신 더 좋은 방법을 내놓으면, 같은 날카로움이 최고의 경쟁력으로 인정받아요.',
    편재: '편재(偏財)는 “크게 움직이는 돈”이라는 뜻이에요. 내가 다스리는 기운 중 음양이 같은 것이라 사업, 투자, 유통처럼 판이 큰 재물을 뜻해요. 편재가 있는 사람은 기회를 알아보는 눈이 빠르고, 사람을 모으고 판을 벌이는 데 재능이 있어요. 씀씀이도 크고 베풀기도 좋아해서 주변에 사람이 많아요. 남성에게는 아버지와 이성 인연을 뜻하기도 해요. 다만 들어오는 만큼 나가기도 쉬워서, 벌인 일이 많을수록 관리가 핵심이에요. 투자 한도와 손절 기준을 미리 정해두지 않으면 한 번에 크게 잃을 수 있어요. 편재를 잘 쓰는 법은 “벌이는 사람과 지키는 사람을 나누는 것”이에요. 꼼꼼한 파트너나 자동 저축 구조를 곁에 두면 편재의 큰 그릇이 진짜 부(富)로 쌓여요.',
    정재: '정재(正財)는 “바르게 들어오는 돈”이라는 뜻이에요. 내가 다스리는 기운 중 음양이 다른 것이라 월급, 저축, 꾸준한 수입처럼 안정적인 재물을 뜻해요. 정재가 있는 사람은 계획적이고 성실해서 차곡차곡 모으는 힘이 있어요. 약속과 신용을 중요하게 여겨서 주변의 믿음을 얻고, 살림과 관리 능력이 뛰어나요. 남성에게는 아내 인연을 뜻하기도 해요. 다만 정재가 강하면 안정을 지키느라 꼭 필요한 모험까지 피하게 되고, 돈 문제에 예민해 쩨쩨하다는 오해를 받기도 해요. 정재를 잘 쓰는 법은 “안정 위에 작은 도전을 얹는 것”이에요. 생활비는 지키되 수입의 일부를 배움이나 작은 투자에 쓰면, 꾸준함이 복리처럼 불어나요.',
    편관: '편관(偏官)은 “나를 거칠게 다스리는 힘”이라는 뜻이에요. 나를 누르는 기운 중 음양이 같은 것이라 압박, 시련, 책임, 그리고 그것을 이겨내는 카리스마를 뜻해요. 편관이 있는 사람은 위기에서 오히려 침착해지고, 어려운 일을 맡을수록 능력이 드러나요. 군인, 경찰, 의료, 법, 스포츠처럼 강한 규율과 결단이 필요한 분야에서 크게 성공할 수 있어요. 여성에게는 강하고 개성 있는 이성 인연을 뜻해요. 다만 편관이 강하면 늘 긴장 상태라 스트레스가 몸으로 먼저 오기 쉬워요. 편관을 잘 쓰는 법은 “압박을 목표로 바꾸는 것”이에요. 막연한 부담 대신 이겨낼 과제를 분명히 정하면, 시련이 곧 나를 키우는 훈련이 돼요.',
    정관: '정관(正官)은 “나를 바르게 다스리는 힘”이라는 뜻이에요. 나를 누르는 기운 중 음양이 다른 것이라 명예, 직장, 규칙, 신뢰를 뜻해요. 정관이 있는 사람은 반듯하고 책임감이 강해서 조직에서 인정받고, 약속을 지키는 사람이라는 평판을 얻어요. 공무원, 대기업, 교육, 관리직처럼 체계 안에서 차근차근 오르는 길이 잘 맞아요. 여성에게는 남편 인연을 뜻하기도 해요. 다만 정관이 강하면 남의 시선과 체면을 너무 신경 써서, 정작 내가 원하는 것을 뒤로 미루기 쉬워요. 정관을 잘 쓰는 법은 “나만의 기준을 세우는 것”이에요. 남의 기대가 아니라 내가 지키고 싶은 원칙을 정하면, 정관은 나를 묶는 틀이 아니라 나를 높여주는 사다리가 돼요.',
    편인: '편인(偏印)은 “치우친 도움”이라는 뜻으로, 남다른 직관과 특별한 지식을 상징해요. 나를 낳아주는 기운 중 음양이 같은 것이라 정통 공부보다 독특한 분야, 예술, 철학, 기술, 역학 같은 곳에 끌려요. 편인이 있는 사람은 남들이 못 보는 것을 알아채는 안테나가 있어서, 아이디어가 남다르고 혼자 깊이 파고드는 힘이 있어요. 다만 편인이 강하면 생각과 의심이 많아지고, 시작은 늦고 끝은 흐지부지되기 쉬워요. 식신의 여유를 가로막는 기운이라 먹는 것이나 즐거움을 놓치기도 해요. 편인을 잘 쓰는 법은 “한 분야를 정해 끝까지 파는 것”이에요. 흩어진 호기심을 하나로 모으면, 아무도 따라올 수 없는 전문가가 돼요.',
    정인: '정인(正印)은 “바른 도움”이라는 뜻으로, 어머니의 사랑, 배움, 문서, 자격을 상징해요. 나를 낳아주는 기운 중 음양이 다른 것이라 따뜻하고 안정적인 후원을 뜻해요. 정인이 있는 사람은 배우는 것을 좋아하고 이해력이 빨라서, 시험·자격증·학위에서 좋은 결과를 얻기 쉬워요. 윗사람과 스승의 도움을 잘 받고, 사람을 품어주는 넉넉한 마음이 있어요. 부동산이나 계약 같은 문서 운도 좋은 편이에요. 다만 정인이 강하면 도움받는 데 익숙해져 스스로 결정하는 힘이 약해지고, 생각만 하다 행동이 늦어질 수 있어요. 정인을 잘 쓰는 법은 “배운 것을 나누는 것”이에요. 받은 지식과 사랑을 가르치고 전하는 순간, 정인은 나를 지키는 방패이자 수입원이 돼요.'
  };
  const SINSAL_MS = [
    '겁살(劫煞)은 빼앗거나 빼앗기는 기운이라는 뜻이지만, 요즘 말로는 “승부욕과 돌파력”이에요. 겁살이 있는 사람은 위기 상황에서 주저하지 않고 뛰어드는 용기가 있어서, 경쟁이 치열한 곳에서 오히려 두각을 나타내요. 영업, 스포츠, 창업처럼 결과로 말하는 분야와 잘 맞아요. 다만 물건이나 돈을 잃어버리기 쉽고, 갑작스러운 손실이 생길 수 있어요. 지갑, 통장, 계약서 같은 중요한 것은 늘 두 번 확인하는 습관이 겁살을 복으로 바꿔줘요.',
    '재살(災煞)은 갑작스러운 재난을 조심하라는 별이지만, 뒤집어 보면 “위기 대처 능력”이에요. 재살이 있는 사람은 순발력이 뛰어나고, 남들이 당황할 때 침착하게 상황을 수습해요. 그래서 응급, 보안, 법, 의료처럼 위기를 다루는 일에서 빛나요. 다만 구설이나 법적 문제, 사고에 휘말리지 않도록 조심해야 해요. 운전할 때 서두르지 않고, 말과 글을 남길 때 한 번 더 생각하는 습관이 재살을 지켜주는 가장 좋은 부적이에요.',
    '천살(天煞)은 하늘의 뜻, 내 힘으로 어쩔 수 없는 일을 뜻해요. 천살이 있는 사람은 정신세계에 관심이 많고, 종교·철학·명상·상담처럼 마음을 다루는 분야에 깊은 인연이 있어요. 눈에 보이지 않는 흐름을 읽는 감각도 남달라요. 다만 내 뜻대로 되지 않는 일에 집착하면 크게 지칠 수 있어요. 천살을 잘 쓰는 법은 “겸손”이에요. 할 수 있는 일에 최선을 다하고 결과는 하늘에 맡기는 마음을 가질 때, 오히려 하늘이 돕는 일이 자주 생겨요.',
    '지살(地煞)은 땅 위를 움직이는 기운으로, 이동과 변화를 뜻해요. 지살이 있는 사람은 한곳에 머무르기보다 새로운 곳으로 움직일 때 운이 열려요. 이사, 이직, 출장, 유학 같은 변화가 인생의 전환점이 되는 경우가 많아요. 현장 업무나 영업, 여행, 운송처럼 발로 뛰는 일과도 잘 맞아요. 다만 너무 자주 옮겨 다니면 쌓이는 것이 없을 수 있어요. 지살을 잘 쓰는 법은 “움직이되 뿌리를 하나 남기는 것”이에요. 자리는 바뀌어도 이어가는 일과 사람이 있으면 변화가 곧 성장이 돼요.',
    '년살(年煞)은 도화살(桃花煞)이라고도 불리는 인기와 매력의 별이에요. 년살이 있는 사람은 사람을 끌어당기는 분위기가 있고, 외모나 말투, 감각에서 매력이 묻어나요. 홍보, 마케팅, 뷰티, 엔터테인먼트, 서비스처럼 사람의 마음을 얻는 일에서 크게 빛나요. 다만 이성 문제가 복잡해지거나, 인기에 취해 실속을 놓칠 수 있어요. 도화를 잘 쓰는 법은 “매력을 일에 쓰는 것”이에요. 개인적인 인기보다 브랜드와 콘텐츠에 매력을 담으면, 그것이 오래가는 자산이 돼요.',
    '월살(月煞)은 마른 땅에 뿌린 씨앗처럼 결과가 늦게 나오는 기운이에요. 월살이 있는 사람은 노력에 비해 결과가 더디게 느껴질 때가 많지만, 대신 한번 자리를 잡으면 아주 오래가요. 전문직, 연구, 기술처럼 시간이 쌓일수록 가치가 커지는 일과 잘 맞아요. 다만 조급해서 중간에 포기하면 월살의 힘을 쓰지 못해요. 월살을 잘 쓰는 법은 “3년을 기준으로 보는 것”이에요. 당장의 결과보다 3년 뒤의 나를 그리며 꾸준히 쌓으면, 늦게 핀 꽃이 가장 오래 향기를 내요.',
    '망신살(亡身煞)은 체면을 잃을 수 있다는 뜻이지만, 뒤집으면 “나를 드러내는 힘”이에요. 망신살이 있는 사람은 숨기는 게 서툴고 솔직해서, 오히려 사람들 앞에 나설 때 매력이 살아나요. 방송, 유튜브, 강연, 영업처럼 나를 보여주는 일과 의외로 잘 맞아요. 다만 술자리나 감정적인 순간에 실수하면 소문이 크게 날 수 있어요. 망신살을 잘 쓰는 법은 “준비된 노출”이에요. 계획한 무대에서 나를 보여주면 망신이 아니라 명성이 되고, 즉흥적인 노출은 줄일수록 좋아요.',
    '장성살(將星煞)은 장군의 별이라는 뜻으로, 리더십과 권위를 상징해요. 장성살이 있는 사람은 자연스럽게 무리의 중심이 되고, 사람들을 이끌고 책임지는 자리에 오르기 쉬워요. 조직의 리더, 관리자, 팀장, 사업가 역할에서 빛나요. 다만 기운이 강해서 고집이 세고, 내 말이 곧 법이 되려 할 수 있어요. 장성살을 잘 쓰는 법은 “따르는 사람을 키우는 것”이에요. 혼자 앞서가는 장군보다 부하를 아끼는 장군이 더 큰 전쟁에서 이기듯, 사람을 챙길수록 자리가 단단해져요.',
    '반안살(攀鞍煞)은 말안장에 오른다는 뜻으로, 승진과 출세를 상징해요. 반안살이 있는 사람은 차근차근 계단을 오르듯 지위가 올라가고, 윗사람의 인정을 받아 기회를 얻어요. 승진 체계가 분명한 조직, 자격과 경력이 쌓이는 분야에서 특히 좋아요. 품위와 안정감이 있어서 주변에서 믿고 맡기는 경우가 많아요. 다만 편안함에 안주하면 성장이 멈출 수 있어요. 반안살을 잘 쓰는 법은 “다음 계단을 미리 보는 것”이에요. 지금 자리에서 다음 자리에 필요한 능력을 하나씩 준비하면, 말안장 위에서 더 멀리 달려가요.',
    '역마살(驛馬煞)은 역참의 말처럼 멀리 움직이는 기운이에요. 역마살이 있는 사람은 해외, 여행, 무역, 운송, 출장처럼 넓은 세상과 연결될 때 운이 크게 열려요. 고향을 떠나 성공하거나, 이동이 많은 일에서 돈을 버는 경우가 많아요. 다만 마음이 늘 밖을 향해 있어서 한곳에 정착하기 어렵고, 가정에 소홀해질 수 있어요. 역마를 잘 쓰는 법은 “움직임을 일로 만드는 것”이에요. 떠도는 대신 목적이 있는 이동을 하면, 역마는 방랑이 아니라 기회를 실어 나르는 말이 돼요.',
    '육해살(六害煞)은 여섯 가지 해로움이라는 뜻이지만, 실제로는 “섬세한 감각과 돌봄의 힘”이에요. 육해살이 있는 사람은 다른 사람의 아픔과 불편함을 잘 알아채서, 의료, 간호, 상담, 고객 서비스처럼 사람을 돌보는 일에서 크게 빛나요. 다만 내 몸도 예민해서 잔병치레가 있거나, 남의 일에 신경 쓰다 정작 나를 놓치기 쉬워요. 육해살을 잘 쓰는 법은 “나를 먼저 돌보는 것”이에요. 내 컨디션을 챙기는 습관이 있어야 남을 돌보는 힘도 오래가요.',
    '화개살(華蓋煞)은 꽃으로 덮은 지붕이라는 뜻으로, 예술과 학문, 종교의 별이에요. 화개살이 있는 사람은 혼자 깊이 파고드는 시간을 즐기고, 예술·디자인·연구·교육·철학처럼 깊이가 필요한 분야에서 남다른 성과를 내요. 감수성이 풍부하고 고독을 견디는 힘도 있어요. 다만 혼자만의 세계에 너무 빠지면 외로움이 깊어질 수 있어요. 화개를 잘 쓰는 법은 “깊이를 나누는 것”이에요. 혼자 쌓은 지식과 감각을 글이나 작품, 강의로 나누면, 고독이 명성으로 바뀌어요.'
  ];
  const DAEUN_MS = {
    비견: '비견 대운은 “내 힘으로 서는 10년”이에요. 독립심이 커지고, 남의 밑에서 일하기보다 내 판을 짜고 싶은 마음이 강해져요. 창업, 독립, 프리랜서 전환을 고민하게 되는 시기예요. 같은 뜻을 가진 동료와 친구가 늘어나 든든하지만, 그만큼 경쟁자도 함께 늘어나요. 이 시기에는 혼자 모든 걸 결정하기보다 믿을 만한 동료와 손잡을 때 성과가 커요. 돈은 나눠야 할 일이 생기기 쉬우니, 공동 투자나 보증은 신중하게 하세요.',
    겁재: '겁재 대운은 “경쟁 속에서 크는 10년”이에요. 승부를 걸어야 할 일이 많아지고, 추진력과 배짱이 최고조에 올라요. 남들이 망설이는 기회를 과감하게 잡아서 큰 성과를 낼 수 있는 시기예요. 다만 돈이 들어오는 만큼 나가기도 쉬워서, 충동적인 투자나 지출, 동업과 보증은 특히 조심해야 해요. 이 시기에는 “지키는 통장”을 따로 만들어 두는 것이 핵심 전략이에요. 경쟁은 즐기되, 가까운 사람과의 돈 문제는 문서로 분명히 하세요.',
    식신: '식신 대운은 “재능이 꽃피는 10년”이에요. 하고 싶은 일을 하며 먹고사는 길이 열리고, 취미가 일이 되기도 해요. 몸과 마음이 넉넉해지고, 먹을 복과 즐길 복이 함께 들어와요. 새로운 기술을 배우거나 콘텐츠를 만들어 나누기 좋은 시기예요. 여성에게는 자녀와의 인연이 깊어지는 시기이기도 해요. 다만 편안함에 안주해 도전을 미루면 기회가 그냥 지나갈 수 있어요. 이 시기에는 좋아하는 일 하나를 꾸준히 기록하고 쌓아서 나만의 브랜드로 만드세요.',
    상관: '상관 대운은 “틀을 깨고 나를 드러내는 10년”이에요. 아이디어가 넘치고 표현력이 폭발해서, 말과 글, 창작, 강의에서 크게 주목받을 수 있어요. 기존 방식에 답답함을 느끼고 새로운 길을 찾게 되는 시기예요. 다만 윗사람이나 조직과 부딪히기 쉽고, 말 한마디로 구설에 오를 수 있어요. 이 시기에는 불만을 터뜨리기보다 더 좋은 대안을 제시하는 방식으로 날카로움을 쓰세요. 이직이나 독립을 결정할 때는 감정이 가라앉은 뒤에 하는 게 좋아요.',
    편재: '편재 대운은 “큰돈이 오가는 10년”이에요. 사업, 투자, 부업처럼 판을 크게 벌릴 기회가 많아지고, 사람과 돈이 활발하게 움직여요. 활동 범위가 넓어지고 해외나 새로운 시장과 인연이 생기기도 해요. 남성에게는 이성 인연이 활발해지는 시기예요. 다만 벌이는 일이 많을수록 관리가 어려워져서, 한 번에 크게 잃을 위험도 있어요. 이 시기에는 투자 한도와 손절 기준을 먼저 정하고, 꼼꼼한 파트너와 함께 움직이는 것이 핵심 전략이에요.',
    정재: '정재 대운은 “차곡차곡 쌓이는 10년”이에요. 수입이 안정되고, 저축과 자산이 꾸준히 불어나는 시기예요. 성실하게 일한 만큼 보상이 확실하게 돌아오고, 집이나 생활 기반을 다지기 좋아요. 남성에게는 결혼이나 배우자와 관련된 좋은 일이 생기기 쉬워요. 다만 안정을 지키느라 꼭 필요한 변화를 미루면 다음 대운에서 뒤처질 수 있어요. 이 시기에는 기반을 단단히 하되, 수입의 일부를 배움과 새로운 준비에 투자하세요.',
    편관: '편관 대운은 “시련을 이겨내며 강해지는 10년”이에요. 책임이 무거운 일이 맡겨지고, 압박과 경쟁 속에서 실력을 증명해야 하는 상황이 많아요. 힘들지만 이 시기를 잘 넘기면 권위와 카리스마가 생겨 한 단계 높은 자리에 올라요. 여성에게는 강한 인연이 들어오는 시기이기도 해요. 다만 스트레스가 몸으로 먼저 오기 쉬우니 건강검진과 휴식을 꼭 챙기세요. 이 시기에는 무리하게 모든 걸 떠안기보다, 이겨낼 과제를 분명히 정하고 하나씩 해결하는 것이 핵심이에요.',
    정관: '정관 대운은 “인정받고 자리 잡는 10년”이에요. 승진, 합격, 계약처럼 사회적으로 인정받는 일이 생기고, 명예와 신뢰가 쌓여요. 체계 있는 조직에서 차근차근 오르기 좋고, 공적인 일과 인연이 깊어져요. 여성에게는 결혼이나 배우자와 관련된 좋은 일이 생기기 쉬워요. 다만 남의 시선과 체면에 너무 신경 쓰면 지칠 수 있어요. 이 시기에는 평판을 관리하고 약속을 지키는 것이 가장 큰 재산이 돼요. 자격증이나 승진 시험에 도전하기 좋은 때예요.',
    편인: '편인 대운은 “깊이 파고드는 10년”이에요. 남다른 공부, 전문 기술, 예술, 철학처럼 한 분야를 깊게 파고 싶은 마음이 커져요. 직관이 예리해지고, 혼자 생각하는 시간에서 좋은 아이디어가 나와요. 다만 생각과 걱정이 많아지고, 사람들과 거리를 두게 되어 외로움을 느낄 수 있어요. 이 시기에는 흩어진 관심을 하나로 모아 전문가가 되는 것이 핵심 전략이에요. 혼자만의 시간도 좋지만, 배운 것을 나눌 수 있는 작은 모임을 하나 만들어두세요.',
    정인: '정인 대운은 “배우고 도움받는 10년”이에요. 공부와 자격, 문서 운이 좋아서 시험, 학위, 계약, 부동산에서 좋은 결과를 얻기 쉬워요. 윗사람과 스승, 귀인의 도움이 자연스럽게 들어와요. 마음이 안정되고 주변의 사랑을 많이 받는 시기예요. 다만 도움에 익숙해져 스스로 결정하는 힘이 약해질 수 있어요. 이 시기에는 배운 것을 바탕으로 내 이름의 결과물을 하나 만드는 것이 핵심이에요. 받은 만큼 나누면 다음 대운에서 그것이 큰 자산이 돼요.'
  };


  const MATCH_MS = [
    '목(木) 일간은 쭉쭉 자라고 싶은 사람이라, 나를 키워주는 수(水) 기운의 사람과 만나면 마음이 편안해져요. 수 일간 상대는 내 고민을 조용히 들어주고, 내가 지칠 때 다시 일어설 힘을 줘요. 화(火) 일간 상대와는 함께 있으면 즐겁고 내 재능이 밖으로 드러나지만, 내가 많이 맞춰주느라 지칠 수 있어요. 토(土) 일간 상대는 현실적인 안정감을 주는 인연이라 결혼 상대로 좋은 편이에요. 금(金) 일간 상대는 나를 다듬어주는 사람이라 처음에는 부딪히지만, 서로 존중하면 나를 크게 성장시켜요. 궁합에서 가장 중요한 건 “서로의 빈칸을 채워주는가”예요.',
    '화(火) 일간은 환하게 빛나고 싶은 사람이라, 나를 지펴주는 목(木) 기운의 사람과 만나면 힘이 나요. 목 일간 상대는 내 열정을 응원하고 아이디어를 더해줘요. 토(土) 일간 상대와는 편안하고 든든하지만, 내가 늘 먼저 챙겨야 해서 서운할 때가 있어요. 금(金) 일간 상대는 현실적인 결실을 함께 만드는 인연이라 함께 돈을 모으고 목표를 이루기 좋아요. 수(水) 일간 상대는 뜨거운 나를 식혀주는 사람이라 다툼도 있지만, 감정 조절을 배우게 해주는 귀한 인연이에요. 서로의 속도를 맞추는 것이 화 일간 궁합의 열쇠예요.',
    '토(土) 일간은 묵묵히 품어주는 사람이라, 나를 따뜻하게 데워주는 화(火) 기운의 사람과 만나면 마음이 녹아요. 화 일간 상대는 무뚝뚝한 나를 웃게 하고 표현하게 해줘요. 금(金) 일간 상대와는 함께 무언가를 이뤄내는 재미가 있지만, 내가 많이 내어줘야 해서 지칠 수 있어요. 수(水) 일간 상대는 현실적인 재물과 기회를 함께 만드는 인연이에요. 목(木) 일간 상대는 나를 흔들어 깨우는 사람이라 처음엔 부담스럽지만, 고여 있던 나를 움직이게 해줘요. 토 일간은 참다가 한 번에 터지기 쉬우니, 작은 서운함을 그때그때 말하는 것이 궁합을 지키는 비결이에요.',
    '금(金) 일간은 분명하고 단단한 사람이라, 나를 받쳐주는 토(土) 기운의 사람과 만나면 안정감을 느껴요. 토 일간 상대는 날카로운 나를 감싸주고 믿어줘요. 수(水) 일간 상대와는 대화가 잘 통하고 내 생각이 부드럽게 흘러나오지만, 내가 많이 맞춰줘야 할 때가 있어요. 목(木) 일간 상대는 함께 현실적인 결실을 만드는 인연이라 일과 돈에서 좋은 짝이 돼요. 화(火) 일간 상대는 나를 녹여 다듬는 사람이라 부딪힘이 있지만, 나를 더 빛나는 보석으로 만들어줘요. 옳고 그름보다 마음을 먼저 보는 연습이 금 일간 궁합의 열쇠예요.',
    '수(水) 일간은 깊고 유연한 사람이라, 나를 채워주는 금(金) 기운의 사람과 만나면 마음이 든든해져요. 금 일간 상대는 흔들리는 나를 붙잡아주고 방향을 잡아줘요. 목(木) 일간 상대와는 함께 꿈을 키우는 재미가 있지만, 내가 계속 내어주느라 마를 수 있어요. 화(火) 일간 상대는 현실적인 기회와 재물을 함께 만드는 인연이라 활기찬 관계가 돼요. 토(土) 일간 상대는 넘치는 나를 막아주는 사람이라 답답할 때도 있지만, 흩어지는 나를 한곳에 모아줘요. 속마음을 숨기지 말고 말로 꺼내는 것이 수 일간 궁합을 지키는 비결이에요.'
  ];
  const MONEY_MS = [
    '비겁(比劫)이 중심인 사주의 재물운은 “내 손으로 버는 돈”이에요. 남이 주는 월급보다 내가 직접 판을 짠 일에서 돈이 더 크게 들어와요. 다만 사람이 좋아서 빌려주고 못 받거나, 함께 벌인 일에서 몫을 나누다 손해를 보기 쉬워요. 그래서 돈 거래는 금액이 작아도 문서로 남기고, 보증은 아예 서지 않는 것이 원칙이에요. 통장을 “쓰는 통장”과 “절대 안 건드리는 통장”으로 나누면, 들어오는 만큼 새어 나가던 돈이 차곡차곡 쌓여요.',
    '식상(食傷)이 중심인 사주의 재물운은 “재능이 돈이 되는 구조”예요. 말솜씨, 손재주, 아이디어가 곧 수입원이라, 좋아하는 일을 꾸준히 하면 돈이 따라와요. 콘텐츠, 강의, 작품처럼 한 번 만들어두면 계속 팔리는 것을 쌓을수록 재물이 커져요. 다만 기분에 따라 쓰는 돈이 많고, 돈 관리를 귀찮아하는 편이에요. 수입이 들어오는 날 저축이 먼저 빠져나가게 자동이체를 걸어두면, 재능으로 번 돈이 흩어지지 않아요.',
    '재성(財星)이 중심인 사주의 재물운은 “돈의 흐름을 타는 힘”이에요. 기회를 알아보는 눈이 빠르고, 숫자와 거래에 강해서 재테크와 사업에서 성과를 내기 쉬워요. 다만 돈이 많이 들어오는 만큼 크게 벌이다 한 번에 잃을 위험도 있어요. 투자는 잃어도 괜찮은 금액 안에서, 손절 기준을 미리 정하고 하세요. 신약한 사주라면 혼자 큰돈을 다루기보다 믿을 만한 전문가와 함께해야 재물이 오래 머물러요.',
    '관성(官星)이 중심인 사주의 재물운은 “신용이 돈이 되는 구조”예요. 직장, 직위, 평판이 쌓일수록 연봉과 보상이 안정적으로 올라가요. 큰 한 방보다 꾸준한 승진과 연금, 안전한 자산으로 부를 쌓는 타입이에요. 다만 체면 때문에 쓰는 돈이나, 책임감 때문에 떠안는 지출이 생기기 쉬워요. 부동산이나 연금처럼 오래 묵히는 자산이 잘 맞고, 명예를 지키는 것이 곧 재물을 지키는 길이에요.',
    '인성(印星)이 중심인 사주의 재물운은 “아는 만큼 버는 돈”이에요. 자격증, 학위, 전문 지식이 몸값을 올려주고, 문서와 계약 운이 좋아 부동산이나 저작권에서 복이 따라요. 윗사람이나 가족의 도움으로 재물이 들어오기도 해요. 다만 돈에 대한 감각이 느긋해서 관리를 미루거나, 공부에만 돈을 쓰고 불리는 데는 소홀할 수 있어요. 배운 것을 강의나 상담처럼 수입으로 바꾸는 통로를 하나 만들면, 지식이 든든한 재산이 돼요.'
  ];
  const HEALTH_MS = [
    '목(木) 기운은 몸에서 간과 담, 눈, 근육과 힘줄을 맡아요. 이 기운이 넘치면 화가 쉽게 나고 어깨와 목이 뭉치며, 부족하면 쉽게 피로하고 눈이 침침해져요. 스트레칭과 숲길 걷기가 가장 좋은 보약이고, 늦은 밤 술자리는 간에 부담이 커요. 화를 쌓아두지 말고 운동이나 대화로 그때그때 풀어주는 것이 목 기운을 건강하게 지키는 비결이에요.',
    '화(火) 기운은 몸에서 심장과 소장, 혈관, 혈압, 수면을 맡아요. 이 기운이 넘치면 가슴이 두근거리고 잠들기 어려우며, 부족하면 몸이 차고 의욕이 떨어져요. 햇볕을 쬐며 걷는 시간이 가장 좋은 보약이고, 카페인과 늦은 취침은 줄이는 게 좋아요. 흥분했을 때 깊게 숨을 쉬는 습관 하나가 화 기운을 다스리는 가장 쉬운 방법이에요.',
    '토(土) 기운은 몸에서 위장과 비장, 소화기, 피부를 맡아요. 이 기운이 넘치면 과식과 더부룩함이 잦고, 부족하면 입맛이 없고 기운이 처져요. 정해진 시간에 천천히 먹는 것이 가장 좋은 보약이고, 걱정이 많을 때 소화가 먼저 막히는 체질이에요. 생각이 많을 때는 맨발로 흙을 밟거나 가볍게 걸어서 몸의 중심을 다시 잡아주세요.',
    '금(金) 기운은 몸에서 폐와 대장, 기관지, 피부와 코를 맡아요. 이 기운이 넘치면 피부가 건조하고 변비가 생기기 쉬우며, 부족하면 감기와 비염에 약해요. 깊은 호흡과 실내 습도 관리가 가장 좋은 보약이고, 슬픔을 오래 참으면 호흡기로 신호가 오기도 해요. 슬플 때는 울고 털어내는 것도 건강을 지키는 방법이에요.',
    '수(水) 기운은 몸에서 신장과 방광, 허리, 귀, 생식기를 맡아요. 이 기운이 넘치면 몸이 붓고 차가워지며, 부족하면 허리가 약하고 쉽게 지쳐요. 따뜻한 물을 자주 마시고 반신욕으로 몸을 데우는 것이 가장 좋은 보약이에요. 두려움과 불안이 클 때 기운이 빠지는 체질이라, 충분한 잠으로 회복하는 시간을 꼭 지켜주세요.'
  ];


  const UNSEONG_MS = [
    '장생(長生)은 새싹이 땅을 뚫고 나오는 기운이에요. 이 기운이 있는 시기에는 새로운 시작이 순조롭고, 주변 사람들의 도움과 사랑이 자연스럽게 모여요. 배움이 빠르고 적응력이 좋아 낯선 환경에서도 금방 자리를 잡아요. 이 기운을 잘 쓰려면 망설이지 말고 시작하세요. 장생의 시기에 뿌린 씨앗은 오래도록 자라는 나무가 돼요.',
    '목욕(沐浴)은 아기가 처음 몸을 씻는 기운이라, 감수성이 풍부하고 세상에 대한 호기심이 넘쳐요. 꾸미고 표현하는 감각이 뛰어나고 이성에게 인기도 많아요. 다만 마음이 자주 바뀌고 유혹에 흔들리기 쉬운 기운이라, 이 시기에는 중요한 결정을 한 번 더 확인하는 습관이 필요해요. 예술과 미적 감각을 쓰는 일에서 특히 빛나요.',
    '관대(冠帶)는 성인이 되어 관을 쓰고 띠를 두르는 기운이에요. 자존심과 의욕이 강하고, 세상에 나를 증명하고 싶은 마음이 커요. 실수도 하지만 그만큼 빠르게 배우고 성장해요. 이 기운을 잘 쓰려면 분명한 목표를 세우세요. 도전할 과제가 있을 때 관대의 에너지가 가장 크게 성과로 바뀌어요.',
    '건록(建祿)은 사회에 나가 스스로 녹봉을 받는 기운이에요. 자립심이 강하고, 남의 도움 없이 내 힘으로 자리를 잡아요. 실력과 성실함으로 인정받는 시기라 직업적 안정과 수입이 함께 따라와요. 이 기운을 잘 쓰려면 전문성을 하나 확실히 만드세요. 건록의 시기에 쌓은 실력은 평생의 밥그릇이 돼요.',
    '제왕(帝旺)은 인생의 전성기, 기운이 가장 꽉 찬 자리예요. 자신감과 추진력이 최고조라 큰일을 해내고 리더 자리에 오르기 쉬워요. 다만 기운이 너무 세면 고집과 독단으로 흐를 수 있어요. 이 기운을 잘 쓰려면 힘을 나누세요. 혼자 다 하려 하기보다 사람을 키우고 맡길 때 제왕의 자리가 오래가요.',
    '쇠(衰)는 전성기를 지나 노련해진 기운이에요. 무리하게 밀어붙이기보다 경험과 지혜로 일을 풀어가요. 겉으로는 조용해 보여도 판단이 정확하고 실속이 있어요. 이 기운을 잘 쓰려면 조언자와 멘토의 역할을 맡아보세요. 쇠의 시기에는 직접 뛰는 것보다 방향을 잡아주는 일에서 더 큰 가치를 만들어요.',
    '병(病)은 몸이 아파 쉬어가는 기운이에요. 그래서 남의 아픔을 잘 알아보고, 돌보고 공감하는 능력이 뛰어나요. 에너지가 잔잔한 시기라 무리하면 쉽게 지칠 수 있어요. 이 기운을 잘 쓰려면 건강 관리를 1순위로 두고, 상담·의료·돌봄처럼 마음을 쓰는 일에 힘을 쏟으세요. 쉬어가는 만큼 깊어지는 시기예요.',
    '사(死)는 움직임을 멈추고 깊이 생각하는 기운이에요. 겉으로 활발하지 않아도 속으로는 한 가지를 끝까지 파고드는 집중력이 있어요. 연구, 학문, 정신세계에 관심이 깊어지는 시기예요. 이 기운을 잘 쓰려면 혼자 몰입할 수 있는 주제를 정하세요. 조용히 쌓은 깊이가 다음 시기의 큰 힘이 돼요.',
    '묘(墓)는 거두어 창고에 넣는 기운이에요. 모으고 지키고 저장하는 힘이 강해서, 재물과 지식을 차곡차곡 쌓아요. 겉으로 드러내기보다 안으로 갈무리하는 시기예요. 이 기운을 잘 쓰려면 저축과 정리에 힘쓰세요. 다만 너무 쌓아두기만 하면 답답해지니, 가끔은 창고 문을 열어 나누는 것도 필요해요.',
    '절(絶)은 끊어지고 새로 시작하는 기운이에요. 하나의 흐름이 끝나고 완전히 새로운 국면이 열리는 자리라, 변화가 크고 예측하기 어려워요. 하지만 바닥을 친 뒤 크게 일어서는 반전의 힘이 있어요. 이 기운을 잘 쓰려면 낡은 것을 과감히 정리하세요. 비워야 새것이 들어오는 시기예요.',
    '태(胎)는 새 생명이 잉태되는 기운이에요. 아직 세상에 드러나지 않았지만 큰 가능성을 품고 있어요. 상상력과 계획이 풍부하고, 새로운 아이디어가 싹트는 시기예요. 이 기운을 잘 쓰려면 서두르지 말고 준비하세요. 태의 시기에 품은 꿈은 시간이 지나 모습을 드러낼 가능성이 커요.',
    '양(養)은 엄마 품에서 보살핌을 받으며 자라는 기운이에요. 주변의 도움과 지원을 받으며 차근차근 성장해요. 인복이 있고 편안한 환경에서 실력이 쌓이는 시기예요. 이 기운을 잘 쓰려면 좋은 스승과 환경을 고르세요. 받은 보살핌을 감사히 쌓아두면 다음 시기에 스스로 서는 힘이 돼요.'
  ];

  function premiumReport(r, name) {
    const love = loveMode(r);
    const tc = r.tgCount, n = k => tc[k] || 0;
    const P = r.pillars, D = STEM_DEEP[r.dayStem];
    const female = r.input.gender === 'F';
    const known = P.map((p, i) => p.unknown ? null : { i, p }).filter(Boolean);
    const most = r.counts.indexOf(Math.max(...r.counts));
    const lack = r.counts.map((c, i) => c === 0 ? i : -1).filter(i => i >= 0);
    const dayP = P[1], dayB = dayP.branch;
    const dayUn = unseong(r.dayStem, dayB.idx);
    const grp = [0, 0, 0, 0, 0]; Object.keys(tc).forEach(k => { grp[GROUP_OF[k]] += tc[k]; });
    const topG = grp.indexOf(Math.max(...grp)), noneG = grp.map((c, i) => c === 0 ? i : -1).filter(i => i >= 0);
    const gzStr = p => p.unknown ? '모름' : `${p.stem.ko}${p.branch.ko}(${p.stem.hz}${p.branch.hz})`;
    const myeong = P.slice().reverse().map(p => `${p.label} ${gzStr(p)}`).join(' · ');
    const DY = daeunReading(r), nowDy = DY.find(d => d.now) || DY[0];
    const now = new Date(), thisY = now.getFullYear();
    const loveEl = female ? (r.me + 3) % 5 : (r.me + 2) % 5;
    const C = [];
    const ch = (em, title, hl, secs, extra) => C.push({ no: C.length + 1, em, title, hl, secs, ...(extra || {}) });

    // 1. 사주와 사주의 목적
    const EM5 = ['🌳', '🔥', '⛰️', '💎', '🌊'];
    const NATURE = [
      ['원래 ‘자라야 하는 기운’', ['가만히 있는 걸 싫어하고', '늘 성장, 확장, 도전을 추구해요.'], ['변화를 두려워하지 않음', '반복되는 일상에 쉽게 지루해짐', '새로운 프로젝트에 강한 흥미']],
      ['원래 ‘밝게 타올라야 하는 기운’', ['속마음을 숨기는 게 서툴고', '사람들 앞에서 빛날 때 힘이 솟아요.'], ['감정 표현이 솔직함', '인정받을 때 에너지가 넘침', '한꺼번에 타오르고 금방 지치기도 함']],
      ['원래 ‘품고 지켜야 하는 기운’', ['쉽게 흔들리지 않고', '사람과 일을 묵묵히 품어요.'], ['믿음직하고 책임감이 강함', '변화보다 안정을 좋아함', '속마음을 잘 드러내지 않음']],
      ['원래 ‘다듬어져야 빛나는 기운’', ['대충 하는 걸 싫어하고', '옳고 그름이 분명해요.'], ['원칙과 기준이 뚜렷함', '결단이 빠르고 단호함', '마음에 들 때까지 다듬는 완벽주의']],
      ['원래 ‘흘러야 하는 기운’', ['한곳에 고여 있는 걸 싫어하고', '깊이 생각하고 넓게 품어요.'], ['생각이 깊고 눈치가 빠름', '어떤 환경에도 잘 스며듦', '속마음을 끝까지 감추기도 함']]
    ];
    const GROW = ['더 크게 자라기', '더 밝게 빛나기', '더 단단해지기', '제 빛을 내기', '막힘없이 흐르기'];
    const NEED = [
      ['배움·새 도전·함께 성장하는 사람', '배움을 멈추지 않아야 하고', '“지금도 충분해”라고 생각하더라도,', '새로운 걸 시작할수록 더 잘 풀리는 사주'],
      ['표현·열정·나를 알아주는 무대', '나를 드러낼 무대가 있어야 하고', '“조용히 있는 게 편해”라고 생각하더라도,', '드러낼수록 운이 트이는 사주'],
      ['안정·믿을 만한 사람·규칙적인 생활', '생활의 중심을 잘 잡아야 하고', '“자유로운 게 좋아”라고 생각하더라도,', '꾸준함이 쌓여야 크게 풀리는 사주'],
      ['원칙·정리·결단을 돕는 사람', '기준과 마무리를 잘 세워야 하고', '“흘러가는 대로 살래”라고 생각하더라도,', '정리하고 결단할수록 잘 풀리는 사주'],
      ['관계·쉼·지혜를 나누는 사람', '사람을 잘 만나야 하고', '“나는 혼자 있는 게 더 편해”라고 생각하더라도,', '함께해야 더 잘 풀리는 사주']
    ];
    const NA = NATURE[r.me], ND = NEED[r.core];
    ch('📜', '사주와 사주의 목적', '', [
      ['타고난 운명, 알고 나면 쉬워져요', [
        { checks: ['인생이 왜 이리 힘든지, 이유를 알고 싶은 분', '반복되는 인간관계 문제에 지치신 분', '나의 타고난 기질을 이해하고 싶은 분'] },
        '범선생은 사주를 ‘예언’이 아니라 인생이 쉬워지는 ‘전략’으로, **“인생 공략집”**이라 불러요.'
      ]],
      ['나의 사주, 쉽게 설명하면 이래요', [
        { box: [
          `${name}님의 사주는 **“${EL_NAME[r.me]}(${EL_HANJA[r.me]})”**${[0, 3].includes(r.me) ? '이에요' : '예요'}.`,
          `${EM5[r.me]} ${EL_NAME[r.me]}${[0, 3].includes(r.me) ? '은' : '는'} ${NA[0]}이라`,
          ...NA[1].map(x => `👉 ${x}`),
          '그래서 이런 성향이 있을 수 있어요',
          ...NA[2].map(x => `- ${x}`),
          '그런데 중요한 건…',
          `**${name}님이 ${GROW[r.me]} 위해선 ‘${EL_NAME[r.core]}’ 기운(${ND[0]})이 필요해요.**`,
          `✔️ 그래서 ${ND[1]}`,
          `✔️ ${ND[2]}`,
          `✔️ 사실은 **${ND[3]}**일 수 있어요.`,
          '👉 이게 바로 ‘타고난 기질’과 ‘운의 활용법’이에요.'
        ] }
      ]]
    ]);

    // 2. 사주팔자 기본구성
    const colRows = P.slice().reverse().map(p => ({ k: `${p.label}`, gz: gzStr(p), stem: p.unknown ? '-' : `${p.stem.ko}(${p.stem.hz}) ${EL[p.stem.el]} · ${p.stem.tg}`, branch: p.unknown ? '-' : `${p.branch.ko}(${p.branch.hz}) ${EL[p.branch.el]} · ${p.branch.tg}` }));
    ch('🏛️', '사주팔자 기본 구성', `${gzStr(dayP)} 일주, ${EL_NAME[r.me]}의 사람`, [
      ['사주의 기본 구성', ['연주(年柱)는 뿌리와 어린 시절, 월주(月柱)는 부모·사회와 청년기, 일주(日柱)는 나 자신과 배우자, 시주(時柱)는 자녀와 말년을 뜻해요. 위 글자(천간)는 겉으로 드러나는 모습, 아래 글자(지지)는 속마음과 현실의 기반이에요.']],
      ['일주의 특징', [`일주(日柱)는 사주의 주인공 자리예요. ${name}님은 ${gzStr(dayP)} 일주예요. ${D[0].split('.')[0]}. 그 아래를 ${BRANCH_DESC[dayB.idx][0]}, ${jo(BRANCH_DESC[dayB.idx][1], '을')} 품은 땅이 받치고 있어요.`, `배우자 자리인 일지(日支)에는 ${dayB.tg}(${TG_HJ[dayB.tg]})이 앉아 있어요. ${TG_AT[dayB.tg] ? TG_AT[dayB.tg][1] : ''} 또 일간이 일지에서 「${UNSEONG[dayUn]}(${unHj(dayUn)})」의 기운을 받아 ${jo(UNSEONG_DESC[dayUn][0], '을')} 품고 있어요.`]],
      ['총 요약', [`${gzStr(dayP)} 일주의 ${name}님은 ${DAY_TYPES[r.dayStem].line} 사람이에요. ${EL_NAME[most]} 기운이 가장 많고 「${r.strengthTxt}」 사주라, ${r.strong ? '힘을 밖으로 써주는 일·표현·재물 활동에서 운이 열려요.' : '나를 도와주는 사람과 배움, 안정된 환경에서 운이 커져요.'}`]]
    ], { kind: 'grid', data: colRows });

    // 3. 일주 특징과 성격 분석
    const unText = UNSEONG_DESC[dayUn][1];
    const seasonText = ({ 8: '여름 끝자락에 태어났지만 절기로는 가을이 막 시작된 때라, 뜨거운 열정과 거두는 힘을 함께 가졌어요.', 2: '겨울 끝자락에 태어났지만 절기로는 봄이 막 시작된 때라, 차분함 속에 새로 시작하는 힘이 있어요.', 5: '봄 끝자락에 태어났지만 절기로는 여름이 막 시작된 때라, 부드러움 속에 뜨거운 에너지가 숨어 있어요.', 11: '가을 끝자락에 태어났지만 절기로는 겨울이 막 시작된 때라, 정리하는 힘과 속 깊은 따뜻함을 함께 가졌어요.' })[r.pillars[2].branch.idx] || SEASON_NOTE[r.season];
    ch('🔍', '일주 특징과 성격 분석', `${gzStr(dayP)} 일주 깊이 보기`, [
      ['일주의 기본 의미 ①  일간(日干)', [D[0], `일간은 사주에서 “나” 자체를 뜻해요. 나머지 일곱 글자는 모두 이 일간을 기준으로 해석되기 때문에, 일간을 이해하는 것이 사주 풀이의 출발점이에요.`]],
      ['일주의 기본 의미 ②  일지(日支)', [`일간을 받치는 땅은 ${jo(BRANCH_DESC[dayB.idx][0], '예요')}. ${jo(BRANCH_DESC[dayB.idx][1], '을')} 품은 기운이에요. 일지는 내 속마음, 가정, 배우자의 자리라서 밖에서 보이는 나와 집에서의 내가 어떻게 다른지를 알려줘요.`, `일지에는 ${dayB.tg}(${TG_HJ[dayB.tg]})이 있어요. ${jo(dayB.tg, '은')} ${TG_FULL[dayB.tg]} 그래서 가까운 관계에서 이 기운이 가장 강하게 드러나요.`]],
      ['일주의 기본 의미 ③  타고난 에너지 「' + UNSEONG[dayUn] + '」', [`일간이 일지에서 받는 십이운성(十二運星)은 「${UNSEONG[dayUn]}(${unHj(dayUn)})」, ${jo(UNSEONG_DESC[dayUn][0], '이에요')}. ${unText}`, `${[2, 5, 8, 11].includes(r.pillars[2].branch.idx) ? '' : ['봄', '여름', '가을', '겨울'][r.season] + '생이에요. '}${seasonText}`]],
      ['😊 긍정적 특성', [D[1], `여기에 ${GROUP_NAME[topG]}의 기운이 가장 강해서 ${['자존심과 독립심이 더해져 어떤 상황에서도 스스로 서는 힘이 있어요.', '말·글·손재주 같은 표현력이 더해져 재능을 결과물로 보여주는 힘이 있어요.', '현실 감각과 돈 감각이 더해져 실속 있게 성과를 챙기는 힘이 있어요.', '책임감과 규칙을 지키는 힘이 더해져 조직에서 믿음을 얻어요.', '배움과 생각의 깊이가 더해져 한 분야의 전문가가 되는 힘이 있어요.'][topG]}`, `${r.strong ? '기운이 단단한 신강(身強) 사주라 위기에서도 쉽게 꺾이지 않아요.' : '기운이 섬세한 신약(身弱) 사주라 공감 능력이 뛰어나고 사람을 편하게 해줘요.'}`]],
      ['😣 부정적 특성', [D[2], `${r.strong ? '기운이 강한 만큼 내 방식이 맞다고 믿어 남의 조언을 흘려듣기 쉬워요. 결정 전에 한 사람에게만 의견을 물어도 실수가 크게 줄어요.' : '기운이 약한 만큼 주변 분위기에 쉽게 흔들리고, 혼자 결정하는 걸 부담스러워해요. 기준표를 미리 적어두면 흔들림이 줄어요.'}`, lack.length ? `사주에 ${lack.map(i => EL_NAME[i] + '(' + EL[i] + ')').join('·')} 기운이 없어서 ${lack.map(i => ['새로 시작하는 힘', '나를 드러내는 힘', '중심을 잡는 힘', '정리하고 끊어내는 힘', '쉬고 회복하는 힘'][i]).join(', ')}이 부족할 수 있어요.` : '오행이 모두 있어 큰 결핍은 없지만, 많은 기운이 넘치지 않게 조절하는 게 숙제예요.']],
      ['🤝 대인관계 특성', [D[3], grp[0] >= 2 ? '비겁(比劫)이 많아 친구·동료가 많고 의리가 강해요. 다만 돈이 얽히면 관계가 상하기 쉬우니 돈 거래는 문서로 남기세요.' : grp[4] >= 2 ? '인성(印星)이 많아 윗사람·선배의 도움을 많이 받아요. 먼저 조언을 구하면 길이 열려요.' : grp[1] >= 2 ? '식상(食傷)이 많아 후배와 아랫사람을 잘 챙기고, 말로 사람을 즐겁게 해요.' : '좁고 깊은 관계를 선호해요. 많은 사람보다 믿을 수 있는 몇 사람이 큰 힘이 돼요.', `특히 ${ANIMALS[[1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2][r.yearBranch]]}띠와는 합(合)이 맞아 편하게 지낼 수 있어요.`]],
      ['📚 업무·학업 성향', [D[4], `잘 맞는 일의 형태는 ${jo(GROUP_JOB[topG], '이에요')}.`, r.strong ? '성과만큼 보상받는 구조, 재량권이 있는 자리에서 실력이 잘 드러나요.' : '체계와 동료가 있는 환경, 멘토가 있는 자리에서 실력이 빠르게 올라가요.']],
      ['🌱 선천적 기질', [D[5], `${DAY_TYPES[r.dayStem].em} ${DAY_TYPES[r.dayStem].nm}처럼 ${DAY_TYPES[r.dayStem].line} 기질이에요. 이 기질은 고치는 게 아니라 “잘 쓰는 법”을 익히는 거예요.`]],
      ['총 요약 및 조언', [`${gzStr(dayP)} 일주의 ${name}님은 ${jo(STEM_TRAITS[r.dayStem].good, '이')} 가장 큰 무기이고, ${STEM_TRAITS[r.dayStem].care}만 조심하면 돼요. 지칠 때는 ${jo(STEM_TRAITS[r.dayStem].charge, '로')} 충전하세요.`, `무엇보다 ${EL_NAME[r.core]}(${EL_HANJA[r.core]}) 기운을 가까이할수록 운이 살아나요. ${['배우고 새로 시작하는 습관', '나를 표현하고 보여주는 습관', '규칙적인 생활과 저축 습관', '정리하고 거절하는 습관', '사람을 만나고 충분히 쉬는 습관'][r.core]}이 ${name}님의 개운법이에요.`]]
    ]);

    // 4. 십성 분석
    const tgList = Object.keys(TG_FULL).filter(k => n(k) > 0);
    ch('🧩', '십성(十星) 분석', `${jo(GROUP_NAME[topG], '이')} 가장 강한 사주`, [
      ['십성을 분석하는 이유', [`십성(十星)은 “나”와 다른 일곱 글자의 관계로 본 ${name}님의 “재능과 인간관계 지도”예요. 비겁 ${grp[0]} · 식상 ${grp[1]} · 재성 ${grp[2]} · 관성 ${grp[3]} · 인성 ${grp[4]}개로 구성되어 있어요.`]],
      ['내 사주의 십성별 설명', tgList.map(k => `${k}(${TG_HJ[k]}) ${n(k)}개 — ${TG_FULL[k].split('. ').slice(1).join('. ')}${n(k) >= 2 ? ' (강하게 드러나요)' : ''}`)],
      ['없는 십성', noneG.length ? noneG.map(g => `${jo(GROUP_NAME[g], '이')} 없어요 — ${['혼자 밀어붙이는 힘보다 사람의 도움으로 가는 사주예요. 든든한 동료가 큰 무기예요.', '속마음 표현이 서툴 수 있어요. 글로 적는 습관이 재능을 꺼내줘요.', '돈 욕심이 적어 모으는 게 늦어요. 자동이체 저축처럼 강제로 모이는 구조가 정답이에요.', '규칙에 얽매이는 걸 싫어하는 자유인이에요. 프리랜서·자영업이 잘 맞을 수 있어요.', '이론보다 실전형이에요. 직접 해보면서 배우는 게 빨라요.'][g]}`) : ['다섯 가지 십성이 모두 있어 여러 역할을 두루 해낼 수 있는 균형 잡힌 사주예요.']],
      ['총 요약', [`${name}님은 ${jo(GROUP_NAME[topG], '이')} 중심인 사주예요. ${jo(['나의 힘과 자존심', '표현력과 재능', '재물 감각과 현실성', '책임감과 명예', '배움과 지혜'][topG], '을')} 무기로 쓰고, ${noneG.length ? GROUP_NAME[noneG[0]] + '의 부족은 사람과 환경으로 채우면' : '넘치는 기운을 조절하면'} 운이 훨씬 부드럽게 흘러가요.`]]
    ]);

    // 5. 십이운성 분석
    const unRows = known.map(({ i, p }) => { const u = unseong(r.dayStem, p.branch.idx); return { i, u, t: `${POS[i].life} · 「${UNSEONG[u]}」 — ${UNSEONG_DESC[u][0]}. ${UNSEONG_DESC[u][1].split('. ')[0]}.` }; }).sort((a, b) => b.i - a.i);
    ch('🌗', '십이운성(十二運星) 분석', '인생 시기별 에너지의 높낮이', [
      ['십이운성이란?', ['십이운성은 “내 기운이 인생의 그 시기에 얼마나 힘이 센지”를 사람의 한평생에 빗대어 본 거예요. 운동선수도 경기 날과 쉬는 날이 다르듯, 달리는 때와 쉬는 때가 다를 뿐이에요.']],
      ['시기별 십이운성과 쓰는 법', unRows.filter((x, k) => unRows.findIndex(y => y.u === x.u) === k).map(x => `${unRows.filter(y => y.u === x.u).map(y => POS[y.i].life).join(' · ')} 「${UNSEONG[x.u]}」 — ${UNSEONG_DESC[x.u][0]}. ${UNSEONG_DESC[x.u][1]} ${[3, 4].includes(x.u) ? '이 시기에는 크게 벌리고 리더 역할을 맡아도 좋아요.' : [6, 7, 8, 9].includes(x.u) ? '이 시기에는 속도를 줄이고 공부·정리·건강을 챙기면 다음 상승기에 크게 뛰어올라요.' : '이 시기에는 배우고 경험을 쌓는 만큼 다음 단계가 빨리 와요.'}`).concat(r.hasTime ? [] : ['말년기: 태어난 시간을 넣으면 말년의 에너지까지 볼 수 있어요.'])],
      ['총 요약', [(() => { const strongU = unRows.filter(x => [2, 3, 4].includes(x.u)); const weakU = unRows.filter(x => [6, 7, 9].includes(x.u)); return `${strongU.length ? strongU.map(x => POS[x.i].life.split('(')[0]).join('·') + '에 에너지가 가장 강해 그 시기에 큰 성과를 내기 좋아요. ' : ''}${weakU.length ? weakU.map(x => POS[x.i].life.split('(')[0]).join('·') + '는 에너지가 잔잔한 시기라 무리하기보다 내실을 다지면 좋아요.' : '전체적으로 에너지가 고르게 흘러 큰 굴곡이 적어요.'}`; })()]]
    ], { kind: 'unseong', data: unRows.map(x => ({ k: POS[x.i].life.split('(')[0], u: UNSEONG[x.u], hj: UNSEONG_HJ[x.u], lv: [3, 2, 4, 5, 5, 4, 2, 1, 2, 1, 2, 3][x.u] })) });

    // 6. 십이신살과 귀인
    const sal7 = salGwi(r).filter(x => x.kind === '살' && SAL7.includes(x.name));
    const gw = known.filter(({ p }) => GWIIN[r.dayStem].includes(p.branch.idx)), mc = known.filter(({ p }) => MUNCHANG[r.dayStem] === p.branch.idx);
    const hapchung = [];
    for (let a = 0; a < known.length; a++) for (let b = a + 1; b < known.length; b++) {
      const x = known[a], y = known[b], pr = [x.p.branch.idx, y.p.branch.idx].sort((p, q) => p - q);
      if (CHUNG.some(c => c[0] === pr[0] && c[1] === pr[1])) hapchung.push(`⚡ ${POS[x.i].k}·${POS[y.i].k} 충(沖) — ${jo(POS[x.i].area.split(' · ')[0], '과')} ${POS[y.i].area.split(' · ')[0]} 사이에 변화와 움직임이 많아요. 이사·이직이 잦을 수 있지만 정체되지 않는 힘이에요.`);
      if (LIUHE.some(c => c[0] === pr[0] && c[1] === pr[1])) hapchung.push(`🤝 ${POS[x.i].k}·${POS[y.i].k} 육합(六合) — 두 자리가 서로 끌어당겨 도움과 인연이 자연스럽게 들어와요.`);
    }
    ch('✨', '신살과 귀인', sal7.length ? sal7.slice(0, 3).map(x => x.name).join(' · ') : '고르게 짜인 사주', [
      ['신살이란?', ['“살”은 무서운 게 아니라 내 사주에서 유난히 강하게 쓰이는 기운이에요. 범선생은 도화살·역마살·화개살·홍염살·양인살·백호살·괴강살, 이 일곱 가지만 골라서 봐요.']],
      ['내 사주에 있는 살', sal7.length ? sal7.map(x => `${x.em} ${x.name} — ${x.where}에 있어요. ${SAL7_MS[x.name]}`) : ['일곱 가지 살이 하나도 없는 고른 사주예요. 한쪽으로 튀는 기운 없이 내 힘으로 차근차근 쌓아가는 타입이에요.']],
      ['주요 귀인과 합충', [...gw.map(({ i }) => `🌟 천을귀인 — ${POS[i].life.split("(")[0]}에 있어요. 어려울 때 꼭 누군가 나타나 돕는 최고의 귀인이에요.`), ...mc.map(({ i }) => `📚 문창귀인 — ${POS[i].life.split("(")[0]}에 있어요. 글·공부·시험 운이 좋고 머리가 총명해요.`), ...hapchung, ...(gw.length || mc.length || hapchung.length ? [] : ['특별한 귀인·합충 없이 잔잔한 구성이에요. 큰 굴곡 없이 내 페이스대로 가는 힘이 있어요.'])]],
      ['총 요약', [`${sal7.length ? `${name}님 사주에서 눈에 띄는 살은 ${jo(sal7.map(x => x.name).join(', '), '이에요')}. ` : `${name}님 사주는 일곱 가지 살 없이 고르게 짜였어요. `}${gw.length ? '천을귀인이 있어 위기마다 돕는 사람이 나타나요. ' : ''}살은 좋고 나쁨보다 “어떻게 쓰느냐”가 중요해요. 도화는 인기, 역마는 기회, 화개는 깊이, 양인·백호·괴강은 추진력으로 쓰면 돼요.`]]
    ]);

    // 7. 연애운과 결혼운
    const loveStar = female ? grp[3] : grp[2];
    const loveYears = []; for (let y = thisY + 1; y <= thisY + 10 && loveYears.length < 3; y++) { const g = yearGz(y); if (STEM_EL[g.s] === loveEl || BRANCH_HAP[r.dayBranch] === g.b || LIUHE.some(c => (c[0] === r.dayBranch && c[1] === g.b) || (c[1] === r.dayBranch && c[0] === g.b))) loveYears.push(`${y}년(${STEMS_KO[g.s]}${BRANCHES_KO[g.b]})`); }
    const loveDy = DY.filter(d => d.end >= r.age && (STEM_EL[STEMS.indexOf(d.gz[0])] === loveEl || BRANCH_EL[BRANCHES.indexOf(d.gz[1])] === loveEl)).slice(0, 2);
    const wed = love === 'married' || love === 'home';
    ch('💗', wed ? '부부운과 가정운' : '연애운과 결혼운', wed ? (loveStar >= 2 ? '정이 많아 집안을 따뜻하게 하는 사주' : loveStar === 1 ? '한 사람과 깊은 정을 쌓는 사주' : '은근하게 오래가는 정') : loveStar >= 2 ? '인연이 많은 사주, 고르는 눈이 중요해요' : loveStar === 1 ? '한 사람과 깊은 인연을 맺는 사주' : '천천히 무르익는 인연', [
      [wed ? '부부의 정' : love === 'dating' ? '지금의 연애운' : '연애운', [`${female ? '여성에게 이성은 관성(官星)' : '남성에게 이성은 재성(財星)'}이에요. ${name}님 사주에는 ${loveStar}개가 있어요. ${wed ? (loveStar >= 2 ? '정이 많고 사람을 끄는 힘이 있어 집안이 늘 북적여요. 대신 바깥일에 마음을 많이 쓰면 배우자가 서운해할 수 있어요.' : loveStar === 1 ? '한 사람에게 마음을 다하는 사주예요. 오래 함께할수록 정이 더 진해져요.' : '표현은 서툴러도 속정이 깊은 사주예요. 말 한마디로 마음을 보여주면 배우자가 크게 기뻐해요.') : loveStar >= 2 ? '이성 인연이 자주 들어오고 인기가 있어요. 대신 비슷한 사람에게 반복해서 끌리는 패턴이 없는지 살펴보세요.' : loveStar === 1 ? '인연의 수보다 깊이가 중요한 사주예요. 한번 마음이 가면 오래, 진하게 사랑해요.' : '연애를 서두르지 않는 편이에요. 친구에서 연인으로 천천히 발전하는 인연이 잘 맞아요.'}`, `${wed ? (r.strong ? '집안일도 주도하는 편이라, 배우자의 방식을 한 번 기다려주면 훨씬 편해져요.' : '배우자에게 맞춰주는 편이라, 내 마음도 솔직하게 말해야 서운함이 쌓이지 않아요.') : r.strong ? '연애에서도 주도하는 편이라, 상대의 속도를 기다려주면 관계가 훨씬 편해져요.' : '상대에게 맞춰주는 편이라, 내 마음도 솔직하게 말하는 연습이 필요해요.'}`]],
      [wed ? '배우자 자리' : '결혼운', [`배우자 자리(일지)에는 ${dayB.ko}(${dayB.hz}) · ${jo(dayB.tg, '이')} 있어요. ${TG_AT[dayB.tg] ? TG_AT[dayB.tg][1] : ''}`, wed ? `${EL_NAME[r.core]}(${EL_HANJA[r.core]}) 기운은 ${name}님에게 부족한 기운이에요. 배우자가 이 기운을 채워주면 집안이 편안하고, 함께 이 기운(색·취미·음식)을 가까이하면 정이 깊어져요.` : `잘 맞는 배우자는 ${EL_NAME[r.core]}(${EL_HANJA[r.core]}) 기운이 강한 사람이에요. 내게 부족한 기운을 채워줘서 함께 있으면 편안하고 일이 잘 풀려요.`]],
      wed ? ['부부 정이 깊어지는 때', [loveDy.length ? `배우자 덕을 보는 대운: ${loveDy.map(d => `${d.start}~${d.end}세(${d.year}년~)`).join(', ')}. 이 시기엔 배우자와 함께하는 일에 운이 따라요.` : '대운 전체가 고른 편이라 큰 굴곡 없이 함께 가는 가정운이에요.', loveYears.length ? `앞으로 10년 중 부부 정이 깊어지는 해: ${loveYears.join(', ')}. 함께 여행을 가거나 새 계획을 세우기 좋아요.` : '앞으로 10년은 특별한 해보다 평소의 작은 표현이 정을 지켜요.']]
      : love === 'dating' ? ['지금 인연과 결혼하기 좋은 때', [loveDy.length ? `인연이 깊어지는 대운: ${loveDy.map(d => `${d.start}~${d.end}세(${d.year}년~)`).join(', ')}.` : '대운 전체가 고른 편이라 시기보다 두 사람의 속도가 중요해요.', loveYears.length ? `앞으로 10년 중 결혼 이야기가 잘 풀리는 해: ${loveYears.join(', ')}. 이 해에 상견례나 약속을 잡으면 순조로워요.` : '앞으로 10년은 특정 해보다 두 사람이 준비됐을 때가 결혼 시기예요.']]
      : ['결혼 시기', [loveDy.length ? `인연이 강해지는 대운: ${loveDy.map(d => `${d.start}~${d.end}세(${d.year}년~)`).join(', ')}.` : '대운 전체가 고른 편이라 시기보다 사람을 보는 게 중요해요.', loveYears.length ? `앞으로 10년 중 인연의 해: ${loveYears.join(', ')}. 이 해에 만나는 인연은 결혼으로 이어지기 쉬워요.` : '앞으로 10년은 특정 해보다 내 준비가 됐을 때가 결혼 시기예요.']],
      ['주의할 점', [`${['혼자 계획을 다 세워두고 상대가 따라오길 기다리는 것', '서운함을 그 자리에서 터뜨리는 것', '참다가 한 번에 정리해버리는 것', '옳은 말로 상대를 이기려 하는 것', '혼자 상상하며 불안해하는 것'][r.me]}을 조심하세요.`, grp[0] >= 2 ? `비겁이 많아 ${wed ? '부부' : '연인'} 사이에도 경쟁심이 생기기 쉬워요. 돈 관리는 ${wed ? '함께 투명하게' : '처음부터 투명하게'} 하세요.` : grp[1] >= 2 ? '식상이 많아 상대에게 바라는 게 많아질 수 있어요. 잔소리 대신 칭찬 한마디가 관계를 지켜요.' : '서로의 시간과 공간을 존중할 때 오래 가는 사주예요.']]
    ]);

    // 8. 재물운
    const wealthRows = known.map(({ i, p }) => { const gs = [i === 1 ? null : GROUP_OF[p.stem.tg], GROUP_OF[p.branch.tg]].filter(x => x !== null && x !== undefined); return `${POS[i].k}(${POS[i].life.split('(')[0]}) — ${[...new Set(gs)].map(g => GROUP_MONEY[g]).join(' ')}`; }).reverse();
    ch('💰', '재물운 분석', grp[2] >= 2 ? '돈 들어오는 길이 여러 갈래' : grp[1] >= 2 ? '재능이 곧 돈이 되는 사주' : grp[3] >= 2 ? '직장과 명예로 쌓는 재물' : '모으는 구조가 답인 사주', [
      ['재물 성향', [grp[2] >= 2 ? '재성(財星)이 넉넉해 돈 감각이 좋아요. 부업·투자에도 관심이 많은데, 벌리는 판이 많을수록 관리가 핵심이에요.' : grp[2] === 1 ? '재성이 하나 있어 큰돈보다 꾸준한 돈이 잘 맞아요. 한 우물을 깊게 파면 재물이 따라와요.' : '재성이 없어 돈 자체보다 일과 사람을 따라가는 편이에요. 실력이 쌓이면 돈은 뒤따라와요.', r.strong ? '기운이 강해 재물을 감당하는 힘이 있어요. 직접 뛰어서 버는 사업·성과급 구조가 잘 맞아요.' : '기운이 약하면 큰돈이 부담이 될 수 있어요. 조직·파트너와 함께 버는 안정적인 구조가 좋아요.']],
      ['재물운의 흐름', [(() => { const md = DY.filter(d => d.end >= r.age && (STEM_EL[STEMS.indexOf(d.gz[0])] === (r.me + 2) % 5 || BRANCH_EL[BRANCHES.indexOf(d.gz[1])] === (r.me + 2) % 5)).slice(0, 2); return md.length ? `재물운이 커지는 대운: ${md.map(d => `${d.start}~${d.end}세(${d.year}년~)`).join(', ')}. 이 시기에 모은 돈이 평생의 밑천이 돼요.` : '큰 재물 대운보다 꾸준한 흐름이에요. 복리처럼 오래 쌓는 방식이 맞아요.'; })()]],
      ['재물 관리 방법', [`${r.strong ? '통장을 목적별로 쪼개고, 투자 한도를 미리 정해두세요.' : '월급날 자동이체로 저축이 먼저 빠져나가게 하세요.'} ${EL_NAME[r.core]} 기운의 업종·자산과 인연이 좋아요.`, `행운 숫자(${[[3, 8], [2, 7], [5, 10], [4, 9], [1, 6]][r.core].join('·')})를 넣은 날짜에 중요한 계약을 잡아보세요.`]],
      ['주의할 점', [`돈 새는 구멍: ${['충동적인 새 출발 비용', '기분 따라 쓰는 지출', '사람 좋아서 빌려주는 돈', '체면 때문에 쓰는 돈', '이것저것 알아보다 쌓이는 구독·소액 결제'][r.me]}.`, grp[0] >= 2 ? '비겁(比劫)이 많아 돈을 나누거나 빌려주는 일이 잦아요. 보증·동업은 꼭 문서로.' : '큰 결정 전에 하루만 자고 다시 보세요. 그 하루가 큰돈을 지켜줘요.']]
    ]);

    // 9. 직업운
    const jobRows = known.map(({ i, p }) => `${POS[i].k} — ${i === 1 ? '' : `${p.stem.tg}: ${GROUP_JOB[GROUP_OF[p.stem.tg]]}의 기운. `}${p.branch.tg}: ${GROUP_JOB[GROUP_OF[p.branch.tg]]}의 기운.`).reverse();
    ch('🎯', '직업운 분석', `${GROUP_SHORT[topG]} 일이 체질`, [
      ['신살의 영향', sal7.length ? sal7.map(x => `${x.name} — ${SAL7_JOB[x.name]}`) : ['눈에 띄는 살이 없어 어느 분야든 성실함으로 자리를 잡는 타입이에요.']],
      ['직종 추천과 조언', [`추천 분야: ${['교육·출판·디자인·의류·원예·스타트업', '마케팅·방송·뷰티·요리·조명·IT', '부동산·건축·중개·농업·컨설팅·인사', '금융·법률·기계·의료기기·회계·보안', '무역·유통·여행·물류·연구·주류'][r.core]} (용신 ${EL_NAME[r.core]} 기운의 업종)`, `잘 맞는 일의 형태: ${GROUP_JOB[topG]}.`, r.strong ? '조언: 성과만큼 보상받는 구조, 재량권이 있는 자리를 고르세요. 30대 이후 독립을 준비해도 좋아요.' : '조언: 좋은 상사·동료가 있는 곳에서 경력을 쌓으세요. 자격증과 전문성이 나를 지켜줘요.']]
    ]);

    // 10. 건강운
    ch('🩺', '건강운 분석', `${EL_NAME[most]} 기운 과다${lack.length ? ' · ' + EL_NAME[lack[0]] + ' 기운 부족' : ''}`, [
      ['주요 건강 포인트', [`🔺 많은 ${EL_NAME[most]}(${EL_HANJA[most]}) 기운: ${EL_ORGAN[most]} 쪽이 과로하기 쉬워요.`, ...lack.map(i => `🔻 없는 ${EL_NAME[i]}(${EL_HANJA[i]}) 기운: ${EL_ORGAN[i]} 쪽을 미리 챙기세요.`), `일간 ${STEMS_KO[r.dayStem]}${EL[r.me]} 기준으로는 ${EL_ORGAN[r.me]} 쪽이 나의 기본 체질 포인트예요.`]],
      ['건강 관리 조언', [`${EL_NAME[lack[0] ?? r.core]} 기운 채우기: ${EL_CARE[lack[0] ?? r.core]}.`, `${EL_NAME[most]} 기운 식히기: ${['무리한 일정 줄이기, 화를 참지 말고 풀기', '뜨거운 음식·술 줄이기, 명상', '과식 줄이기, 걷기', '건조한 환경 피하기, 말 줄이고 쉬기', '몸을 따뜻하게, 생각 줄이고 운동하기'][most]}.`, '※ 사주 건강 풀이는 생활 습관 참고용이에요. 증상이 있으면 꼭 전문의와 상담하세요.']]
    ]);

    // 11. 대운
    ch('🛤️', '대운(大運) 분석', `지금은 ${nowDy.ko}대운 · ${nowDy.title}`, [
      ['대운이란?', [`대운은 10년마다 바뀌는 인생의 계절이에요. ${name}님은 ${r.forward ? '순행(順行)' : '역행(逆行)'} 대운으로, ${DY[0].start}세부터 10년 단위로 흘러가요.`, `지금 만 ${r.manAge}세, ${nowDy.ko}(${nowDy.gz}) 대운(${nowDy.start}~${nowDy.end}세) 한가운데예요.`]],
      ['주기별 대운 설명', DY.map(d => `${d.start}~${d.end}세 ${d.ko}(${d.gz})대운${d.now ? ' ◀ 지금' : ''} — ${d.title} (${d.mood})`)]
    ], { kind: 'daeun', data: DY });

    // 12. 10년 연운
    const yrs = []; for (let y = thisY + 1; y <= thisY + 10; y++) {
      const g = yearGz(y), tg = tenGod(r.dayStem, g.s);
      let sc = elScore(r, STEM_EL[g.s]) + elScore(r, BRANCH_EL[g.b]);
      const clash = (r.dayBranch + 6) % 12 === g.b, hap = LIUHE.some(c => (c[0] === r.dayBranch && c[1] === g.b) || (c[1] === r.dayBranch && c[0] === g.b));
      if (clash) sc--; if (hap) sc++;
      yrs.push({ y, gz: `${STEMS_KO[g.s]}${BRANCHES_KO[g.b]}(${STEMS[g.s]}${BRANCHES[g.b]})`, tg, sc, stars: Math.max(1, Math.min(5, 3 + sc)), t: `${TG_YEAR[tg].split('. ')[0].replace(/\.$/, '')}.${clash ? ' 일지와 충(沖)이 있어 이사·이직·관계 변화가 생기기 쉬워요.' : ''}${hap ? ' 일지와 합(合)이 들어 좋은 인연·협력이 생겨요.' : ''}` });
    }
    ch('📈', '10년 연운(年運) 분석', `가장 좋은 해 ${yrs.slice().sort((a, b) => b.sc - a.sc).slice(0, 2).map(x => x.y + '년').join('·')}`, [
      ['년도별 설명', yrs.map(x => `${x.y}년 ${x.gz} · ${x.tg} ${'★'.repeat(x.stars)}${'☆'.repeat(5 - x.stars)} — ${x.t}`)]
    ], { kind: 'years', data: yrs });

    // 13. 내년 월운과 년운
    const ny = thisY + 1, nyG = yearGz(ny), nyTg = tenGod(r.dayStem, nyG.s), nyMo = monthlyReading(r, ny);
    ch('🎊', `${ny}년 년운과 월운`, `${STEMS_KO[nyG.s]}${BRANCHES_KO[nyG.b]}년 · ${nyTg}의 해`, [
      ['년운 요약', [`${ny}년은 ${STEMS_KO[nyG.s]}${BRANCHES_KO[nyG.b]}(${STEMS[nyG.s]}${BRANCHES[nyG.b]})년, ${nyTg}(${TG_HJ[nyTg]})의 해예요. ${TG_YEAR[nyTg]}`, `좋은 달은 ${nyMo.slice().sort((a, b) => b.sc - a.sc).slice(0, 3).map(x => x.m + '월').join('·')}, 조심할 달은 ${nyMo.slice().sort((a, b) => a.sc - b.sc).slice(0, 2).map(x => x.m + '월').join('·')}이에요.`]],
      ['월운 요약', nyMo.map(x => `${x.m}월 ${'★'.repeat(x.stars)}${'☆'.repeat(5 - x.stars)} — ${x.line.split(' · ')[0]}`)]
    ], { kind: 'months', data: nyMo });


    /* ---------- 상세판 보강: 14문항 질문지 기준으로 빠진 항목 채우기 (월운 장 제외) ---------- */
    C.pop(); // 월별 운세 장은 빼요
    const addSec = (no, h, ps) => { const s = C[no - 1].secs; const last = s.length - 1; if (last >= 0 && /^총 요약/.test(s[last][0])) s.splice(last, 0, [h, ps]); else s.push([h, ps]); };
    const posIdx = { 0: 0, 1: 1, 2: 2, 3: 3 }; // POS: 0 시 1 일 2 월 3 연  /  TG_AT: [시, 일, 월, 연]
    const elCnt = r.counts.map((c, i) => `${EL_NAME[i]}(${EL_HANJA[i]}) ${c}`).join(' · ');

    // 1장

    // 2장: 기둥별 풀이
    addSec(2, '네 기둥 하나씩 보기', known.slice().sort((a, b) => b.i - a.i).map(({ i, p }) => {
      const at = TG_AT[p.branch.tg] ? TG_AT[p.branch.tg][posIdx[i]] : '';
      return `${POS[i].life} · ${gzStr(p)} — ${POS[i].area}의 자리예요. ${i !== 1 && p.stem.tg === p.branch.tg ? `겉과 속 모두 ${TG_NICK[p.stem.tg]} 기운이에요.` : `겉으로는 ${i === 1 ? `나 자신(${p.stem.ko}${EL[p.stem.el]})이` : `${TG_NICK[p.stem.tg]} 기운이`}, 속으로는 ${TG_NICK[p.branch.tg]} 기운이 있어요.`} ${at}`;
    }).concat(r.hasTime ? [] : ['말년기(60세 이후) — 태어난 시간을 넣으면 자녀·말년의 자리까지 풀 수 있어요.']));
    addSec(2, '오행 균형과 신강·신약', [
      `오행 분포: ${elCnt}. ${EL_NAME[most]} 기운이 중심을 잡고 있고, ${lack.length ? lack.map(i => EL_NAME[i]).join('·') + ' 기운은 바깥(사람·환경·습관)에서 채워야 해요.' : '빠진 기운이 없어 균형이 좋은 편이에요.'}`,
      `일간을 돕는 기운과 빼는 기운을 비교하면 「${r.strengthTxt}」이에요. ${r.strong ? '신강(身強)은 내 힘이 넉넉하다는 뜻이라, 힘을 밖으로 쓰는 일(표현·재물·성과)을 할 때 운이 돌아요. 힘을 쓰지 않고 쌓아두면 고집과 답답함으로 바뀌어요.' : '신약(身弱)은 약하다는 뜻이 아니라 주변 기운을 잘 받아들인다는 뜻이에요. 나를 도와주는 사람·공부·안정된 환경이 있을 때 실력이 몇 배로 커져요.'}`,
      `그래서 ${name}님에게 가장 필요한 기운은 ${jo(`${EL_NAME[r.core]}(${EL_HANJA[r.core]})`, '이에요')}. 색·방향·사람·업종에서 이 기운을 가까이할수록 운이 부드럽게 흘러요.`
    ]);

    // 4장: 십성이 앉은 자리
    const tgPos = [];
    known.slice().sort((a, b) => b.i - a.i).forEach(({ i, p }) => {
      if (i !== 1) tgPos.push(`${POS[i].k} 천간 ${p.stem.ko}(${p.stem.hz}) · ${p.stem.tg} — ${TG_AT[p.stem.tg] ? TG_AT[p.stem.tg][posIdx[i]] : ''}`);
      tgPos.push(`${POS[i].k} 지지 ${p.branch.ko}(${p.branch.hz}) · ${p.branch.tg} — ${TG_AT[p.branch.tg] ? TG_AT[p.branch.tg][posIdx[i]] : ''}`);
    });
    addSec(4, '내 사주에 있는 십성 자세히', tgList.map(k => `【${k}(${TG_HJ[k]}) · ${n(k)}개】 ${TG_MS[k]}`));
    addSec(4, '십성이 앉은 자리별 의미', tgPos);
    addSec(4, '십성 다섯 그룹의 균형', [0, 1, 2, 3, 4].map(g => `${GROUP_NAME[g]} ${grp[g]}개 — ${grp[g] >= 3 ? '넘치는 편이에요. ' : grp[g] === 0 ? '없어요. ' : '적당해요. '}${jo(['나를 지키는 힘, 자존심과 동료 운', '표현력·재능·말솜씨', '돈 감각과 현실 감각, 남성에겐 이성 인연', '책임감·명예·직장 운, 여성에겐 이성 인연', '배움·문서·윗사람의 도움'][g], '을')} 뜻해요.`));

    // 5장: 시기별 상세
    const unSeen = new Set();

    // 6장: 신살 자세히

    // 7장
    const LOVE_STYLE = [
      '갑목(甲木)은 연애에서도 곧고 솔직해요. 좋아하면 바로 표현하고 상대를 지켜주려는 마음이 커요. 다만 내 방식대로 이끌려는 경향이 있어, 상대의 속도를 기다려주면 관계가 훨씬 편안해져요.',
      '을목(乙木)은 부드럽게 다가가 오래 머무는 연애를 해요. 상대에게 맞춰주는 능력이 뛰어나지만, 서운함을 참다가 혼자 지치기 쉬워요. 원하는 걸 작게라도 말하는 연습이 필요해요.',
      '병화(丙火)는 뜨겁고 화끈한 연애를 해요. 이벤트와 표현이 풍부해 상대를 행복하게 해줘요. 다만 금방 달아오르고 금방 식을 수 있어서, 일상의 작은 약속을 지키는 게 관계를 오래 가게 해요.',
      '정화(丁火)는 촛불처럼 은은하고 섬세한 연애를 해요. 작은 것까지 챙기는 다정함이 큰 매력이에요. 대신 혼자 상상하며 불안해하기 쉬우니, 궁금한 건 바로 물어보는 게 좋아요.',
      '무토(戊土)는 산처럼 든든한 연애를 해요. 말보다 행동으로 책임지는 타입이라 믿음을 줘요. 다만 표현이 무뚝뚝해 상대가 사랑을 확인받고 싶어 할 수 있어요. 한마디 말이 큰 힘이 돼요.',
      '기토(己土)는 밭처럼 상대를 품고 키워주는 연애를 해요. 세심하게 챙겨주지만 걱정과 잔소리로 바뀌기 쉬워요. 상대를 믿고 맡기는 여유가 관계를 단단하게 해요.',
      '경금(庚金)은 의리 있고 확실한 연애를 해요. 한번 마음을 주면 끝까지 지켜요. 다만 옳고 그름으로 따지면 상대가 상처받을 수 있어요. 이기는 대화보다 들어주는 대화를 해보세요.',
      '신금(辛金)은 보석처럼 섬세하고 기준이 높은 연애를 해요. 취향과 분위기를 중요하게 여기고, 상대에게도 세련됨을 기대해요. 작은 단점보다 큰 장점을 보려는 마음이 인연을 오래 지켜요.',
      '임수(壬水)는 바다처럼 넓고 자유로운 연애를 해요. 상대를 크게 품지만 구속받는 건 싫어해요. 자유와 책임 사이의 균형을 함께 정해두면 오래 행복한 관계가 돼요.',
      '계수(癸水)는 이슬비처럼 조용히 스며드는 연애를 해요. 공감 능력이 뛰어나 상대 마음을 잘 알아줘요. 다만 속마음을 끝까지 숨기면 오해가 쌓이니, 감정을 글로라도 표현해보세요.'
    ];
    addSec(7, '오행으로 보는 궁합', [MATCH_MS[Math.floor(r.dayStem / 2)]]);
    addSec(7, wed ? '나의 사랑 방식' : '나의 연애 스타일', [wed ? LOVE_STYLE[r.dayStem].replace(/연애를/g, '사랑을').replace(/연애/g, '사랑') : LOVE_STYLE[r.dayStem], wed ? `${EL_NAME[r.core]} 기운을 가진 배우자·가족과 함께할 때 마음이 가장 편해요. 서운한 건 쌓아두지 말고, 고마운 건 말로 꺼내면 정이 오래가요.` : `${EL_NAME[r.core]} 기운의 사람에게 끌리면 좋은 인연이에요. ${['성장하려는 의지가 있고 새로운 걸 함께 배우는 사람', '밝고 표현이 풍부해 나를 웃게 하는 사람', '듬직하고 안정감을 주는 사람', '원칙이 분명하고 약속을 지키는 사람', '생각이 깊고 내 이야기를 들어주는 사람'][r.core]}이 ${name}님의 짝이에요.`]);

    // 8장: 기둥별 재물
    addSec(8, '기둥별 재물운의 기운', wealthRows);
    addSec(8, `${GROUP_SHORT[topG]} 사주의 돈 버는 법`, [MONEY_MS[topG]]);
    addSec(8, '재물운이 삶에 주는 영향', [
      `${name}님에게 돈은 ${['자존심과 독립의 수단', '재능을 인정받은 결과', '안정과 자유를 주는 도구', '책임과 명예를 지키는 기반', '배움과 여유를 사는 수단'][topG]}이에요. 그래서 ${['남에게 손 벌리지 않을 때', '좋아하는 일로 벌 때', '숫자로 쌓이는 게 보일 때', '정당하게 인정받을 때', '마음의 여유가 있을 때'][topG]} 가장 큰 만족을 느껴요.`,
      r.strong ? '기운이 강해 돈이 들어올 때 크게 들어오고, 나갈 때도 크게 나가요. 들어오는 시기에 “안 쓰는 통장”을 따로 만들어두는 것이 평생 재물운을 지키는 비결이에요.' : '기운이 섬세해 큰 한 방보다 꾸준한 흐름이 맞아요. 수입원을 하나 더 만드는 것보다 지출 구조를 정리하는 것이 재산을 더 빨리 늘려줘요.'
    ]);

    // 9장: 기둥별 직업
    addSec(9, '기둥별 직업적 의미', jobRows);
    C[8].secs.unshift(['나에게 일이란', [`${name}님은 ${GROUP_SHORT[topG]} 사주예요. ${['내 판을 직접 짜고 결정할 수 있을 때', '내 손으로 만든 결과물이 보일 때', '노력이 숫자와 성과로 돌아올 때', '조직 안에서 인정받고 올라갈 때', '전문성이 깊어지고 존중받을 때'][topG]} 일이 가장 즐거워요.`, r.strong ? '기운이 강해 주도권이 없는 자리에서는 금방 답답해져요. 작은 프로젝트라도 내가 책임지는 일을 맡으면 실력이 폭발해요.' : '기운이 섬세해 좋은 리더와 동료를 만나는 것이 연봉보다 중요해요. 배울 수 있는 곳에서 3년을 버티면 전문가로 자리 잡아요.']]);

    // 10장: 기둥별 기운
    addSec(10, '기둥별 기운과 몸', known.slice().sort((a, b) => b.i - a.i).map(({ i, p }) => `${POS[i].k} ${gzStr(p)} — ${EL_NAME[p.stem.el]}·${EL_NAME[p.branch.el]} 기운. ${POS[i].life.split('(')[0]}에는 ${EL_ORGAN[p.branch.el].split(', ').slice(0, 2).join('·')} 쪽을 특히 살펴보세요.`));
    addSec(10, '오행으로 보는 체질', [...new Set([most, ...lack])].map(i => `【${EL_NAME[i]}(${EL_HANJA[i]}) ${i === most ? '많음' : '없음'}】 ${HEALTH_MS[i]}`));
    addSec(10, '계절별 관리', [`봄에는 간·눈, 여름에는 심장·수면, 환절기에는 위장, 가을에는 폐·피부, 겨울에는 신장·허리를 챙기세요. ${name}님은 ${[2, 5, 8, 11].includes(r.pillars[2].branch.idx) ? '절기로 ' : ''}${['봄', '여름', '가을', '겨울'][r.season]}생이라 ${['봄철 피로와 춘곤증', '여름철 열과 수면 부족', '가을철 건조함과 호흡기', '겨울철 냉기와 허리'][r.season]}에 특히 민감할 수 있어요.`]);

    // 11장: 대운 자세히
    const nowI = Math.max(0, DY.findIndex(d => d.now));
    addSec(11, '지금과 다음 대운 깊이 보기', DY.slice(nowI, nowI + 3).map(d => `【${d.start}~${d.end}세 ${d.ko}(${d.gz}) · ${d.tg} 대운${d.now ? ' ◀ 지금' : ''}】 ${DAEUN_MS[d.tg]} ${d.sc >= 1 ? '게다가 내게 필요한 기운이 들어오는 좋은 흐름이라, 이 시기의 노력은 평소보다 크게 돌아와요.' : d.sc <= -1 ? '다만 내 기운과 거슬러 흐르는 시기라, 확장보다 내실을 다지면 다음 대운에서 크게 도약해요.' : '내 기운과 크게 부딪히지 않는 흐름이라, 꾸준히 쌓은 만큼 결과가 돌아와요.'}`));
    addSec(11, '대운별 자세한 풀이', DY.filter(d => d.end >= r.age - 10).map(d => `${d.start}~${d.end}세 ${d.ko}(${d.gz}) · ${d.tg}${d.now ? ' ◀ 지금' : ''} — ${d.body} ${d.sc >= 1 ? '용신을 돕는 좋은 흐름이라 적극적으로 기회를 잡으세요.' : d.sc <= -1 ? '기운이 거슬러 흐르는 시기라 무리한 확장보다 내실과 건강을 먼저 챙기세요.' : '크게 기울지 않는 흐름이라 꾸준히 쌓은 것이 결과로 돌아와요.'}`));

    // 12장: 연도별 자세히
    const TG_YEAR_DO = { 비견: '함께할 동료를 찾고, 혼자 결정한 일은 한 번 더 점검하기', 겁재: '지출 상한선 정하기, 동업·보증은 미루기', 식신: '새 취미·부업 시작하기, 건강 루틴 만들기', 상관: '실력을 보여줄 무대 찾기, 윗사람과 말다툼 피하기', 편재: '기회가 오면 잡되 투자 한도 정해두기', 정재: '저축 비율 올리기, 계약은 꼼꼼히', 편관: '무리한 일정 줄이기, 건강검진 받기', 정관: '승진·자격 도전하기, 평판 관리하기', 편인: '전문 공부 시작하기, 혼자만의 시간 확보하기', 정인: '시험·자격증 도전하기, 귀인의 조언 듣기' };
    addSec(12, '연도별 할 일', yrs.map(x => `${x.y}년 · ${x.tg} — ${TG_YEAR[x.tg]} 할 일: ${TG_YEAR_DO[x.tg]}.`));

    // 기혼이면 연애운·결혼 시기 칸은 빼요
    const KID_AT = { 비견: '자녀와 친구처럼 허물없이 지내는 사이예요.', 겁재: '자녀가 일찍 독립해 제 몫을 챙겨요. 믿고 맡기면 든든한 버팀목이 돼요.', 식신: '자녀 덕에 웃을 일이 많고, 함께 먹고 노는 시간이 복이 돼요.', 상관: '자녀가 재주 많고 개성이 뚜렷해요. 하고 싶은 걸 응원해 주면 크게 피어나요.', 편재: '자녀가 활동적이고 넓은 세상으로 나가요. 멀리 있어도 마음은 가까운 사이예요.', 정재: '자녀가 알뜰하고 성실해 노후에 든든한 힘이 돼요.', 편관: '자녀 걱정이 생길 수 있지만, 그만큼 강하게 자라 제 길을 개척해요.', 정관: '자녀가 반듯하게 자라 집안의 자랑이 돼요.', 편인: '자녀가 독특한 재능을 가졌어요. 간섭보다 믿음이 자녀를 키워요.', 정인: '자녀가 효심이 깊고, 말년에 보살핌을 받는 복이 있어요.' };
    if (wed && r.age >= 60) {
      const kidN = female ? grp[1] : grp[3], kp = P[0];
      C[6].secs.splice(C[6].secs.length - 1, 0, ['자녀·손주와의 인연', [
        `${female ? '여성에게 자녀는 식상(食傷)' : '남성에게 자녀는 관성(官星)'}이에요. ${name}님 사주에는 ${kidN}개가 있어요. ${kidN >= 2 ? '자녀·손주와 정이 많아 집안에 아이들 웃음이 끊이지 않는 사주예요. 걱정이 잔소리로 바뀌지 않게 한 발 물러서 지켜봐 주면 더 자주 찾아와요.' : kidN === 1 ? '자녀와 깊고 진한 인연이에요. 많은 말보다 꾸준한 관심과 안부 한마디가 큰 힘이 돼요.' : '자녀와 적당한 거리를 두고 서로의 삶을 존중할 때 정이 오래가는 사주예요. 먼저 안부를 건네면 손주들이 더 반가워해요.'}`,
        r.hasTime && !kp.unknown ? `자녀 자리(시주)에는 ${TG_NICK[kp.branch.tg]} 기운이 있어요. ${KID_AT[kp.branch.tg] || ''}` : '태어난 시간을 넣으면 자녀 자리(시주)까지 더 자세히 볼 수 있어요.',
        `${EL_NAME[r.core]} 기운이 강한 손주와 특히 잘 통해요. 함께 산책하고 맛있는 걸 나누는 시간이 말년의 가장 큰 복이 돼요.`
      ]]);
    }
    // 기혼이면 연애·이성·결혼 표현을 부부·가족 표현으로 바꿔요
    if (wed) {
      const FIX = [
        ['승진·합격·결혼 같은', '승진·합격·집안 경사 같은'], ['승진·합격·결혼처럼', '승진·합격·집안 경사처럼'], ['편안한 결혼 생활을 해요', '편안한 부부 사이예요'],
        [/(남|여)성에게는 결혼이나 배우자와 관련된 좋은 일이/g, '배우자와 관련된 좋은 일이'],
        ['남성에게는 이성 인연이 활발해지는 시기예요.', '남성에게는 아내와 함께하는 일이 늘어나는 시기예요.'],
        ['여성에게는 강한 인연이 들어오는 시기이기도 해요.', '여성에게는 남편과의 관계가 깊어지는 시기이기도 해요.'],
        ['남성에겐 이성 인연을 뜻해요', '남성에겐 아내를 뜻해요'], ['여성에겐 이성 인연을 뜻해요', '여성에겐 남편을 뜻해요'],
        ['여자에게는 이성 인연이에요', '여자에게는 남편의 별이에요'], ['남자에게는 아버지·이성 인연도 뜻해요', '남자에게는 아버지·아내도 뜻해요'],
        ['강하고 개성 있는 이성 인연을 뜻해요', '강하고 개성 있는 남편 기운을 뜻해요'],
        ['아내 인연을 뜻하기도 해요', '아내를 뜻하기도 해요'], ['남편 인연을 뜻하기도 해요', '남편을 뜻하기도 해요'],
        ['아버지와 이성 인연을 뜻하기도 해요', '아버지와 아내를 뜻하기도 해요'],
        ['연애에서는 인기가 많고,', '사람들 사이에서 인기가 많고,'], ['이성 인기도 있는 편이에요', '사람들에게 인기도 있는 편이에요'],
        ['결혼 상대로 좋은 편이에요', '오래 함께하기 좋은 짝이에요'], ['결혼운이 안정적이에요', '부부 사이가 안정적이에요'],
        ['배우자 인연이에요', '배우자 복이 있어요'], [/연애/g, '사랑'], [/이성 인연/g, '부부의 정']
      ];
      const fx = t => FIX.reduce((a, [x, y]) => a.split ? (typeof x === 'string' ? a.split(x).join(y) : a.replace(x, y)) : a, t);
      for (let n = 0; n < C.length; n++) C[n] = JSON.parse(fx(JSON.stringify(C[n])));
    }
    if (wed) C[6].secs = C[6].secs.filter(([h]) => !['부부의 정', '부부 정이 깊어지는 때'].includes(h));
    // 같은 문장이 앞 장에서 이미 나왔으면 뒤에서는 빼요 (짧은 문장·표 칸은 그대로)
    const seenS = new Set(), key = t => t.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    for (const c of C) {
      c.secs = c.secs.map(([h, ps]) => [h, ps.map(p => { if (typeof p !== 'string') return p; const parts = p.split(/(?<=[.!?])\s+/); const kept = parts.filter(sn => { const k = key(sn); if (k.length < 18) return true; if (seenS.has(k) && c.no !== 5) return false; seenS.add(k); return true; }); return kept.join(' '); }).filter(p => typeof p !== 'string' || p.replace(/^[^가-힣]*/, '').trim().length > 0)]).filter(([, ps]) => ps.length);
    }
    return C;
  }
  /*@report-end*/

  /* 3장 원고 사이에 넣을 개인 문장 재료 (모든 일주 공통 규칙) */
  function premiumReportParts(r) {
    const seasonEl = [0, 1, 3, 4][r.season];
    const rel = (seasonEl - r.me + 5) % 5; // 0 비겁 1 식상 2 재성 3 관성 4 인성
    const seasonLine = [
      '태어난 계절이 나와 같은 기운이라 자존심과 추진력이 한층 강해요. 내 힘을 믿되 혼자 다 하려고 하지만 않으면 돼요.',
      '태어난 계절이 내가 낳는 기운이라 표현력과 재능이 더 살아나요. 이 일주의 재주가 밖으로 잘 드러나는 계절에 태어났어요.',
      '태어난 계절이 재물의 기운이라 현실 감각과 돈 감각이 더 예민해요. 재능을 결과로 바꾸는 힘이 커요.',
      '태어난 계절이 나를 다잡는 기운이라 책임감과 긴장감이 더해져요. 조직과 규칙 안에서 인정받는 힘이 있어요.',
      '태어난 계절이 나를 돕는 기운이라 배움과 주변의 도움이 더 많이 들어와요. 귀인을 만나기 쉬운 계절이에요.'
    ][rel] + (r.johu === 1 ? ' 다만 차가운 계절이라 몸과 마음을 데워줄 화(火)가 특히 필요해요.' : r.johu === 4 ? ' 다만 뜨거운 계절이라 열기를 식혀줄 수(水)가 특히 필요해요.' : '');
    const most = r.counts.indexOf(Math.max(...r.counts));
    const strengthLine = r.strong
      ? '같은 일주 중에서도 밀어붙이는 힘이 센 편이라, 위의 장점은 더 크게, 고집은 조금 더 조심하면 돼요.'
      : '같은 일주 중에서도 섬세하고 주변 기운을 잘 받는 편이라, 좋은 사람과 환경을 고르는 것이 무엇보다 중요해요.';
    const DY = daeunReading(r), dy = DY.find(d => d.now) || DY[0];
    const dyLine = dy.sc >= 1 ? '이 일주의 장점을 마음껏 펼치기 좋은 때라, 미뤄둔 도전을 꺼내기 좋아요.' : dy.sc <= -1 ? '이 일주의 약점이 드러나기 쉬운 때라, 아래 조언을 특히 챙기면 좋아요.' : '큰 굴곡 없이 흘러가는 때라, 꾸준함이 가장 큰 무기가 돼요.';
    return { season: seasonName(r), monthBranch: BRANCHES_KO[r.pillars[2].branch.idx], seasonLine, mostName: `${EL_NAME[most]}(${EL_HANJA[most]})`, strengthLine, dy, dyLine };
  }

  function reportLength(chs) { return chs.reduce((t, c) => t + c.hl.length + c.secs.reduce((a, [h, ps]) => a + h.length + ps.map(x => typeof x === 'string' ? x : (x.box || x.checks || []).join('')).join('').length, 0), 0); }

  /* ---------- 궁합 ---------- */
  const STEM_HAP = { 0: 5, 5: 0, 1: 6, 6: 1, 2: 7, 7: 2, 3: 8, 8: 3, 4: 9, 9: 4 };
  const BRANCH_HAP = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };
  const SAMHAP = [[8, 0, 4], [11, 3, 7], [2, 6, 10], [5, 9, 1]];

  function compat(a, b) {
    let score = 62;
    const notes = [];
    if (STEM_HAP[a.dayStem] === b.dayStem) { score += 16; notes.push('일간끼리 합(合) — 서로 끌리는 자석 같은 사이'); }
    const ea = STEM_EL[a.dayStem], eb = STEM_EL[b.dayStem];
    if ((ea + 1) % 5 === eb) { score += 7; notes.push('내가 상대를 살려주는 관계'); }
    else if ((eb + 1) % 5 === ea) { score += 9; notes.push('상대가 나를 살려주는 관계'); }
    else if ((ea + 2) % 5 === eb || (eb + 2) % 5 === ea) { score -= 6; notes.push('기운이 부딪혀 밀당이 생기는 관계'); }
    else if (ea === eb) { score += 3; notes.push('같은 기운이라 말 안 해도 통하는 사이'); }
    if (BRANCH_HAP[a.dayBranch] === b.dayBranch) { score += 10; notes.push('배우자 자리끼리 육합 — 생활 궁합이 좋아요'); }
    if (SAMHAP.some(g => g.includes(a.dayBranch) && g.includes(b.dayBranch) && a.dayBranch !== b.dayBranch)) { score += 6; notes.push('일지 삼합 — 함께하면 일이 커져요'); }
    if ((a.dayBranch + 6) % 12 === b.dayBranch) { score -= 10; notes.push('일지 충 — 부딪히지만 그만큼 자극이 되는 사이'); }
    if ((a.yearBranch + 6) % 12 === b.yearBranch) { score -= 4; notes.push('띠끼리 충'); }
    if (BRANCH_HAP[a.yearBranch] === b.yearBranch) { score += 4; notes.push('띠끼리 합'); }
    // 서로 용신 채워주기
    const bMost = b.counts.indexOf(Math.max(...b.counts)), aMost = a.counts.indexOf(Math.max(...a.counts));
    if (a.yong.includes(bMost)) { score += 7; notes.push(`상대에게 많은 ${EL_NAME[bMost]} 기운이 나에게 필요한 기운`); }
    if (b.yong.includes(aMost)) { score += 5; }
    if (a.gi.includes(bMost)) score -= 5;
    // 미세 분산
    score += ((a.dayStem * 7 + b.dayBranch * 3 + b.dayStem) % 5) - 2;
    score = Math.max(38, Math.min(99, Math.round(score)));
    const label = score >= 90 ? '천생연분' : score >= 80 ? '찰떡궁합' : score >= 70 ? '좋은 인연' : score >= 60 ? '노력하면 좋은 사이' : '서로 배울 게 많은 사이';
    return { score, label, notes };
  }


  /* ---------- 커플 궁합 · 재회운 ---------- */
  // 배우자 별: 여자는 나를 극하는 오행(관성), 남자는 내가 극하는 오행(재성)
  function spouseEl(r) { return r.input && r.input.gender === 'M' ? (r.me + 2) % 5 : (r.me + 3) % 5; }
  const LOVE_STYLE = [
    '마음이 가면 직진하는 편, 대신 표현이 서툴러 오해를 사기도 해요',
    '좋으면 온몸으로 티 나는 사람, 뜨겁게 시작하고 쉽게 서운해해요',
    '천천히 믿음을 쌓는 편, 한번 마음 주면 오래가요',
    '선이 분명하고 약속을 중요하게 여겨요, 말보다 행동으로 사랑해요',
    '상대 마음을 먼저 읽는 편, 속마음은 늦게 꺼내요'
  ];
  const FIGHT = {
    same: '둘 다 고집이 비슷해서 누가 먼저 숙이느냐로 다투기 쉬워요',
    gen: '한쪽만 챙기다 지치면 "나만 노력해" 싸움이 나요',
    ctl: '말 한마디가 상대에게 세게 꽂혀요, 서운함이 쌓이기 전에 풀어야 해요'
  };
  const COMM = [
    '하고 싶은 말을 돌려 말하지 않아요, 대신 듣는 쪽이 아플 때가 있어요',
    '감정을 바로 말로 표현해요, 반응이 없으면 서운해해요',
    '말보다 행동으로 보여줘요, 대답이 느려도 마음이 없는 게 아니에요',
    '결론부터 말하는 편이에요, 위로보다 해결책을 먼저 꺼내요',
    '분위기를 먼저 살피고 말해요, 속마음은 한참 뒤에 꺼내요'
  ];
  const RECON = {
    same: '화해법: 잘잘못을 가리기보다 "나도 그랬네" 한마디가 제일 빨라요',
    gen: '화해법: 챙겨준 쪽에게 고맙다는 말을 먼저 하면 금방 풀려요',
    ctl: '화해법: 바로 풀려고 하지 말고 반나절 쉬었다가 부드럽게 다시 말하세요'
  };
  const MONEY = ['미래를 위해 투자하는', '기분 따라 쓰는', '차곡차곡 모으는', '계획대로 쓰는', '정보를 모아 아끼는'];
  function coupleMonths(a, b, now) {
    const out = [];
    for (let i = 0; i < 12 && out.length < 3; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1), br = (d.getMonth() + 1) % 12;
      const good = BRANCH_HAP[br] === a.dayBranch || BRANCH_HAP[br] === b.dayBranch || (a.yong.includes(BRANCH_EL[br]) && b.yong.includes(BRANCH_EL[br]));
      if (good && (br + 6) % 12 !== a.dayBranch && (br + 6) % 12 !== b.dayBranch) out.push(`${d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '년 ' : ''}${d.getMonth() + 1}월`);
    }
    return out;
  }

  /* 커플 궁합 원고 — 두 사람 일간 오행의 관계(같음·생·극)와 각자의 오행으로 길게 풀어요 */
  const CP_REL_MS = {
    same: '두 사람은 일간 오행이 같은 비화(比和)의 관계예요. 같은 오행끼리 만나면 말하지 않아도 통하는 부분이 많아서, 처음 만났을 때부터 오래 알던 사람처럼 편안해요. 좋아하는 것, 싫어하는 것, 화가 나는 지점까지 닮아서 서로를 이해하는 속도가 빨라요. 다만 닮았다는 건 부딪히는 지점도 같다는 뜻이에요. 둘 다 물러서지 않으면 작은 다툼이 자존심 싸움으로 번지기 쉬워요. 이 관계는 “누가 이기느냐”보다 “같은 편이 되는 것”이 핵심이에요. 둘이 함께 바라볼 목표, 예를 들면 여행 계획이나 저축 목표, 함께 배우는 취미를 하나 만들면 닮은 기운이 경쟁이 아니라 협력으로 흘러가요.',
    gen: '두 사람은 일간 오행이 서로를 살려주는 상생(相生)의 관계예요. 한 사람이 다른 사람을 키워주는 흐름이라, 함께 있으면 한쪽은 든든하고 다른 한쪽은 보람을 느껴요. 주는 사람은 상대가 성장하는 모습에서 기쁨을 얻고, 받는 사람은 그 사람 곁에서 마음이 놓여요. 사주에서 가장 자연스럽게 정이 쌓이는 궁합으로 봐요. 다만 주는 쪽이 늘 같은 사람이면, 시간이 지나 “나만 애쓴다”는 서운함이 생길 수 있어요. 받는 쪽은 고마움을 말과 행동으로 자주 표현하고, 주는 쪽은 힘들 때 힘들다고 말하는 연습이 필요해요. 주고받는 방향이 가끔 바뀌면 이 궁합은 오래도록 따뜻해요.',
    ctl: '두 사람은 일간 오행이 서로를 다스리는 상극(相剋)의 관계예요. 상극이라고 하면 나쁜 궁합으로 오해하기 쉽지만, 실제로는 강한 끌림과 긴장감이 함께 있는 관계예요. 서로에게 없는 것을 가진 사람이라 처음에는 그 다름에 끌리고, 시간이 지나면 그 다름 때문에 부딪혀요. 한쪽이 다른 쪽을 바꾸려 할 때 갈등이 커지고, 다름을 인정할 때 관계가 단단해져요. 상극 궁합은 서로를 다듬어주는 숫돌 같아서, 잘 맞춰가면 혼자서는 닿지 못할 만큼 두 사람 모두 성장해요. 말의 온도를 한 단계 낮추고, 지적보다 부탁의 말투를 쓰는 것이 이 궁합을 지키는 가장 좋은 방법이에요.'
  };
  const CP_EL_MS = [
    '목(木) 기운의 사람은 연애에서도 곧고 솔직해요. 마음이 가면 숨기지 못하고, 상대를 성장시키고 싶어 해요. 함께 미래를 그리는 대화를 좋아하고, 약속을 소중히 여겨요. 다만 자기 생각이 옳다고 믿으면 고집을 꺾지 않아서, 상대가 숨이 막힐 수 있어요.',
    '화(火) 기운의 사람은 연애에서 표현이 크고 따뜻해요. 좋아하면 온 세상에 알리고 싶어 하고, 깜짝 이벤트와 다정한 말로 사랑을 보여줘요. 다만 감정이 빨리 달아오르는 만큼 서운함도 빨리 커지고, 반응이 없으면 금세 식은 줄 알고 불안해해요.',
    '토(土) 기운의 사람은 연애에서 묵묵하고 듬직해요. 말보다 행동으로 챙기고, 한번 마음을 주면 쉽게 변하지 않아요. 상대에게 안정감을 주는 사람이에요. 다만 속마음을 잘 말하지 않아서, 서운함을 쌓아두다가 한 번에 터지기도 해요.',
    '금(金) 기운의 사람은 연애에서 분명하고 의리가 있어요. 좋고 싫음이 확실하고, 내 사람이라고 정하면 끝까지 지켜요. 다만 말이 직설적이라 의도와 다르게 상처를 줄 수 있고, 잘못을 인정하는 데 시간이 걸려요.',
    '수(水) 기운의 사람은 연애에서 깊고 섬세해요. 상대의 기분을 잘 읽고, 말하지 않아도 필요한 것을 알아채요. 다만 생각이 많아서 혼자 걱정을 키우거나, 마음을 다 보여주지 않아 상대가 거리감을 느낄 수 있어요.'
  ];
  const CP_KEEP_MS = {
    same: '같은 기운의 커플이 오래가려면 각자의 공간이 꼭 필요해요. 늘 붙어 있으면 닮은 점이 부딪힘으로 바뀌기 쉬우니, 일주일에 한 번은 각자 좋아하는 일을 하는 시간을 정해두세요. 다툼이 생기면 “내가 먼저 사과하는 사람이 이기는 것”이라는 규칙을 둘이 함께 정해두면 좋아요.',
    gen: '서로를 살리는 커플이 오래가려면 고마움을 눈에 보이게 표현해야 해요. 받는 쪽은 작은 일에도 “고마워”를 말로 하고, 주는 쪽은 가끔 “나도 챙겨줘”라고 솔직하게 말하세요. 한 달에 한 번은 평소 받기만 하던 사람이 데이트를 계획하는 날로 정해보세요.',
    ctl: '서로를 다스리는 커플이 오래가려면 싸우는 방법을 먼저 정해야 해요. 화가 났을 때는 바로 말하지 말고 30분 쉬었다가 말하기, “너는 왜”가 아니라 “나는 이랬어”로 말하기처럼 둘만의 규칙을 만드세요. 다름을 고치려 하지 말고 서로의 다른 점을 하나씩 칭찬해보면, 부딪힘이 끌림으로 돌아와요.'
  };
  const CP_MODE_MS = {
    dating: '결혼을 생각한다면 사랑의 크기보다 생활의 리듬이 맞는지가 더 중요해요. 돈을 쓰는 방식, 쉬는 방식, 가족을 대하는 방식을 연애할 때 미리 이야기해 보세요. 사주에서 배우자 자리(일지)가 서로 편안하게 맞닿아 있으면, 큰 다툼이 있어도 결국 같은 집으로 돌아오는 사이예요.',
    some: '썸 단계에서는 상대의 기운이 움직이는 때를 맞추는 것이 중요해요. 둘의 기운이 맞닿는 달에 먼저 연락하면, 같은 말을 해도 훨씬 따뜻하게 전해져요. 너무 오래 재기만 하면 인연의 타이밍이 지나가니, 가볍고 솔직한 한마디로 먼저 문을 여세요.',
    engaged: '결혼 준비는 두 사람이 처음으로 함께 큰 결정을 내리는 시간이에요. 이때 생기는 다툼은 사랑이 부족해서가 아니라 결정 방식이 달라서 생겨요. 큰 결정은 한 사람이 정하고 다른 사람이 따르는 대신, 각자 양보할 수 없는 것 세 가지씩만 정해서 나누면 훨씬 수월해요.',
    married: '부부의 궁합은 시간이 갈수록 새로 만들어져요. 처음의 설렘보다 매일의 작은 습관이 관계를 지켜줘요. 하루 10분이라도 휴대폰을 내려놓고 서로의 하루를 묻는 시간을 가지면, 사주의 부족한 부분도 두 사람의 정으로 충분히 채워져요.'
  };
  const RE_MS = {
    same: '둘은 같은 오행이라 헤어진 뒤에도 서로를 가장 잘 이해하는 사람으로 남아 있어요. 그래서 다시 만나면 금방 예전처럼 편해지지만, 헤어졌던 이유도 금방 다시 나타나요. 재회를 원한다면 “그때 내가 양보하지 못한 것”을 먼저 인정하는 한마디가 가장 큰 열쇠예요.',
    gen: '둘은 서로를 살려주는 관계라 헤어진 뒤에도 그리움이 오래 남아요. 특히 받기만 했던 쪽이 그 빈자리를 더 크게 느껴요. 재회를 원한다면 예전처럼 한쪽만 애쓰는 관계가 되지 않도록, 이번에는 주고받는 균형을 어떻게 맞출지 먼저 생각해두세요.',
    ctl: '둘은 서로를 다스리는 관계라 끌림도 컸던 만큼 상처도 깊었어요. 시간이 지나 감정이 가라앉으면 서로의 좋은 점이 다시 보이기 시작해요. 재회를 원한다면 서두르지 말고, 예전과 달라진 내 모습을 자연스럽게 보여주는 것이 가장 좋은 방법이에요.'
  };

  function couple(a, b, mode = 'dating', now = new Date()) {
    const c = compat(a, b);
    const A = a.input.name, B = b.input.name;
    const ea = STEM_EL[a.dayStem], eb = STEM_EL[b.dayStem];
    const rel = ea === eb ? 'same' : ((ea + 1) % 5 === eb || (eb + 1) % 5 === ea) ? 'gen' : 'ctl';
    const pull = [];
    if (STEM_HAP[a.dayStem] === b.dayStem) pull.push('일간끼리 합이라 처음 본 순간부터 끌렸을 사이');
    if (eb === spouseEl(a)) pull.push(`${B}님이 ${A}님 사주의 배우자 별 자리에 있어요`);
    if (ea === spouseEl(b)) pull.push(`${A}님도 ${B}님 사주의 배우자 별 자리예요`);
    if (!pull.length) pull.push('불꽃보다는 편안함으로 이어지는 사이, 시간이 갈수록 정이 깊어져요');
    const yr = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
    const yb = (yr - 4 + 1200) % 12;
    let year = '올해는 큰 파도 없이 무난하게 흘러가는 해예요';
    if (BRANCH_HAP[yb] === a.dayBranch || BRANCH_HAP[yb] === b.dayBranch) year = '올해는 배우자 자리에 합이 들어와 관계가 한 단계 깊어지기 좋은 해예요';
    else if ((yb + 6) % 12 === a.dayBranch || (yb + 6) % 12 === b.dayBranch) year = '올해는 배우자 자리가 흔들리는 해라 작은 일로 다투기 쉬워요, 말을 아끼면 넘어가요';
    const months = coupleMonths(a, b, now);
    const keep = a.yong.includes(eb) || b.yong.includes(ea)
      ? '서로에게 부족한 기운을 채워주는 사이, 함께 있을수록 둘 다 운이 좋아져요'
      : `둘 다 ${EL_NAME[a.core]} 기운이 들어오는 일을 같이 하면 좋아요 (취미·여행·공부)`;
    const saver = [ea, eb].indexOf([ea, eb].find(e => e === 2 || e === 3));
    const money = `${A}: ${MONEY[ea]} 편, ${B}: ${MONEY[eb]} 편, ${saver >= 0 ? `큰돈 관리는 ${[A, B][saver]}님이 맡으면 안정적이에요` : '통장 하나는 같이 모으고 각자 용돈은 터치하지 않기가 좋아요'}`;
    const bold = [0, 1].includes(ea) ? A : [0, 1].includes(eb) ? B : A;
    const MODE = {
      dating: { em: '💍', t: '결혼으로 이어질까', body: c.score >= 75 ? '결혼 궁합이 좋은 편이에요, 서로의 배우자 별이 맞닿아 있어서 함께 사는 그림이 자연스러워요' : c.score >= 60 ? '연애와 결혼 사이에서 대화가 중요한 사이예요, 생활 방식을 먼저 맞춰보면 결혼까지 무난해요' : '연애는 즐겁지만 결혼은 서로 맞춰야 할 게 많아요, 돈과 가족 문제를 미리 터놓고 얘기해 보세요' },
      some: { em: '💌', t: '고백 타이밍', body: `${jo(months.length ? months[0] : '다음 달', '이')} 둘의 기운이 맞닿는 달이에요, 먼저 움직이면 좋은 쪽은 ${bold}님이에요` },
      engaged: { em: '💒', t: '결혼 준비 궁합', body: `준비하며 부딪히기 쉬운 부분은 ${rel === 'same' ? '서로 양보 안 하는 결정(예식장·신혼집)' : rel === 'gen' ? '한쪽에 쏠리는 준비 부담' : '양가 이야기를 전할 때의 말투'}, 날 잡기 좋은 달은 ${jo(months.length ? months.join(' · ') : '내년 봄', '이에요')}` },
      married: { em: '🏠', t: '부부·가정운', body: `${c.score >= 70 ? '집 안 분위기가 따뜻한 부부예요' : '각자의 시간이 보장될 때 더 화목한 부부예요'}, ${(a.tgCount['식신'] || 0) + (a.tgCount['상관'] || 0) + (b.tgCount['식신'] || 0) + (b.tgCount['상관'] || 0) >= 2 ? '자녀운이 밝아 아이와 함께 웃을 일이 많아요' : '둘만의 시간을 챙길수록 관계가 단단해져요'}, 서로에게 가장 필요한 말은 "${rel === 'ctl' ? '고마워' : rel === 'gen' ? '오늘 힘들었지' : '네 말이 맞아'}"예요` }
    }[mode] || null;
    const ONE = { dating: '좋을 때 말고 힘들 때 어떤지 보게, 그게 진짜 궁합일세', some: '밀당은 짧게 하게, 마음은 타이밍이 전부일세', engaged: '결혼식은 하루지만 결혼은 매일이라네, 작은 것부터 같이 정하게', married: '오래된 사이일수록 고맙다는 말을 아끼지 말게' }[mode] || '';
    return {
      ...c,
      sections: [
        { em: '💘', t: '끌림', body: pull.join(', ') },
        { em: '🔍', t: '두 사람의 오행 관계', body: CP_REL_MS[rel] },
        { em: '💬', t: '연애 스타일', body: loveStyles(a, b) },
        { em: '🗣️', t: '대화 방식', body: `${A}: ${COMM[ea]}, ${B}: ${COMM[eb]}` },
        { em: '⚡', t: '싸움 포인트와 화해법', body: `${FIGHT[rel]}, ${RECON[rel]}` },
        { em: '💰', t: '돈 궁합', body: money },
        ...(MODE ? [{ ...MODE, body: MODE.body + '. ' + CP_MODE_MS[mode] }] : []),
        { em: '📅', t: `${yr}년 커플운`, body: `${year}, 둘에게 좋은 달은 ${jo(months.length ? months.join(' · ') : '하반기', '이에요')}` },
        { em: '🌱', t: '오래가는 비결', body: `${keep}. ${CP_KEEP_MS[rel]}` },
        { em: '🐯', t: '범선생의 한마디', body: ONE }
      ],
      months
    };
  }
  /* ---------- 재회운·연애 스타일 원고 (사람마다 일간 10가지 × 배우자 자리 12가지 × 서로의 십신 자리로 다르게) ---------- */
  const STEM_LOVE = [
    '곧게 뻗은 큰 나무 같은 사람일세. 연애에서도 한번 마음을 정하면 흔들림 없이 상대를 지키려 하고, 둘의 앞날을 먼저 그려보는 사람이지. 상대가 기댈 그늘이 되어주는 걸 사랑이라 믿네. 다만 내가 옳다고 믿는 방향이 분명해서 상대의 속도를 기다려주지 못하고 앞서 걷기 쉽고, 자존심이 상하면 먼저 고개 숙이기가 누구보다 어려운 사람일세.',
    '바람에 흔들리면서도 끝내 해를 찾아가는 화초 같은 사람일세. 연애에서는 부드럽고 눈치가 빨라 상대에게 맞춰주는 재주가 있지. 작은 다정함에 크게 감동하고, 함께한 시간이 늘수록 깊이 뿌리내리네. 다만 서운한 마음을 바로 말하지 않고 돌려 말하다가 상대가 알아채지 못하면 혼자 마음을 접어버리기도 하네. 겉은 여려 보여도 속은 누구보다 질긴 사람일세.',
    '한낮의 해처럼 밝고 숨김없는 사람일세. 좋아하면 온 세상에 티가 나고, 상대를 웃게 하는 데서 가장 큰 기쁨을 얻지. 연애를 시작하는 힘이 크고, 다툼이 있어도 금세 털고 먼저 손 내미는 편이네. 다만 관심이 식은 것 같으면 쉽게 실망하고, 준 만큼 반응이 돌아오지 않으면 열기가 빠르게 식기도 하네. 칭찬과 표현이 이 사람을 움직이는 연료일세.',
    '어둠 속 촛불처럼 조용히 오래 타는 사람일세. 겉으로 요란하지 않아도 상대를 세심하게 살피고, 기념일이나 지나가듯 한 말까지 오래 기억하지. 한 사람에게 깊이 집중하는 연애를 하네. 다만 마음이 예민해서 무심한 한마디에 오래 상처받고, 그 상처를 티 내지 않다가 어느 날 조용히 거리를 두기도 하네. 꺼진 줄 알았던 불씨가 오래 남는 사람일세.',
    '큰 산처럼 묵직하고 믿음직한 사람일세. 말보다 행동으로 곁을 지키고, 상대가 흔들릴 때 가장 든든한 버팀목이 되어주지. 쉽게 마음을 열지 않지만 한번 연 마음은 오래가네. 다만 감정 표현이 서툴러 상대가 사랑받는지 헷갈리게 만들 때가 있고, 변화를 싫어해 관계가 제자리걸음이어도 그냥 두는 편이네. 움직이기까지 오래 걸려도 움직이면 끝까지 가는 사람일세.',
    '곡식을 기르는 너른 밭처럼 품이 넓은 사람일세. 상대의 필요를 먼저 챙기고, 생활 속 작은 부분까지 살뜰하게 돌보지. 함께 있으면 편안하고 따뜻한 연애를 하네. 다만 남의 마음을 먼저 생각하느라 내 서운함은 뒤로 미루고, 참고 참다가 한꺼번에 지쳐버리기 쉽네. 걱정이 많아 상대의 작은 변화에도 마음이 쓰이는 사람일세.',
    '단단한 금속처럼 맺고 끊음이 분명한 사람일세. 좋고 싫음이 확실하고, 내 사람이라 정하면 의리로 끝까지 지키지. 약속과 신뢰를 무엇보다 중요하게 여기네. 다만 말이 직설적이라 의도와 다르게 상처를 주기 쉽고, 잘못을 인정하는 데 시간이 걸리네. 한번 돌아서면 쉽게 뒤돌아보지 않는 결단력도 함께 가진 사람일세.',
    '갈고닦은 보석처럼 섬세하고 기준이 높은 사람일세. 분위기와 말투, 작은 매너 하나까지 눈여겨보고, 나를 소중히 대해주는 사람에게 마음을 열지. 연애에서도 깔끔하고 품위 있는 관계를 원하네. 다만 자존심이 강하고 예민해서 서운한 일이 생기면 말없이 차갑게 굴며 상대가 먼저 알아주기를 기다리네. 상처를 오래 기억하는 만큼 정도 오래 남는 사람일세.',
    '넓은 바다처럼 품이 크고 자유로운 사람일세. 상대를 구속하지 않고 넉넉하게 받아주며, 대화가 잘 통하는 연애를 좋아하지. 상황 판단이 빠르고 위기에도 침착하네. 다만 속을 다 보여주지 않아 상대가 거리감을 느끼기 쉽고, 답답하면 훌쩍 혼자만의 시간으로 떠나버리기도 하네. 붙잡으면 빠져나가고, 믿고 두면 제 발로 돌아오는 사람일세.',
    '비처럼 조용히 스며드는 사람일세. 상대의 기분을 누구보다 잘 읽고, 말하지 않아도 필요한 것을 알아채지. 감수성이 풍부해 깊은 교감을 나누는 연애를 하네. 다만 생각이 많아 혼자 걱정을 키우고, 상처받을까 봐 진심을 끝까지 숨기기도 하네. 표현은 적어도 마음속으로는 누구보다 오래 그리워하는 사람일세.'
  ];
  const BRANCH_WANT = [
    '배우자 자리에 자(子)수가 있어, 겉으로는 담담해도 속으로는 다정한 말과 스킨십으로 사랑을 확인받고 싶어 하네. 연락이 뜸해지면 불안이 커지는 자리일세.',
    '배우자 자리에 축(丑)토가 있어, 화려한 연애보다 오래 믿을 수 있는 사람을 원하네. 신뢰가 한번 깨지면 회복이 가장 더딘 자리일세.',
    '배우자 자리에 인(寅)목이 있어, 함께 성장하고 새로운 걸 같이 해볼 수 있는 사람에게 끌리네. 관계가 제자리걸음이면 답답함을 크게 느끼는 자리일세.',
    '배우자 자리에 묘(卯)목이 있어, 다정하고 섬세하게 챙겨주는 연애를 원하네. 무심한 태도에 가장 크게 상처받는 자리일세.',
    '배우자 자리에 진(辰)토가 있어, 속이 깊고 생각이 많은 사람을 원하네. 겉으로 드러내지 않는 기대가 커서 서운함이 조용히 쌓이기 쉬운 자리일세.',
    '배우자 자리에 사(巳)화가 있어, 열정적이면서도 똑똑한 사람에게 끌리네. 관심과 질투가 함께 커서 애정 확인이 꼭 필요한 자리일세.',
    '배우자 자리에 오(午)화가 있어, 함께 있으면 설레고 신나는 연애를 원하네. 좋을 때와 다툴 때의 온도 차가 큰 자리일세.',
    '배우자 자리에 미(未)토가 있어, 따뜻하게 보살펴주고 가족처럼 편한 사람을 원하네. 서운함을 오래 품고 있다가 한참 뒤에 꺼내는 자리일세.',
    '배우자 자리에 신(申)금이 있어, 능력 있고 현실 감각이 좋은 사람에게 끌리네. 말보다 결과로 사랑을 보여주길 바라는 자리일세.',
    '배우자 자리에 유(酉)금이 있어, 깔끔하고 자기 관리를 잘하는 사람을 원하네. 기준이 분명해 실망하면 마음이 빨리 닫히는 자리일세.',
    '배우자 자리에 술(戌)토가 있어, 의리 있고 한결같은 사람을 원하네. 한번 믿으면 끝까지 믿지만 배신감에는 누구보다 단호한 자리일세.',
    '배우자 자리에 해(亥)수가 있어, 마음이 넓고 나를 있는 그대로 받아주는 사람을 원하네. 혼자 있는 시간을 존중받지 못하면 숨 막혀 하는 자리일세.'
  ];
  const STEM_AFTER = [
    '갑목 일간이라 헤어진 뒤에도 먼저 연락하는 건 자존심이 허락하지 않네. 대신 상대의 소식을 다른 사람을 통해 조용히 듣고 있을 가능성이 크네.',
    '을목 일간이라 겉으로는 잘 지내는 척해도, 익숙했던 사람의 빈자리에 오래 흔들리네. 부드러운 안부 한마디에 마음이 쉽게 풀리는 편일세.',
    '병화 일간이라 감정을 오래 숨기지 못하네. 화가 풀리고 나면 지나간 일처럼 웃으며 연락을 받을 수 있는 사람일세.',
    '정화 일간이라 상처를 오래 기억하지만 좋았던 순간도 그만큼 오래 간직하네. 기념일이나 둘만 알던 장소에서 마음이 흔들리기 쉽네.',
    '무토 일간이라 한번 정리한 마음을 쉽게 되돌리지 않네. 다만 시간이 충분히 지나고 진심이 보이면 천천히 다시 문을 여는 사람일세.',
    '기토 일간이라 정이 많아 헤어진 뒤에도 상대가 잘 지내는지 걱정하네. 미안함과 아쉬움이 함께 남아 있는 경우가 많네.',
    '경금 일간이라 결단을 내리면 뒤돌아보지 않으려 애쓰네. 다만 의리가 남아 있어서 힘든 일이 생겼다는 소식에는 마음이 움직이네.',
    '신금 일간이라 상처받은 자존심이 회복되기 전까지는 차갑게 굴 수 있네. 정중하고 깔끔한 사과에 가장 크게 마음이 풀리는 사람일세.',
    '임수 일간이라 헤어진 뒤 바쁘게 지내며 생각을 밀어두지만, 문득 연락하고 싶어지는 순간이 불쑥 찾아오는 사람일세.',
    '계수 일간이라 혼자 있을 때 지난 연애를 가장 많이 곱씹네. 먼저 연락하지는 못해도 연락이 오면 반가움을 숨기기 어려운 사람일세.'
  ];
  function strengthLine(r) {
    return r.strength === '태강' || r.strength === '신강' ? `사주가 강한 편(${r.strengthTxt})이라 관계에서 주도권을 쥐려 하고, 내 방식이 맞다고 믿을 때가 많네.`
      : `사주가 여린 편(${r.strengthTxt})이라 상대에게 맞춰주다 지치기 쉽고, 버팀목이 되어줄 사람을 찾네.`;
  }
  // a가 b를 어떻게 느끼는지 (a 기준 b의 십신 자리)
  function viewLine(a, b) {
    const A = a.input.name, B = b.input.name, k = (STEM_EL[b.dayStem] - STEM_EL[a.dayStem] + 5) % 5, M = a.input.gender === 'M';
    return [
      `${A}님에게 ${B}님은 나와 같은 기운(비겁) 자리일세. 연인이면서 친구 같고, 때로는 경쟁자처럼 자존심이 부딪히는 상대로 느끼지.`,
      `${A}님에게 ${B}님은 내 기운을 쏟는 자리(식상)일세. 챙겨주고 표현하고 싶은 상대라, 해준 만큼 알아주지 않으면 허탈함이 크네.`,
      `${A}님에게 ${B}님은 이끌고 지키고 싶은 자리(재성)일세. ${M ? '남자 사주에서 재성은 아내 별이라, 처음부터 내 사람으로 품고 싶었던 상대일세.' : '현실을 같이 꾸리고 싶은 상대라, 주도권을 쥐려 할 때 다툼이 생기기 쉽네.'}`,
      `${A}님에게 ${B}님은 나를 다잡는 자리(관성)일세. ${M ? '존중하면서도 어딘가 눌리는 느낌이 들어, 가까울수록 숨이 막힐 때가 있는 상대일세.' : '여자 사주에서 관성은 남편 별이라, 끌리면서도 긴장되고 인정받고 싶은 상대일세.'}`,
      `${A}님에게 ${B}님은 기운을 채워주는 자리(인성)일세. 기대고 위로받고 싶은 상대라, 떨어져 있으면 빈자리가 가장 크게 느껴지네.`
    ][k];
  }
  // 한 사람의 연애 스타일 (일간·배우자 자리·상대를 보는 자리·신강약을 합쳐 사람마다 다르게)
  function loveProfile(a, b) {
    const e = STEM_EL[a.dayStem];
    return `【${a.input.name}님 · ${STEMS_KO[a.dayStem]}${'목화토금수'[e]} 일간】 ${a.input.name}님은 ${STEM_LOVE[a.dayStem]} ${BRANCH_WANT[a.dayBranch]} ${viewLine(a, b)} ${strengthLine(a)}`;
  }
  function loveStyles(a, b) {
    const same = a.dayStem === b.dayStem && a.dayBranch === b.dayBranch;
    return loveProfile(a, b) + ' <br>' + loveProfile(b, a) + (same ? ` <br>두 사람은 일주(日柱)까지 똑같은 보기 드문 사이일세. 거울을 보듯 서로의 장단점이 그대로 보여서, 상대의 단점이 곧 내 단점이라는 걸 인정할 때 관계가 편해지네.` : '');
  }
  const HEART_MS = [
    'B님에게 A님은 나와 같은 기운, 곧 편한 친구 같은 자리에 있네. 연인으로 만났지만 마음 한쪽에서는 단짝처럼 여겼던 사람이라, 미움보다는 아쉬움이 더 크게 남아 있지. 둘이 다툴 때도 사실은 너무 닮아서 부딪혔다는 걸 B님도 어렴풋이 알고 있네. 이런 자리의 상대는 무거운 고백보다 예전처럼 편하게 말을 거는 사람에게 다시 마음을 여네. 다만 B님은 지금 “다시 시작해도 또 같은 일로 싸우지 않을까”를 가장 걱정하고 있으니, 달라진 점을 말보다 태도로 보여줘야 하네.',
    'B님에게 A님은 함께 있으면 기운이 밖으로 흘러나오는 자리, 곧 같이 웃고 떠들던 사람으로 남아 있네. B님은 둘이 함께했던 즐거운 장면들, 여행이나 맛집, 늦게까지 이어지던 대화를 자주 떠올리지. 이런 자리의 상대는 심각한 이야기보다 가볍고 유쾌한 계기로 다시 이어지기 쉽네. 다만 B님은 A님 곁에서 기운을 많이 쏟았던 만큼 지쳐 있던 순간도 있었으니, 다시 다가갈 때는 B님을 웃게 해주던 예전 모습을 먼저 보여주게. 부담 없는 안부가 생각보다 큰 문을 열어주네.',
    'B님에게 A님은 챙겨주고 지켜주고 싶은 자리에 있네. 헤어진 지금도 A님이 밥은 잘 먹는지, 힘든 일은 없는지 마음 한쪽에서 신경 쓰고 있을 가능성이 크지. 아직 정이 남아 있다는 뜻일세. 다만 이 자리의 상대는 책임감이 큰 만큼 “다시 만나서 또 실망시키면 어쩌나” 하는 부담도 함께 느껴서 먼저 연락하는 건 망설이네. A님이 혼자서도 잘 지내는 모습을 보여주면 B님은 오히려 안심하고 다가오기 쉬워지네. 기대려 하기보다 단단해진 모습을 보여주는 것이 열쇠일세.',
    'B님에게 A님은 나를 다잡고 긴장하게 만드는 자리에 있네. 함께 있을 때 존중하면서도 어딘가 눌리는 느낌, 잘 보여야 한다는 부담을 느꼈던 상대지. 그래서 B님은 A님을 의식은 하지만 다시 다가가기엔 부담을 느끼는 상태일세. 이 자리에서는 몰아붙이면 더 멀어지네. 잘잘못을 따지거나 답을 재촉하는 연락은 금물이고, B님이 숨 쉴 공간을 충분히 준 뒤 편안한 말투로 다가가야 하네. 부담이 걷히면 B님 마음속에 있던 존중과 끌림이 다시 드러나는 관계일세.',
    'B님에게 A님은 기운을 채워주던 자리, 곧 기대고 싶었던 사람으로 남아 있네. 힘든 날이면 가장 먼저 생각나는 사람이 A님일 가능성이 크지. 헤어진 뒤 B님이 느끼는 빈자리는 생각보다 크고, 특히 일이 안 풀리거나 지칠 때 그리움이 깊어지네. 이 자리의 상대는 A님이 예전처럼 따뜻하게 받아줄 거라는 믿음이 생길 때 다시 손을 내미네. 다만 다시 만나도 A님 혼자 다 받아주는 관계가 되면 또 지치니, 이번에는 기대는 것과 기대게 하는 것의 균형을 처음부터 이야기해두게.'
  ];
  const WHY_MS = {
    same: '두 사람은 같은 오행이라 서로를 가장 잘 아는 사이였지만, 그래서 더 물러설 줄 몰랐네. 둘 다 자기 방식이 분명해서 누군가 한 발 양보해야 할 타이밍을 번번이 놓친 게 컸지. 싸움의 내용보다 “왜 나만 맞춰야 하나”라는 자존심이 관계를 지치게 만들었네. 사랑이 식어서가 아니라, 닮은 두 사람이 같은 자리를 차지하려다 부딪힌 걸세.',
    gen: '두 사람은 한쪽이 다른 쪽을 살려주는 상생의 관계였네. 그런데 주는 사람은 늘 주고 받는 사람은 늘 받는 흐름이 굳어지면서 균형이 무너졌지. 주던 쪽은 “나만 애쓴다”는 서운함이 쌓였고, 받던 쪽은 그 마음을 제때 알아채지 못했네. 마음이 없어서 헤어진 게 아니라, 고마움을 주고받는 방식이 어긋난 걸세.',
    ctl: '두 사람은 서로를 다스리는 상극의 관계라 끌림만큼 긴장도 컸네. 처음엔 서로의 다름이 매력이었지만, 시간이 지나며 상대를 내 방식대로 바꾸려는 말들이 상처로 쌓였지. 한마디 한마디가 지적처럼 들리기 시작하면서 좋아하는 마음보다 서운함이 커진 걸세.'
  };
  const TIE_MS = {
    '일간 합': '두 사람의 일간이 서로 합(合)을 이루고 있네. 일간 합은 처음 만난 순간부터 이유 없이 끌리는 인연이라, 헤어져도 쉽게 잊히지 않는 끈일세.',
    '배우자 자리 합': '배우자 자리(일지)끼리도 합을 이루고 있어, 함께 사는 그림과 생활의 리듬이 잘 맞는 사이일세. 다시 만나면 일상이 금방 자연스러워지네.',
    '배우자 별': '한 사람이 다른 사람 사주의 배우자 별 자리에 있네. 사주가 이 사람을 짝으로 알아보고 있다는 뜻이라, 시간이 지나도 마음 한쪽에 남는 상대일세.'
  };
  const AGAIN_MS = {
    same: '다시 만나면 “누가 먼저”를 따지는 순간 예전으로 돌아가네. 둘 다 자기 방식이 분명하니 감정이 아니라 규칙으로 다툼을 다뤄야 하네. 예를 들어 싸우면 24시간 안에 먼저 연락하기, 사과는 이긴 사람이 아니라 먼저 진정된 사람이 하기 같은 약속을 처음부터 정해두게. 같은 기운끼리 늘 붙어 있으면 숨이 막히니, 일주일에 하루는 각자 시간을 보내는 날로 정해두면 좋네. 헤어진 이유를 다시 꺼내 따지기보다 “이번엔 이렇게 해보자”는 약속으로 이야기를 시작하게. 닮은 두 사람이 같은 편이 되면 누구보다 든든한 짝이 되네.',
    gen: '다시 만나면 주고받는 걸 눈에 보이게 나누게. 예전에는 한 사람이 챙기고 한 사람이 받는 흐름이 굳어져 지쳤으니, 이번에는 데이트 계획을 번갈아 짜고 먼저 연락하는 사람이 정해지지 않게 하게. 받던 쪽은 고맙다는 말을 하루 한 번은 꼭 하고, 주던 쪽은 힘들 때 참지 말고 “나도 챙겨줘”라고 말하는 연습을 해야 하네. 작은 선물이나 손편지처럼 마음을 눈으로 확인할 수 있는 표현이 이 궁합에서는 특히 효과가 크네. 균형만 맞으면 상생 궁합은 시간이 갈수록 정이 깊어지는 사이일세.',
    ctl: '다시 만나면 기분 나쁠 때 바로 말하지 말고 한숨 돌리고 말하게. 상극의 두 사람은 같은 말도 날카롭게 꽂히기 쉬워서, 감정이 올라온 상태의 한마디가 예전 상처를 그대로 다시 건드리네. “너는 왜 그래”가 아니라 “나는 이럴 때 서운해”로 말하는 습관을 들이고, 상대를 고치려 하기보다 다른 점을 하나씩 인정해주게. 다툼이 생기면 30분 쉬었다가 다시 이야기하기 같은 둘만의 규칙도 정해두게. 서로를 다듬어주는 숫돌 같은 사이라, 말의 온도만 낮추면 예전보다 훨씬 단단한 관계가 될 수 있네.'
  };
  const DONT_MS = [
    '급하게 마음을 확인하려 들지 말게. 끈이 굵은 사이일수록 서두르는 순간 상대는 부담을 느끼고 한 걸음 물러서네. “우리 다시 만날 수 있을까” 같은 결론부터 묻는 연락, 답장을 재촉하는 연락은 피하게. 자연스러운 안부 한 번이면 충분하네. SNS에 일부러 잘 지내는 모습이나 의미심장한 글을 올려 반응을 떠보는 것도 금물일세. 상대는 그 의도를 생각보다 잘 알아채네. 함께 아는 친구를 통해 마음을 전하는 것도 오해를 키우기 쉬우니, 할 말은 직접 짧게 하게.',
    '긴 장문 메시지는 금물일세. 그동안 쌓인 마음을 한 번에 쏟아내면 상대는 그 무게에 눌려 답장을 미루게 되네. 짧고 가볍게, 답하기 쉬운 말로 다가가게. 지난 잘잘못을 다시 꺼내 따지거나 “그때 네가 그래서”로 시작하는 말도 피하게. 아직 감정이 남은 사이라 작은 말 한마디에도 예전 상처가 되살아나네. 연락했는데 답이 늦더라도 연달아 보내지 말고 최소 며칠은 기다려주게. 타이밍이 열쇠인 사이라, 기다릴 줄 아는 쪽이 결국 다시 문을 여네.',
    '술 마시고 연락하는 건 절대 하지 말게. 감정이 앞선 밤의 연락은 다음 날 후회만 남기고, 겨우 남아 있던 좋은 기억까지 흐리게 만드네. 상대의 SNS를 계속 들여다보거나 새로운 인연이 있는지 캐묻는 것도 나를 더 아프게 할 뿐일세. 지금은 억지로 끈을 당길 때가 아니라 나를 돌볼 때일세. 잠을 잘 자고, 미뤄둔 일을 하나씩 해내고, 만나고 싶었던 사람들을 만나게. 내가 단단해지면 이어질 인연은 자연스럽게 돌아오고, 아니라면 더 좋은 인연이 그 자리를 채우네.'
  ];

  // 상대가 나를 어떻게 보는지 (상대 기준 내 자리)
  const HEART = {
    0: '편한 친구처럼 여겨요, 미움보다는 아쉬움이 남아 있어요',
    1: '함께 웃던 기억을 자주 떠올려요, 가볍게 다가가면 반가워할 수 있어요',
    2: '아직 챙겨주고 싶은 마음이 남아 있어요, 다만 먼저 연락하기는 망설여요',
    3: '의식은 하지만 부담도 느껴요, 몰아붙이면 더 멀어져요',
    4: '기대고 싶었던 사람으로 기억해요, 힘들 때 생각나는 사람이에요'
  };
  function reunion(a, b, now = new Date()) {
    const c = compat(a, b);
    let p = c.score * 0.7 + 8;
    const tie = [];
    if (STEM_HAP[a.dayStem] === b.dayStem) { p += 8; tie.push('일간 합'); }
    if (BRANCH_HAP[a.dayBranch] === b.dayBranch) { p += 6; tie.push('배우자 자리 합'); }
    if ((a.dayBranch + 6) % 12 === b.dayBranch) { p -= 8; }
    if (STEM_EL[b.dayStem] === spouseEl(a) || STEM_EL[a.dayStem] === spouseEl(b)) { p += 5; tie.push('배우자 별'); }
    const yb = (now.getFullYear() - 4 + 1200) % 12;
    if (BRANCH_HAP[yb] === a.dayBranch || BRANCH_HAP[yb] === b.dayBranch) p += 6;
    if ((yb + 6) % 12 === a.dayBranch || (yb + 6) % 12 === b.dayBranch) p -= 5;
    const pct = Math.max(15, Math.min(92, Math.round(p)));
    // 앞으로 12달 중 연락하기 좋은 달: 그 달 지지가 상대 일지와 합/삼합이거나 내 용신 오행
    const BR_EL = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
    const A = a.input.name, B = b.input.name;
    const ea = STEM_EL[a.dayStem], eb = STEM_EL[b.dayStem];
    const rel = ea === eb ? 'same' : ((ea + 1) % 5 === eb || (eb + 1) % 5 === ea) ? 'gen' : 'ctl';
    // 앞으로 12달 중 연락하기 좋은 달: 그 달 지지가 상대 일지와 합/삼합이거나 내 용신 오행 (달마다 이유도 함께)
    const months = [], monthWhy = [];
    for (let i = 0; i < 12 && months.length < 3; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const br = (d.getMonth() + 1) % 12; // 양력 2월≈인(寅)
      const hap = BRANCH_HAP[br] === b.dayBranch, sam = SAMHAP.some(g => g.includes(br) && g.includes(b.dayBranch) && br !== b.dayBranch), yongM = a.yong.includes(BR_EL[br]);
      if ((hap || sam || yongM) && !((br + 6) % 12 === a.dayBranch)) {
        const m = `${d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '년 ' : ''}${d.getMonth() + 1}월`;
        months.push(m);
        monthWhy.push(`📍 ${m}은 ${hap ? `그 달의 ${BRANCHES_KO[br]}(${BRANCHES[br]}) 기운이 ${B}님의 배우자 자리와 합(合)을 이루는 달이라, 연락이 부드럽게 닿고 반가움이 앞서기 쉬운 달일세.` : sam ? `그 달의 ${BRANCHES_KO[br]}(${BRANCHES[br]}) 기운이 ${B}님의 배우자 자리와 삼합(三合)을 이루는 달이라, 주변 상황이 둘을 자연스럽게 다시 이어주기 쉬운 달일세.` : `${A}님에게 힘이 되는 ${EL_NAME[BR_EL[br]]}(${EL_HANJA[BR_EL[br]]}) 기운이 들어오는 달이라, 내 마음이 안정되어 말실수가 적고 진심이 잘 전해지는 달일세.`}`);
      }
    }
    const monthsMs = months.length
      ? `연락하기 좋은 달은 그 달의 기운이 ${B}님의 배우자 자리(일지)와 어울리거나, ${A}님에게 힘이 되는 기운이 들어오는 때로 골랐네. ${monthWhy.join(' ')} 좋은 달이라도 첫 연락은 짧은 안부로 시작하고, 답이 오면 그 달 안에 가볍게 얼굴 볼 약속까지 이어가는 게 좋네. 이 달들을 놓쳤다면 무리해서 다른 달에 움직이기보다 다음 좋은 달을 기다리는 편이 낫네.`
      : `앞으로 열두 달 안에는 ${B}님의 배우자 자리와 어울리는 달도, ${A}님에게 힘이 되는 기운이 들어오는 달도 뚜렷하지 않네. 이런 해에는 서둘러 연락할수록 말이 엇갈리고 오해가 커지기 쉬우니, 올해는 기다리는 게 답일세. 대신 이 시간을 그냥 흘려보내지 말고, 헤어진 이유를 차분히 돌아보고 내가 달라질 점을 하나씩 실천해두게. 상대가 먼저 연락해온다면 그때는 반갑게 받되, 예전 이야기를 따지기보다 지금의 안부부터 나누게.`;
    const monthFirst = months.length ? monthWhy[0] : '';
    const seen = (ea - eb + 5) % 5; // 상대 기준 내 자리
    const verdict = pct >= 70 ? '다시 이어질 끈이 아직 굵구먼' : pct >= 50 ? '끈은 남아 있다네, 열쇠는 타이밍일세' : '억지로 당기면 끊어질 끈이라네, 새 인연 쪽이 더 밝구먼';
    const band = pct >= 70 ? 0 : pct >= 50 ? 1 : 2;
    const dont = ['급하게 마음을 확인하려 들지 말게, 자연스러운 안부 한 번이면 충분하네', '긴 장문 메시지는 금물일세, 짧고 가볍게 다가가게', '술 마시고 연락하는 건 절대 하지 말게, 지금은 나를 돌볼 때일세'][band];
    const nm = t => t.replace(/A님/g, A + '님').replace(/B님/g, B + '님');
    const heart = nm(HEART_MS[seen]) + ` 게다가 ${B}님은 ${STEM_AFTER[b.dayStem]}`;
    // 헤어진 이유: 오행 관계 + 배우자 자리끼리의 관계 + 두 사람의 신강약
    const clash = (a.dayBranch + 6) % 12 === b.dayBranch, bhap = BRANCH_HAP[a.dayBranch] === b.dayBranch;
    const sa = a.strength === '태강' || a.strength === '신강', sb = b.strength === '태강' || b.strength === '신강';
    const why = WHY_MS[rel]
      + (clash ? ' 게다가 두 사람의 배우자 자리(일지)가 정면으로 부딪히는 충(沖) 관계일세. 생활 리듬, 쉬는 방식, 연락 습관처럼 매일의 작은 부분에서 계속 엇갈렸을 가능성이 크네.'
        : bhap ? ' 다행히 두 사람의 배우자 자리(일지)는 서로 합(合)을 이루고 있네. 그래서 헤어진 원인은 둘의 본바탕보다 바쁜 시기, 주변 사람, 거리 같은 바깥 사정이었을 가능성이 크고, 그 사정이 풀리면 다시 가까워지기 쉬운 사이일세.'
        : ' 두 사람의 배우자 자리(일지)는 크게 부딪히지도 끌어당기지도 않는 사이라, 결국 헤어짐을 가른 건 사주보다 둘이 대화하는 방식이었네.')
      + (sa && sb ? ' 둘 다 사주가 강한 편이라 서로 주도권을 놓지 않으려다 다툼이 길어졌을 걸세.'
        : !sa && !sb ? ' 둘 다 사주가 여린 편이라 서로 기대고 싶었는데, 기댈 사람이 둘 다 지쳐버린 게 컸네.'
        : ` ${sa ? A : B}님은 앞서 이끄는 쪽, ${sa ? B : A}님은 맞춰주는 쪽이었는데, 맞춰주던 쪽의 피로가 조용히 쌓인 것도 큰 이유일세.`)
      + ` 결국 헤어짐은 누구 한 사람의 잘못이 아니라, ${A}님의 ${'목화토금수'[ea]}(${EL_HANJA[ea]}) 기운과 ${B}님의 ${'목화토금수'[eb]}(${EL_HANJA[eb]}) 기운이 서로를 대하는 방식이 어긋난 결과일세.`;
    const dir = rel === 'same' ? `두 사람 모두 ${EL_NAME[ea]}(${EL_HANJA[ea]}) 기운이라 생각하는 방식과 서운해하는 지점까지 닮았네.`
      : rel === 'gen' ? (() => { const g = (ea + 1) % 5 === eb; return `이 둘 사이에서는 ${g ? A : B}님의 ${EL_NAME[g ? ea : eb]}(${EL_HANJA[g ? ea : eb]}) 기운이 ${g ? B : A}님의 ${EL_NAME[g ? eb : ea]}(${EL_HANJA[g ? eb : ea]}) 기운을 살려주는 흐름일세. 그러니 연애할 때 주로 챙기고 맞춰준 쪽은 ${g ? A : B}님이었을 걸세.`; })()
      : (() => { const c2 = (ea + 2) % 5 === eb; return `이 둘 사이에서는 ${c2 ? A : B}님의 ${EL_NAME[c2 ? ea : eb]}(${EL_HANJA[c2 ? ea : eb]}) 기운이 ${c2 ? B : A}님의 ${EL_NAME[c2 ? eb : ea]}(${EL_HANJA[c2 ? eb : ea]}) 기운을 다스리는 흐름이라, 말의 주도권은 ${c2 ? A : B}님에게, 참는 쪽은 ${c2 ? B : A}님에게 기울기 쉬웠네.`; })();
    const tieMs = (tie.length ? tie.map(t => TIE_MS[t]).join(' ') : '두 사람 사주 사이에는 서로를 묶는 합이나 배우자 별이 뚜렷하지 않네. 대신 함께 보낸 시간과 추억이 끈이 되어주는 관계라, 사주보다 두 사람의 노력이 더 크게 작용하는 사이일세.')
      + ' ' + ['이 정도 끈이면 재회 가능성이 높은 편일세. 다만 끈이 굵다고 저절로 당겨지지는 않네. 둘 중 한 사람이 먼저 자연스럽게 움직여야 다시 이어지고, 연락하기 좋은 달에 움직이면 같은 말도 훨씬 부드럽게 전해지네.',
        '끈은 분명 남아 있지만 당기는 힘보다 타이밍이 더 중요한 사이일세. 감정이 가라앉기 전에 서두르면 끈이 오히려 느슨해지니, 각자의 시간을 충분히 가진 뒤 좋은 달을 골라 가볍게 다가가게.',
        '사주로 묶인 끈이 가는 편이라 재회는 노력으로 이어야 하는 사이일세. 억지로 당기면 끊어질 수 있으니 지금은 다시 만나는 것보다 나를 돌보는 데 힘을 쓰는 게 좋네. 인연이라면 시간이 지나 자연스럽게 다시 닿게 되네.'][band]
      + ` 재회 점수 ${pct}점은 두 사람의 기본 궁합에 일간과 배우자 자리의 합·충, 배우자 별, 올해 흐르는 기운까지 더해 매긴 점수일세. 결국 이 끈을 굵게 만드는 건, 다시 만났을 때 예전과 무엇이 달라졌는지를 ${A}님이 먼저 보여주는 일일세.`;
    const lov = (a.input && a.input.gender === 'M') ? (a.me + 2) % 5 : (a.me + 3) % 5;
    let newLove = '';
    const y0 = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
    for (let y = y0; y < y0 + 4; y++) { const g = yearGz(y); if (STEM_EL[g.s] === lov || BRANCH_EL[g.b] === lov) { newLove = `${y}년`; break; } }
    const star = `${EL_NAME[lov]}(${EL_HANJA[lov]})`;
    const newLoveMs = newLove
      ? `${A}님 사주에서 연인을 뜻하는 별은 ${star} 기운이네. ${newLove}에는 그해의 기운에 이 별이 들어와, 새로운 사람을 만날 기회가 눈에 띄게 늘어나는 해일세. 이 재회가 이어지든 아니든 ${A}님의 연애운 자체가 닫혀 있지 않다는 뜻이니 너무 조급해하지 말게. 그해에는 소개나 모임, 새로 시작하는 공부나 일터처럼 낯선 자리에 자주 나가는 것이 좋네. 그 전까지는 지난 연애에서 배운 점과 내가 진짜 원하는 사람의 모습을 정리해두게. 그래야 다음 인연이 왔을 때 단번에 알아보네. 참고로 ${A}님 마음은 ${['곧고 함께 성장하려는', '밝고 표현이 큰', '묵직하고 믿음직한', '분명하고 의리 있는', '깊고 생각이 넓은'][lov]} 사람에게 유독 오래 머무니, 새 인연을 고를 때 이 점을 기억해두게.`
      : `${A}님 사주에서 연인을 뜻하는 별은 ${star} 기운인데, 앞으로 몇 해 안에는 이 별이 크게 들어오는 해가 뚜렷하지 않네. 연애운이 없다는 뜻이 아니라, 큰 인연이 요란하게 찾아오기보다 일상 속에서 천천히 스며드는 시기라는 뜻일세. 이럴 때는 사람을 찾아 나서기보다 나를 가꾸는 시간이 다음 인연을 불러오네. 운동이나 배움처럼 꾸준히 쌓는 일을 하나 시작하고, 그 자리에서 만나는 사람들을 편하게 대하게. 마음의 여유가 생긴 사람에게 인연은 생각보다 가까이에서 찾아오네. 참고로 ${A}님 마음은 ${['곧고 함께 성장하려는', '밝고 표현이 큰', '묵직하고 믿음직한', '분명하고 의리 있는', '깊고 생각이 넓은'][lov]} 사람에게 유독 오래 머무니, 새 인연을 고를 때 이 점을 기억해두게.`;
    return { pct, verdict, months, monthsMs, monthFirst, heart, tie, tieMs, dont, dontMs: DONT_MS[band] + ` 특히 ${A}님은 ${STEMS_KO[a.dayStem]}${'목화토금수'[ea]} 일간이라 ${['내 말이 맞다고 설득하려 드는 연락', '감정이 달아오른 순간 바로 보내는 연락', '몇 달 침묵하다 갑자기 무거운 이야기를 꺼내는 연락', '잘잘못을 조목조목 짚는 연락', '속마음은 숨긴 채 떠보기만 하는 연락'][ea]}을 조심하게. 그게 ${A}님이 가장 저지르기 쉬운 실수일세.`, score: c.score, why, relMs: `${CP_REL_MS[rel]} ${dir} ${RE_MS[rel]}`, styleMs: loveStyles(a, b), again: AGAIN_MS[rel] + ` 그리고 ${A}님은 ${sa ? `이번엔 중요한 결정을 혼자 내리지 말고 ${B}님 의견을 먼저 묻는 습관을` : `서운한 일을 참아두지 말고 그날그날 가볍게 말하는 습관을`} 들이게. ${B}님은 ${sb ? '앞서 끌고 가는 편이라, 그 습관 하나가 둘의 균형을 잡아주네.' : '맞춰주다 지치는 편이라, 그 습관 하나가 큰 위로가 되네.'}`, newLove: newLoveMs };
  }

  /* ---------- 관계 지도: 상대 일간이 나에게 어떤 십신 자리인지 ---------- */
  // 순서는 지도에서 12시 방향부터 시계방향
  const REL_GROUPS = [
    { key: 'res', rel: 4, name: '귀인', sub: '조언해주고 기댈 수 있는', short: '기댈 수 있는', tg: '인성', desc: '든든한 뒷배가 되어주는 기운. 고민을 털어놓고 조언을 구할 수 있는 사람이에요. 힘들 때 먼저 찾아가 보세요.' },
    { key: 'peer', rel: 0, name: '나침반', sub: '같은 편이 되는', short: '같은 편', tg: '비겁', desc: '나와 같은 기운. 말 안 해도 통하는 친구·동료예요. 함께 걷되 경쟁은 조심.' },
    { key: 'out', rel: 1, name: '에너지', sub: '함께면 신나는', short: '함께 신나는', tg: '식상', desc: '내가 기운을 쏟는 상대. 같이 있으면 아이디어와 웃음이 터져요.' },
    { key: 'wealth', rel: 2, name: '실속', sub: '현실을 같이 꾸리는', short: '같이 꾸리는', tg: '재성', desc: '내가 이끌고 챙기는 상대. 일·돈·생활을 함께 꾸리기 좋아요.' },
    { key: 'officer', rel: 3, name: '스승', sub: '나를 다잡아주는', short: '다잡아주는', tg: '관성', desc: '나를 다스리는 기운. 쓴소리로 나를 성장시키는 사람이에요. 가끔 버겁지만 남는 게 많아요.' }
  ];
  function relGroup(a, b) {
    const rel = (STEM_EL[b.dayStem] - STEM_EL[a.dayStem] + 5) % 5;
    const g = REL_GROUPS.find(x => x.rel === rel);
    return { ...g, el: STEM_EL[b.dayStem] };
  }

  /* ---------- 오늘의 질문 ---------- */
  function dayPillarOf(date) {
    const s = global.Solar.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
    const gz = s.getLunar().getDayInGanZhi();
    return ganzhiIndex(gz);
  }

  const Q_CATS = [
    { k: '연애', re: /연애|사랑|썸|남친|여친|남자친구|여자친구|고백|재회|헤어|결혼|소개팅|짝사랑|연락|이별|궁합/ },
    { k: '돈', re: /돈|투자|주식|코인|부동산|재물|대출|월급|매출|사업|로또|집/ },
    { k: '일', re: /일|직장|회사|이직|퇴사|취업|면접|승진|상사|창업|프로젝트|합격/ },
    { k: '공부', re: /시험|공부|자격증|수능|학교|대학|합격/ },
    { k: '건강', re: /건강|병원|아프|다이어트|운동|수술/ },
    { k: '관계', re: /친구|가족|엄마|아빠|부모|동료|사람|관계|싸움|화해/ }
  ];
  function askAnswer(r, question, date) {
    const cat = (Q_CATS.find(c => c.re.test(question)) || { k: '일반' }).k;
    const d = dayPillarOf(date || new Date());
    const sEl = STEM_EL[d.s], bEl = BRANCH_EL[d.b];
    let s = 0;
    if (r.yong.includes(sEl)) s += 1; if (r.yong.includes(bEl)) s += 1;
    if (r.gi.includes(sEl)) s -= 1; if (r.gi.includes(bEl)) s -= 1;
    if (BRANCH_HAP[r.dayBranch] === d.b) s += 1;
    if ((r.dayBranch + 6) % 12 === d.b) s -= 1;
    let h = 0; for (const ch of question) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    s += (h % 3) - 1;
    const v = s >= 1 ? 'g' : s <= -1 ? 'b' : 'm';
    const verdict = { g: '결론: 해볼 만하네!', m: '결론: 서두르지 말게', b: '결론: 지금은 한 발 물러서게' }[v];
    const tg = tenGod(r.dayStem, d.s);
    const body = {
      연애: { g: '마음 가는 쪽으로 한 걸음 내딛어도 좋은 흐름일세. 먼저 가볍게 연락해보게.', m: '상대 마음을 확인하는 단계구먼. 한 번에 답을 받으려 말고 대화를 더 나눠보게.', b: '감정이 앞서면 말이 꼬이는 날이야. 오늘은 듣는 쪽이 되는 게 이기는 걸세.' },
      돈: { g: '돈 기운이 열려 있어. 다만 계획한 범위 안에서만 움직이게.', m: '들어올 돈과 나갈 돈이 비슷하구먼. 결정을 일주일만 미뤄 다시 계산해보게.', b: '지갑 단속할 때일세. 큰 결제·투자는 다음 기회로 미루게.' },
      일: { g: '자네 실력이 눈에 띄는 흐름일세. 하고 싶은 말은 오늘 정리해서 해보게.', m: '준비는 좋은데 타이밍이 조금 이르구먼. 자료를 하나 더 챙겨두게.', b: '부딪히면 손해 보는 날이야. 기록 남기고 조용히 실속 챙기게.' },
      공부: { g: '머리에 쏙쏙 들어오는 시기일세. 어려운 과목부터 붙잡게.', m: '양보다 복습이 답일세. 새 진도보다 틀린 문제 다시 보게.', b: '집중이 흩어지기 쉬워. 짧게 끊어서 공부하고 잘 자는 게 이득일세.' },
      건강: { g: '몸이 회복되는 흐름이야. 새 운동 시작하기 좋구먼.', m: '무리만 안 하면 괜찮네. 물 많이 마시고 일찍 자게.', b: '피로가 쌓였어. 오늘은 쉬는 게 최고의 처방이고, 불편하면 꼭 병원 가게.' },
      관계: { g: '먼저 손 내밀면 풀리는 흐름일세. 작은 선물이나 메시지 하나면 충분해.', m: '서로 입장이 다를 뿐이야. 판단보다 질문을 먼저 해보게.', b: '말이 칼이 되기 쉬운 날일세. 중요한 얘기는 내일로 미루게.' },
      일반: { g: '자네 뜻대로 밀고 가도 좋은 기운일세.', m: '반은 맞고 반은 아직이야. 하나만 더 확인하고 움직이게.', b: '오늘은 쉬어가는 게 이기는 날일세.' }
    }[cat][v];
    return { verdict, v, cat, text: `${body} 오늘은 자네에게 ${TG_EASY[tg] || '차분하게 흐름을 지켜보기 좋은'} 날이라네.` };
  }


  // 오늘 들어오는 십신을 어려운 이름 대신 쉬운 말로
  const TG_EASY = { '비견': '친구·동료와 힘을 합치면 일이 잘 풀리는', '겁재': '내 몫을 똑 부러지게 챙겨야 하는', '식신': '하고 싶은 걸 마음껏 표현하기 좋은', '상관': '말과 재주가 돋보이지만 말실수는 조심해야 하는', '편재': '뜻밖의 기회와 돈 이야기가 들어오는', '정재': '차곡차곡 실속을 챙기기 좋은', '편관': '부담스러운 일이 몰려도 버티면 인정받는', '정관': '약속과 규칙을 지키면 믿음을 얻는', '편인': '혼자만의 아이디어와 직감이 빛나는', '정인': '배우고 도움받기 좋은' };
  /* ---------- 오늘의 운세 (무료) · 미리 써둔 문장 + 오늘 일진으로 고름 ---------- */
  const TODAY_LINES = {
    g: ['기운이 자네 쪽으로 기울어 있는 날일세. 미뤄둔 일 하나를 오늘 끝내보게.', '사람 복이 붙는 날이야. 먼저 인사 건네면 좋은 소식이 돌아오지.', '머리가 맑고 손이 빠른 날일세. 중요한 결정은 오전에 하게.',
      '바람이 등 뒤에서 부는 날이구먼. 망설이던 연락 한 통, 오늘 보내보게.', '작은 행운이 줄줄이 따라오는 날일세. 평소보다 한 걸음만 더 나가보게.', '자네 말에 힘이 실리는 날이야. 하고 싶은 말은 오늘 꺼내게.',
      '새로 시작하기 좋은 날일세. 계획만 세워두던 일을 첫 칸이라도 채워보게.', '귀인이 가까이 있는 날이야. 도움을 청하면 생각보다 쉽게 풀리네.', '손대는 일마다 매듭이 잘 지어지는 날일세. 정리할 건 오늘 정리하게.',
      '기분 좋은 소식이 들어올 기운이구먼. 휴대폰 알림을 잘 챙겨보게.', '자네의 장점이 사람들 눈에 띄는 날일세. 겸손하되 숨지는 말게.', '흐름이 술술 풀리는 날이야. 다만 기분 좋다고 약속을 너무 많이 잡진 말게.'],
    m: ['무난하게 흘러가는 날일세. 욕심내지 말고 하던 일을 차근차근 하게.', '좋고 나쁨이 반반이구먼. 약속 시간만 잘 지켜도 하루가 편하네.', '조용히 실속 챙기기 좋은 날이야. 말보다 메모를 남기게.',
      '큰 일은 없고 잔잔한 날일세. 이런 날 쌓은 게 나중에 힘이 되지.', '오전엔 느리고 오후엔 풀리는 흐름이구먼. 급한 일은 점심 뒤로 미루게.', '사람 사이에 작은 오해가 생길 수 있는 날이야. 웃으며 한 번 더 확인하게.',
      '하던 일을 다듬기 좋은 날일세. 새로 벌이기보다 마무리에 힘을 쓰게.', '돈 들어올 곳과 나갈 곳이 비슷한 날이야. 장바구니는 하루 묵혀두게.', '몸은 괜찮은데 마음이 조금 바쁜 날일세. 할 일을 세 개만 적어두게.',
      '평범한 하루 속에 쉬어갈 틈이 있는 날이야. 좋아하는 음식 하나 챙겨 먹게.', '남의 말에 휘둘리기 쉬운 날일세. 결정은 자네 기준대로 하게.', '천천히 가도 늦지 않는 날이구먼. 서두르다 놓치는 걸 조심하게.'],
    b: ['기운이 살짝 엇갈리는 날일세. 큰 결정은 내일로 미루고 쉬어가게.', '말이 오해를 부르기 쉬운 날이야. 한 번 더 생각하고 보내게.', '지갑과 몸을 아끼는 날일세. 일찍 들어가 푹 자는 게 이득이네.',
      '일이 생각대로 안 풀려도 자네 탓이 아닐세. 오늘은 흐름이 그런 날이야.', '감정이 앞서기 쉬운 날이구먼. 화가 나면 열까지 세고 말하게.', '무리하면 탈 나는 날일세. 할 일을 반으로 줄여도 괜찮네.',
      '새 약속이나 큰 결제는 미루는 게 좋은 날이야. 오늘은 지키는 날일세.', '사람이 많은 곳보다 조용한 곳이 편한 날이구먼. 혼자만의 시간을 챙기게.', '물건을 잃어버리기 쉬운 날일세. 나가기 전에 지갑과 열쇠를 한 번 더 보게.',
      '뜻밖의 일로 계획이 바뀔 수 있는 날이야. 여유 시간을 조금 남겨두게.', '피곤이 쌓여 있는 날일세. 따뜻한 물 한 잔이 오늘의 처방이네.', '오늘 막힌 일은 내일 쉽게 풀리네. 붙잡고 있지 말고 내려놓게.']
  };
  const TODAY_PART = {
    연애: ['마음 표현이 잘 통하네', '서두르지 말고 대화를 늘리게', '오늘은 듣는 쪽이 이기네'],
    돈: ['작은 수입이 들어올 기운', '쓸 돈과 모을 돈을 나눠두게', '충동 결제를 조심하게'],
    일: ['실력이 눈에 띄는 날', '준비를 한 번 더 확인하게', '부딪히지 말고 기록을 남기게'],
    건강: ['몸이 가벼운 날', '물 많이 마시고 스트레칭', '피로가 쌓였으니 일찍 자게']
  };
  function hashStr(t) { let h = 2166136261; for (const ch of String(t)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function todayLuck(r, date) {
    date = date || new Date();
    const d = dayPillarOf(date), sEl = STEM_EL[d.s], bEl = BRANCH_EL[d.b];
    let sc = 0;
    if (r.yong.includes(sEl)) sc += 1; if (r.yong.includes(bEl)) sc += 1;
    if (r.gi.includes(sEl)) sc -= 1; if (r.gi.includes(bEl)) sc -= 1;
    if (BRANCH_HAP[r.dayBranch] === d.b) sc += 1;
    if ((r.dayBranch + 6) % 12 === d.b) sc -= 1;
    const key = `${r.dayStem}-${r.dayBranch}-${r.input.y}${r.input.m}${r.input.d}-${date.getFullYear()}${date.getMonth()}${date.getDate()}`;
    const h = hashStr(key);
    const score = Math.max(42, Math.min(98, 70 + sc * 8 + (h % 11) - 5));
    const v = score >= 78 ? 'g' : score >= 60 ? 'm' : 'b';
    const parts = Object.keys(TODAY_PART).map((k, i) => {
      const p = Math.max(1, Math.min(5, Math.round(score / 20) + (((h >>> (i * 3)) % 3) - 1)));
      return { k, star: p, text: TODAY_PART[k][p >= 4 ? 0 : p === 3 ? 1 : 2] };
    });
    const tg = tenGod(r.dayStem, d.s);
    return {
      score, v, line: TODAY_LINES[v][(h >>> 4) % TODAY_LINES[v].length], parts, tg,
      gz: `${STEMS_KO[d.s]}${BRANCHES_KO[d.b]}(${STEMS[d.s]}${BRANCHES[d.b]})`,
      color: ['초록', '빨강', '노랑', '흰색', '남색'][r.core], num: [[3, 8], [2, 7], [5, 10], [4, 9], [1, 6]][r.core][h % 2],
      dir: ['동쪽', '남쪽', '집 근처', '서쪽', '북쪽'][r.core]
    };
  }

  /* ---------- 쉬운 말로 바꾸기: 십성·일간·대운 같은 사주 용어를 누구나 아는 말로 (화면에 보이기 직전에 써요) ---------- */
  const EZ_TEN = { 비견: '친구', 겁재: '경쟁', 식신: '재능', 상관: '표현', 편재: '큰돈', 정재: '살림', 편관: '도전', 정관: '책임', 편인: '직감', 정인: '배움' };
  const EZ_GRP = { 비겁: '나·친구', 식상: '재능·표현', 재성: '재물', 관성: '일·책임', 인성: '배움·도움' };
  const EZ_STAGE = { 장생: '갓 태어난 아기', 목욕: '처음 씻는 아이', 관대: '어른 옷 입은 청년', 건록: '첫 월급 받는 직장인', 제왕: '왕좌에 오른 왕', 쇠: '노련해진 어른', 병: '쉬어가는 어른', 사: '조용히 생각에 잠긴 할아버지', 묘: '곳간을 지키는 때', 절: '다시 태어나기 전 쉼', 태: '엄마 뱃속 아기', 양: '태어날 준비하는 아기' };
  const EZ_STAGE_HZ = { 長生: '장생', 沐浴: '목욕', 冠帶: '관대', 建祿: '건록', 帝旺: '제왕', 衰: '쇠', 病: '병', 死: '사', 墓: '묘', 絶: '절', 胎: '태', 養: '양' };
  const EZ_SAL = { 천을귀인: '가장 큰 귀인', 문창귀인: '글·공부 귀인', 천덕귀인: '하늘이 돕는 귀인', 월덕귀인: '조용히 지켜주는 귀인', 복성귀인: '복이 들어오는 귀인', 태극귀인: '큰 복을 지키는 귀인', 학당귀인: '배움의 귀인', 문곡귀인: '말·글 귀인', 금여록: '좋은 배우자 복', 암록: '숨은 재물 복', 도화살: '매력의 별', 역마살: '이동의 별', 화개살: '몰입의 별', 홍염살: '은근한 매력의 별', 양인살: '추진력의 별', 백호살: '센 기세의 별', 괴강살: '우두머리의 별', 도화: '매력', 역마: '이동', 화개: '몰입', 홍염: '은근한 매력', 양인: '추진력', 백호: '센 기세', 괴강: '우두머리 기운' };
  const EZ_PIL = { 연주: '해', 월주: '달', 일주: '날', 시주: '시' };
  const ezKeys = o => Object.keys(o).sort((a, b) => b.length - a.length).join('|');
  // 받침: 0 없음, 8 ㄹ, 그 밖 숫자는 받침 있음 (숫자로 끝나면 읽는 소리로)
  const ezBatch = w => {
    w = String(w).replace(/\s*\([^()]*\)\s*$/, '').replace(/[’”」』\]\s.]+$/, '');
    const c = w.charCodeAt(w.length - 1) - 0xAC00;
    if (c >= 0 && c <= 11171) return c % 28;
    return ({ 0: 21, 1: 8, 3: 16, 6: 1, 7: 8, 8: 8 })[w.slice(-1)] || 0;
  };
  const EZ_JOSA = [['이에요', '예요'], ['이었', '였'], ['이라서', '라서'], ['이라', '라'], ['이며', '며'], ['이고', '고'], ['이나', '나'], ['이든', '든'], ['이야', '야'], ['이네', '네'], ['이란', '란'], ['이랑', '랑'], ['은', '는'], ['이', '가'], ['을', '를'], ['과', '와']];
  function jo(w, p) { return w + ezJosa(w, p); } // 낱말에 맞는 조사 붙이기 (유금이에요 · 화예요 · 산책으로)
  const ezJosa = (w, p) => {
    if (!p) return '';
    const b = ezBatch(w);
    if (p === '으로' || p === '로') return b && b !== 8 ? '으로' : '로';
    for (const [a, v] of EZ_JOSA) if (p === a || p === v) return b ? a : v;
    return p;
  };
  // 용어 뒤에 붙을 수 있는 조사 (이 목록에 없는 글자가 붙으면 다른 낱말이라 바꾸지 않아요: 상관없이, 비견되는, 식상한 …)
  const EZ_PJ = '(이에요|이었|이라서|이라|이란|이랑|이며|이고|이나|이든|이야|이네|예요|였|라서|라|란|랑|며|고|나|든|야|네|으로|은|는|을|를|과|와|로|이(?![가-힣])|가(?![가-힣]))?';
  const EZ_NEXT = '(?=[^가-힣]|$|의|도|만|에|처|보|까|부|랑|란|별|들|일|끼|는|고|면|서)';
  const ezSub = (t, src, f, guard = '') => t.replace(new RegExp(`(?<![가-힣])(${src})${guard}(?!\\s?님)${EZ_PJ}${EZ_NEXT}`, 'g'), (m, w, p) => { const n = f(w); return n + ezJosa(n, p); });
  const EZ_TEST = /비견|겁재|식신|상관|편재|정재|편관|정관|편인|정인|십성|십신|비겁|식상|재성|관성|인성|일간|일지|월지|연주|월주|일주|시주|천간|지지|명식|대운|십이운성|장생|목욕|관대|건록|제왕|신강|신약|용신|기신|희신|육합|합충|극|생[목화토금수]|귀인|금여록|암록|도화|역마|화개|홍염|양인|백호|괴강|신살|순행|역행|[衰病死墓絶胎養]/;
  const EZ_TERMS = [ezKeys(EZ_SAL), ezKeys(EZ_TEN), ezKeys(EZ_GRP), '십이운성|십성|십신|일간|일지|월지|연주|월주|일주|시주|천간|지지|명식|대운|용신|기신|희신|신강|신약|육합'].join('|');
  function easy(t) {
    if (!t || typeof t !== 'string' || !EZ_TEST.test(t)) return t;
    const ST = ezKeys(EZ_STAGE), TEN = ezKeys(EZ_TEN), GRP = ezKeys(EZ_GRP);
    // 1) 십이운성 단계 이름 → 그림이 그려지는 말
    t = t.replace(/「(장생|목욕|관대|건록|제왕|쇠|병|사|묘|절|태|양)\(([^)]+)\)」/g, '「$2」').replace(/「(장생|목욕|관대|건록|제왕|쇠|병|사|묘|절|태|양)」/g, (m, w) => `「${EZ_STAGE[w]}」`);
    t = t.replace(new RegExp(`(?:${ST})\\s*\\((長生|沐浴|冠帶|建祿|帝旺|衰|病|死|墓|絶|胎|養)\\)${EZ_PJ}`, 'g'), (m, hz, p) => { const n = `「${EZ_STAGE[EZ_STAGE_HZ[hz]]}」 단계`; return n + ezJosa(n, p); });
    t = t.replace(/십이운성\s*(?:\(十二運星\))?으로\s*「/g, '기운의 12단계 중 「').replace(/십이운성\s*(?:\(十二運星\))?\s+「/g, '「');
    t = t.replace(new RegExp(`십이운성\\s*(?:\\(十二運星\\))?으로\\s+(${ST})${EZ_PJ}(?=[^가-힣]|$)`, 'g'), (m, s, p) => { const n = `기운의 12단계 중 「${EZ_STAGE[s]}」 단계`; return n + ezJosa(n, p); });
    t = t.replace(new RegExp(`십이운성\\s+(${ST})(?=[,\\s·]|$)`, 'g'), (m, s) => `「${EZ_STAGE[s]}」 단계`);
    t = t.replace(/십이운성과/g, '기운의 12단계와');
    t = ezSub(t, '십이운성', () => '기운의 12단계');
    t = ezSub(t, '장생|목욕|관대|건록|제왕', w => `「${EZ_STAGE[w]}」 단계`);
    // 2) 용어 바로 뒤 한자 괄호는 떼요
    t = t.replace(new RegExp(`(${EZ_TERMS})\\s*\\([\\u3400-\\u9fff\\uf900-\\ufaff·,\\s]+\\)`, 'g'), '$1');
    // 3) 네 기둥: 연주·월주·일주·시주, 천간·지지, 명식
    t = t.replace(/(연주|월주|일주|시주) (천간|지지)/g, (m, a, b) => `태어난 ${EZ_PIL[a]} ${b === '천간' ? '위' : '아래'} 글자`);
    t = t.replace(/(연주|월주|일주|시주)·(연주|월주|일주|시주)/g, (m, a, b) => `태어난 ${EZ_PIL[a]}·${EZ_PIL[b]}`);
    t = t.replace(/태어난 ([해달날시])·([해달날시]) 육합/g, (m, a, b) => `태어난 ${a}·${b}${ezJosa(b, '이')} 단짝`);
    t = t.replace(/태어난 ([해달날시])·([해달날시]) 충/g, (m, a, b) => `태어난 ${a}·${b}${ezJosa(b, '이')} 부딪힘`);
    t = t.replace(/일주(?=\((?:초년기|청년기|중년기|말년기)\)| — | [갑을병정무기경신임계][자축인묘진사오미신유술해](?![가-힣])|는 나 자신)/g, '태어난 날');
    t = ezSub(t, '연주|월주|시주', w => `태어난 ${EZ_PIL[w]}`);
    t = ezSub(t, '명식', () => '사주 여덟 글자');
    t = t.replace(/천간과 지지/g, '위 글자와 아래 글자').replace(/(위|아래) 글자\((?:천간|지지)\)/g, '$1 글자');
    t = ezSub(t, '천간', () => '위 글자');
    t = ezSub(t, '지지', () => '아래 글자', '(?!\\s?를 받|\\s?를 얻|\\s?해)');
    t = ezSub(t, '월지', () => '태어난 달 아래 글자');
    // 4) 일간·일지
    t = t.replace(/([갑을병정무기경신임계][목화토금수]|(?<![가-힣])[목화토금수]) 일간/g, '$1 타입');
    t = t.replace(/일간을 받치는/g, '나를 받치는').replace(/일간이 일지에서/g, '내가 속마음 자리에서').replace(/이 일간을 기준으로/g, '이 글자를 기준으로').replace(/일간을 이해하는/g, '이 글자를 이해하는');
    t = ezSub(t, '일간', () => '나를 뜻하는 글자');
    t = t.replace(/일지와 합이 들어/g, '속마음 자리와 잘 맞아').replace(/일지와 충이 있어/g, '속마음 자리와 부딪혀');
    t = ezSub(t, '일지', () => '속마음 자리');
    // 5) 십성 (열 가지 기운)
    t = t.replace(/십성 다섯 그룹/g, '다섯 갈래 기운');
    t = t.replace(/(십성|십신)(?=은|는|별| 분석)/g, '열 가지 기운');
    t = ezSub(t, '십성|십신', () => '기운');
    t = t.replace(new RegExp(`(${TEN}) 대운`, 'g'), (m, w) => `${EZ_TEN[w]} 기운의 10년`);
    t = ezSub(t, GRP, w => `${EZ_GRP[w]} 기운`);
    t = ezSub(t, TEN, w => `${EZ_TEN[w]} 기운`, '(?!\\s?없|\\s?않|\\s?하|\\s?되)');
    // 6) 대운
    t = t.replace(/(?:순행|역행)(?:\([^)]*\))? 대운으로, /g, '').replace(/(?:순행|역행)(?:하는)? ?대운/g, '10년 운');
    t = t.replace(/대운은 10년마다 바뀌는 인생의 계절/g, '10년 운은 10년마다 바뀌는 인생의 큰 흐름');
    t = t.replace(/([갑을병정무기경신임계][자축인묘진사오미신유술해])\s?대운/g, '$1 10년 운');
    t = ezSub(t, '대운', () => '10년 운');
    // 7) 신강·신약, 용신·기신
    t = t.replace(/(?:신강|신약) · /g, '').replace(/신강·신약/g, '기운의 세기');
    t = t.replace(/신강은 내 힘이/g, '‘기운이 센 편’은 내 힘이').replace(/신약은 약하다는/g, '‘도움을 받으면 커지는 편’은 약하다는');
    t = t.replace(/신강한? 사주/g, '기운이 센 사주').replace(/신약한? 사주/g, '기운이 여린 사주');
    t = ezSub(t, '신강', () => '기운이 센 편').replace(/신약(?=한|하)/g, '기운이 여린 편'); t = ezSub(t, '신약', () => '기운이 여린 편');
    t = t.replace(/핵심 용신/g, '가장 필요한 기운').replace(/용신·기신/g, '필요한 기운·조심할 기운').replace(/용신 \(도움\)/g, '필요한 기운').replace(/기신 \(조심\)/g, '조심할 기운').replace(/\(용신 /g, '(필요한 ');
    t = ezSub(t, '용신', () => '필요한 기운'); t = ezSub(t, '기신', () => '조심할 기운'); t = ezSub(t, '희신', () => '도와주는 기운');
    // 8) 합·충, 생·극
    t = t.replace(/합충/g, '어울림·부딪힘');
    t = t.replace(/식신생재의 /g, '');
    t = ezSub(t, '육합', () => '단짝');
    t = t.replace(/([목화토금수])(?:생|극)([목화토금수])\s*(?:\([^)]*\))?의 구조/g, '구조');
    // 9) 살·귀인 이름
    t = t.replace(/괴강 일주/g, '우두머리 기질의 일주').replace(/백호 일주/g, '기세가 센 일주').replace(/양인 일주/g, '추진력이 강한 일주');
    t = ezSub(t, ezKeys(EZ_SAL), w => EZ_SAL[w]);
    t = t.replace(/신살이란/g, '살과 귀인이란').replace(/신살과 귀인/g, '살과 귀인'); t = ezSub(t, '신살', () => '살·귀인');
    // 10) 겹친 말 정리
    t = t.replace(/^(\s*)일주(\s*)$/, '$1태어난 날$2').replace(/배우자 자리인 속마음 자리/g, '배우자 자리')
    t = t.replace(/배우자 자리\((?:일지|속마음 자리)\)/g, '배우자 자리').replace(/(?<![가-힣])([가-힣]{2,3}) 기운의 \1(?=[은는이가을를의과와도만])/g, '타고난 $1');
    t = t.replace(/(?<![가-힣])([가-힣]{2,3})의 \1(?=[은는이가을를의과와도만])/g, '타고난 $1');
    t = t.replace(/기운 기운/g, '기운').replace(/ 기운의 기운/g, ' 기운').replace(/기운 기운의/g, '기운의');
    return t;
  }

  /* ---------- 재미로 뽑는 번호 (1~45 중 6개) · 당첨과는 상관없음 ---------- */
  function luckyNumbers(r, date, round) {
    date = date || new Date();
    let x = hashStr(`${r.input.y}${r.input.m}${r.input.d}-${r.dayStem}${r.dayBranch}-${date.toDateString()}-${round || 0}`) || 1;
    const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
    // 용신 오행 끝자리(하도 수: 목 3·8, 화 2·7, 토 5·0, 금 4·9, 수 1·6)를 조금 더 자주 고름
    const ends = [[3, 8], [2, 7], [5, 0], [4, 9], [1, 6]][r.core];
    const pool = []; for (let n = 1; n <= 45; n++) { pool.push(n); if (ends.includes(n % 10)) pool.push(n); }
    const pick = new Set(); while (pick.size < 6) pick.add(pool[Math.floor(rnd() * pool.length)]);
    return [...pick].sort((a, b) => a - b);
  }

  global.Saju = {
    easy, EZ_TEST, EZ_TEN, EZ_SAL, TG_EASY, salGwi, compute, typeOf, manual, headline, topics, premiumReport: typeof premiumReport === 'function' ? premiumReport : null, premiumReportParts, reportLength, luckGuide, compat, couple, reunion, summaryOf, askAnswer, todayLuck, luckyNumbers, relGroup, REL_GROUPS, STEM_EL,
    STEMS, STEMS_KO, BRANCHES, BRANCHES_KO, EL, EL_HANJA, EL_NAME, EL_KEY, TG_DESC, PILLAR_DESC, EL_DESC, ANIMALS
  };
})(typeof window !== 'undefined' ? window : globalThis);
