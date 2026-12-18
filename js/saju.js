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
  const EL_NAME = ['나무','불','흙','쇠','물'];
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
    '금(金) · 쇠. 결단, 의리, 원칙. 가을과 서쪽.',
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
    const ec = lunar.getEightChar();
    ec.setSect(2);
    const gz = [hasTime ? ec.getTime() : null, ec.getDay(), ec.getMonth(), ec.getYear()];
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
    const strength = ratio >= 0.62 ? '태강' : ratio >= 0.47 ? '신강' : ratio >= 0.3 ? '신약' : '태약';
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

  function typeOf(r) {
    const t = DAY_TYPES[r.dayStem];
    return { name: `${SEASONS[r.season]} ${t.nm}형`, em: t.em, line: `${t.line} 사주` };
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
      ['✓', '잘하는 것', t.good],
      ['!', '조심할 것', t.care],
      ['⚡', '충전법', t.charge],
      ['♡', '귀인', `${EL_NAME[helpEl]}(${EL[helpEl]}) 기운, ${helpPerson} 사람`],
      ['💔', '웬수', `${EL_NAME[badEl]}(${EL[badEl]}) 기운, ${badPerson} 사람`]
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
      `일간은 ${STEMS_KO[r.dayStem]}${EL[r.me]}(${STEMS[r.dayStem]}${EL_HANJA[r.me]})이고, 사주 전체에서 ${EL_NAME[most]}(${EL[most]}) 기운이 가장 많아요. ${['성장 욕구가 강하고 계획을 세우는 걸 좋아해요.', '감정 표현이 풍부하고 반응이 빨라요.', '신중하고 쉽게 흔들리지 않아요.', '맺고 끊음이 분명하고 원칙을 중시해요.', '생각이 깊고 상황 판단이 빨라요.'][most]}`,
      `기운 세기는 「${r.strength}」 쪽이에요. ${r.strong ? '자기 주관이 뚜렷해서 남의 말에 쉽게 휘둘리지 않는 대신, 고집으로 보일 때가 있어요.' : '주변 사람과 환경의 영향을 많이 받아요. 좋은 사람 곁에 있을 때 능력이 배로 나와요.'}`,
      missing.length ? `${missing.map(i => EL_NAME[i] + '(' + EL[i] + ')').join(', ')} 기운이 사주에 없어요. ${missing.map(i => ['새로 시작하는 힘', '표현하고 드러내는 힘', '중심 잡고 버티는 힘', '끊고 정리하는 힘', '쉬고 저장하는 힘'][i]).join(', ')}은 일부러 채워주면 좋아요.` : '다섯 가지 기운이 고루 있어서 어떤 환경에도 적응을 잘해요.'
    ]});

    list.push({ em: '💗', title: '연애와 결혼', hl: loveStar >= 2 ? '인연이 많은 편, 고르는 눈이 중요해요' : loveStar === 1 ? '한 사람을 깊게 만나는 연애' : '천천히 오지만 오래가는 인연', ps: [
      loveStar >= 2 ? `${female ? '관성' : '재성'}이 ${loveStar}개라 이성 인연이 자주 들어와요. 대신 비슷한 사람에게 반복해서 끌리는 패턴이 없는지 살펴보세요.` : loveStar === 1 ? `${female ? '관성' : '재성'}이 하나라 마음이 한 곳으로 모여요. 한번 좋아하면 오래 가는 순정파예요.` : `${female ? '관성' : '재성'}이 드러나 있지 않아 연애가 늦게 풀리거나, 친구에서 연인이 되는 경우가 많아요. 대운에서 들어올 때 인연이 확 붙어요.`,
      `배우자 자리(일지)에 ${r.pillars[1].branch.ko}(${r.pillars[1].branch.hz}) · ${spouseTg}이 앉아 있어요. ${{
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
      `잘 맞는 상대: ${EL_NAME[r.core]}(${EL[r.core]}) 기운이 강한 사람. 내게 부족한 걸 채워줘서 같이 있으면 편해요.`
    ]});

    list.push({ em: '💰', title: '일과 돈', hl: wealth >= 2 ? '돈 들어오는 길이 여러 갈래' : out >= 2 ? '재능이 곧 돈이 되는 사주' : officer >= 2 ? '조직에서 인정받아 커지는 사주' : '모으는 힘이 강한 알뜰 사주', ps: [
      wealth >= 2 ? '재성이 넉넉해서 돈 감각이 좋아요. 부업이나 투자에도 관심이 많은데, 벌리는 판이 많을수록 관리가 핵심이에요.' : wealth === 1 ? '재성이 하나 있어 꾸준한 수입 구조가 잘 맞아요. 한 번에 크게보다 차곡차곡 쌓는 게 체질이에요.' : '재성이 숨어 있어요. 돈 자체를 좇기보다 실력과 이름을 쌓으면 돈이 따라오는 구조예요.',
      out >= 2 ? '식상(표현·재능)이 강해서 말하고 만들고 가르치는 일에서 빛나요. 콘텐츠, 기획, 교육, 영업, 서비스직이 잘 맞아요.' : officer >= 2 ? '관성이 강해 조직 안에서 직급과 책임이 따라와요. 공공기관, 대기업, 관리직, 전문직이 잘 맞아요.' : res >= 2 ? '인성이 강해 배우고 자격을 따는 데 유리해요. 연구, 상담, 의료, 교육, 문서 다루는 일이 좋아요.' : peer >= 2 ? '비겁이 강해 남 밑보다 내 이름 걸고 하는 일이 맞아요. 프리랜서, 창업, 동업에 기회가 있어요(계약서는 꼼꼼히).' : '두루 잘하는 균형형이라 환경이 맞는 곳에서 오래 다닐수록 빛을 봐요.',
      `돈 새는 구멍: ${['충동적인 새 출발 비용', '기분 따라 쓰는 지출', '사람 좋아서 빌려주는 돈', '체면 때문에 쓰는 돈', '이것저것 알아보다 쌓이는 구독·소소한 지출'][r.gi[0]]}을 조심하세요.`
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
      `용신인 ${EL_NAME[r.core]}(${EL[r.core]}) 기운이 들어간 일을 하면 운이 같이 움직여요. 예: ${['교육, 출판, 디자인, 의류, 원예, 스타트업', '마케팅, 방송, 뷰티, 요식업, 조명·전기, 강연', '부동산, 건축, 컨설팅, 중개, 인사·총무, 농업', '금융, 회계, 법률, 엔지니어, 의료, 군·경찰', 'IT, 연구, 무역, 물류, 상담, 수산·음료, 여행'][r.core]}.`,
      out >= 2 ? '말과 재능을 쓰는 일이 체질이에요. 나만의 콘텐츠나 브랜드를 가지면 오래 갑니다.' : officer >= 2 ? '체계가 있는 곳에서 성과가 잘 보여요. 승진과 자격 취득을 목표로 잡으면 좋아요.' : '한 우물을 오래 팔수록 전문가로 인정받는 타입이에요.'
    ]});

    const ny = nextYearReading(r);
    list.push({ em: '🎊', title: `${ny.year}년 신년운세`, hl: ny.hl, ps: ny.ps });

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
      clash ? `일지와 ${BRANCHES_KO[g.b]}가 충(沖)이라 이사·이직·관계 변화가 생기기 쉬워요. 변화를 겁내기보다 준비해서 맞이하세요.` : '큰 충돌 없이 흐름이 무난해요. 건강 루틴 하나만 새로 만들어보세요.'
    ]};
  }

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

  /* ---------- 관계 지도: 상대 일간이 나에게 어떤 십신 자리인지 ---------- */
  // 순서는 지도에서 12시 방향부터 시계방향
  const REL_GROUPS = [
    { key: 'res', rel: 4, name: '귀인', sub: '나를 키워주는', short: '키워주는', tg: '인성', desc: '나를 낳고 키우는 기운. 조언해주고 기댈 수 있는 사람이에요. 힘들 때 먼저 찾아가 보세요.' },
    { key: 'peer', rel: 0, name: '나침반', sub: '같은 편이 되는', short: '같은 편', tg: '비겁', desc: '나와 같은 기운. 말 안 해도 통하는 친구·동료예요. 함께 걷되 경쟁은 조심.' },
    { key: 'out', rel: 1, name: '에너지', sub: '함께면 신나는', short: '함께 신나는', tg: '식상', desc: '내가 기운을 쏟는 상대. 같이 있으면 아이디어와 웃음이 터져요. 대신 내 체력도 써요.' },
    { key: 'wealth', rel: 2, name: '실속', sub: '현실을 같이 꾸리는', short: '같이 꾸리는', tg: '재성', desc: '내가 이끌고 챙기는 상대. 일·돈·생활을 함께 꾸리기 좋아요. 연애운과도 이어져요.' },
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
    return { verdict, v, cat, text: `${body} 오늘 일진은 ${STEMS_KO[d.s]}${BRANCHES_KO[d.b]}(${STEMS[d.s]}${BRANCHES[d.b]})일, 자네에겐 「${tg}」의 기운이 들어오는 날이라네.` };
  }

  global.Saju = {
    compute, typeOf, manual, headline, topics, compat, askAnswer, relGroup, REL_GROUPS, STEM_EL,
    STEMS, STEMS_KO, BRANCHES, BRANCHES_KO, EL, EL_HANJA, EL_NAME, EL_KEY, TG_DESC, PILLAR_DESC, EL_DESC, ANIMALS
  };
})(typeof window !== 'undefined' ? window : globalThis);
