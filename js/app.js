(function () {
  'use strict';

  /* ===================== 설정 (운영 전 반드시 수정) ===================== */
  const CONFIG = {
    brand: '범선생',
    mascot: '범선생',
    reunion: true, // 재회운 메뉴 켜기/끄기 (false면 커플 궁합만)
    coin: '엽전',
    unit: '개',
    welcomeCoins: 1, // 데모 모드 첫 방문 선물 (서버 모드는 가입 후 공유 선물)
    kakao: { jsKey: '', redirectUri: '' }, // 카카오 로그인·공유: JS 키를 넣으면 켜지네
    sync: { endpoint: '' }, // 로그인 후 서버 자동 저장 주소 (예: Cloudflare Worker / Supabase 함수)
    // 엽전 묶음 — 서버 모드에서는 서버 가격표가 기준 (/api/config로 받아와 덮어씀)
    packs: [
      { name: '맛보기', n: 1, price: 4900 },
      { name: '실속 꾸러미', n: 3, price: 12900, pop: true },
      { name: '넉넉 꾸러미', n: 5, price: 19900 }
    ],
    cost: { report: 1, couple: 1, reunion: 1 }, // 메뉴마다 1닢
    items: { report: '내 사주 전체 풀이', couple: '커플 궁합', reunion: '재회운' },
    coinDays: 365, // 산 엽전 유효기간 (1년)
    showPacks: true, // 1·3·5개 세 가지 판매
    lotto: false, // 행운 번호 뽑기 — 카카오페이 심사 동안 숨김 (서버 모드는 Vercel SHOW_LOTTO=1 이면 보임)
    biz: {
      company: '쏘내추럴', ceo: '허소연', regNo: '467-76-00421', mailOrder: '제 2023-광주동구-0271호',
      address: '전남광주특별시 동구 경양로 234 (그랜드센트럴)', email: 'sajuhanjan.help@gmail.com', phone: '010-3277-6959', since: '2027년 1월 1일'
    }
  };

  /* ===================== 저장소 ===================== */
  const KEY = 'sajuhanjan.v1';
  /* 로그인하면 보관함·관계 지도·궁합을 서버에 자동 저장 (폰 바꿔도 유지) */
  let saveT = null;
  function cloudSave(s) {
    if (!s.user || !CONFIG.sync.endpoint) return;
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const body = { saved: s.saved, coins: s.coins, unlocked: s.unlocked, room: s.room, couples: s.couples, orders: s.orders };
      fetch(CONFIG.sync.endpoint, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s.user.token || '') }, body: JSON.stringify(body) })
        .then(r => { if (r.ok) { s.user.syncedAt = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} } }).catch(() => {});
    }, 1500);
  }
  async function cloudLoad(token) {
    if (!CONFIG.sync.endpoint) return null;
    try { const r = await fetch(CONFIG.sync.endpoint, { headers: { Authorization: 'Bearer ' + token } }); return r.ok ? r.json() : null; } catch (e) { return null; }
  }
  const store = (() => {
    let s;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s) s = { coins: CONFIG.welcomeCoins, saved: [], temp: {}, unlocked: [], room: null, askDate: null, askLog: [], orders: [], user: null };
    if (s.coins == null) s.coins = 0;
    delete s.tickets;
    return {
      get: () => s,
      set(fn) { fn(s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} cloudSave(s); }
    };
  })();

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = n => n.toLocaleString('ko-KR') + '원';
  const uid = () => Math.random().toString(36).slice(2, 10);
  const view = $('#view');

  /* ===================== 서버 모드 (Vercel 배포) =====================
     /api/config가 응답하면 서버 모드: 로그인은 카카오, 엽전 묶음 결제는 카카오페이 단건결제,
     엽전·열람 기록·리포트 원고는 모두 서버가 가지고 있네. 메뉴마다 1닢. 응답이 없으면 지금처럼 데모 모드. */
  let SRV = null;
  const repCache = {};
  const pKey = p => { const cal = ['solar', 'lunar', 'leap'].includes(p.calendar) ? p.calendar : 'solar', noH = p.hour === '' || p.hour == null;
    return [cal, +p.y, +p.m, +p.d, noH ? '' : +p.hour, noH ? 0 : (+p.minute || 0), p.gender === 'M' ? 'M' : 'F'].join('-'); };
  const pBody = p => ({ name: p.name, gender: p.gender, calendar: p.calendar, y: p.y, m: p.m, d: p.d, hour: p.hour, minute: p.minute, love: p.love || '' });
  const coupleKey = c => `c:${c.mode || 'dating'}:${pKey(c.a)}|${pKey(c.b)}`;
  async function api(path, body) {
    const r = await fetch('/api/' + path, body === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    return { ok: r.ok, status: r.status, ...j };
  }
  async function srvRefresh() {
    if (!SRV) return;
    const { user } = await api('me');
    SRV.me = user || null;
    store.set(s => {
      s.user = user ? { nick: user.nick, server: true } : null;
      s.coins = user ? user.coins : 0;
      s.orders = user ? user.orders.map(o => ({ kind: o.kind, name: o.name, n: o.n, price: o.price, orderId: o.orderId || '', date: new Date(o.at).toLocaleDateString('ko-KR') })) : [];
    });
  }
  const cpCache = {};
  function needLogin(why) {
    modal(`<h3>🐯 잠깐, 자네 누군가?</h3><p class="sub">${why}<br>${CONFIG.coin}과 열어본 풀이가 계정에 안전하게 남는다네.</p>
      <button class="kakao" id="kgo" style="margin-top:14px">💬 카카오로 3초 만에 시작하기</button>
      <p class="muted center" style="font-size:12.5px;margin:10px 0 0">닉네임만 받네. 전화번호·친구 목록은 받지 않네.</p>
      <button class="btn ghost" id="no" style="margin-top:10px">다음에 하겠네</button>`, m => {
      $('#no', m).onclick = closeModal; $('#kgo', m).onclick = () => { closeModal(); kakaoLogin(); };
    });
  }
  /* 회원가입 선물: 2027년 1월까지, 가입 후 친구에게 공유하면 1닢 (계정당 한 번, 서버가 확인) */
  const giftOpen = () => !!(SRV && SRV.cfg.gift.open && SRV.cfg.gift.share > 0);
  async function claimShareGift() {
    if (!giftOpen() || !SRV.me || SRV.me.gift.shared) return;
    const r = await api('gift/share', {});
    if (r.ok && r.n) { await srvRefresh(); toast(`공유 선물 ${r.n}개를 넣어줬네!`); payFx(r.n); }
  }

  // 새 버전이 올라오면 아래에 새로고침 안내를 띄워요 (화면 돌아올 때 + 10분마다 확인)
  let verShown = false, verAt = 0;
  function checkVersion() {
    if (verShown || !window.BUILD_V || Date.now() - verAt < 60000) return; verAt = Date.now();
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
      if (!j || !j.v || j.v === window.BUILD_V || verShown) return; verShown = true;
      const b = document.createElement('button'); b.className = 'newver';
      b.innerHTML = '<span class="nv-ic">🐯</span><span><b>새 풀이가 올라왔네!</b><small>눌러서 새로고침하게</small></span><span class="nv-x" aria-label="닫기">✕</span>';
      b.onclick = e => { if (e.target.classList.contains('nv-x')) { b.remove(); return; } location.reload(); };
      document.body.appendChild(b);
    }).catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
  setInterval(checkVersion, 600000);
  function toast(msg) {
    $$('.toast').forEach(x => x.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  /* ===================== 마스코트 (아기호랑이 투명 이미지) ===================== */
  // t1 주황 웃음 · t2 흰범 · t3 누렁범 · t4 복숭범(손인사) · t5 잿빛범(윙크) · t6 아기범(발바닥)
  const TIGER_BY = {
    'smile/brush': 't1', 'smile/': 't1', 'smile/heart': 't2', 'wink/heart': 't4',
    'wink/fan': 't5', 'sleepy/fan': 't3', 'sleepy/zzz': 't5', 'smile/coin': 't6'
  };
  function mascot(mood = 'smile', prop = '') {
    const t = TIGER_BY[`${mood}/${prop}`] || 't1';
    return `<img class="tiger" src="assets/tigers/cut/${t}.webp" alt="${CONFIG.mascot}" loading="lazy">`;
  }

  /* ===================== 아이콘 ===================== */
  const IC = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.8 6.6 19.6l1.1-6L3.2 9.4l6.1-.8z"/></svg>',
    ball: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="10" r="6.5"/><path d="M9 8a3 3 0 0 1 3-2"/><path d="M6 20h12M8 16.5l-1 3.5M16 16.5l1 3.5"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
    coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.5"/><rect x="9.5" y="9.5" width="5" height="5" rx=".5"/></svg>',
    back: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m15 5-7 7 7 7"/></svg>',
    menu: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    chev: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>',
    down: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>'
  };

  /* ===================== 헤더 / 탭 ===================== */
  function logo() { return `<a class="logo" href="#/">${CONFIG.brand}<span class="seal">虎</span></a>`; }
  function header(kind) {
    const top = $('#top');
    const s = store.get();
    if (kind === 'main') {
      top.className = 'top';
      top.innerHTML = `${logo()}<div class="hpill"><a href="#/coin" style="display:flex;gap:5px;align-items:center;text-decoration:none" aria-label="내 ${CONFIG.coin} ${s.coins}개">${IC.coin.replace('<svg', '<svg width="22" height="22"')}<span class="coin">${s.coins}</span></a></div>`; // ≡ 메뉴 없음: 메뉴는 하단 바 5칸 + 보관함의 「더보기」로
    } else {
      top.className = 'top center';
      top.innerHTML = `<button class="iconbtn left" aria-label="뒤로" onclick="history.length>1?history.back():location.hash='#/'">${IC.back}</button>${logo()}<a class="iconbtn right" href="#/" aria-label="홈">${IC.home.replace('<svg', '<svg width="26" height="26"')}</a>`;
    }
  }
  function tabbar(active) {
    // 떠 있는 범선생 바: 홈 · 관계 지도 · 범선생(사주풀이) · 보관함 · 엽전 (≡ 메뉴 없음)
    const t = (r, l, ic, hot) => `<a href="#/${r}" class="${active === r ? 'on' : ''}">${hot ? '<span class="hot">HOT</span>' : ''}${ic}<span>${l}</span></a>`;
    $('#tabbar').innerHTML = t('', '홈', IC.home) + t('rank', '관계 지도', IC.star, true)
      + `<a href="#/saju" class="mid ${active === 'saju' ? 'on' : ''}" aria-label="사주풀이"><i class="face"></i><span>사주풀이</span></a>`
      + t('box', '보관함', IC.box) + t('coin', CONFIG.coin, IC.coin);
  }

  function openMenu() {
    const s = store.get();
    modal(`
      <h3>메뉴</h3>
      <div style="margin:14px 0">${s.user ? `<div class="item" style="cursor:default"><div class="ic">🙂</div><div class="t"><b>${esc(s.user.nick)}님</b><small>카카오 연결됨 · ☁️ 자동 저장 중</small></div><button class="btn ghost small" style="width:auto" id="logout">로그아웃</button></div>` : `<button class="kakao" id="kakaoLogin">💬 카카오로 시작하기</button>`}</div>
      ${[['#/saju', '🔮', '사주풀이'], ['#/rank', '⭐', '관계 지도'], ['#/couple', '💑', CONFIG.reunion ? '커플 궁합 · 재회운' : '커플 궁합'], ['#/login', '💛', '카카오 로그인'], ['#/ask', '🐯', `${CONFIG.mascot}에게 물어보기`], ['#/today', '☀️', '오늘의 운세'], ...(CONFIG.lotto ? [['#/lotto', '🎱', '행운 번호 뽑기']] : []), ['#/box', '🗂️', '보관함'], ['#/coin', '🪙', `${CONFIG.coin} · 구매 내역`], ['#/contact', '✉️', '문의하기'], ...(SRV && SRV.me && SRV.me.admin ? [['#/admin', '🛠️', '관리자']] : []), ['#/terms', '📄', '이용약관'], ['#/privacy', '🔒', '개인정보처리방침'], ['#/refund', '↩️', '환불 정책']]
        .map(([h, e, t]) => `<a class="item" href="${h}" style="text-decoration:none"><div class="ic">${e}</div><div class="t"><b>${t}</b></div>${IC.chev}</a>`).join('')}
    `, m => {
      $$('a', m).forEach(a => a.addEventListener('click', closeModal));
      const k = $('#kakaoLogin', m); if (k) k.onclick = () => { closeModal(); kakaoLogin(); };
      const lo = $('#logout', m); if (lo) lo.onclick = async () => { if (SRV) { await api('auth/logout', {}); await srvRefresh(); } else store.set(s => s.user = null); closeModal(); toast('로그아웃했네'); route(); };
    });
  }

  /* ===================== 모달 ===================== */
  function modal(html, bind) {
    closeModal();
    const bg = document.createElement('div');
    bg.className = 'modal-bg'; bg.id = 'modal';
    bg.innerHTML = `<div class="modal" role="dialog">${html}</div>`;
    bg.addEventListener('click', e => { if (e.target === bg) closeModal(); });
    document.body.appendChild(bg);
    bind && bind(bg);
  }
  function ask(msg, onYes) {
    modal(`<h3>${esc(msg)}</h3><div class="grid2" style="margin-top:18px"><button class="btn ghost" id="no">취소</button><button class="btn" id="yes">확인</button></div>`, m => {
      $('#no', m).onclick = closeModal; $('#yes', m).onclick = () => { closeModal(); onYes(); };
    });
  }
  function closeModal() { const m = $('#modal'); if (m) m.remove(); }

  /* ===================== 공용 폼 ===================== */
  const LOVE_OPTS = [['single', '미혼'], ['married', '기혼']];
  function birthForm(opts = {}) {
    const p = opts.preset || {};
    const nameLabel = opts.nameLabel || '이름';
    return `
      <form class="bf" autocomplete="off">
        <label class="label">${nameLabel}</label>
        <input class="input" name="name" maxlength="12" placeholder="${nameLabel} (별명도 괜찮네)" value="${esc(p.name || '')}" required>
        <label class="label">성별</label>
        <div class="seg" data-name="gender"><button type="button" data-v="F" class="${p.gender === 'F' ? 'on' : ''}">여자</button><button type="button" data-v="M" class="${p.gender === 'M' ? 'on' : ''}">남자</button></div>
        <label class="label">생년월일</label>
        <div class="seg" data-name="calendar" style="margin-bottom:10px"><button type="button" data-v="solar" class="${(p.calendar || 'solar') === 'solar' ? 'on' : ''}">양력</button><button type="button" data-v="lunar" class="${p.calendar === 'lunar' ? 'on' : ''}">음력</button><button type="button" data-v="leap" class="${p.calendar === 'leap' ? 'on' : ''}">음력(윤달)</button></div>
        <div class="date3">
          <input class="input" name="y" inputmode="numeric" maxlength="4" placeholder="YYYY" value="${p.y || ''}" required>
          <input class="input" name="m" inputmode="numeric" maxlength="2" placeholder="MM" value="${p.m || ''}" required>
          <input class="input" name="d" inputmode="numeric" maxlength="2" placeholder="DD" value="${p.d || ''}" required>
        </div>
        <label class="label">태어난 시간</label>
        <div class="date3" style="grid-template-columns:1fr 1fr 1.3fr">
          <input class="input" name="hour" inputmode="numeric" maxlength="2" placeholder="시 (0~23)" value="${p.hour ?? ''}">
          <input class="input" name="minute" inputmode="numeric" maxlength="2" placeholder="분" value="${p.minute ?? ''}">
          <label class="chip" style="justify-content:center;border-radius:18px"><input type="checkbox" name="notime" ${p.hour === null ? 'checked' : ''} style="accent-color:var(--accent)"> 모름</label>
        </div>
        <p class="muted" style="font-size:13px;margin:8px 4px 0">시간을 몰라도 나머지 여섯 글자로 풀어주지.</p>
        ${opts.love ? `<label class="label">내 상태 <small class="muted" style="font-weight:400">· 연애·결혼 풀이를 맞춰주지</small></label>
        <div class="seg" data-name="love">${LOVE_OPTS.map(([v, t]) => `<button type="button" data-v="${v}" class="${(p.love || '') === v ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
        ${opts.save ? `<label class="check"><input type="checkbox" name="save" ${opts.saveDefault ? 'checked' : ''}> 이 사주 저장하기</label>` : '<div style="height:20px"></div>'}
        <button class="btn" type="submit">${opts.submit || '사주 보러 가기'}</button>
      </form>`;
  }
  function bindBirthForm(root, onSubmit) {
    const f = $('form.bf', root);
    $$('.seg', f).forEach(seg => seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      $$('button', seg).forEach(x => x.classList.remove('on')); b.classList.add('on');
    }));
    const nt = f.notime;
    const sync = () => { f.hour.disabled = f.minute.disabled = nt.checked; if (nt.checked) { f.hour.value = ''; f.minute.value = ''; } };
    nt.addEventListener('change', sync); sync();
    f.addEventListener('submit', e => {
      e.preventDefault();
      const segv = n => { const b = $(`.seg[data-name="${n}"] .on`, f); return b ? b.dataset.v : null; };
      const data = {
        name: f.name.value.trim(), gender: segv('gender'), calendar: segv('calendar') || 'solar',
        y: +f.y.value, m: +f.m.value, d: +f.d.value,
        hour: nt.checked || f.hour.value === '' ? null : +f.hour.value,
        minute: nt.checked || f.minute.value === '' ? 0 : +f.minute.value
      };
      if ($('.seg[data-name="love"]', f)) data.love = segv('love') || '';
      if (!data.name) return toast('이름을 적어주게');
      if (!data.gender) return toast('성별을 골라주게');
      if (data.love === '') return toast('내 상태(미혼·기혼)를 골라주게');
      if (!(data.y >= 1900 && data.y <= 2100) || !(data.m >= 1 && data.m <= 12) || !(data.d >= 1 && data.d <= 31)) return toast('생년월일을 다시 확인해주게');
      if (data.hour !== null && !(data.hour >= 0 && data.hour <= 23)) return toast('시간은 0~23 사이로 적어주게');
      if (data.calendar === 'solar') {
        const dt = new Date(data.y, data.m - 1, data.d);
        if (dt.getMonth() !== data.m - 1) return toast('없는 날짜일세');
      }
      let result;
      try { result = Saju.compute(data); } catch (err) { return toast(data.calendar === 'leap' ? '그 해에는 해당 윤달이 없네' : '날짜를 계산할 수 없네'); }
      onSubmit(data, result, f.save ? f.save.checked : false);
    });
  }

  // 한 번 넣은 내 사주는 보관함에 담아요 (같은 사람이면 새로 안 만듦) → 다시 입력할 필요 없게
  function keepMine(data) {
    let id; const k = pKey(data);
    store.set(s => { const hit = (s.saved || []).find(x => pKey(x) === k && x.name === data.name); if (hit) id = hit.id; else { id = uid(); (s.saved = s.saved || []).unshift({ ...data, id, at: Date.now() }); } });
    return id;
  }
  // 사람마다 그 사람 일간 오행에 맞는 호랑이 (목 아기범 · 화 복숭범 · 토 누렁범 · 금 흰범 · 수 잿빛범 / 범이는 '나')
  const TIGER_EL = ['t6', 't4', 't3', 't2', 't5'];
  function tigerOf(p) {
    let el = 0;
    try { el = Saju.STEM_EL[Saju.compute(p).dayStem]; } catch (e) {}
    return `assets/tigers/face/${TIGER_EL[el]}.webp`;
  }
  // 리포트 단락: 글 · 체크 목록({checks}) · 설명 상자({box}: '- ' 점, '**굵게**')
  const repLine = t => esc(bum(noHz(t))).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  function repPara(x) {
    if (x && x.checks) return `<ul class="rep-checks">${x.checks.map(t => `<li>✅ ${repLine(t)}</li>`).join('')}</ul>`;
    if (x && x.box) return `<div class="rep-box">${x.box.map(t => /^- /.test(t) ? `<p class="rb-dot">• ${repLine(t.slice(2))}</p>` : `<p>${repLine(t)}</p>`).join('')}</div>`;
    return `<p>${repLine(x)}</p>`;
  }
  // 리포트 글에서 '계미(癸未)', '사(死)' 같은 한자 괄호를 빼서 쉽게 읽히게
  const noHz = t => String(t).replace(/\s*\([\u3400-\u9fff\uf900-\ufaff][\u3400-\u9fff\uf900-\ufaff·・,\s]*\)/g, '');
  // 화면에 보이는 글자 속 사주 용어(십성·일간·대운 …)를 쉬운 말로 바꿔요. data-raw 칸은 그대로 둬요
  const EZ_SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION)$/;
  function ezNode(n) {
    if (n.nodeType === 3) {
      const v = n.nodeValue;
      if (v && Saju.EZ_TEST.test(v) && !(n.parentElement && n.parentElement.closest('[data-raw]'))) { const w = Saju.easy(v); if (w !== v) n.nodeValue = w; }
    } else if (n.nodeType === 1 && !EZ_SKIP.test(n.tagName) && !n.hasAttribute('data-raw')) {
      for (const c of n.childNodes) ezNode(c);
    }
  }
  if (Saju.easy && typeof MutationObserver !== 'undefined') {
    const ezStart = () => { ezNode(document.body); new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') ezNode(m.target); else m.addedNodes.forEach(ezNode); } }).observe(document.body, { childList: true, subtree: true, characterData: true }); };
    if (document.body) ezStart(); else document.addEventListener('DOMContentLoaded', ezStart);
  }
  function lines(t) { return String(t).replace(/([.!?])\s+(?=\S)/g, '$1<br>'); } // 문장 끝에서만 줄바꿈 (쉼표로 이어지는 나열·연결은 한 줄로 이어 씀)
  function profileLabel(p) { return `${p.gender === 'F' ? '👩' : '👨'} ${esc(p.name)} <span class="muted">${String(p.y).slice(2)}.${String(p.m).padStart(2, '0')}.${String(p.d).padStart(2, '0')}${p.calendar !== 'solar' ? '(음)' : ''}</span>`; }
  function findProfile(id) { const s = store.get(); return s.saved.find(p => p.id === id) || s.temp[id] || (s.room && s.room.me.id === id ? s.room.me : null); }

  /* ===================== 홈 ===================== */
  function pageHome() {
    header('main'); tabbar('');
    const s = store.get();
    const first = s.saved[0];
    const todayDone = s.askDate === new Date().toDateString();
    view.innerHTML = `<div class="page">
      <button class="saved-banner" onclick="location.hash='${first ? '#/result/' + first.id : '#/saju'}'">
        <span>${first ? `<b>${profileLabel(first)}</b><span class="muted">저장된 사주 바로 꺼내보기</span>` : `<b>저장된 사주가 없네</b><span class="muted">하나 넣어두면 여기서 바로 꺼내 볼 수 있네</span>`}</span>${IC.chev}
      </button>

      ${(() => { const t = first ? Saju.todayLuck(Saju.compute(first), new Date()) : null; return `<section class="card hero-card today-hero">
        <span class="tag">매일 무료</span>
        <div class="mascot" style="top:40px">${mascot('smile', 'fan')}</div>
        <div class="txt"><h2 style="margin-top:12px">오늘의 운세</h2>${t ? `<p class="today-mini"><b>${t.score}</b>점 <span>${esc(first.name)} · ${new Date().getMonth() + 1}월 ${new Date().getDate()}일</span></p><p class="sub" style="font-size:16px;margin:0">${esc(t.line.split('. ')[0])}.</p>` : `<p class="sub" style="font-size:17px;margin:0">오늘 내 사주로 보는 하루 흐름,<br>자정마다 바뀌네</p>`}</div>
        ${CONFIG.lotto ? `<div class="grid2" style="margin-top:18px"><a class="btn" href="#/today" style="text-align:center;text-decoration:none">☀️ 오늘 운세 보기</a><a class="btn dark" href="#/lotto" style="text-align:center;text-decoration:none">🎱 행운 번호</a></div>` : `<a class="btn" href="#/today" style="display:block;text-align:center;text-decoration:none;margin-top:18px">☀️ 오늘 운세 보기</a>`}
      </section>`; })()}

      <section class="card hero-card">
        <div class="mascot">${mascot('smile', 'brush')}</div>
        <div class="txt"><h2>내 사주 보기</h2><p class="sub" style="font-size:18px;margin:0">성향, 연애, 궁합, 재물, 대운까지<br>약 2만 자로 풀어주지</p></div>
        <div class="price-row"><span class="sub">${won(CONFIG.packs[0].price)}으로 전체 풀이</span><b>${CONFIG.coin} 1개</b></div>
        <a class="btn" href="#/saju" style="text-align:center;text-decoration:none">내 사주 보기</a>
      </section>

      <section class="card hero-card">
        <span class="tag">매일 무료</span>
        <div class="mascot" style="top:40px">${mascot('wink', 'fan')}</div>
        <div class="txt"><h2 style="margin-top:12px">${CONFIG.mascot}에게<br>무엇이든 물어보게</h2><p class="sub" style="font-size:17px;margin:0">궁금한 거 하나 적으면<br>사주로 결론부터 답해주지</p></div>
        <a class="btn ${todayDone ? 'ghost' : ''}" href="#/ask" style="text-align:center;text-decoration:none;margin-top:20px">${todayDone ? '오늘 질문 다시 보기' : '무료 질문 1회'}</a>
      </section>

      <section class="card hero-card couple-card">
        <span class="tag pink">NEW</span>
        <div class="mascot" style="top:40px">${mascot('wink', 'heart')}</div>
        <div class="txt">${CONFIG.reunion ? `<h2 style="margin-top:12px">커플 궁합<br>재회운</h2><p class="sub" style="font-size:17px;margin:0">썸 · 연애 · 결혼 준비 · 부부,<br>헤어진 사이까지</p></div>
        <div class="grid2" style="margin-top:20px"><a class="btn" href="#/couple" onclick="localStorage.setItem('cm','dating')" style="text-align:center;text-decoration:none">💑 궁합 보기</a><a class="btn dark" href="#/couple" onclick="localStorage.setItem('cm','broke')" style="text-align:center;text-decoration:none">💞 재회운</a></div>`
        : `<h2 style="margin-top:12px">커플 궁합</h2><p class="sub" style="font-size:17px;margin:0">썸 · 연애 · 결혼 준비 · 부부,<br>둘이 잘 맞는지 봐주지</p></div>
        <a class="btn" href="#/couple" onclick="localStorage.setItem('cm','dating')" style="text-align:center;text-decoration:none;margin-top:20px">💑 궁합 보기</a>`}
      </section>

      <section class="card hero-card">
        <span class="tag red">HOT</span>
        <div class="mascot" style="top:40px">${mascot('smile', 'heart')}</div>
        <div class="txt"><h2 style="margin-top:12px">관계 지도</h2><p class="sub" style="font-size:17px;margin:0">내 사람들을 사주로 자리 매겨<br>그려보는 무료 관계 지도</p></div>
        <a class="btn dark" href="#/rank" style="text-align:center;text-decoration:none;margin-top:20px">${s.room ? '내 지도 보러 가기' : '지도 그리기'}</a>
      </section>
    </div>${footer()}`;
  }

  function footer(fold) {
    const b = CONFIG.biz;
    const info = `상호 ${b.company} · 대표자 ${b.ceo} · 사업자등록번호 ${b.regNo}<br>통신판매업신고 ${b.mailOrder}<br>주소 ${b.address}<br>전화 ${b.phone || '(등록 예정)'} · 이메일 ${b.email}`;
    return `<footer class="foot">
      <div class="links"><a href="#/terms">이용약관</a><a href="#/privacy"><b>개인정보처리방침</b></a><a href="#/refund">환불 정책</a><a href="#/contact">문의하기</a></div>
      ${fold ? `<details class="biz"><summary>사업자 정보 · ${b.company}</summary><p>${info}</p></details>` : `<p class="biz">${info}</p>`}
      <p class="minor">만 19세 미만은 법정대리인(부모님 등)의 동의를 받은 뒤 결제해주게.</p>
      <p style="margin-top:10px">사주 풀이는 전통 명리학 기반의 참고·오락 콘텐츠로, 결과를 보장하지 않네.<br>© ${new Date().getFullYear()} ${CONFIG.brand}</p>
    </footer>`;
  }

  /* ===================== 사주풀이 입력 ===================== */
  function pageSaju() {
    header('sub'); tabbar('saju');
    const s = store.get();
    view.innerHTML = `<div class="page">
      <div class="speech-wrap"><p class="speech">천천히 입력하게~\n나는 부채질이나 하고 있을라네</p></div>
      <div class="mascot-wrap">${mascot('sleepy', 'fan')}</div>
      ${s.saved.length ? `<div class="row between"><span class="hand" style="font-size:19px">저장된 사주</span><a href="#/box" style="color:var(--accent);font-size:14px;text-decoration:none">편집</a></div>
      <div class="chips" style="margin:10px 0 4px">${s.saved.map(p => `<button class="chip" data-id="${p.id}">${profileLabel(p)}</button>`).join('')}</div>` : ''}
      ${birthForm({ save: true, saveDefault: true, love: true, submit: '사주 보러 가기' })}
    </div>`;
    $$('.chips .chip', view).forEach(c => c.onclick = () => location.hash = '#/result/' + c.dataset.id);
    bindBirthForm(view, (data, res, save) => {
      const id = uid();
      const p = { id, ...data, at: Date.now() };
      store.set(s => { if (save) s.saved.unshift(p); else s.temp[id] = p; });
      location.hash = '#/result/' + id;
    });
  }

  // 붓 애니메이션은 처음 볼 때만 1.4초 보여주고, 그다음부터는 결과가 오는 대로 바로 넘어가요
  function inkMin() { try { if (localStorage.getItem('sajuhanjan.inkSeen')) return 0; localStorage.setItem('sajuhanjan.inkSeen', '1'); } catch (e) { return 0; } return 1400; }
  /* 풀이 기다리는 화면: 범선생이 붓으로 사주를 써내려가요 */
  function inkLoading(msgs = ['사주를 펼치는 중일세', '오행을 하나하나 세는 중이네', '붓에 먹을 듬뿍 묻히는 중', '자네 이야기를 적는 중일세'], tiger = 't1') {
    setTimeout(() => { const el = $('.inkload .msg'); if (!el) return; let i = 0; const tm = setInterval(() => { if (!document.body.contains(el)) return clearInterval(tm); i = (i + 1) % msgs.length; el.textContent = msgs[i] + '…'; }, 1300); }, 0);
    return `<div class="page inkload" role="status" aria-live="polite">
      <div class="ink-stage">
        <img class="ink-tiger" src="assets/tigers/cut/${tiger}.webp" alt="${CONFIG.mascot}">
        <div class="ink-paper">
          <svg viewBox="0 0 220 90" aria-hidden="true">
            <path class="stroke s1" d="M18 30 C50 22 80 26 104 30"/>
            <path class="stroke s2" d="M30 52 C70 44 120 50 160 46"/>
            <path class="stroke s3" d="M22 72 C60 66 100 74 140 68 C160 66 180 70 198 66"/>
          </svg>
          <svg class="ink-brush" viewBox="0 0 40 120" aria-hidden="true"><rect x="16" y="0" width="8" height="78" rx="3" fill="#8a5a2b"/><rect x="14" y="70" width="12" height="10" rx="2" fill="#c9a14a"/><path d="M14 80 Q20 118 20 118 Q20 118 26 80 Z" fill="#2b2420"/></svg>
        </div>
      </div>
      <p class="msg hand">${msgs[0]}…</p>
    </div>`;
  }

  /* ===================== 결과 ===================== */
  function elClass(i) { return 'c-' + Saju.EL_KEY[i]; }
  function pageResult(id) {
    header('sub'); tabbar('saju');
    const p = findProfile(id);
    if (!p) { view.innerHTML = `<div class="page empty">사주를 찾을 수 없네.<br><br><a class="btn" href="#/saju">새로 입력하기</a></div>`; return; }
    const r = Saju.compute(p);
    const s = store.get();
    let unlocked = s.unlocked.includes(id);
    let report, srvIlju = null;
    if (SRV) {
      const ck = pKey(p) + ':' + (p.love || '') + (SRV.me ? '@' + SRV.me.uid : '');
      const got = repCache[ck];
      if (!got) {
        view.innerHTML = inkLoading();
        const t0 = Date.now(), minMs = inkMin();
        const want = location.hash;
        api('report', { p: pBody(p) }).then(j => { if (!j.ok || !j.chapters) { view.innerHTML = `<div class="page empty">잠시 뒤 다시 열어주게.</div>`; return; } repCache[ck] = j; setTimeout(() => { if (location.hash === want) pageResult(id); }, Math.max(0, minMs - (Date.now() - t0))); });
        return;
      }
      unlocked = got.open; report = got.chapters; srvIlju = got.ilju || null; var srvUntilR = got.until || null;
    }
    const hl = Saju.headline(r);
    const type = Saju.typeOf(r);
    const colors = ['var(--wood)', 'var(--fire)', 'var(--earth)', 'var(--metal)', 'var(--water)'];
    const maxC = Math.max(4, ...r.counts);
    const nowDy = r.daYun.find(d => r.age >= d.start && r.age <= d.end);
    if (!report) report = Saju.premiumReport(r, p.name);
    const repLen = SRV ? repCache[pKey(p) + ':' + (p.love || '') + (SRV.me ? '@' + SRV.me.uid : '')].len : Saju.reportLength(report);

    const shared = id.startsWith('share-');
    const chap = c => { const open = unlocked || c.no === 1; return `<details class="topic chap" id="ch${c.no}" ${c.no === 1 ? 'open' : ''} ${open ? '' : 'data-lock="1"'}>
        <summary><span class="chno">${c.no}장</span><span style="font-size:22px">${c.em}</span>${noHz(c.title)}<span class="chev">${IC.down}</span></summary>
        <div class="body ${open ? '' : 'locked'}">${c.hl ? `<div class="hl">${noHz(c.hl)}</div>` : ''}${chapterExtra(c)}${(open ? c.secs : c.secs.slice(0, 1)).map(([h, ps]) => `<h4 class="sech">${noHz(h)}</h4>${ps.map(repPara).join('')}`).join('')}${c.no === 7 && open ? `<a class="btn couple-cta" href="#/couple" onclick="localStorage.setItem('cm','dating')">💞 그 사람 사주까지 넣고 커플 궁합 보기 <small>${CONFIG.coin} 1개</small></a><p class="muted center" style="font-size:13px;margin:6px 0 0">상대 생년월일만 알면 혼자서도 볼 수 있네</p>` : ''}</div>
      </details>${c.no === 1 && !unlocked ? `<div class="card line center">${report[1] ? `<div class="teaser"><small>${report[1].no}장 미리보기 · ${report[1].em} ${esc(noHz(report[1].title))}</small><p>${esc(bum(noHz(report[1].secs[0][1][0] || '')))}</p></div>` : ''}<p class="hand" style="font-size:22px;margin:0 0 6px">${report.length}장 심층 리포트는 ${CONFIG.coin} 1개면 열어주지</p><p class="muted" style="margin:0 0 14px">1장은 무료로 먼저 읽어보게 · 한 번 열면 계속 다시 볼 수 있네</p><button class="btn" id="unlock">${s.coins > 0 ? `${CONFIG.coin} 1개로 리포트 전체 보기` : `${CONFIG.coin} 사러 가기`}</button></div>` : ''}`; };
    view.innerHTML = `<div class="page">
      ${shared ? `<div class="login-card on" style="margin-bottom:14px"><div><b>💌 ${esc(p.name)}님이 보낸 사주일세</b><span>자네 사주도 궁금하지 않은가? 생일만 넣으면 무료로 봐주지</span></div><a class="btn kakao-login" href="#/saju" style="text-decoration:none;width:auto">🐯 나도 보기</a></div>` : ''}
      <h1 class="big-title voice">${esc(p.name)} 님 사주일세</h1>
      <p class="big-sub">${CONFIG.mascot}이 풀어주지 · 양력 ${r.solarStr} · 음력 ${r.lunarStr}${r.hasTime ? ` · ${String(p.hour).padStart(2, '0')}:${String(p.minute || 0).padStart(2, '0')}` : ''}</p>

      <div class="quote"><div class="qh">${CONFIG.mascot}이 딱 보니께</div>${lines(bum(hl.main))}</div>
      <p class="center" style="margin:14px 0 0;font-size:20px">${type.em} <b class="hand" style="font-size:28px">${type.name}</b></p>
      <p class="center hand" style="color:var(--accent);font-size:20px;margin:0">${bum(type.line)}</p>
      <div id="iljuCard"></div>

      <h3 class="section-title"><span class="em">🪷</span>사주표</h3>
      <p class="muted" style="font-size:14px;margin:0 0 4px">💡 점선 친 글자를 누르면 뜻이 나오네.</p>
      ${r.hasTime ? '' : '<p class="muted" style="font-size:13px;margin:0 0 10px">시간을 모르면 태어난 시 기둥은 빼고 보네.</p>'}
      <div class="pillars">
        ${r.pillars.map(pp => `<div class="ph"><span class="dot" data-tip="${esc(Saju.PILLAR_DESC[pp.label])}">${({ 시주: '태어난 시', 일주: '태어난 날', 월주: '태어난 달', 연주: '태어난 해' })[pp.label] || pp.label}</span><small class="ph-life">${({시주:'말년',일주:'중년',월주:'청년',연주:'초년'})[pp.label] || ''}</small></div>`).join('')}
        ${r.pillars.map(pp => pp.unknown ? `<div class="cell unknown"><div class="hz">?</div></div>` : cellHtml(pp.stem)).join('')}
        ${r.pillars.map(pp => pp.unknown ? `<div class="cell unknown"><div>시간<br>미상</div></div>` : cellHtml(pp.branch)).join('')}
      </div>

      <h3 class="section-title"><span class="em">🌿</span>오행 균형</h3>
      ${r.counts.map((c, i) => `<div class="bar"><span class="dot" data-tip="${esc(Saju.EL_DESC[i])}">${Saju.EL[i]}</span><div class="track"><div class="fill" style="width:0;background:${colors[i]}" data-w="${(c / maxC) * 100}"></div></div><span>${c}</span></div>`).join('')}

      ${(() => { const L = Saju.salGwi(r); return `<h3 class="section-title"><span class="em">🔖</span>내 사주 속 살·귀인</h3>${L.length ? `<div class="salgwi">${L.map(x => `<div class="sg"><span class="em">${x.em}</span><div><b>${Saju.EZ_SAL[x.name] || x.name}<small data-raw>${x.name}</small></b><p>${x.easy}</p></div></div>`).join('')}</div><p class="muted" style="font-size:13px;margin:6px 0 0">살(煞)은 나쁜 게 아니라 “강하게 쓰이는 기운”이라는 뜻일세. 자세한 쓰임은 심층 리포트 6장에서 풀어주지.</p>` : `<p class="muted">눈에 띄는 살이나 귀인 없이 고르게 짜인 사주일세. 큰 굴곡 없이 내 힘으로 쌓아가는 타입이지.</p>`}`; })()}
      <h3 class="section-title"><span class="em">⭐</span>나에게 필요한 기운·조심할 기운</h3>
      <p class="sub"><b class="hand" style="font-size:20px">${Saju.STEMS_KO[r.dayStem]}${Saju.EL[r.me]} 일간 · ${r.strengthTxt}</b> · 핵심 용신은 ${Saju.EL[r.core]}(${Saju.EL_HANJA[r.core]}) — ${r.johu !== null ? '태어난 계절에 꼭 필요한 기운이라,' : '사주의 균형을 잡아주는 기운이라,'} 이 오행이 들어오면 일이 잘 풀리네.</p>
      <div class="yk">
        <div class="box good"><h4>⊕ 용신 (도움)</h4><div class="v">${r.yong.map(i => `${Saju.EL[i]}(${Saju.EL_HANJA[i]})`).join(' / ')}</div><p>이 오행 운이 들어오면 잘 풀리는 시기일세.</p></div>
        <div class="box bad"><h4>⊖ 기신 (조심)</h4><div class="v">${r.gi.map(i => `${Saju.EL[i]}(${Saju.EL_HANJA[i]})`).join(' / ')}</div><p>이 오행 운이 강할 때는 한 발 물러서게.</p></div>
      </div>

      <h3 class="section-title"><span class="em">🛤️</span>10년마다 바뀌는 운의 흐름</h3>
      <p class="sub">현재 만 <b style="color:var(--accent)">${r.manAge}세</b>${nowDy ? ` · ${nowDy.ko} 대운 (${nowDy.start}~${nowDy.end}세)` : ''}</p>
      <div class="grid4">${r.daYun.map(d => `<div class="dy ${d === nowDy ? 'now' : ''}"><small>${d === nowDy ? '지금 ' : ''}${d.start}~${d.end}세</small><b>${d.ko}</b></div>`).join('')}</div>
      <p class="muted" style="font-size:13px">${r.forward ? '순행' : '역행'} · 실제 절기 시각 기준 · 나이는 한국식 세는나이</p>

      ${unlocked ? `<div class="print-cover"><img src="assets/tigers/cut/t1.webp" alt=""><div class="pc-tag">범선생 · 상세 사주 리포트</div><h1>${esc(p.name)}님의 사주 공략집</h1><p class="pc-gz">${r.pillars[1].stem.ko}${r.pillars[1].branch.ko}(${r.pillars[1].stem.hz}${r.pillars[1].branch.hz}) 일주 · ${r.strength}</p><p class="pc-d">양력 ${r.solarStr}${r.hasTime ? ` · ${String(p.hour).padStart(2, '0')}:${String(p.minute || 0).padStart(2, '0')}` : ' · 시간 모름'}</p><p class="pc-by">풀이 ${CONFIG.mascot}</p></div>` : ''}
      ${typeof srvUntilR !== 'undefined' && srvUntilR ? `<p class="view-until">📅 ${new Date(srvUntilR).toLocaleDateString('ko-KR')}까지 다시 볼 수 있네 · PDF로 저장해두면 계속 볼 수 있네</p>` : ''}
      ${!p.love && r.age < 60 && s.saved.some(x => x.id === id) ? `<div class="ask-love">
        <div class="al-q"><span class="al-ic">💍</span><div><b>${esc(p.name)}님은 결혼하셨나?</b><small>알려주면 연애·결혼 풀이를 상황에 맞게 고쳐주지.</small></div></div>
        <div class="seg al-seg">${LOVE_OPTS.map(([v, t]) => `<button type="button" data-love="${v}">${t}</button>`).join('')}</div>
      </div>` : ''}
      <div class="rep-cover">
        <div class="rc-tag">PREMIUM REPORT</div>
        <h3>${esc(p.name)}님 사주 심층 리포트</h3>
        <p>${report.length}장 · 약 ${Math.round(repLen / 1000).toLocaleString()}천 자 · 상담 리포트 구성</p>
      </div>
      ${chap(report[0])}
      <div class="toc">${report.map(c => `<a href="#" data-ch="${c.no}" class="${unlocked || c.no === 1 ? '' : 'lk'}"><span class="no">${c.no}</span>${c.em} ${noHz(c.title)}${unlocked || c.no === 1 ? '' : ' <i>🔒</i>'}</a>`).join('')}</div>
      ${report.slice(1).map(chap).join('')}
      ${unlocked ? bumLetter(r, p, nowDy) : ''}
      ${unlocked ? `<details class="topic chap"><summary><span class="chno">부록</span><span style="font-size:22px">🍀</span>나만의 개운법<span class="chev">${IC.down}</span></summary><div class="body"><div class="luck">${Saju.luckGuide(r).map(([em, k, v]) => `<div><span>${em} ${k}</span><b>${v}</b></div>`).join('')}</div></div></details>
      <button class="btn ghost" id="pdfBtn" style="margin-top:12px">📄 리포트 PDF로 저장</button>` : ''}
      ${unlocked ? sajuSummary(r, p) : ''}
      <div class="grid2" style="margin-top:26px">
        <button class="btn ghost" id="saveBtn">${s.saved.some(x => x.id === id) ? '보관함에 있네 ✓' : '보관함에 저장'}</button>
        <button class="btn kakao" id="shareBtn">💬 사주 공유</button>
      </div>
      <a class="btn dark" href="#/" style="text-align:center;text-decoration:none;margin-top:12px">메인으로</a>
    </div>`;

    requestAnimationFrame(() => $$('.fill', view).forEach(f => f.style.width = f.dataset.w + '%'));
    bindTips(view);
    $$('details[data-lock]', view).forEach(d => d.addEventListener('toggle', () => { if (d.open) { d.open = false; unlockFlow(id, 'report', { kind: 'report', p: pBody(p) }); } }));
    const ub = $('#unlock'); if (ub) ub.onclick = () => unlockFlow(id, 'report', { kind: 'report', p: pBody(p) });
    iljuCard(r, p, unlocked);
    $('#saveBtn').onclick = () => {
      store.set(s => { if (!s.saved.some(x => x.id === id)) { s.saved.unshift({ ...p }); delete s.temp[id]; } });
      toast('보관함에 저장했네'); $('#saveBtn').textContent = '보관함에 있네 ✓';
    };
    $('#shareBtn').onclick = () => sajuShareSheet(p);
    const sv = $('#sumSave', view); if (sv) sv.onclick = () => saveSummaryImage(r, p);
    if (unlocked) loadIlju(r, view, p.name, srvIlju);
    $$('.ask-love [data-love]', view).forEach(bt => bt.onclick = () => { const v = bt.dataset.love; store.set(st => { const hit = st.saved.find(x => x.id === id); if (hit) hit.love = v; }); toast(v === 'married' ? '부부운·가정운으로 다시 풀어주지' : '연애운·결혼운으로 풀어주지'); pageResult(id); });
    $$('.toc a', view).forEach(a => a.onclick = e => { e.preventDefault(); const d = $('#ch' + a.dataset.ch, view); if (a.classList.contains('lk')) { unlockFlow(id, 'report', { kind: 'report', p: pBody(p) }); return; } d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    const pb = $('#pdfBtn', view); if (pb) pb.onclick = () => { $$('details.chap', view).forEach(d => d.open = true); setTimeout(() => window.print(), 300); };
  }

  /* 심화 주제 렌더: 월별 운세 · 대운 · 개운법 */
  /* 일주별 심층 원고(미리 써둔 글) — 1닢 내고 연 사람만 자기 일주 파일 하나를 받네
     같은 일주라도 ① 그 사람의 계절·신강신약·지금 대운 문장을 사이사이에 넣고
     ② 생일로 정해지는 표현 바꾸기를 적용해서, 문단이 사람마다 달라지네 (같은 사람은 항상 같은 결과) */
  const VARY = [['그래서 ', '그렇다 보니 '], [' 또 ', ' 게다가 '], ['다만 ', '하지만 '], ['특히 ', '무엇보다 '], ['덕분에', '덕택에'], ['반대로 ', '반면 '], ['편이에요', '쪽이에요'], ['쉬워요', '쉬운 편이에요'], ['한마디로 ', '한 줄로 말하면 '], ['정리하면 ', '요약하면 ']];
  function varyText(t, seed, k) {
    VARY.forEach(([x, y], i) => { if (((seed >> ((i + k) % 12)) & 1) === 1) t = t.split(x).join(y); });
    return t;
  }
  /* 범선생 말투 — 리포트 문장 끝 ‘~요’를 ‘~네 / ~일세 / ~게’로 바꾸네 (표는 js/bum.js) */
  function bum(t) {
    const M = window.BUM_MAP || {};
    const F = [['이에요', '일세'], ['예요', '일세'], ['해요', '하네'], ['돼요', '되네'], ['있어요', '있네'], ['없어요', '없네'], ['하세요', '하게'], ['세요', '게']];
    return String(t).replace(/[가-힣]+요(?=[.!?,”"'’\s)]|$)/g, w => { if (M[w]) return M[w]; const f = F.find(([a]) => w.endsWith(a)); return f ? w.slice(0, -f[0].length) + f[1] : w; });
  }
  function bumLetter(r, p, nowDy) {
    const n = esc(p.name), y = Saju.EL_NAME[r.core];
    return `<div class="bum-letter"><img src="assets/tigers/cut/t1.webp" alt=""><div class="bl-h">${CONFIG.mascot}의 마지막 한마디</div>
      <p>${n}님, 여기까지 긴 이야기를 읽어주느라 수고 많았네.</p>
      <p>사주는 정해진 앞날을 맞히는 점괘가 아닐세. 내가 어떤 그릇으로 태어났는지 알고, 그 그릇을 어떻게 쓸지 정하는 공략집이지.</p>
      <p>${n}님은 「${r.strengthTxt}」 사주에, ${y} 기운이 들어올 때 일이 잘 풀리는 사람일세. 막힐 때는 ${y} 기운을 곁에 두게. 사람이든, 색이든, 장소든 말일세.</p>
      ${nowDy ? `<p>지금 지나는 ${nowDy.ko} 대운(${nowDy.start}~${nowDy.end}세)은 서두를 때가 아니라, 내 방식대로 한 걸음씩 쌓아갈 때일세.</p>` : ''}
      <p>좋은 운은 기다리는 사람보다 준비한 사람에게 먼저 오는 법이네. 이 리포트를 가끔 꺼내 보면서, 자네만의 길을 천천히 걸어가게.</p>
      <p class="bl-sign">— 차 한 잔 내려놓으며, ${CONFIG.mascot}</p></div>`;
  }
  function personalLines(r, name, seed) {
    const P = Saju.premiumReportParts(r);
    const pick = (arr, k) => arr[(seed >> k) % arr.length];
    const season = pick([
      `📌 ${name}님은 ${P.season}(${P.monthBranch}월)에 태어났네. ${P.seasonLine}`,
      `📌 ${P.season}(${P.monthBranch}월)생인 ${name}님에게는 이런 결이 더해지네. ${P.seasonLine}`
    ], 1);
    const strength = pick([
      `📌 ${name}님 사주는 「${r.strengthTxt}」이고 ${P.mostName} 기운이 가장 강하네. ${P.strengthLine}`,
      `📌 「${r.strengthTxt}」 사주에 ${P.mostName} 기운이 가장 많은 ${name}님은, ${P.strengthLine}`
    ], 2);
    const daeun = pick([
      `📌 지금 ${name}님은 ${P.dy.ko}대운(${P.dy.start}~${P.dy.end}세), “${P.dy.title}”의 시기일세. ${P.dyLine}`,
      `📌 ${name}님이 지나고 있는 ${P.dy.ko}대운(${P.dy.start}~${P.dy.end}세)은 “${P.dy.title}”일세. ${P.dyLine}`
    ], 3);
    return { season, strength, daeun };
  }
  async function loadIlju(r, root, name, given) {
    const s = r.pillars[1].stem.idx, b = r.pillars[1].branch.idx;
    let i = 0; while (i < 60 && !(i % 10 === s && i % 12 === b)) i++;
    try {
      let d = given;
      if (!d) { if (SRV) return; const res = await fetch(`data/ilju/${i}.json`); if (!res.ok) return; d = await res.json(); }
      const box = $('#ch3 .body', root); if (!box) return;
      const inp = r.input, seed = ((+inp.y) * 372 + (+inp.m) * 31 + (+inp.d) + (inp.hour == null || inp.hour === '' ? 0 : +inp.hour) * 7 + (inp.gender === 'M' ? 3 : 0)) & 4095;
      const L = personalLines(r, name, seed);
      const me = t => `<p class="me-line"><b>📌 ${esc(name)}님만의 포인트</b><br>${esc(noHz(t))}</p>`;
      // 원고 안에 표시해 둔 자리(slots)에 맞춤 문장을 넣네. 자리 표시가 없으면 기본 위치(d0 · f1 · s)
      const slots = d.slots || { season: { after: 'd0' }, strength: { after: 'f1' }, daeun: { after: 's' } };
      const slotAt = pos => Object.keys(slots).filter(k => slots[k].after === pos).map(k => me(bum((slots[k].lead ? slots[k].lead + ' ' : '') + L[k].replace(/^📌 /, '')))).join('');
      const sec = (h, t, k) => `<h4 class="sech">${esc(noHz(h))}</h4><p>${esc(bum(noHz(varyText(t, seed, k))))}</p>`;
      const total = d.description.concat(d.features).reduce((t, x) => t + x.t.length, 0) + d.summary.length;
      box.innerHTML = `<div class="hl">${esc(d.title)}</div><div class="deep-tag">✍️ ${esc(d.ko)} 일주 심층 원고 · ${name}님 맞춤 문장 3개 포함</div>
        <h4 class="sech big">Ⅰ. 일주의 기본 의미</h4>${d.description.map((x, k) => sec(x.h, x.t, k) + slotAt('d' + k)).join('')}
        <h4 class="sech big">Ⅱ. 성격과 특징</h4>${d.features.map((x, k) => sec(x.h, x.t, k + 3) + slotAt('f' + k)).join('')}
        <h4 class="sech big">Ⅲ. 총 요약과 조언</h4>${slotAt('s')}<p>${esc(bum(noHz(varyText(d.summary, seed, 9))))}</p>`;
    } catch (e) { /* 원고가 없으면 기본 풀이 유지 */ }
  }
  /* 무료 영역 일주 카드 — 제목(별명)만 보여주고, 원고 전체는 결제 후 */
  async function iljuCard(r, p, unlocked) {
    const s = r.pillars[1].stem.idx, b = r.pillars[1].branch.idx;
    let i = 0; while (i < 60 && !(i % 10 === s && i % 12 === b)) i++;
    try {
      const T = await (await fetch('data/ilju/titles.json')).json(); const it = T[i]; if (!it) return;
      const box = $('#iljuCard', view); if (!box) return;
      const gz = r.pillars[1].stem.ko + r.pillars[1].branch.ko, hz = r.pillars[1].stem.hz + r.pillars[1].branch.hz;
      box.innerHTML = `<div class="ilju-card"><div class="ic-tag">${esc(p.name)}님의 일주</div><div class="ic-gz">${gz}<small>(${hz})</small></div><div class="ic-title">“${esc(it.t)}”</div><p class="ic-teaser">${esc(bum(it.s))}</p>
        ${unlocked ? `<a href="#" class="ic-go">일주 원고 전체 보기 →</a>` : `<p class="ic-lock">🔒 성격·장단점·인간관계·일 스타일까지<br>${gz} 일주 원고 전체는 <b>${CONFIG.coin} 1개</b>를 내면 볼 수 있네</p>`}</div>`;
      const go = $('.ic-go', box); if (go) go.onclick = e => { e.preventDefault(); const d = $('#ch3', view); d.open = true; d.scrollIntoView({ behavior: 'smooth' }); };
    } catch (e) { }
  }
  function chapterExtra(c) {
    if (c.kind === 'grid') return `<table class="mtab"><tr><th></th>${c.data.map(x => `<th>${x.k}</th>`).join('')}</tr><tr><td>글자</td>${c.data.map(x => `<td><b>${x.gz}</b></td>`).join('')}</tr><tr><td>천간</td>${c.data.map(x => `<td>${x.stem}</td>`).join('')}</tr><tr><td>지지</td>${c.data.map(x => `<td>${x.branch}</td>`).join('')}</tr></table>`;
    if (c.kind === 'unseong') return `<div class="unbars">${c.data.map(x => `<div><i style="height:${x.lv * 18}px"></i><b>${x.u}</b><small>${x.k}</small></div>`).join('')}</div>`;
    if (c.kind === 'years') return `<div class="yrline">${c.data.map(x => `<div class="s${x.stars}"><i style="height:${x.stars * 14}px"></i><small>${String(x.y).slice(2)}</small></div>`).join('')}</div>`;
    if (c.kind === 'months') return `<div class="yrline">${c.data.map(x => `<div class="s${x.stars}"><i style="height:${x.stars * 14}px"></i><small>${x.m}월</small></div>`).join('')}</div>`;
    return '';
  }
  function topicExtra(t) {
    if (t.kind === 'months') return `<div class="months">${t.data.map(x => `<div class="mo s${x.stars}"><b>${x.m}월</b><i>${'★'.repeat(x.stars)}${'☆'.repeat(5 - x.stars)}</i><span>${x.line}</span></div>`).join('')}</div>`;
    if (t.kind === 'daeun') return `<div class="dylist">${t.data.map(d => `<div class="dyrow ${d.now ? 'now' : ''} ${d.sc >= 1 ? 'up' : d.sc <= -1 ? 'down' : ''}"><div class="age">${d.start}~${d.end}세<small>${d.year}년~</small></div><div><b>${d.ko}대운 · ${d.title}</b>${d.now ? ' <em>지금</em>' : ''}<p>${d.body}</p><small>${d.tg} · ${d.mood}</small></div></div>`).join('')}</div>`;
    if (t.kind === 'luck') return `<div class="luck">${t.data.map(([em, k, v]) => `<div><span>${em} ${k}</span><b>${v}</b></div>`).join('')}</div>`;
    return '';
  }
  function sajuSummary(r, p) {
    const S = Saju.summaryOf(r);
    return `<div class="sumcard" id="sumcard"><div class="sh">📋 한눈에 요약 <span>${esc(p.name)}</span></div>
      <div class="ir"><span>나는</span><b>${S.type}</b></div>
      <div class="ir"><span>키워드</span><b>${S.keys.join(' · ')}</b></div>
      <div class="ir"><span>지금 대운</span><b>${S.daeun}</b></div>
      <div class="ir"><span>${S.year}년 운 점수</span><b>${S.yearScore}점</b></div>
      <div class="ir"><span>좋은 달</span><b>${S.best}</b></div>
      <div class="ir"><span>조심할 달</span><b>${S.worst}</b></div>
      <div class="ir"><span>행운 색</span><b>${S.color}</b></div>
      <div class="ir"><span>범선생 한마디</span><b>${S.one}</b></div>
      <button class="btn ghost" id="sumSave" style="margin-top:12px">🖼️ 요약 이미지 저장</button></div>`;
  }
  async function saveSummaryImage(r, p) {
    const S = Saju.summaryOf(r), rows = [['나는', S.type], ['키워드', S.keys.join(' · ')], ['지금 대운', S.daeun], [`${S.year}년 운 점수`, S.yearScore + '점'], ['좋은 달', S.best], ['조심할 달', S.worst], ['행운 색', S.color], ['범선생 한마디', S.one]];
    const W = 1080, H = 300 + rows.length * 100 + 140, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = '#f7f1e7'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(50, 50, W - 100, H - 180, 40); g.fill();
    g.fillStyle = '#3b2b25'; g.font = '700 56px "Gowun Dodum", sans-serif'; g.fillText(`📋 ${p.name}님 사주 요약`, 100, 160);
    let y = 270; rows.forEach(([k, v]) => { g.fillStyle = '#8a7a6c'; g.font = '36px "Gowun Dodum", sans-serif'; g.fillText(k, 100, y); g.fillStyle = '#3b2b25'; g.font = '700 38px "Gowun Dodum", sans-serif'; g.fillText(v.length > 24 ? v.slice(0, 23) + '…' : v, 400, y); y += 100; });
    g.textAlign = 'center'; g.font = '60px "East Sea Dokdo", cursive'; g.fillText(CONFIG.brand, W / 2, H - 50);
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${p.name}_사주요약.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('요약 이미지를 저장했네');
  }

  function cellHtml(x) {
    return `<div class="cell ${elClass(x.el)}"><span class="el">${Saju.EL[x.el]}</span><div class="hz">${x.hz}</div><div class="ko"><span class="dot" data-tip="${esc(Saju.EL_DESC[x.el])}">${x.ko}</span></div><div class="tg"><span class="dot" data-tip="${esc(Saju.TG_DESC[x.tg] || '')}">${Saju.EZ_TEN[x.tg] || x.tg}</span></div></div>`;
  }

  /* 풀이 열기: 엽전 1닢 쓰고 열기 (엽전은 「엽전」 화면에서 카카오페이로 묶음 결제) */
  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  function unlockFlow(id, item, payload) {
    const s = store.get(), cost = CONFIG.cost[item] || 1, name = CONFIG.items[item];
    if (SRV && !SRV.me) return needLogin('풀이를 열려면 카카오로 로그인해주게.');
    if (s.coins < cost) { toast(`${CONFIG.coin}이 모자라네. 먼저 ${CONFIG.coin}을 사오게`); location.hash = '#/coin'; return; }
    const what = item === 'report' ? '12장 심층 리포트 전체와 요약' : `${name} 풀이 전체와 요약`;
    const days = SRV && SRV.me ? SRV.me.viewDays : 365;
    modal(`<h3>${name} 열기</h3><p class="sub">${CONFIG.coin} ${cost}개를 쓰고 ${what}을 여네.<br>남은 ${CONFIG.coin}: ${s.coins}개 → ${s.coins - cost}개</p>
      <p class="muted" style="font-size:13px;margin:8px 0 0">📅 연 날부터 <b>${days}일 동안</b> 다시 볼 수 있네. 연 뒤에는 쓴 ${CONFIG.coin}을 돌려받을 수 없네. (1장은 지금 무료로 먼저 볼 수 있네)</p>
      <button class="btn" id="ok" style="margin-top:14px">${CONFIG.coin} ${cost}개 쓰고 열기</button><button class="btn ghost" id="no" style="margin-top:10px">다음에 하겠네</button>`, m => {
      $('#no', m).onclick = closeModal;
      $('#ok', m).onclick = async () => {
        $('#ok', m).disabled = true;
        if (SRV) {
          const r = await api('unlock', payload);
          if (!r.ok) { closeModal(); if (r.error === 'coins') { toast(`${CONFIG.coin}이 모자라네`); location.hash = '#/coin'; } else if (r.error === 'login') needLogin('다시 로그인해주게.'); else toast('잠시 뒤 다시 시도해주게'); return; }
          Object.keys(repCache).forEach(k => delete repCache[k]); Object.keys(cpCache).forEach(k => delete cpCache[k]);
          await srvRefresh();
        } else store.set(s => { s.coins -= cost; s.unlocked.push(id); });
        closeModal(); toast('전체 풀이가 열렸네!'); route();
      };
    });
  }
  /* 카카오페이에서 돌아왔을 때: ?paid=닢 수 또는 ?fail=… / 로그인 안내 */
  function afterReturn() {
    const [h, qs] = location.hash.split('?'); if (!qs) return;
    const q = new URLSearchParams(qs);
    const clean = () => history.replaceState(null, '', location.pathname + h);
    if (q.get('paid')) { clean(); payFx(+q.get('paid') || 1); }
    else if (q.get('fail')) { clean(); toast(q.get('fail')); }
    else if (q.get('login') === 'unavailable') { clean(); loginSoon(); }
    else if (q.get('loginfail')) { clean(); toast('카카오 로그인이 되지 않았네. 다시 해보게'); }
  }

  /* 툴팁 */
  let tipEl;
  function bindTips(root) {
    $$('[data-tip]', root).forEach(el => {
      const show = e => {
        hideTip();
        tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.textContent = el.dataset.tip;
        document.body.appendChild(tipEl);
        const r = el.getBoundingClientRect();
        const w = tipEl.offsetWidth;
        tipEl.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
        tipEl.style.top = (r.top - tipEl.offsetHeight - 8 < 8 ? r.bottom + 8 : r.top - tipEl.offsetHeight - 8) + 'px';
        e.stopPropagation();
      };
      el.addEventListener('mouseenter', show); el.addEventListener('mouseleave', hideTip); el.addEventListener('click', show);
    });
  }
  function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }
  document.addEventListener('click', hideTip); window.addEventListener('scroll', hideTip, { passive: true });

  /* 공유 링크 (서버 없이 URL에 생년월일만 담음) */
  function encodeProfile(p) { return btoa(unescape(encodeURIComponent(JSON.stringify([p.name, p.gender, p.calendar, p.y, p.m, p.d, p.hour, p.minute])))).replace(/=+$/, ''); }
  function decodeProfile(str) {
    try { const a = JSON.parse(decodeURIComponent(escape(atob(str)))); return { name: a[0], gender: a[1], calendar: a[2], y: a[3], m: a[4], d: a[5], hour: a[6], minute: a[7] }; } catch (e) { return null; }
  }
  function josaIGA(w) { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이' : '가'; }
  /* 서버 모드: 링크 주소에 이름·생년월일을 넣지 않고 7일 뒤 사라지는 열쇠(t.xxxx)만 넣네 */
  async function linkCode(p) {
    if (!SRV) return encodeProfile(p);
    const r = await api('link', { p: pBody(p) });
    if (!r.ok || !r.t) { toast('링크를 만들지 못했네. 잠시 뒤 다시 해주게'); throw new Error('link'); }
    return 't.' + r.t;
  }
  async function readCode(code) {
    code = String(code || '');
    if (code.startsWith('t.')) { const r = await api('link?t=' + encodeURIComponent(code.slice(2))); return r.ok && r.p ? r.p : null; }
    return decodeProfile(code);
  }
  const expiredPage = what => { view.innerHTML = `<div class="page empty">${what} 링크가 만료됐거나 올바르지 않네.<br><span class="muted" style="font-size:14px">개인정보 보호를 위해 링크는 7일 뒤 사라지네.<br>보낸 사람에게 새 링크를 부탁해보게.</span><br><br><a class="btn" href="#/saju" style="text-decoration:none">내 사주 보기</a></div>`; };
  async function inviteLink(me) {
    if (!SRV) return `${location.origin}${location.pathname}#/join/${encodeProfile(me)}`;
    // 초대 링크: 답장 열쇠(k)는 이 기기에만 남겨두고, 친구가 생일을 넣으면 지도를 열 때 자동으로 데려와요
    const r = await api('link', { p: pBody(me), invite: 1 });
    if (!r.ok || !r.t) { toast('링크를 만들지 못했네. 잠시 뒤 다시 해주게'); throw new Error('link'); }
    if (r.k) store.set(s => { s.invites = [...(s.invites || []).filter(x => Date.now() - x.at < 7 * 864e5), { t: r.t, k: r.k, at: Date.now() }].slice(-20); });
    return `${location.origin}${location.pathname}#/join/t.${r.t}`;
  }
  /* 초대 답장 받아오기: 친구가 넣은 사람을 내 지도에 넣어요 (이미 있으면 건너뜀) */
  let inviteSyncAt = 0;
  async function syncInvites() {
    const s0 = store.get();
    if (!SRV || !s0.room || !(s0.invites || []).length || Date.now() - inviteSyncAt < 8000) return;
    inviteSyncAt = Date.now();
    const live = s0.invites.filter(x => Date.now() - x.at < 7 * 864e5);
    const r = await api('link?replies', { list: live.map(({ t, k }) => ({ t, k })) });
    if (!r.ok || !Array.isArray(r.got)) return;
    const added = [];
    store.set(s => {
      s.invites = live;
      for (const g of r.got) { const iv = s.invites.find(x => x.t === g.t); if (iv) iv.n = g.ps.length; }
      for (const g of r.got) for (const p of g.ps) {
        const dup = x => x.name === p.name && +x.y === +p.y && +x.m === +p.m && +x.d === +p.d;
        if (dup(s.room.me) || s.room.people.some(dup)) continue;
        const nid = uid(); s.room.people.push({ id: nid, ...p, hour: p.hour == null ? '' : p.hour, newAt: Date.now() }); s.justAdded = nid; added.push(p.name);
      }
    });
    if (added.length) { toast(`${added.join(', ')}님이 지도에 들어왔네! 🐯`); if (location.hash.startsWith('#/rank')) route(); }
  }
  function copyText(t, msg) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(msg), () => prompt('아래 내용을 복사하게', t)); }
  function copyLink(url) {
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('링크를 복사했네'), () => prompt('아래 링크를 복사하게', url));
  }

  /* ===================== 관계 지도 (관계 지도) ===================== */
  const EL_COLOR = ['#5f8f4e', '#c8604f', '#b38a52', '#7d7f86', '#3f5f8a'];
  const SLOTS = 3;

  function arcPath(cx, cy, r1, r2, a1, a2) {
    const P = (r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)].map(n => n.toFixed(2)).join(' ');
    const big = a2 - a1 > 180 ? 1 : 0;
    return `M${P(r2, a1)} A${r2} ${r2} 0 ${big} 1 ${P(r2, a2)} L${P(r1, a2)} A${r1} ${r1} 0 ${big} 0 ${P(r1, a1)} Z`;
  }

  // 오행 원판: 5칸(십신 그룹) × 3자리
  function relMap(me, rMe, groups) {
    const C = 200, R0 = 44, R1 = 112, R2 = 196, step = 360 / groups.length;
    const pos = (r, a) => [C + r * Math.cos(a * Math.PI / 180), C + r * Math.sin(a * Math.PI / 180)];
    let svg = '';
    groups.forEach((g, k) => {
      const a1 = -90 - step / 2 + k * step, a2 = a1 + step, mid = (a1 + a2) / 2;
      const col = EL_COLOR[(rMe.me + g.rel) % 5];
      svg += `<path d="${arcPath(C, C, R0, R1, a1, a2)}" fill="${col}" stroke="#fffaf2" stroke-width="3"/>`;
      const [tx, ty] = pos((R0 + R1) / 2 + 4, mid);
      svg += `<text x="${tx}" y="${ty - 8}" class="mg-t">${g.name}</text><text x="${tx}" y="${ty + 7}" class="mg-s">${g.short}</text><text x="${tx}" y="${ty + 21}" class="mg-c">${Math.min(g.people.length, SLOTS)} / ${SLOTS}</text>`;
      for (let i = 0; i < SLOTS; i++) {
        const s1 = a1 + i * step / SLOTS, s2 = s1 + step / SLOTS, sm = (s1 + s2) / 2;
        const x = g.people[i];
        svg += `<path d="${arcPath(C, C, R1 + 3, R2, s1, s2)}" fill="${col}" fill-opacity="${x ? .9 : .32}" stroke="#fffaf2" stroke-width="2" class="slot" ${x ? `data-pid="${x.p.id}"` : ''}/>`;
        const [px, py] = pos((R1 + R2) / 2 + 2, sm);
        if (x) {
          const nm = x.p.name.length > 4 ? x.p.name.slice(0, 4) + '…' : x.p.name;
          svg += `<g class="pin${x.p.id === store.get().justAdded ? ' new' : ''}" data-pid="${x.p.id}">${x.p.id === store.get().justAdded ? `<circle class="glow" cx="${px}" cy="${py - 9}" r="18"/>` : ''}<circle cx="${px}" cy="${py - 9}" r="15" fill="#fffaf2"/><image href="${tigerOf(x.p)}" x="${px - 14}" y="${py - 23}" width="28" height="28" style="clip-path:circle(50%)"/>${x.p.newAt && Date.now() - x.p.newAt < 3 * 864e5 ? `<rect class="mg-new" x="${px + 4}" y="${py - 30}" width="26" height="12" rx="6"/><text class="mg-newt" x="${px + 17}" y="${py - 21}">NEW</text>` : ''}<text x="${px}" y="${py + 15}" class="mg-n">${esc(nm)}</text><text x="${px}" y="${py + 28}" class="mg-sc">${x.c.score}점</text></g>`;
        } else {
          svg += `<text x="${px}" y="${py + 4}" class="mg-empty">비어 있음</text>`;
        }
      }
      if (g.people.length > SLOTS) {
        const [ox, oy] = pos(R2 - 10, a2 - 5);
        svg += `<text x="${ox}" y="${oy}" class="mg-more">+${g.people.length - SLOTS}</text>`;
      }
    });
    const type = Saju.typeOf(rMe);
    svg += `<circle cx="${C}" cy="${C}" r="${R0 - 3}" fill="#fffaf2"/><image href="assets/tigers/cut/t1.webp" x="${C - 25}" y="${C - 42}" width="50" height="62"/><text x="${C}" y="${C + 34}" class="mg-me">${esc(me.name.slice(0, 4))}</text>`;
    return `<svg class="relmap" viewBox="0 0 400 400" role="img" aria-label="${esc(me.name)}의 관계 지도">${svg}</svg>`;
  }

  function pageRank() {
    header('sub'); tabbar('rank');
    const s = store.get();
    if (!s.room) {
      view.innerHTML = `<div class="page">
        <div class="speech-wrap"><p class="speech">궁합이 좀 안 좋으면 어떤가~\n괜찮네~ (안 괜찮음)</p></div>
        <div class="mascot-wrap">${mascot('wink', 'heart')}</div>
        ${birthForm({ nameLabel: '내 이름', submit: '내 관계 지도 만들기', love: true })}
        <p class="notice">지도는 이 기기에만 저장되네. 친구에게 링크를 보내 함께 채울 수 있네.</p>
      </div>`;
      bindBirthForm(view, data => {
        keepMine(data);
        store.set(s => { s.room = { me: { id: uid(), ...data }, people: s.pendingAdd ? [{ id: uid(), ...s.pendingAdd }] : [], at: Date.now() }; delete s.pendingAdd; });
        route();
      });
      return;
    }
    syncInvites();
    const me = s.room.me, r = Saju.compute(me), type = Saju.typeOf(r);
    const ranked = s.room.people.map(p => { const rp = Saju.compute(p); return { p, c: Saju.compat(r, rp), g: Saju.relGroup(r, rp) }; }).sort((a, b) => b.c.score - a.c.score);
    const groups = Saju.REL_GROUPS.map(g => ({ ...g, people: ranked.filter(x => x.g.key === g.key) }));
    const filled = groups.filter(g => g.people.length).length;
    const emptyG = groups.filter(g => !g.people.length);
    const gEl = g => (r.me + g.rel) % 5;

    view.innerHTML = `<div class="page">
      <h1 class="big-title">${esc(me.name)}의 관계 지도</h1>
      <p class="big-sub">사주로 그린 내 사람들 · ${ranked.length}명 · 다섯 자리 중 ${filled}곳 채움</p>

      <div class="mapwrap">${relMap(me, r, groups)}</div>
      <p class="muted center" style="font-size:13px;margin:6px 0 0">칸 색은 그 자리 사람들의 오행 · 호랑이를 누르면 궁합, 빈칸을 누르면 추가</p>

      <div class="grid2" style="margin-top:16px">
        <button class="btn" id="addP">+ 사람 추가</button>
        <button class="btn dark" id="invite">초대 링크 복사</button>
      </div>
      ${(() => { const iv = (s.invites || []).filter(x => Date.now() - x.at < 7 * 864e5); if (!SRV || !iv.length) return ''; const came = iv.reduce((a, x) => a + (x.n || 0), 0); return `<div class="invstat"><span>📮 초대 링크 <b>${iv.length}개</b> 보냄</span><span>🐯 <b>${came}명</b> 들어옴</span><small>링크는 보낸 날부터 7일 동안 열려 있네</small></div>`; })()}
      ${ranked.length ? `<div class="grid2" style="margin-top:10px">
        <button class="btn ghost" id="saveMap">🖼️ 이미지 저장</button>
        <button class="btn kakao" id="shareMap">💬 카톡으로 공유</button>
      </div>` : ''}

      ${ranked.length ? `<div class="quote left" style="margin-top:20px"><div class="who">${CONFIG.mascot}의 지도 풀이</div>${
        lines(emptyG.length ? `지금 자네 곁엔 ${emptyG.map(g => `<b>${g.name}</b>`).join(',\u2060 ')} 자리가 비어 있구먼. ${emptyG[0].sub} 사람을 한 명쯤 곁에 두면 균형이 잡힌다네.` : '다섯 자리가 다 찼구먼! 사람 복이 고루 갖춰진 사람일세.')
      }<br><br>${lines(`궁합 1등은 <b>${esc(ranked[0].p.name)}</b>, ${ranked[0].c.score}점으로 ${ranked[0].g.name} 자리에 있구먼.`)}</div>` : ''}

      <h3 class="section-title"><span class="em">🧭</span>다섯 자리 뜻</h3>
      ${groups.map(g => `<div class="item" style="cursor:default;align-items:flex-start"><div class="ic gt" style="border-color:${EL_COLOR[gEl(g)]}"><img src="assets/tigers/face/${TIGER_EL[gEl(g)]}.webp" alt=""><span style="background:${EL_COLOR[gEl(g)]}">${g.tg}</span></div><div class="t"><b>${g.name} · ${g.sub} 사람 <span class="muted" style="font-weight:400">(${Saju.EL_NAME[gEl(g)]} 기운)</span></b><small style="display:block;margin-top:2px;color:var(--ink-2)">${g.desc}</small>${g.people.length ? `<small style="display:block;margin-top:4px;color:var(--accent-ink)">${g.people.map(x => esc(x.p.name)).join(', ')}</small>` : ''}</div></div>`).join('')}

      <h3 class="section-title"><span class="em">🏆</span>궁합 랭킹</h3>
      ${ranked.length ? ranked.map((x, i) => `<div class="rank ${i === 0 ? 'top1' : ''}" data-pid="${x.p.id}">
          <span class="n">${i + 1}</span>
          <img class="av" src="${tigerOf(x.p)}" alt=""><div class="who"><b>${esc(x.p.name)}</b>${x.p.newAt && Date.now() - x.p.newAt < 3 * 864e5 ? ' <span class="newb">NEW</span>' : ''} <span class="muted" style="font-size:13px">${x.g.name} 자리 · ${x.p.y}</span><small>${x.c.label}${x.c.notes[0] ? ' · ' + x.c.notes[0] : ''}</small></div>
          <span class="sc">${x.c.score}</span>
          <button class="del" data-id="${x.p.id}" aria-label="삭제">✕</button>
        </div>`).join('') : `<div class="empty">아직 지도에 아무도 없네.<br>사람을 추가하거나 친구에게 링크를 보내보게.</div>`}

      <section class="card line" style="margin-top:28px">
        <p class="center sub" style="margin:0">${esc(me.name)}의 사주는</p>
        <p class="center" style="margin:4px 0;font-size:30px">${type.em} <b class="hand" style="font-size:36px">${type.name}</b></p>
        <p class="center hand" style="color:var(--accent);font-size:20px;margin:0 0 16px">${type.line}</p>
        <div class="quote left"><div class="who">${CONFIG.mascot}이 한마디 하겠네</div>${lines(Saju.headline(r).main)}</div>
        <div class="manual"><h4>내 사주 사용설명서</h4>${Saju.manual(r).map(([i, k, v]) => `<div class="mi"><span>${i}</span><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join('')}</div>
        <a class="btn" href="#/result/${me.id}" style="text-align:center;text-decoration:none;margin-top:16px">내 사주 제대로 풀어보기</a>
      </section>
      <button class="btn ghost small" id="resetRoom" style="margin-top:10px">지도 새로 만들기</button>
    </div>`;

    const byId = id => ranked.find(x => x.p.id === id);
    const addPerson = () => modal(`<h3>지도에 사람 추가</h3><p class="sub" style="margin:0">사주를 보고 알맞은 자리에 앉혀주지.</p>${birthForm({ submit: '궁합 보고 자리 정하기' })}`, m => bindBirthForm(m, data => {
      const g = Saju.relGroup(r, Saju.compute(data));
      store.set(s => s.room.people.push({ id: uid(), ...data })); closeModal(); toast(`${data.name}님은 「${g.name}」 자리일세`); route();
    }));
    if (store.get().justAdded) setTimeout(() => store.set(s => { delete s.justAdded; }), 50);
    const mapBtn = (id, share) => { const b = $(id, view); if (b) b.onclick = () => saveMapImage(me, share); };
    mapBtn('#saveMap', false); mapBtn('#shareMap', true);
    $$('.relmap [data-pid]', view).forEach(el => el.addEventListener('click', () => showCompat(me, byId(el.dataset.pid))));
    $$('.relmap .slot:not([data-pid]), .relmap .mg-empty', view).forEach(el => el.addEventListener('click', addPerson));
    $$('.rank .del', view).forEach(b => b.onclick = () => { store.set(s => s.room.people = s.room.people.filter(p => p.id !== b.dataset.id)); route(); });
    $$('.rank', view).forEach(el => el.addEventListener('click', e => { if (!e.target.closest('.del')) showCompat(me, byId(el.dataset.pid)); }));
    $('#addP').onclick = addPerson;
    $('#invite').onclick = async () => copyLink(await inviteLink(me));
    $('#resetRoom').onclick = () => ask('지금 지도를 지우고 새로 만들까?', () => { store.set(s => s.room = null); route(); });
  }


  /* 관계 지도 → 이미지 (저장 / 카톡 등 공유) */
  async function toDataURL(url) {
    const b = await (await fetch(url)).blob();
    return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
  }
  async function saveMapImage(me, share) {
    const src = $('.relmap', view); if (!src) return;
    try {
      const svg = src.cloneNode(true), live = src.querySelectorAll('*'), copy = svg.querySelectorAll('*');
      copy.forEach((el, i) => { // 화면에 적용된 글자 크기·색을 그대로 옮겨 담기
        if (el.tagName !== 'text') return;
        const cs = getComputedStyle(live[i]);
        el.setAttribute('style', `font-size:${cs.fontSize};font-weight:${cs.fontWeight};fill:${cs.fill};text-anchor:middle;font-family:sans-serif`);
      });
      for (const im of svg.querySelectorAll('image')) im.setAttribute('href', await toDataURL(im.getAttribute('href')));
      const vb = src.viewBox.baseVal, W = 1080, H = 1350;
      svg.setAttribute('width', vb.width); svg.setAttribute('height', vb.height);
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await img.decode();
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      g.fillStyle = '#f7f1e7'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#3b2b25'; g.textAlign = 'center';
      g.font = '700 64px "Gowun Dodum", sans-serif'; g.fillText(`${me.name}의 관계 지도`, W / 2, 140);
      g.font = '32px "Gowun Dodum", sans-serif'; g.fillStyle = '#8a7a6c'; g.fillText('사주로 그린 내 사람들', W / 2, 200);
      g.drawImage(img, 90, 250, 900, 900);
      g.font = '56px "East Sea Dokdo", cursive'; g.fillStyle = '#3b2b25'; g.fillText(CONFIG.brand, W / 2, 1270);
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      const file = new File([blob], `${me.name}_관계지도.png`, { type: 'image/png' });
      const link = await inviteLink(me);
      const text = `${me.name}${josaIGA(me.name)} 자네를 관계 지도에 불렀다네! 🐯\n생일만 넣으면 둘의 궁합이랑 자네 자리를 알려주지.\n${link}`;
      if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `${me.name}의 관계 지도`, text });
        return;
      }
      if (share && navigator.share) { await navigator.share({ title: `${me.name}의 관계 지도`, text, url: link }); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (share) copyText(text, '지도 이미지 저장 + 초대 문구를 복사했네. 카톡에 붙여넣어 보내보게!'); else toast('관계 지도 이미지를 저장했네');
    } catch (e) { if (!e || e.name !== 'AbortError') toast('이미지를 만들지 못했네'); }
  }

  function showCompat(me, x) {
    modal(`<h3>${esc(me.name)} ♥ ${esc(x.p.name)}</h3>
      <p class="sub" style="margin:2px 0 0">${esc(x.p.name)}님은 내 지도의 <b>「${x.g.name}」</b> 자리 · ${x.g.sub} 사람</p>
      <p class="center" style="margin:8px 0 0"><span class="hand" style="font-size:56px;font-weight:700;color:var(--accent)">${x.c.score}</span><span class="hand" style="font-size:24px">점</span></p>
      <p class="center hand" style="font-size:24px;margin:0 0 12px">${x.c.label}</p>
      <div class="manual">${x.c.notes.length ? x.c.notes.map(n => `<div class="mi" style="grid-template-columns:24px 1fr"><span>·</span><span class="v">${bum(n)}</span></div>`).join('') : '<p class="sub">특별히 부딪히거나 끌리는 요소 없이 무난한 사이일세.</p>'}</div>
      <p class="sub" style="font-size:14px;margin-top:12px">${bum(x.g.desc)}</p>
      <p class="notice">궁합 점수는 명리학 기반 참고용 재미 콘텐츠일세.</p>
      <button class="btn" id="myRes" style="margin-top:14px">📜 내 사주풀이 보러가기</button>
      <button class="btn ghost" id="cl" style="margin-top:10px">닫기</button>`, m => { $('#cl', m).onclick = closeModal; $('#myRes', m).onclick = () => { const id = keepMine(me); closeModal(); location.hash = '#/result/' + id; }; });
  }

  async function pageJoin(code) {
    header('sub'); tabbar('rank');
    const host = await readCode(code);
    if (!host) return expiredPage('초대');
    const auto = SRV && String(code).startsWith('t.');
    view.innerHTML = `<div class="page">
      <div class="speech-wrap"><p class="speech">${esc(host.name)}님이\n자네를 관계 지도에 초대했다네</p></div>
      <div class="mascot-wrap">${mascot('wink', 'heart')}</div>
      ${birthForm({ submit: '내 궁합 점수 보기', love: true })}
      <p class="notice">${auto ? `입력하면 ${esc(host.name)}님 관계 지도에 자네 호랑이가 자동으로 들어가네.<br>이름과 생년월일만 전달되고, 7일 뒤 서버에서 지워지네.` : '입력한 정보는 이 기기에서만 계산되네.'}</p>
    </div>`;
    bindBirthForm(view, async data => {
      const sent = auto ? (await api('link?reply=' + encodeURIComponent(String(code).slice(2)), { p: pBody(data) })).ok : false;
      const c = Saju.compat(Saju.compute(host), Saju.compute(data));
      const t = Saju.typeOf(Saju.compute(data)), myId = keepMine(data);
      view.innerHTML = `<div class="page center">
        <div class="mascot-wrap">${mascot('smile', 'heart')}</div>
        <h1 class="big-title">${esc(host.name)} ♥ ${esc(data.name)}</h1>
        <p><span class="hand" style="font-size:72px;font-weight:700;color:var(--accent)">${c.score}</span><span class="hand" style="font-size:28px">점</span></p>
        <p class="hand" style="font-size:28px;margin-top:0">${c.label}</p>
        <div class="manual" style="text-align:left">${c.notes.map(n => `<p class="hand" style="font-size:20px;margin:4px 0">· ${n}</p>`).join('') || '<p>무난하게 잘 지낼 사이일세.</p>'}</div>
        <p style="margin-top:18px">${esc(data.name)}님은 ${t.em} <b>${t.name}</b></p>
        ${sent ? `<div class="card line center" style="margin-top:14px"><b>🐯 ${esc(host.name)}님 지도에 들어갔네!</b><p class="muted" style="font-size:13px;margin:6px 0 0">${esc(host.name)}님이 관계 지도를 열면 자네 호랑이가 보이네</p></div>
        <button class="btn ghost" id="sendBack" style="margin-top:10px">💬 ${esc(host.name)}에게 들어왔다고 알려주기</button>` : `<button class="btn kakao" id="sendBack" style="margin-top:14px">💬 ${esc(host.name)}에게 내 자리 보내기</button>
        <p class="muted" style="font-size:13px;margin:6px 0 0">${esc(host.name)}님이 이 링크를 누르면 지도에 내 호랑이가 들어가네</p>`}
        <a class="btn" href="#/result/${myId}" style="margin-top:10px;display:block;text-decoration:none">📜 내 사주풀이 보기</a>
        <p class="muted" style="font-size:13px;margin:6px 0 0">방금 넣은 사주로 바로 열리네 · 보관함에도 담아뒀네</p>
        <button class="btn ghost" id="mkMap" style="margin-top:10px">나도 관계 지도 만들기</button>
        <p class="muted" style="font-size:13px;margin:6px 0 0">누르면 ${esc(host.name)}님이 자네 지도에 바로 들어가네</p>
      </div>`;
      $('#mkMap', view).onclick = () => {
        const same = x => x.name === host.name && +x.y === +host.y && +x.m === +host.m && +x.d === +host.d;
        const hp = { ...host, hour: host.hour == null ? '' : host.hour, newAt: Date.now() };
        store.set(s => {
          if (!s.room) s.room = { me: { id: uid(), ...data }, people: [], at: Date.now() };
          if (!same(s.room.me) && !s.room.people.some(same)) { const nid = uid(); s.room.people.push({ id: nid, ...hp }); s.justAdded = nid; }
        });
        toast(`${host.name}님이 자네 지도에 들어갔네! 🐯`); location.hash = '#/rank';
      };
      $('#sendBack', view).onclick = async () => {
      const back = `${location.origin}${location.pathname}#/add/${await linkCode(data)}`;
      const text = `${host.name}, 나 들어왔어! 🐯 우리 궁합 ${c.score}점이래.\n이 링크 누르면 네 관계 지도에 내 자리가 생겨.\n${back}`;
      return navigator.share ? navigator.share({ title: '내 자리 보내기', text, url: back }).catch(() => {}) : copyText(text, '링크를 복사했네. 카톡에 붙여넣어 보내주게!'); };
    });
  }

  async function pageAdd(code) {
    const p = await readCode(code);
    if (!p) { location.hash = '#/rank'; return; }
    const s0 = store.get();
    if (!s0.room) {
      store.set(s => s.pendingAdd = p);
      toast(`먼저 내 관계 지도를 만들면 ${p.name}님이 바로 들어가네`);
      location.hash = '#/rank'; return;
    }
    const same = x => x.name === p.name && x.y === p.y && x.m === p.m && x.d === p.d;
    if (!s0.room.people.some(same)) { const nid = uid(); store.set(s => { s.room.people.push({ id: nid, ...p, newAt: Date.now() }); s.justAdded = nid; }); toast(`${p.name}님이 지도에 들어왔네! 🐯`); }
    else toast(`${p.name}님은 이미 지도에 있네`);
    location.hash = '#/rank';
  }

  async function pageShare(code) {
    header('sub'); tabbar('saju');
    const p = await readCode(code);
    if (!p) return expiredPage('공유');
    const id = 'share-' + code.slice(0, 16);
    store.set(s => s.temp[id] = { id, ...p });
    pageResult(id);
  }


  /* ===================== 커플 궁합 · 재회운 ===================== */
  const COUPLE_MODES = [['dating', '💑', '만나는 중', '커플 궁합'], ['some', '💌', '썸', '썸 궁합'], ['engaged', '💍', '결혼 준비 중', '결혼 궁합'], ['married', '👫', '기혼', '부부 궁합'], ['broke', '💞', '헤어진 상태', '재회운']];
  function pageCouple(arg) {
    header('sub'); tabbar('');
    if (arg) return coupleResult(arg);
    const s = store.get();
    const cm = localStorage.getItem('cm'); if (cm) { localStorage.removeItem('cm'); store.set(x => x.coupleDraft = { mode: cm, step: 0 }); }
    const dr = store.get().coupleDraft || { mode: 'dating', step: 0 };
    const step = dr.step || 0, broke = dr.mode === 'broke';
    const me0 = step === 0 ? (s.saved[0] || {}) : {};
    const SPEECH = { dating: '둘 사이,\n내가 한번 봐주지', some: '썸이라고?\n될 사이인지 봐주지', engaged: '결혼 준비라니 경사일세,\n잘 맞는지 봐주지', married: '부부 궁합이라,\n오래 살 비결을 봐주지', broke: '헤어졌다고?\n끈이 남았는지 내가 봐주지' };
    view.innerHTML = `<div class="page">
      <div class="speech-wrap"><p class="speech">${SPEECH[dr.mode]}</p></div>
      <div class="mascot-wrap">${mascot('wink', 'heart')}</div>
      <p class="center" style="margin:0 0 8px;font-weight:700">지금 둘은 어떤 사이인가?</p>
      <div class="mode-chips" id="modeSeg">${COUPLE_MODES.filter(m => CONFIG.reunion || m[0] !== 'broke').map(([k, e, t]) => `<button type="button" data-v="${k}" class="${dr.mode === k ? 'on' : ''}">${e} ${t}</button>`).join('')}</div>
      <div class="steps"><span class="${step === 0 ? 'on' : 'done'}">1 · 나</span><span class="${step === 1 ? 'on' : ''}">2 · ${broke ? '그 사람' : '상대'}</span></div>
      ${step === 1 ? `<p class="muted center" style="margin:0 0 6px">나: <b>${esc(dr.me.name)}</b> (${dr.me.y}.${dr.me.m}.${dr.me.d}) <a href="#" id="back" style="color:var(--accent)">수정</a></p>` : ''}
      ${birthForm({ nameLabel: step === 0 ? '내 이름' : (broke ? '그 사람 이름' : '상대 이름'), submit: step === 0 ? '다음' : `${COUPLE_MODES.find(m => m[0] === dr.mode)[3]} 보기`, preset: me0 })}
      ${(s.couples || []).length ? `<h3 class="section-title" style="font-size:20px">지난 궁합</h3><div class="chips">${s.couples.map(c => `<a class="chip" href="#/couple/${c.id}">${(COUPLE_MODES.find(m => m[0] === c.mode) || COUPLE_MODES[0])[1]} ${esc(c.a.name)} · ${esc(c.b.name)}</a>`).join('')}</div>` : ''}
      <p class="notice">입력한 정보는 이 기기에서만 계산되네. 재미로 보는 참고용 풀이일세.</p>
    </div>`;
    $$('#modeSeg button', view).forEach(b => b.onclick = () => { store.set(s => s.coupleDraft = { ...dr, mode: b.dataset.v }); route(); });
    const bk = $('#back', view); if (bk) bk.onclick = e => { e.preventDefault(); store.set(s => s.coupleDraft = { mode: dr.mode, step: 0 }); route(); };
    bindBirthForm(view, data => {
      if (step === 0) { keepMine(data); store.set(s => s.coupleDraft = { mode: dr.mode, step: 1, me: data }); route(); window.scrollTo(0, 0); return; }
      const id = 'c' + uid();
      store.set(s => { (s.couples = s.couples || []).unshift({ id, mode: dr.mode, a: dr.me, b: data, at: Date.now() }); s.coupleDraft = { mode: dr.mode, step: 0 }; });
      location.hash = '#/couple/' + id;
    });
  }

  function coupleResult(id) {
    const s = store.get();
    const c = (s.couples || []).find(x => x.id === id);
    if (!c) { location.hash = '#/couple'; return; }
    const ra = Saju.compute(c.a), rb = Saju.compute(c.b);
    const M = COUPLE_MODES.find(m => m[0] === c.mode) || COUPLE_MODES[0];
    let srvUntil = null;
    if (SRV && SRV.me) {
      const ck = coupleKey(c) + '@' + SRV.me.uid;
      if (!(ck in cpCache)) {
        const want = location.hash, t0 = Date.now(), minMs = inkMin();
        api('check', { kind: 'couple', mode: c.mode || 'dating', a: pBody(c.a), b: pBody(c.b) }).then(r => { cpCache[ck] = r.open ? r.until : 0; setTimeout(() => { if (location.hash === want) coupleResult(id); }, Math.max(0, minMs - (Date.now() - t0))); });
        view.innerHTML = c.mode === 'broke'
          ? inkLoading(['두 사람 사주를 펼치는 중일세', '헤어진 이유를 짚어보는 중이네', '다시 닿을 달을 세어보는 중', '두 사람 이야기를 적는 중일세'], 't3')
          : inkLoading(['두 사람 사주를 펼치는 중일세', '둘의 오행을 맞춰보는 중이네', '인연의 실을 따라가는 중', '두 사람 이야기를 적는 중일세'], 't2');
        return;
      }
      srvUntil = cpCache[ck] || null;
    }
    const broke = c.mode === 'broke', open = SRV ? !!srvUntil : s.unlocked.includes(id), item = broke ? 'reunion' : 'couple', cost = CONFIG.cost[item];
    const pair = `<div class="pair"><div><img src="${tigerOf(c.a)}" alt=""><b>${esc(c.a.name)}</b></div><span class="ht">♥</span><div><img src="${tigerOf(c.b)}" alt=""><b>${esc(c.b.name)}</b></div></div>`;
    const sec = (em, t, body, cls = '') => `<div class="csec ${cls}"><h4>${em} ${t}</h4><p>${bum(body)}</p></div>`;
    const peekTxt = b => { const t = String(b || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); const cut = Math.min(t.length, Math.max(28, (t.search(/[.!?]\s/) + 1) || 40)); return [t.slice(0, cut), t.slice(cut, cut + 160) || '둘 사이 흐름이 여기에 자세히 나오네, 사주로 본 이유까지 알려주네'] };
    const locked = (em, t, b) => { const [c1, c2] = peekTxt(b); return `<div class="csec lockd peekd"><h4>${em} ${t} <span class="lk">🔒</span></h4><div class="peek"><p class="clear">${esc(bum(c1))}</p><p class="mosaic">${esc(bum(c2))}</p><span class="lockpill">🔒 ${CONFIG.coin} 1개로 이어 읽기</span></div></div>`; };
    const quote = txt => `<div class="quote"><div class="qh">${CONFIG.mascot}이 딱 보니께</div>${lines(bum(txt))}</div>`;
    const untilLine = srvUntil ? `<p class="view-until">📅 ${new Date(srvUntil).toLocaleDateString('ko-KR')}까지 다시 볼 수 있네</p>` : '';
    const lock = list => `<div class="card line center"><p style="font-size:18px;margin:0 0 6px"><b>🔒 잠긴 풀이 ${list.length}가지, 마저 볼 텐가?</b></p><p class="muted" style="margin:0 0 6px;font-size:15px">${list.join(' · ')} · 한눈에 요약</p><p class="muted" style="margin:0 0 14px">${CONFIG.coin} ${cost}개면 전부 열리네 · 지금 ${s.coins}개</p><button class="btn" id="unlock">${s.coins >= cost ? `${CONFIG.coin} ${cost}개로 전부 보기` : `${CONFIG.coin} 사러 가기`}</button></div>`;
    let body, sum;
    if (broke) {
      const R = Saju.reunion(ra, rb);
      const paid = [
        ['📅', '연락하기 좋은 달', (R.months.length ? R.months.map(m => `<span class="pill">${m}</span>`).join(' ') + '<br>' : '') + lines(R.monthsMs)],
        ['💭', '그 사람 마음', R.heart],
        ['📖', '사주로 본 헤어진 이유', R.why],
        ['🔍', '두 사람의 오행 관계', R.relMs],
        ['💬', '두 사람의 연애 스타일', R.styleMs],
        ['🔗', '남아 있는 인연의 끈', (R.tie.length ? `<b>${R.tie.join(' · ')}</b>이 둘을 아직 잇고 있네. ` : '') + R.tieMs],
        ['🔁', '다시 만나면 조심할 점', R.again],
        ['🙅', '하지 말아야 할 것', R.dontMs, 'warn'],
        ['🌸', '새 인연이 오는 때', R.newLove]
      ];
      body = `<p class="big-sub" style="margin-top:4px">재회운 점수</p>
        <div class="gauge" style="--p:${R.pct}"><div class="gv"><b>${R.pct}</b><small>점</small></div></div>
        ${quote(R.verdict)}
        ${open ? paid.map(x => sec(x[0], x[1], lines(x[2]), x[3] || '')).join('')
          : sec('📅', '연락하기 좋은 달 <span class="free-tag">무료</span>', R.months.length ? `<span class="pill">${R.months[0]}</span> ${R.months.slice(1).map(m => `<span class="pill blur">${m}</span>`).join(' ')}<br>${lines(R.monthFirst)}<br>나머지 좋은 달과 연락하는 요령은 아래에서 풀어주지.` : lines(R.monthsMs))
            + lock(paid.slice(1).map(x => x[1])) + paid.slice(1).map(x => locked(x[0], x[1], x[2])).join('')}`;
      sum = [['재회운 점수', R.pct + '점'], ['연락하기 좋은 달', R.months.join(' · ') || '기다림'], ['하지 말 것', R.dont.split(',')[0]], ['범선생 한마디', R.verdict]];
    } else {
      const C = Saju.couple(ra, rb, c.mode);
      const rest = C.sections.slice(1);
      body = `<p class="center" style="margin:6px 0 0"><span class="score">${C.score}</span><span style="font-size:22px">점</span></p>
        <p class="center" style="font-size:22px;margin:0 0 12px"><b>${C.label}</b></p>
        ${quote(C.sections[0].body)}
        ${open ? rest.map(x => sec(x.em, x.t, lines(x.body))).join('')
          : sec(rest[0].em, rest[0].t + ' <span class="free-tag">무료</span>', lines(rest[0].body)) + lock(rest.slice(1).map(x => x.t)) + rest.slice(1).map(x => locked(x.em, x.t, x.body)).join('')}`;
      sum = [['궁합 점수', `${C.score}점 · ${C.label}`], ['둘에게 좋은 달', C.months.join(' · ') || '하반기'], ['싸움 포인트', C.sections[3].body.split(',')[0]], ['범선생 한마디', C.sections[C.sections.length - 1].body]];
    }
    const summary = open ? `<div class="sumcard" id="sumcard"><div class="sh">📋 한눈에 요약 <span>${M[1]} ${M[3]}</span></div>${sum.map(([k, v]) => `<div class="ir"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>` : '';
    const ea = Saju.STEM_EL[ra.dayStem], eb = Saju.STEM_EL[rb.dayStem];
    const rel = ea === eb ? 0 : ((ea + 1) % 5 === eb || (eb + 1) % 5 === ea) ? 1 : 2;
    const A = esc(c.a.name), B = esc(c.b.name);
    const score = broke ? Saju.reunion(ra, rb).pct + '점' : Saju.couple(ra, rb, c.mode).score + '점';
    const cover = open ? `<div class="print-cover"><div class="pc-pair"><img src="${tigerOf(c.a)}" alt=""><span>♥</span><img src="${tigerOf(c.b)}" alt=""></div><div class="pc-tag">범선생 · ${M[3]} 리포트</div><h1>${A} ♥ ${B}</h1><p class="pc-gz">${M[3]} ${score}</p><p class="pc-d">${M[1]} ${M[2]} · ${new Date().toLocaleDateString('ko-KR')}</p><p class="pc-by">풀이 ${CONFIG.mascot}</p></div>` : '';
    const letter = !open ? '' : `<div class="bum-letter"><img src="assets/tigers/cut/t1.webp" alt=""><div class="bl-h">${CONFIG.mascot}의 편지</div>
      <p>${A}님, ${B}님과의 이야기를 여기까지 읽어주었구먼.</p>
      ${broke ? `<p>헤어진 인연을 다시 들여다보는 건 쉽지 않은 일일세. 그만큼 그 사람이 자네에게 큰 사람이었다는 뜻이겠지.</p>
      <p>${['둘은 닮은 사람이라, 서로를 너무 잘 알아서 더 아팠을 게야.', '둘은 서로를 살려주던 사이라, 빈자리가 더 크게 느껴질 게야.', '둘은 서로 다른 사람이라, 끌린 만큼 부딪힘도 컸을 게야.'][rel]} 다시 만나든, 새 사람을 만나든, 이번 일로 자네가 배운 건 고스란히 자네 것일세.</p>
      <p>서두르지 말게. 인연이라면 돌아오는 길을 찾고, 아니라면 더 좋은 인연이 그 자리를 채운다네.</p>`
      : `<p>${['둘은 닮은 기운이라, 같은 편이 되면 누구보다 든든한 짝일세.', '둘은 서로를 살려주는 기운이라, 함께 있을수록 둘 다 운이 좋아지는 사이일세.', '둘은 서로 다른 기운이라, 다름을 인정하는 순간 누구보다 단단해지는 사이일세.'][rel]}</p>
      <p>궁합 점수는 출발선일 뿐이네. 점수가 높아도 아끼지 않으면 멀어지고, 점수가 낮아도 서로 맞춰가면 깊어지는 게 사람 사이일세.</p>
      <p>오늘 ${B}님에게 고맙다는 말 한마디 건네보게. 그게 어떤 궁합보다 센 부적이라네.</p>`}
      <p class="bl-sign">— 차 한 잔 내려놓으며, ${CONFIG.mascot}</p></div>`;
    view.innerHTML = `<div class="page">
      ${cover}
      <h1 class="big-title voice">${M[3]}일세</h1>
      <p class="center" style="margin:-6px 0 4px"><span class="mode-tag">${M[1]} ${M[2]}</span></p>
      ${untilLine}${pair}${body}${summary}${letter}
      ${open ? `<button class="btn ghost" id="cPdf" style="margin-top:12px">📄 ${broke ? "재회운" : "궁합"} 리포트 PDF로 저장</button>` : ''}
      ${broke ? `<a class="btn ghost" href="#/couple" style="text-decoration:none;text-align:center;margin-top:18px">다른 궁합 보기</a>` : `<div class="grid2" style="margin-top:18px"><a class="btn ghost" href="#/couple" style="text-decoration:none;text-align:center">다른 궁합 보기</a><button class="btn kakao" id="cShare">💬 ${esc(c.viewer === 'b' ? c.a.name : c.b.name)}에게 보내기</button></div>`}
      ${broke ? `<div class="notice reu-note"><b>📌 재회운에 대해 꼭 알아두게</b>이 풀이는 두 사람의 사주로 본 기운의 흐름을 참고로 풀어준 것일세. 다시 만나는 것을 약속하거나 보장하지 않네. 상대가 연락을 원치 않는다고 분명히 말했다면, 그 뜻을 먼저 존중하게. 그게 자네를 지키는 길이기도 하네.</div>` : '<p class="notice">사주로 보는 재미·참고용 풀이일세. 중요한 결정은 두 사람의 대화로!</p>'}
    </div>`;
    const ub = $('#unlock', view); if (ub) ub.onclick = () => unlockFlow(id, item, { kind: 'couple', mode: c.mode || 'dating', a: pBody(c.a), b: pBody(c.b) });
    const cp = $('#cPdf', view); if (cp) cp.onclick = () => window.print();
    const cs = $('#cShare', view); if (cs) cs.onclick = async () => {
      const link = `${location.origin}${location.pathname}#/cjoin/${c.mode}.${await linkCode(c.viewer === 'b' ? c.b : c.a)}`;
      const nm = c.viewer === 'b' ? c.b.name : c.a.name;
      shareOut({ title: '우리 궁합', text: `${nm}${josaIGA(nm)} 자네와의 궁합을 물어봤다네! 💑\n생일만 넣으면 둘의 궁합 점수를 알려주지.`, url: link });
    };
  }

  async function pageCJoin(arg) {
    header('sub'); tabbar('');
    const a = String(arg), i = a.indexOf('.'), mode = a.slice(0, i), code = a.slice(i + 1);
    const host = await readCode(code);
    if (!host) return expiredPage('궁합 초대');
    view.innerHTML = `<div class="page">
      <div class="speech-wrap"><p class="speech">${esc(host.name)}님이\n자네와의 궁합을 궁금해한다네</p></div>
      <div class="pair"><div><img src="${tigerOf(host)}" alt=""><b>${esc(host.name)}</b></div><span class="ht">♥</span><div><img src="assets/tigers/face/t1.webp" alt="" style="filter:grayscale(1) opacity(.45)"><b>나는?</b></div></div>
      ${birthForm({ nameLabel: '내 이름', submit: '우리 궁합 보기' })}
      <p class="notice">입력한 정보는 이 기기에서만 계산되네.</p>
    </div>`;
    bindBirthForm(view, data => {
      const id = 'c' + uid();
      store.set(s => { (s.couples = s.couples || []).unshift({ id, mode: COUPLE_MODES.some(m => m[0] === mode) && mode !== 'broke' ? mode : 'dating', a: host, b: data, viewer: 'b', at: Date.now() }); });
      location.hash = '#/couple/' + id;
    });
  }

  /* ===================== 공유 · 카카오 ===================== */
  // 카카오 JS 키를 넣으면 카카오톡 공유/로그인이 켜지네 (developers.kakao.com → 내 애플리케이션 → 앱 키)
  function kakaoReady() {
    if (!CONFIG.kakao.jsKey) return Promise.resolve(null);
    if (window.Kakao && Kakao.isInitialized()) return Promise.resolve(Kakao);
    return new Promise(res => {
      const sc = document.createElement('script'); sc.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.2/kakao.min.js'; sc.crossOrigin = 'anonymous';
      sc.onload = () => { try { Kakao.init(CONFIG.kakao.jsKey); res(Kakao); } catch (e) { res(null); } };
      sc.onerror = () => res(null); document.head.appendChild(sc);
    });
  }
  async function shareOut(o) {
    await shareOut0(o);
    claimShareGift();
  }
  async function shareOut0({ title, text, url, image, desc }) {
    const K = await kakaoReady();
    if (K) { try {
      if (image) K.Share.sendDefault({ objectType: 'feed', content: { title, description: desc || text.split('\n')[0], imageUrl: new URL(image, location.href).href, link: { mobileWebUrl: url, webUrl: url } }, buttons: [{ title: '바로 보기', link: { mobileWebUrl: url, webUrl: url } }] });
      else K.Share.sendDefault({ objectType: 'text', text: `${text}`.slice(0, 200), link: { mobileWebUrl: url, webUrl: url }, buttonTitle: '바로 보기' });
      return; } catch (e) { /* 아래로 */ } }
    const full = `${text}\n${url}`;
    if (navigator.share) return navigator.share({ title, text, url }).catch(() => {});
    copyText(full, '복사했네. 카톡에 붙여넣어 보내주게!');
  }
  function loginSoon() {
    modal(`<h3>카카오 로그인 준비 중일세</h3><p class="sub">곧 카카오로 3초 만에 로그인할 수 있네.<br>로그인하면 ${CONFIG.coin}과 열어본 풀이가<br>폰을 바꿔도 계정에 남네.</p><button class="btn" id="no" style="margin-top:14px">알겠네</button>`, m => { $('#no', m).onclick = closeModal; });
  }
  function kakaoLogin() {
    if (SRV) { if (SRV.cfg.kakaoLogin) location.href = '/api/auth/kakao?back=' + encodeURIComponent(location.hash.split('?')[0] || '#/'); else loginSoon(); return; }
    if (!CONFIG.kakao.jsKey) return loginSoon();
    kakaoReady().then(K => { if (K) K.Auth.authorize({ redirectUri: CONFIG.kakao.redirectUri || location.origin + location.pathname }); });
  }

  /* 사주 공유: 내 사주 보여주기 / 친구도 보게 하기 */
  function sajuShareSheet(p) {
    const mineP = linkCode(p).then(c => `${location.origin}${location.pathname}#/share/${c}`);
    const home = `${location.origin}${location.pathname}#/saju`;
    modal(`<h3>💬 사주 공유하기</h3><p class="sub">어떤 링크를 보낼까?</p>
      <button class="btn kakao" id="shMine" style="margin-top:10px">🔮 내 사주 보여주기</button>
      <p class="muted" style="font-size:13px;margin:6px 0 0">친구가 링크를 열면 ${esc(p.name)}님 사주표와 성향을 볼 수 있네${SRV ? '<br>🔒 링크에는 생년월일이 들어가지 않고, 7일 뒤 사라지네' : ''}</p>
      <button class="btn" id="shFriend" style="margin-top:14px">🐯 친구도 사주 보게 하기</button>
      <p class="muted" style="font-size:13px;margin:6px 0 0">친구가 생일만 넣으면 자기 사주를 바로 볼 수 있네</p>
      <button class="btn ghost" id="no" style="margin-top:14px">닫기</button>`, m => {
      $('#no', m).onclick = closeModal;
      $('#shMine', m).onclick = async () => { const mine = await mineP; closeModal(); shareOut({ title: `${p.name}님의 사주를 열어보게`, desc: '범선생 · 생일만 넣으면 봐주는 내 사주', image: 'assets/tigers/cut/t1.webp', text: `${p.name}${josaIGA(p.name)} 사주를 봤다네! 🔮\n어떤 사람인지 궁금하면 눌러보게.`, url: mine }); };
      $('#shFriend', m).onclick = () => { closeModal(); shareOut({ title: '범선생이 자네 사주를 봐준다네', desc: '생일만 넣으면 바로 봐주지 · 사주·궁합·신년운세', image: 'assets/og.jpg', text: `${CONFIG.mascot}이 사주를 공짜로 봐준다네! 🐯\n생일만 넣으면 자네가 어떤 사람인지 알려주지.`, url: home }); };
    });
  }

  /* ===================== 무료 질문 ===================== */
  /* ===================== 오늘의 운세 (무료) ===================== */
  function whoPicker(s, sel) {
    return `<label class="label">누구의 사주로 볼까?</label><select class="select" id="who">${s.saved.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)} (${p.y}.${p.m}.${p.d})</option>`).join('')}</select>`;
  }
  const noSaju = msg => `<div class="card line center"><p>${msg}</p><a class="btn" href="#/saju" style="text-decoration:none">사주 입력하러 가기</a></div>`;
  function pageToday() {
    header('sub'); tabbar('');
    const s = store.get(), sel = localStorage.getItem('todayWho') || (s.saved[0] && s.saved[0].id);
    const p = s.saved.find(x => x.id === sel) || s.saved[0];
    const d = new Date(), ds = `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
    let body = noSaju('먼저 사주를 하나 저장해주게.<br>그 사주로 오늘 흐름을 봐주지.');
    if (p) {
      const t = Saju.todayLuck(Saju.compute(p), d), st = n => '★'.repeat(n) + '☆'.repeat(5 - n);
      body = `${s.saved.length > 1 ? whoPicker(s, p.id) : ''}
      <div class="card today-card">
        <p class="muted" style="margin:0">${ds}</p>
        <div class="today-score"><b>${t.score}</b><span>점</span></div>
        <p class="speech-in">${esc(p.name)}, ${t.line}</p>
        <p class="muted" style="font-size:13px;margin:6px 0 0">오늘은 자네에게 ${Saju.TG_EASY[t.tg] || '차분하게 흐름을 지켜보기 좋은'} 날이라네.</p>
      </div>
      <div class="card"><h3 style="margin:0 0 8px">분야별 흐름</h3>${t.parts.map(x => `<div class="row between today-part"><span><b>${x.k}</b> · ${x.text}</span><span class="stars">${st(x.star)}</span></div>`).join('')}</div>
      <div class="today-lucky"><div><small>행운 색</small><b>${t.color}</b></div><div><small>행운 숫자</small><b>${t.num}</b></div><div><small>좋은 방향</small><b>${t.dir}</b></div></div>
      <p class="muted" style="font-size:12.5px;margin-top:12px">오늘의 운세는 매일 자정에 바뀌네. 재미로 보고, 중요한 결정은 자네가 직접 하게.</p>
      <button class="btn kshare" id="kshare" style="margin-top:12px">💬 카카오톡으로 오늘 운세 보내기</button>${giftOpen() && !(SRV && SRV.me && SRV.me.gift.shared) ? `<p class="muted center" style="font-size:12.5px;margin:6px 0 0">🎁 1월 한정 · 가입 후 처음 공유하면 엽전 1개를 선물하지</p>` : ''}
      ${CONFIG.lotto ? `<div class="grid2" style="margin-top:12px"><a class="btn dark" href="#/lotto" style="text-align:center;text-decoration:none">🎱 행운 번호 뽑기</a><a class="btn ghost" href="#/result/${p.id}" style="text-align:center;text-decoration:none">내 사주 자세히</a></div>` : `<a class="btn ghost" href="#/result/${p.id}" style="display:block;text-align:center;text-decoration:none;margin-top:12px">내 사주 자세히</a>`}`;
    }
    view.innerHTML = `<div class="page"><div class="speech-wrap"><p class="speech">오늘 하루는\n어떨지 봐주지</p></div><div class="mascot-wrap">${mascot('smile', 'fan')}</div>${body}</div>${footer()}`;
    const w = $('#who', view); if (w) w.onchange = () => { localStorage.setItem('todayWho', w.value); pageToday(); };
    const ks = $('#kshare', view); if (ks && p) ks.onclick = () => { const t = Saju.todayLuck(Saju.compute(p), d); shareOut({ title: `오늘 운세 ${t.score}점 · 범선생`, desc: `${CONFIG.mascot}: ${t.line.split('. ')[0]}.`, image: 'assets/tigers/cut/t3.webp', text: `☀️ ${ds} 오늘의 운세 ${t.score}점\n${CONFIG.mascot}: ${t.line}\n\n자네 운세도 무료로 봐주지 👇`, url: `${location.origin}${location.pathname}#/today` }); };
  }

  /* ===================== 행운 번호 뽑기 (무료 · 재미용) ===================== */
  const ballCls = n => n <= 10 ? 'y' : n <= 20 ? 'b' : n <= 30 ? 'r' : n <= 40 ? 'g' : 'gr';
  function pageLotto(fresh) {
    header('sub'); tabbar('');
    const s = store.get(), sel = localStorage.getItem('todayWho') || (s.saved[0] && s.saved[0].id);
    const p = s.saved.find(x => x.id === sel) || s.saved[0];
    const today = new Date().toDateString();
    let lt = {}; try { lt = JSON.parse(localStorage.getItem('lotto') || '{}'); } catch (e) {}
    if (lt.day !== today || lt.who !== (p && p.id)) lt = { day: today, who: p && p.id, n: 0 };
    const MAX = 5;
    let body = noSaju('먼저 사주를 하나 저장해주게.<br>자네 기운으로 번호를 골라주지.');
    if (p) {
      const r = Saju.compute(p), rows = Array.from({ length: lt.n }, (_, i) => Saju.luckyNumbers(r, new Date(), i));
      body = `${s.saved.length > 1 ? whoPicker(s, p.id) : ''}
      <div class="card lotto-card">${rows.length ? rows.map((row, i) => `<div class="lotto-row${fresh && i === rows.length - 1 ? ' pop' : ''}"><span class="lotto-i">${'ABCDE'[i]}</span>${row.map(n => `<span class="ball ${ballCls(n)}">${n}</span>`).join('')}</div>`).join('') : `<p class="center muted" style="margin:18px 0">아래 버튼을 누르면 ${esc(p.name)}의 기운으로 번호 6개를 뽑아주지.</p>`}</div>
      <button class="btn" id="draw" ${lt.n >= MAX ? 'disabled' : ''}>${lt.n >= MAX ? '오늘은 다 뽑았네 · 내일 또 오게' : lt.n ? `한 줄 더 뽑기 (${lt.n}/${MAX})` : '🎱 번호 뽑기'}</button>
      ${rows.length ? `<div class="grid2" style="margin-top:10px"><button class="btn kshare" id="kshare">💬 카카오톡 공유</button><button class="btn ghost" id="copy">번호 복사하기</button></div>${giftOpen() && !(SRV && SRV.me && SRV.me.gift.shared) ? `<p class="muted center" style="font-size:12.5px;margin:6px 0 0">🎁 1월 한정 · 가입 후 처음 공유하면 엽전 1개를 선물하지</p>` : ''}` : ''}
      <p class="muted" style="font-size:12.5px;margin-top:12px">자네 사주에 힘이 되는 오행의 숫자를 조금 더 자주 고를 뿐, <b>당첨과는 아무 상관이 없네.</b> 재미로만 보게. 복권은 만 19세 이상만 살 수 있고, 무리한 구매는 삼가게.</p>`;
    }
    view.innerHTML = `<div class="page"><div class="speech-wrap"><p class="speech">재미로 번호\n한번 뽑아보세</p></div><div class="mascot-wrap">${mascot('wink', 'fan')}</div>${body}</div>${footer()}`;
    const w = $('#who', view); if (w) w.onchange = () => { localStorage.setItem('todayWho', w.value); pageLotto(); };
    const dr = $('#draw', view); if (dr) dr.onclick = () => { lt.n = Math.min(MAX, lt.n + 1); localStorage.setItem('lotto', JSON.stringify(lt)); pageLotto(true); };
    const ks = $('#kshare', view); if (ks) ks.onclick = () => { const t = $$('.lotto-row', view).map(r => $$('.ball', r).map(b => b.textContent).join(' ')).join('\n'); shareOut({ title: '범선생이 뽑아준 행운 번호', desc: '재미로 뽑는 번호 6개 · 자네 것도 뽑아보게', image: 'assets/tigers/cut/t5.webp', text: `🎱 ${CONFIG.mascot}이 뽑아준 오늘의 행운 번호 (재미로만!)\n${t}\n\n자네 사주로도 뽑아보게 👇`, url: `${location.origin}${location.pathname}#/lotto` }); };
    const cp = $('#copy', view); if (cp) cp.onclick = () => { const t = $$('.lotto-row', view).map(r => $$('.ball', r).map(b => b.textContent).join(' ')).join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('번호를 복사했네'), () => toast(t)); };
  }

  function pageAsk() {
    header('sub'); tabbar('');
    const s = store.get();
    const todayKey = new Date().toDateString();
    const done = s.askDate === todayKey;
    const last = s.askLog[0];
    view.innerHTML = `<div class="page">
      <div class="speech-wrap"><p class="speech">뭐든 물어보게,\n결론부터 말해주지</p></div>
      <div class="mascot-wrap">${mascot('wink', 'fan')}</div>
      ${s.saved.length ? `<label class="label">누구의 사주로 볼까?</label>
        <select class="select" id="who">${s.saved.map(p => `<option value="${p.id}">${esc(p.name)} (${p.y}.${p.m}.${p.d})</option>`).join('')}</select>
        <label class="label">질문</label>
        <textarea class="input" id="q" maxlength="100" placeholder="예) 이번 달에 이직 준비 시작해도 될까요?" ${done ? 'disabled' : ''}></textarea>
        <button class="btn" id="ask" style="margin-top:14px" ${done ? 'disabled' : ''}>${done ? '오늘 무료 질문을 썼네 · 내일 또 오게' : '무료로 물어보기'}</button>`
      : `<div class="card line center"><p>먼저 사주를 하나 저장해주게.<br>그 사주로 질문에 답해주지.</p><a class="btn" href="#/saju" style="text-decoration:none">사주 입력하러 가기</a></div>`}
      <div id="ans">${last && done ? answerHtml(last) : ''}</div>
      ${s.askLog.length > 1 ? `<h3 class="section-title" style="font-size:24px">지난 질문</h3>${s.askLog.slice(done ? 1 : 0, 6).map(a => `<div class="card line" style="padding:16px"><small class="muted">${a.date} · ${esc(a.name)}</small><p style="margin:4px 0"><b>Q. ${esc(a.q)}</b></p><span class="verdict ${a.v}" style="font-size:18px">${a.verdict}</span></div>`).join('')}` : ''}
    </div>`;
    const btn = $('#ask');
    if (btn) btn.onclick = () => {
      const q = $('#q').value.trim();
      if (q.length < 3) return toast('질문을 조금 더 적어주게');
      const p = findProfile($('#who').value);
      const a = Saju.askAnswer(Saju.compute(p), q, new Date());
      const rec = { ...a, q, name: p.name, date: new Date().toLocaleDateString('ko-KR') };
      store.set(s => { s.askDate = todayKey; s.askLog.unshift(rec); s.askLog = s.askLog.slice(0, 20); });
      route();
    };
  }
  function answerHtml(a) {
    return `<div class="quote left answer"><div class="who">${CONFIG.mascot}의 답</div><p style="margin:0 0 6px;font-size:18px;color:var(--ink-2)">Q. ${esc(a.q)}</p><span class="verdict ${a.v}">${a.verdict}</span><div>${lines(bum(a.text))}</div></div>`;
  }

  function agoText(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : Math.round(m / 1440) + '일 전'; }
  /* ===================== 보관함 ===================== */
  function pageBox() {
    header('sub'); tabbar('box');
    const s = store.get();
    view.innerHTML = `<div class="page">
      <h1 class="big-title">보관함</h1>
      <p class="big-sub">저장한 사주가 이름별로 모여 있네</p>
      ${s.user ? `<div class="login-card on"><div><b>💛 ${esc(s.user.nick)}님 · 카카오 연결됨</b><span>${SRV ? `☁️ ${CONFIG.coin} · 결제 내역은 계정에 저장<br>🔒 사주 정보(이름·생년월일)는 이 기기에만 있네` : `☁️ 보관함 · 관계 지도 · 궁합 자동 저장 중`}<br>${s.user.syncedAt ? '마지막 저장 ' + agoText(s.user.syncedAt) : '저장 준비 완료'}</span></div><button class="btn ghost small" id="kLogout" style="width:auto;padding:8px 12px">로그아웃</button></div>` : `<div class="login-card"><div><b>카카오로 로그인하면</b><span>${CONFIG.coin}과 열어본 풀이가 계정에 남네.</span></div><button class="btn kakao-login" id="kLogin">카카오 로그인</button></div>`}
      ${s.saved.length ? s.saved.map(p => `<div class="item" data-id="${p.id}"><div class="ic">${p.gender === 'F' ? '👩' : '👨'}</div><div class="t"><b>${esc(p.name)}</b><small>${p.calendar === 'solar' ? '양력' : '음력'} ${p.y}.${p.m}.${p.d}${p.hour !== null ? ` ${p.hour}시` : ''} · ${s.unlocked.includes(p.id) ? '전체 풀이 열림' : '기본 풀이'}</small></div><button class="del btn ghost small" style="width:auto;padding:8px 12px" data-del="${p.id}">삭제</button></div>`).join('')
      : `<div class="empty"><div class="mascot-wrap">${mascot('sleepy', 'zzz')}</div>아직 저장된 사주가 없네.<br><br><a class="btn" href="#/saju" style="text-decoration:none">사주 입력하러 가기</a></div>`}
      <h3 class="more-h">더보기</h3>
      ${[['#/couple', '💑', CONFIG.reunion ? '커플 궁합 · 재회운' : '커플 궁합'], ['#/today', '☀️', '오늘의 운세'], ['#/ask', '🐯', `${CONFIG.mascot}에게 물어보기`], ...(CONFIG.lotto ? [['#/lotto', '🎱', '행운 번호 뽑기']] : []), ['#/contact', '✉️', '문의하기'], ...(SRV && SRV.me && SRV.me.admin ? [['#/admin', '🛠️', '관리자']] : []), ['#/terms', '📄', '이용약관'], ['#/privacy', '🔒', '개인정보처리방침'], ['#/refund', '↩️', '환불 정책']]
        .map(([h, e, t]) => `<a class="item" href="${h}" style="text-decoration:none"><div class="ic">${e}</div><div class="t"><b>${t}</b></div>${IC.chev}</a>`).join('')}
      ${SRV && SRV.me ? `<button class="withdraw" id="wd">회원 탈퇴</button>` : ''}
      ${s.orders.length ? `<p class="muted center" style="font-size:14px;margin-top:14px">구매·사용 내역은 <a href="#/coin">${CONFIG.coin}</a> 화면에서 볼 수 있네</p>` : ''}
    </div>`;
    const kl = $('#kLogin', view); if (kl) kl.onclick = kakaoLogin;
    const wd = $('#wd', view); if (wd) wd.onclick = () => modal(`<h3>정말 탈퇴할 텐가?</h3><p class="sub">카카오 계정 연결, 남은 ${CONFIG.coin} <b>${store.get().coins}개</b>, 열어본 풀이의 다시 보기 기록이 <b>바로 지워지고 되돌릴 수 없네.</b></p>
      <p class="muted" style="font-size:13px">· 안 쓴 ${CONFIG.coin} 환불은 탈퇴 전에 ${esc(CONFIG.biz.email)}로 요청해주게<br>· 결제 기록은 전자상거래법에 따라 5년 보관 후 파기되네 (닉네임 없이)<br>· 이 기기 보관함의 사주는 보관함에서 직접 지울 수 있네</p>
      <button class="btn" id="ok" style="margin-top:12px;background:#b2452f">탈퇴하기</button><button class="btn ghost" id="no" style="margin-top:8px">그만두겠네</button>`, m => {
      $('#no', m).onclick = closeModal;
      $('#ok', m).onclick = async () => { const r = await api('auth/withdraw', {}); closeModal(); if (r.ok) { await srvRefresh(); toast('탈퇴했네. 그동안 고마웠네'); location.hash = '#/'; } else toast('잠시 뒤 다시 해주게'); };
    });
    const ko = $('#kLogout', view); if (ko) ko.onclick = () => ask(SRV ? `로그아웃할까? ${CONFIG.coin}과 결제 내역은 계정에 남아 있네.` : '로그아웃할까? 저장된 내용은 서버에 남아 있네.', async () => { if (SRV) { await api('auth/logout', {}); await srvRefresh(); } else store.set(s => s.user = null); toast('로그아웃했네'); route(); });
    $$('.item[data-id]', view).forEach(el => el.addEventListener('click', e => {
      if (e.target.dataset.del) {
        const id = e.target.dataset.del; ask('이 사주를 삭제할까?', () => { store.set(s => { s.saved = s.saved.filter(x => x.id !== id); }); route(); });
        return;
      }
      location.hash = '#/result/' + el.dataset.id;
    }));
  }

  /* ===================== 엽전 (묶음 구매 · 메뉴마다 1닢) ===================== */
  const packList = () => CONFIG.showPacks ? CONFIG.packs : CONFIG.packs.filter(p => p.n === 1);
  function pageCoin() {
    header('sub'); tabbar('coin');
    const s = store.get(), base = CONFIG.packs[0].price, U = CONFIG.unit;
    const gift = giftOpen() && !(SRV.me && SRV.me.gift.shared);
    const yrs = Math.round(CONFIG.coinDays / 365);
    const paid = [['🔮', CONFIG.items.report, '12장 · 약 2만 자로 자세히 풀어주지 (신년운세 포함)', '#/saju'], ['💑', CONFIG.items.couple, '연인이든 썸이든 두 사람 사주를 나란히', '#/couple'], ...(CONFIG.reunion ? [['💞', CONFIG.items.reunion, '다시 이어질 흐름을 점수로 · 위로 편지', '#/couple']] : [])];
    const free = [['☀️', '오늘의 운세', '내 사주로 보는 오늘 하루 흐름 · 매일 바뀌네', '#/today'], ...(CONFIG.lotto ? [['🎱', '행운 번호 뽑기', '재미로 뽑는 번호 6개 · 하루 5줄', '#/lotto']] : []), ['⭐', '관계 지도', '내 사람들을 사주로 자리 매겨 보는 지도', '#/rank'], ['🐯', `${CONFIG.mascot}에게 물어보기`, '궁금한 거 하나, 하루 1번', '#/ask'], ['📊', '궁합 점수 · 사주표', '점수와 차트는 누구나 무료', '#/saju']];
    view.innerHTML = `<div class="page">
      <div class="bigcoin-wrap"><img class="bigcoin" src="assets/coin/coin.webp" alt="${CONFIG.coin}"></div>
      <h1 class="big-title">${CONFIG.mascot}에게 ${CONFIG.coin} 주기</h1>
      <p class="big-sub">${CONFIG.coin} 1개로 풀이 한 번. 어떤 메뉴든 자유롭게.</p>
      <p class="wallet">지금 지갑 ${s.coins}개</p>
      ${gift ? `<div class="gift-ban"><b>🎁 1월 한정 · ${CONFIG.coin} ${SRV.cfg.gift.share}개 선물</b><span>카카오로 가입하고 친구에게 범선생을 공유하면 ${SRV.cfg.gift.share}개를 넣어주지 (2027년 1월 31일까지 · 한 번만)</span><button class="btn small" id="giftGo">${SRV.me ? '친구에게 공유하고 받기' : '카카오로 가입하기'}</button></div>` : ''}
      ${packList().length === 1 ? (p => `<div class="pack solo"><img class="cimg" src="assets/coin/c1.webp" alt=""><div class="solo-t"><div class="ct">${CONFIG.coin} 1개</div><div class="per">풀이 하나를 여는 데 1개</div></div><div class="solo-r"><div class="pr">${won(p.price)}</div><button class="btn small" data-i="0">구매하기</button></div></div><p class="muted center" style="font-size:12.5px;margin:8px 0 0">필요한 만큼 여러 번 살 수 있네 · 산 ${CONFIG.coin}은 ${Math.round(CONFIG.coinDays / 365)}년 동안 쓸 수 있네</p>`)(packList()[0]) : `<div class="grid2 packs${packList().length === 3 ? ' three' : ''}">${packList().map((p, i) => {
        const per = Math.round(p.price / p.n / 10) * 10, dc = Math.round((1 - p.price / (base * p.n)) * 100);
        return `<div class="pack ${p.pop ? 'pop' : ''}">${p.pop ? '<span class="tag badge hand" style="font-size:16px">인기</span>' : ''}
          <div class="nm">${p.name}</div><img class="cimg${p.n >= 10 ? ' pouch' : ''}" src="assets/coin/c${p.n}.webp" alt="" loading="lazy"><div class="ct"><span class="ctl">${CONFIG.coin}</span> ${p.n}개</div><div class="pr">${won(p.price)}</div>
          <div class="dc">${dc > 0 ? dc + '% 할인' : ''}</div><div class="per">1개당 ${won(per)}</div>
          <button class="btn small ${p.pop ? '' : 'dark'}" data-i="${i}">구매하기</button></div>`;
      }).join('')}</div>`}
      <h3 class="section-title" style="font-size:26px">${CONFIG.coin}으로 풀어볼 수 있는 메뉴</h3>
      ${paid.map(([e, t, d, h]) => `<a class="item menu-item" href="${h}" style="text-decoration:none"><span class="mt">${CONFIG.cost.report}개</span><div class="ic">${e}</div><div class="t"><b>${t}</b><small>${d}</small></div></a>`).join('')}
      <h3 class="section-title" style="font-size:26px">무료 메뉴</h3>
      ${free.map(([e, t, d, h]) => `<a class="item menu-item" href="${h}" style="text-decoration:none"><span class="mt free">무료</span><div class="ic">${e}</div><div class="t"><b>${t}</b><small>${d}</small></div></a>`).join('')}
      <details class="fold"><summary>결제 · 이용 안내</summary>
      <ul class="pay-guide">
        <li>${CONFIG.coin}은 카카오페이로 사네. 카카오로 로그인하면 산 ${CONFIG.coin}이 계정에 쌓이네.</li>
        <li>풀이 1건을 열 때마다 ${CONFIG.coin} 1개가 빠지네. 점수·사주표는 무료, 자세한 풀이는 ${CONFIG.coin}을 내면 보여주지.</li>
        <li>연 풀이는 연 날부터 ${SRV && SRV.me ? SRV.me.viewDays : 365}일 동안 다시 볼 수 있네. 남은 ${CONFIG.coin}과 내역은 이 화면과 보관함에서 보게.</li>
        <li>산 ${CONFIG.coin}은 구매일로부터 ${yrs}년 동안 쓸 수 있네. 현금으로 바꾸거나 남에게 줄 수는 없네.</li>
        <li>만 19세 미만은 법정대리인(부모님 등)의 동의를 받은 뒤 결제해주게.</li>
      </ul>
      <p class="muted" style="font-size:12px;margin:0">자세한 기준은 <a href="#/refund">환불 정책</a>에서 보게.</p></details>
      ${SRV && SRV.me && s.orders.length ? `<details class="fold"><summary>구매 · 사용 내역 (${s.orders.length}건)</summary>${s.orders.map(o => `<div class="row between" style="padding:8px 4px;border-bottom:1px solid var(--line)"><span>${o.date} · ${esc(o.name)}${o.orderId && o.kind === 'pay' ? ` <a class="ord-ask" href="${orderMail(o)}">문의</a>` : ''}</span><b>${o.price ? won(o.price) : (o.n > 0 ? '+' : '') + (o.n || 0) + U}</b></div>`).join('')}<p class="muted" style="font-size:13px;margin-top:8px">결제·환불 문의는 이메일(${esc(CONFIG.biz.email)})로 받네. 「문의」를 누르면 주문번호가 적힌 메일이 열리네.</p></details>` : ''}
    </div>${footer()}`;
    $$('.pack button', view).forEach(b => b.onclick = () => checkout(packList()[+b.dataset.i]));
    const gg = $('#giftGo', view); if (gg) gg.onclick = () => { if (!SRV.me) return kakaoLogin(); shareOut({ title: '범선생이 자네 사주를 봐준다네', desc: '생일만 넣으면 바로 봐주지 · 사주·궁합·신년운세', image: 'assets/og.jpg', text: `${CONFIG.mascot}이 사주를 봐준다네! 🐯\n생일만 넣으면 자네가 어떤 사람인지 알려주지.`, url: `${location.origin}${location.pathname}#/saju` }); };
  }

  /* 엽전 묶음 결제 (카카오페이 단건결제: 준비 → 결제 화면 → 승인) */
  function checkout(pack) {
    if (SRV && !SRV.me) return needLogin(`${CONFIG.coin}을 사려면 카카오로 로그인해주게.`);
    modal(`<h3>${pack.name} · ${CONFIG.coin} ${pack.n}개</h3>
      <p class="row between" style="margin:6px 0"><span class="sub">결제 금액</span><b style="font-size:24px">${won(pack.price)}</b></p>
      <div class="agree">
        <label><input type="checkbox" id="all"> 전체 동의</label>
        <label><input type="checkbox" class="ag"> [필수] 이용약관 동의 <a href="#/terms" target="_blank">보기</a></label>
        <label><input type="checkbox" class="ag"> [필수] 개인정보 수집·이용 동의 <a href="#/privacy" target="_blank">보기</a></label>
        <label><input type="checkbox" class="ag"> [필수] 풀이를 연 ${CONFIG.coin}은 돌려받을 수 없는 점 확인 <a href="#/refund" target="_blank">환불 정책</a></label>
      </div>
      <p class="muted" style="font-size:12.5px;margin:6px 0 10px">만 19세 미만은 법정대리인의 동의를 받은 뒤 결제해주게. 산 ${CONFIG.coin}은 ${Math.round(CONFIG.coinDays / 365)}년 동안 쓸 수 있네.</p>
      <button class="btn kpay" id="pay" disabled>카카오페이로 ${won(pack.price)} 결제</button>
      ${SRV ? (SRV.cfg.pay.test ? '<p class="notice">🧪 테스트 결제(TC0ONETIME) 중일세. 실제로 돈이 나가지 않네.</p>' : '') : `<p class="notice">⚠️ 데모 모드: 실제 결제 없이 ${CONFIG.coin}이 들어오네.</p>`}
      <button class="btn ghost" id="no" style="margin-top:8px">다음에 하겠네</button>`, m => {
      const all = $('#all', m), ags = $$('.ag', m), pay = $('#pay', m);
      const sync = () => { pay.disabled = !ags.every(a => a.checked); all.checked = ags.every(a => a.checked); };
      all.onchange = () => { ags.forEach(a => a.checked = all.checked); sync(); };
      ags.forEach(a => a.onchange = sync);
      $('#no', m).onclick = closeModal;
      pay.onclick = async () => {
        pay.disabled = true; pay.textContent = '카카오페이로 가는 중…';
        if (!SRV) { store.set(s => { s.coins += pack.n; s.orders.unshift({ kind: 'pay', name: `${CONFIG.coin} ${pack.n}개 (${pack.name})`, n: pack.n, price: pack.price, date: new Date().toLocaleDateString('ko-KR') }); }); closeModal(); route(); payFx(pack.n); return; }
        const o = await api('pay/order', { n: pack.n, back: '#/coin' });
        if (!o.ok) { pay.disabled = false; pay.textContent = `카카오페이로 ${won(pack.price)} 결제`; if (o.error === 'login') { closeModal(); needLogin('다시 로그인해주게.'); } else toast(o.message || '결제를 시작하지 못했네'); return; }
        location.href = isMobile() ? o.mobile : o.pc;
      };
    });
  }

  /* ===================== 결제 완료 연출 + 짤랑 소리 ===================== */
  let audioCtx = null;
  function jingle(when) { // 녹음 파일 없이 브라우저에서 합성하는 짧은 금속음
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime + when;
      [[2637, .18], [3951, .12], [5274, .06]].forEach(([f, v], i) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(f * (1 + Math.random() * .03), t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + .25 + i * .08);
        o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + .5);
      });
    } catch (e) { /* 소리 못 내는 환경이면 조용히 넘어감 */ }
  }
  function payFx(n) {
    const big = n >= 10, coins = store.get().coins;
    let h = '', lands = [];
    if (big) {
      for (let i = 0; i < 16; i++) {
        const d = i * 0.06; lands.push(d + .68);
        h += `<img class="c" src="assets/coin/coin.webp" alt="" style="width:${46 + (i % 3) * 8}px;left:${10 + (i * 53) % 230}px;--y:${150 + (i * 37) % 70}px;animation-delay:${d.toFixed(2)}s;rotate:${(i * 47) % 60 - 30}deg">`;
      }
      for (let i = 0; i < 10; i++) h += `<i class="sp" style="left:${20 + i * 27}px;top:${60 + (i % 4) * 30}px;animation-delay:${(.9 + i * .05).toFixed(2)}s"></i>`;
    } else {
      const pos = [[118, 196], [70, 200], [166, 200], [94, 160], [142, 160]];
      pos.slice(0, Math.min(n, 5)).forEach(([x, y], i) => { const d = i * .18; lands.push(d + .68); h += `<img class="c" src="assets/coin/coin.webp" alt="" style="left:${x}px;--y:${y}px;animation-delay:${d.toFixed(2)}s">`; });
    }
    const end = Math.max(...lands) + .3;
    const msg = big ? `${n}개라니, 두둑하구먼!` : `${CONFIG.coin} ${n}개 받았네!`;
    const f = document.createElement('div');
    f.className = 'payfx';
    f.innerHTML = `<div class="card" role="dialog" aria-label="결제 완료">${h}
      <div class="msg" style="animation-delay:${end.toFixed(2)}s">${msg}</div>
      <div class="sub" style="animation-delay:${(end + .2).toFixed(2)}s">지갑 ${coins}개 · 고맙네, 잘 쓰겠네</div>
      <button class="btn ok" style="animation-delay:${(end + .4).toFixed(2)}s">풀이 보러 가기</button></div>`;
    document.body.appendChild(f);
    lands.forEach(t => jingle(t));
    const close = go => { f.remove(); if (go) { const s = store.get(); location.hash = s.saved[0] ? '#/result/' + s.saved[0].id : '#/saju'; } };
    $('.ok', f).onclick = () => close(true);
    f.onclick = e => { if (e.target === f) close(false); };
    window.addEventListener('hashchange', () => f.remove(), { once: true });
  }


  /* ===================== 문의 ===================== */
  function orderMail(o) {
    const body = `주문번호: ${o.orderId}\n회원번호: ${SRV && SRV.me ? SRV.me.uid : ''}\n결제일: ${o.date}\n상품: ${o.name} (${won(o.price)})\n\n문의 내용 (환불이면 사유도 적어주게):\n`;
    return `mailto:${CONFIG.biz.email}?subject=${encodeURIComponent(`[${CONFIG.brand}] 결제 문의 ${o.orderId}`)}&body=${encodeURIComponent(body)}`;
  }

  /* ===================== 관리자 (ADMIN_UIDS에 넣은 회원만) ===================== */
  async function pageAdmin() {
    header('sub'); tabbar('');
    if (!SRV) { view.innerHTML = `<div class="page empty">관리자 화면은 실제 서버(Vercel)에서만 열리네.</div>`; return; }
    if (!SRV.me) { view.innerHTML = `<div class="page empty">먼저 카카오로 로그인해주게.<br><br><button class="kakao" id="kgo">💬 카카오 로그인</button></div>`; $('#kgo', view).onclick = kakaoLogin; return; }
    if (!SRV.me.admin) { view.innerHTML = `<div class="page empty">관리자만 볼 수 있네.<br><br><span class="muted">자네 회원번호: <b>${esc(SRV.me.uid)}</b><br>Vercel 설정의 ADMIN_UIDS에 이 번호를 넣으면 관리자가 되네.</span></div>`; return; }
    view.innerHTML = `<div class="page empty">장부를 펼치는 중일세…</div>`;
    const o = await api('admin/otp');
    if (!o.verified) {
      view.innerHTML = `<div class="page admin"><h1 class="big-title" style="font-size:28px">🔐 2단계 인증</h1>
        ${o.configured ? `<p class="big-sub">휴대폰 인증 앱(Google OTP 등)의 6자리를 넣어주게. 12시간 동안 유지되네.</p>
        <form id="otpF" class="otp"><input class="input" name="c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" required><button class="btn">확인</button></form>`
        : `<p class="big-sub">처음 한 번만 설정하면 되네.</p><div class="otp-setup"><p>① 휴대폰에 <b>Google OTP</b>(Google Authenticator) 앱 설치<br>② 앱에서 <b>＋ → 설정 키 입력</b> · 계정 이름 <b>범선생</b> · 키:</p><code>${esc(o.setupSecret.replace(/(.{4})/g, '$1 ').trim())}</code><p>③ 같은 키를 Vercel 설정의 <b>ADMIN_TOTP_SECRET</b>에 넣고 Redeploy<br>④ 다시 이 화면에 오면 6자리를 물어보네</p><p class="muted" style="font-size:12.5px">이 키는 새로고침할 때마다 바뀌네. 앱과 Vercel에 <b>같은 키</b>를 넣어야 하네. 키를 남에게 보여주지 말게.</p></div>`}
      </div>`;
      const f = $('#otpF', view); if (f) f.onsubmit = async e => { e.preventDefault(); const r = await api('admin/otp', { code: f.c.value.trim() }); if (r.ok) pageAdmin(); else toast(r.error || '번호가 맞지 않네'); };
      return;
    }
    const d = await api('admin/stats');
    if (!d.ok) { view.innerHTML = `<div class="page empty">불러오지 못했네.</div>`; return; }
    const mx = Math.max(1, ...d.days.map(x => x.rev));
    const st = { paid: '<span class="st ok">결제</span>', refunded: '<span class="st rf">환불</span>' };
    view.innerHTML = `<div class="page admin">
      <h1 class="big-title" style="font-size:30px">🛠️ 사장님 장부</h1>
      <p class="big-sub">회원번호 ${esc(SRV.me.uid)} · ${new Date().toLocaleString('ko-KR')}</p>
      <div class="kpi">
        <div><small>오늘 매출</small><b>${won(d.today.rev - d.today.refund)}</b><span>${d.today.cnt}건${d.today.refund ? ` · 환불 ${won(d.today.refund)}` : ''}</span></div>
        <div><small>이번 달 매출</small><b>${won(d.month.rev - d.month.refund)}</b><span>${d.month.cnt}건${d.month.refund ? ` · 환불 ${won(d.month.refund)}` : ''}</span></div>
        <div><small>오늘 가입</small><b>${d.today.signup}명</b><span>이번 달 ${d.month.signup}명</span></div>
        <div><small>전체 회원</small><b>${d.signupTotal}명</b><span>카카오 가입</span></div>
      </div>
      <h3 class="section-title" style="font-size:22px">최근 14일 매출</h3>
      <div class="bars14">${d.days.map(x => `<div title="${x.d} ${won(x.rev)}"><i style="height:${Math.round(x.rev / mx * 100)}%"></i><small>${+x.d.slice(8)}</small></div>`).join('')}</div>
      <h3 class="section-title" style="font-size:22px">많이 열린 메뉴</h3>
      ${(() => { const nm = { report: ['🔮', '내 사주 전체 풀이'], couple: ['💑', '커플 궁합'], reunion: ['💞', '재회운'] }; const pr = d.cost || CONFIG.cost; const L = d.menus.filter(x => x.k !== 'reunion' || CONFIG.reunion).sort((a, b) => b.month - a.month || b.total - a.total); const mm = Math.max(1, ...L.map(x => x.month));
        return `<div class="rank-menu">${L.map((x, i) => `<div><span class="no">${i + 1}</span><span class="nm">${nm[x.k][0]} ${nm[x.k][1]}</span><span class="bar"><i style="width:${Math.round(x.month / mm * 100)}%"></i></span><b>${x.month}회</b><small>${x.month * (pr[x.k] || 1)}개 · 누적 ${x.total}회</small></div>`).join('')}</div><p class="muted" style="font-size:12.5px;margin:4px 0 0">${+d.ym.slice(5)}월에 ${CONFIG.coin}을 내고 연 횟수일세.</p>`; })()}
      <h3 class="section-title" style="font-size:22px">매출 장부 내려받기</h3>
      <div class="csv-row"><select class="input" id="csvM">${Array.from({ length: 12 }, (_, i) => { const t = new Date(); t.setDate(1); t.setMonth(t.getMonth() - i); const v = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; return `<option value="${v}">${t.getFullYear()}년 ${t.getMonth() + 1}월</option>`; }).join('')}<option value="">전체 기간</option></select><a class="btn small" id="csvGo" href="/api/admin/csv?month=${d.ym}" download>📥 엑셀(CSV) 받기</a></div>
      <p class="muted" style="font-size:12.5px;margin:4px 0 0">결제일시·주문번호·상품·금액·결제수단·환불 여부·실매출이 담겨 있네. 엑셀에서 바로 열리네.</p>
      <h3 class="section-title" style="font-size:22px">결제 알림 메일</h3>
      <div class="notify ${d.notify ? 'on' : ''}">${d.notify === 'test' ? '🧪 테스트 모드 · 메일 대신 아래에 기록하네' : d.notify ? '✅ 결제·환불이 생기면 사장님 이메일로 바로 알려주네' : '⏸️ 꺼져 있네 · Vercel 설정에 NOTIFY_EMAIL과 RESEND_API_KEY를 넣으면 켜지네'}</div>
      ${(d.notifyLog || []).map(n => `<div class="mail-prev"><b>${esc(n.subject)}</b><pre>${esc(n.text)}</pre></div>`).join('')}
      <h3 class="section-title" style="font-size:22px">최근 결제</h3>
      ${d.payments.length ? d.payments.map(p => `<div class="pay-row"><div><b>${esc(p.nick || p.uid)}</b> · ${esc(p.name)}<small>${new Date(p.at).toLocaleString('ko-KR')} · ${esc(p.orderId)} · ${esc(p.uid)}</small></div><div class="r"><b>${won(p.amount)}</b>${st[p.status] || p.status}${p.status === 'paid' ? `<button class="btn ghost small" data-rf="${esc(p.orderId)}">환불</button>` : ''}</div></div>`).join('') : '<p class="muted">아직 결제가 없네.</p>'}
      <h3 class="section-title" style="font-size:22px">${CONFIG.coin} 지급 (오류 보상)</h3>
      <form id="gr" class="grant"><input class="input" name="to" placeholder="회원번호 (예: k12345)" required><input class="input" name="n" type="number" min="1" max="10" value="1" required><input class="input" name="why" placeholder="사유 (예: 결제 오류 보상)"><button class="btn small">지급</button></form>
      <h3 class="section-title" style="font-size:22px">최근 가입</h3>
      ${d.users.map(u => `<div class="pay-row"><div><b>${esc(u.nick)}</b><small>${esc(u.uid)}</small></div><div class="r"><small>${new Date(u.at).toLocaleString('ko-KR')}</small></div></div>`).join('') || '<p class="muted">아직 없네.</p>'}
      <p class="notice">「환불」을 누르면 카카오페이 결제를 취소하고 그 결제로 들어간 ${CONFIG.coin}을 회수하네. 일부 쓴 묶음은 쓴 ${CONFIG.coin}을 1개 ${won(d.unit || CONFIG.packs[0].price)}으로 빼고 남은 금액만 부분 취소하네.${d.payTest ? ' 🧪 지금은 테스트 CID(TC0ONETIME)라 실제 돈은 오가지 않네.' : ''}</p>
    </div>`;
    $('#csvM', view).onchange = e => { $('#csvGo', view).href = '/api/admin/csv?month=' + e.target.value; };
    $$('[data-rf]', view).forEach(b => b.onclick = async () => {
      const id = b.dataset.rf, pl = await api('admin/refund?orderId=' + encodeURIComponent(id));
      if (!pl.ok) return toast(pl.error || '불러오지 못했네');
      modal(`<h3>환불할까?</h3><p class="sub">주문 ${esc(id)}<br>결제 ${won(pl.paid)} · ${pl.n}개 중 ${pl.used}개 사용</p><p class="row between"><span>환불 금액</span><b style="font-size:22px">${won(pl.amount)}</b></p><p class="muted" style="font-size:13px">${pl.full ? '안 쓴 묶음이라 전액 취소하네.' : `쓴 ${pl.used}개를 빼고 부분 취소하네.`} 회수할 ${CONFIG.coin}: ${pl.take}개</p><input class="input" id="why" placeholder="환불 사유" value="고객 요청"><button class="btn" id="ok" style="margin-top:12px" ${pl.amount > 0 ? '' : 'disabled'}>환불하기</button><button class="btn ghost" id="no" style="margin-top:8px">취소</button>`, m => {
        $('#no', m).onclick = closeModal;
        $('#ok', m).onclick = async () => { $('#ok', m).disabled = true; const r = await api('admin/refund', { orderId: id, reason: $('#why', m).value }); closeModal(); toast(r.ok ? `${won(r.amount)} 환불했네 (${r.take}개 회수)` : r.error || '환불 실패'); pageAdmin(); };
      });
    });
    $('#gr', view).onsubmit = async e => { e.preventDefault(); const f = e.target; const r = await api('admin/grant', { to: f.to.value.trim(), n: +f.n.value, reason: f.why.value }); toast(r.ok ? `지급했네 (지금 ${r.coins}개)` : r.error || '실패'); if (r.ok) f.reset(); };
  }

  function pageContact() {
    header('sub'); tabbar('');
    const cats = [
      ['⚠️', '오류 문의', '풀이가 안 떴나?', '결제는 됐는데 풀이가 안 보이면 결제일시·금액과 함께 알려주게.'],
      ['💬', '피드백', '이렇게 바뀌면 좋겠네', '불편했던 점, 있었으면 하는 기능을 편하게 적어주게.'],
      ['⭐', '리뷰 남기기', `${CONFIG.mascot} 어땠나?`, '풀이가 얼마나 맞았는지, 좋았던 점을 들려주게.'],
      ['🔄', '환불 요청', `안 쓴 ${CONFIG.coin} 환불하고 싶네`, `카카오 닉네임, 결제일시·금액, 주문번호(${CONFIG.coin} 화면 구매 내역의 「문의」), 환불 사유를 적어주게.`]
    ];
    view.innerHTML = `<div class="page">
      <div class="mascot-wrap" style="margin:0">${mascot('smile', 'brush')}</div>
      <h1 class="big-title voice">뭘 도와줄까?</h1>
      <p class="big-sub hand" style="font-size:20px">문의 종류를 골라보게</p>
      ${cats.map(([e, t, s], i) => `<button class="cat" data-i="${i}"><span class="ce">${e}</span><span><b>${t}</b><small>${s}</small></span><span class="arr">→</span></button>`).join('')}

    </div>`;
    $$('.cat', view).forEach(b => b.onclick = () => {
      const [e, t, , hint] = cats[+b.dataset.i];
      modal(`<h3>${e} ${t}</h3><p class="sub" style="margin:4px 0 12px">${hint}</p>
        <form id="cf">
          <input class="input" name="email" type="email" placeholder="답변 받을 이메일" required>
          <textarea class="input" name="msg" placeholder="내용을 적어주게" required style="margin-top:10px"></textarea>
          <button class="btn" style="margin-top:12px">보내기</button>
        </form>
        <p class="notice">메일 앱이 열리지 않으면 ${CONFIG.biz.email} 로 보내주게.</p>`, m => {
        $('#cf', m).onsubmit = ev => {
          ev.preventDefault();
          const f = ev.target;
          const body = `문의 유형: ${t}\n회신 이메일: ${f.email.value}${SRV && SRV.me ? `\n회원번호: ${SRV.me.uid}` : ''}\n\n${f.msg.value}`;
          location.href = `mailto:${CONFIG.biz.email}?subject=${encodeURIComponent(`[${CONFIG.brand}] ${t}`)}&body=${encodeURIComponent(body)}`;
          closeModal(); toast('메일 앱으로 연결하겠네');
        };
      });
    });
  }

  /* ===================== 약관류 ===================== */
  function legal(kind) {
    header('sub'); tabbar('');
    const b = CONFIG.biz, B = CONFIG.brand;
    const docs = {
      terms: ['이용약관', `
        <h3>제1조 (목적)</h3><p>본 약관은 ${b.company}(이하 "회사")가 운영하는 사주 풀이 서비스 ${B}(이하 "서비스")의 이용과 관련하여 회사와 이용자의 권리·의무 및 책임사항을 규정함을 목적으로 합니다.</p>
        <h3>제2조 (정의)</h3><ol><li>"서비스"란 회사가 제공하는 사주 풀이 콘텐츠와 관계 지도(궁합) 등 관련 기능을 말합니다.</li><li>"이용자"란 본 약관에 따라 서비스를 이용하는 자를 말합니다.</li><li>"${CONFIG.coin}"이란 유료 풀이를 열기 위해 이용자가 카카오페이로 구매하는 서비스 내 이용권을 말합니다. 유료 풀이 1건을 열 때 1개가 사용됩니다.</li><li>"유료 풀이"란 ${CONFIG.coin}을 사용해 여는 콘텐츠(내 사주 전체 풀이, 커플 궁합, 재회운)를 말합니다.</li><li>"콘텐츠"란 서비스가 생성하는 사주 풀이 결과물을 말합니다.</li></ol>
        <h3>제3조 (약관의 효력 및 변경)</h3><p>본 약관은 서비스 화면에 게시함으로써 효력이 발생합니다. 회사는 관련 법령을 위배하지 않는 범위에서 약관을 변경할 수 있으며, 변경 시 시행일 7일 전부터(이용자에게 불리한 변경은 30일 전부터) 서비스 내 공지합니다.</p>
        <h3>제4조 (서비스의 제공)</h3><p>회사는 사주 풀이, 신년운세, 관계 지도(궁합 점수), 일일 질문 등의 서비스를 제공합니다. 서비스는 연중무휴 24시간 제공을 원칙으로 하되 점검·장애·천재지변 등으로 일시 중단될 수 있습니다.</p>
        <h3>제5조 (이용자의 의무)</h3><p>이용자는 타인의 개인정보를 도용하거나 동의 없이 입력해서는 안 되며, 콘텐츠를 영리 목적으로 무단 복제·배포하거나 서비스 운영을 방해해서는 안 됩니다.</p>
        <h3>제6조 (미성년자의 이용)</h3><p>만 19세 미만의 미성년자가 유료 풀이를 결제하려면 법정대리인(부모 등)의 동의를 받아야 합니다. 법정대리인의 동의 없이 미성년자가 결제한 경우, 미성년자 본인 또는 법정대리인은 그 결제를 취소할 수 있습니다. 다만 미성년자가 법정대리인의 동의를 받은 것처럼 속이는 등 민법상 취소가 제한되는 경우는 예외로 합니다.</p>
        <h3>제7조 (${CONFIG.coin}의 구매와 사용)</h3><ol><li>${CONFIG.coin}의 판매 수량과 가격은 「${CONFIG.coin}」 화면에 표시합니다. (${packList().map(p => `${p.n}개 ${won(p.price)}`).join(', ')})</li><li>결제는 주식회사 카카오페이의 결제 서비스(카카오페이머니, 카카오페이에 등록한 카드)로 이루어지며, 결제가 승인되면 ${CONFIG.coin}이 이용자 계정에 들어옵니다.</li><li>유료 풀이 1건을 열 때 1개가 사용되며, 연 풀이는 연 날부터 1년 동안 같은 계정에서 다시 볼 수 있습니다.</li><li>구매한 ${CONFIG.coin}의 유효기간은 구매일로부터 ${Math.round(CONFIG.coinDays / 365)}년입니다. ${CONFIG.coin}은 현금으로 바꾸거나 다른 사람에게 넘길 수 없습니다.</li><li>회사가 이벤트·보상으로 무상 제공한 ${CONFIG.coin}은 환불 대상이 아니며, 구매한 ${CONFIG.coin}보다 먼저 사용됩니다.</li><li>회사는 결제 금액을 서버에서 확인하며, 표시된 금액과 승인 금액이 다르면 그 결제를 자동으로 취소합니다.</li></ol>
        <h3>제8조 (청약철회 및 환불)</h3><ol><li>${CONFIG.coin}을 사용해 연 유료 풀이는 즉시 제공되는 디지털 콘텐츠로, 이용자가 사용 전에 이 사실을 확인한 경우 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항 제5호에 따라 그 풀이에 사용한 ${CONFIG.coin}은 청약철회가 제한됩니다. 회사는 풀이의 첫 장을 무료로 제공하여 내용을 미리 확인할 수 있게 합니다.</li><li>결제 후 오류로 ${CONFIG.coin}이 들어오지 않았거나 풀이가 열리지 않은 경우, 중복 결제된 경우, 풀이가 표시·광고와 다르게 제공된 경우(그 사실을 안 날부터 30일 이내)에는 해당 금액을 전액 환불합니다.</li><li>환불은 원래 결제 수단(카카오페이) 취소로 처리하며, 환불한 만큼의 ${CONFIG.coin}은 회수합니다. 자세한 기준과 신청 방법은 환불 정책에 따릅니다.</li></ol>
        <h3>제9조 (콘텐츠의 성격 및 면책)</h3><p>서비스가 제공하는 사주 풀이는 전통 명리학 기반의 참고·오락 목적 콘텐츠로, 미래의 결과를 보장하거나 예언하지 않으며 의학·법률·재무·진로 등 전문 분야의 조언을 대체하지 않습니다. 회사의 귀책사유로 인한 손해에 대해서는 관계 법령에 따른 책임을 부담합니다.</p>
        <h3>제10조 (저작권)</h3><p>콘텐츠의 저작권은 회사에 귀속되며, 이용자는 본인이 받은 풀이를 비영리 개인적 용도로 활용·공유할 수 있습니다.</p>
        <h3>제11조 (분쟁 해결)</h3><p>회사는 이용자의 불만·분쟁을 이메일(${b.email})로 접수하여 처리합니다. 해결되지 않는 경우 이용자는 한국소비자원 또는 전자거래분쟁조정위원회에 조정을 신청할 수 있습니다. 본 약관에 명시되지 않은 사항은 관련 법령 및 일반 상관례에 따릅니다.</p>
        <h3>제12조 (사업자 정보)</h3><p>상호 ${b.company} · 대표자 ${b.ceo} · 사업자등록번호 ${b.regNo} · 통신판매업신고 ${b.mailOrder} · 주소 ${b.address} · 전화 ${b.phone || '(등록 예정)'} · 이메일 ${b.email}</p>
        <p>부칙. 본 약관은 ${b.since}부터 시행합니다.</p>`],
      privacy: ['개인정보처리방침', `
        <p>${b.company}(이하 "회사")는 「개인정보 보호법」을 준수하며 이용자의 개인정보를 안전하게 처리하기 위해 다음과 같이 개인정보처리방침을 수립·공개합니다.</p>
        <h3>1. 수집 항목 및 방법</h3><ul><li>필수: 이름(또는 별명), 성별, 생년월일, 양력/음력 구분</li><li>선택: 출생 시각</li><li>카카오 로그인 시: 카카오 회원번호, 프로필 닉네임</li><li>사주 입력 정보(이름·생년월일시)는 이용자 기기에 저장되며, 회사 서버에는 저장하지 않습니다. 유료 풀이를 열 때 계산을 위해 서버로 전송되지만 저장하지 않고, 다시 보기 확인용으로 원래 값을 알아볼 수 없게 변환한 값만 보관합니다.</li><li>결제 시: 주문번호, 상품명(${CONFIG.coin} 묶음), 결제 금액, 결제 일시, 결제 수단 종류(카카오페이머니/카드), 카카오페이 결제 고유번호 (카드번호 등 결제 수단 정보는 카카오페이가 직접 처리하며 회사는 받지 않습니다)</li><li>자동 수집: 접속 로그, 쿠키, 서비스 이용 기록</li></ul>
        <p>관계 지도에 다른 사람의 정보를 입력하는 경우 그 사람의 동의를 받은 뒤 입력해주세요. 만 14세 미만 아동의 회원가입은 받지 않습니다.</p>
        <h3>2. 이용 목적</h3><ul><li>사주 풀이 및 궁합 콘텐츠 생성·제공</li><li>${CONFIG.coin} 결제 처리, 결제 취소·환불, ${CONFIG.coin} 잔액 관리</li><li>고객 문의 응대, 서비스 개선 및 통계</li></ul>
        <h3>3. 보유 및 이용 기간</h3><ul><li>계약·청약철회 기록, 대금 결제 및 재화 공급 기록: 5년 (전자상거래법)</li><li>소비자 불만·분쟁 처리 기록: 3년 (전자상거래법)</li><li>접속 로그: 3개월 (통신비밀보호법)</li><li>사주 입력 정보: 서버에 저장하지 않음 (이용자 기기 보관함에서 직접 삭제)</li><li>유료 풀이 열람 기록(변환값): 연 날부터 1년, 기간이 끝나면 자동 파기</li><li>결제하지 않고 중단한 주문: 1일 뒤 자동 파기 (실패 기록은 30일)</li><li>공유·초대 링크와 초대 답장(초대받은 사람이 넣은 이름·생년월일): 만든 날부터 7일 뒤 자동 파기</li><li>회원 정보(회원번호·닉네임·${CONFIG.coin} 잔액): 탈퇴 시 즉시 파기</li></ul>
        <p>보유 기간이 끝난 정보는 매일 자동으로 파기합니다.</p>
        <h3>4. 제3자 제공</h3><p>회사는 이용자의 동의, 법령상 요구 외에는 개인정보를 외부에 제공하지 않습니다.</p>
        <h3>5. 처리 위탁</h3><table><tr><th>수탁업체</th><th>위탁 업무</th></tr><tr><td>주식회사 카카오페이</td><td>결제 처리 및 결제 취소(환불)</td></tr><tr><td>주식회사 카카오</td><td>카카오 로그인</td></tr><tr><td>Vercel Inc. (미국)</td><td>웹 호스팅 및 서버 운영</td></tr><tr><td>Upstash, Inc. (미국)</td><td>회원·${CONFIG.coin}·주문·결제 기록 저장</td></tr><tr><td>Resend, Inc. (미국)</td><td>운영자 결제 알림 메일 발송</td></tr></table><p style="font-size:13px">카카오페이에는 결제에 필요한 주문번호, 상품명, 금액, 회원번호(가맹점 회원 식별용)만 전달하며 이름·생년월일은 전달하지 않습니다. 미국 업체에는 서비스 운영에 필요한 범위(카카오 회원번호, 닉네임, 주문·결제 기록, 7일짜리 공유 링크 정보)만 인터넷 전송으로 보관·처리되며, 회원 탈퇴 또는 보유 기간이 끝나면 지체 없이 삭제합니다.</p>
        <h3>5-1. 외부 AI·광고 도구</h3><p>회사는 사주 풀이에 외부 AI를 사용하지 않으며, 풀이는 미리 작성한 원고와 자체 계산으로 만듭니다. 광고·분석 도구(픽셀, 세션 녹화 등)를 사용하지 않으며, 앞으로 도입하더라도 출생 정보와 풀이 결과는 전송하지 않습니다.</p>
        <h3>6. 정보주체의 권리</h3><p>이용자는 언제든지 개인정보 열람·정정·삭제·처리정지를 요구할 수 있으며, 아래 책임자에게 이메일로 요청하면 지체 없이 조치합니다. 만 19세 미만 이용자의 법정대리인도 같은 권리를 행사할 수 있습니다.</p>
        <h3>7. 안전성 확보 조치</h3><p>전송 구간 암호화(HTTPS), 관리자 2단계 인증, 결제 비밀키의 서버 보관(화면에 노출하지 않음), 접근 권한 최소화, 공유 링크 만료, 개발·시험 시 가상 데이터 사용 등 필요한 조치를 합니다.</p>
        <h3>8. 개인정보 보호책임자</h3><p>책임자: ${b.ceo} (대표) · 이메일: ${b.email}${b.phone ? ` · 전화: ${b.phone}` : ''}</p>
        <h3>9. 변경</h3><p>본 방침이 변경되는 경우 시행일 7일 전부터 공지합니다. 본 방침은 ${b.since}부터 시행합니다.</p>`],
      refund: ['환불 정책', `
        <p>${B}은 ${CONFIG.coin}을 묶음으로 사서, 보고 싶은 풀이를 열 때마다 1개씩 쓰는 방식입니다. 「전자상거래 등에서의 소비자보호에 관한 법률」에 따라 아래 기준으로 환불합니다.</p>
        <h3>상품과 가격</h3><ul>${packList().map(p => `<li>${p.name} ${p.n}개: ${won(p.price)}</li>`).join('')}</ul><p>내 사주 전체 풀이, 커플 궁합, 재회운은 각각 1개입니다. 구매한 ${CONFIG.coin}의 유효기간은 구매일로부터 ${Math.round(CONFIG.coinDays / 365)}년이며, 각 풀이의 첫 장(또는 요약·점수)은 무료로 볼 수 있습니다.</p>
        
        
        <h3>전액 환불하는 경우 (기간과 상관없이)</h3><ul><li>결제는 되었으나 오류로 ${CONFIG.coin}이 들어오지 않거나, ${CONFIG.coin}을 썼는데 풀이가 열리지 않은 경우</li><li>같은 묶음이 중복 결제된 경우</li><li>풀이 내용이 화면에 안내한 구성(장 수·항목 등)과 다르게 제공된 경우 (그 사실을 안 날부터 30일 이내)</li><li>만 19세 미만 이용자가 법정대리인 동의 없이 결제하여 취소를 요청한 경우</li></ul>
        <h3>환불이 제한되는 경우</h3><ul><li>이미 ${CONFIG.coin}을 사용해 연 풀이 (그 풀이에 쓴 ${CONFIG.coin})</li><li>이용자가 생년월일·성별 등을 잘못 입력하여 생긴 결과</li><li>풀이 내용에 대한 주관적 만족도를 이유로 한 요청</li><li>이벤트·보상으로 무상 제공된 ${CONFIG.coin}</li></ul>
        <h3>신청 방법</h3><p>「${CONFIG.coin}」 화면 구매 내역의 「문의」 또는 이메일(${b.email})로 카카오 닉네임, 결제일시·금액, 주문번호, 환불 사유를 보내주세요. 영업일 기준 3일 이내에 회신합니다.</p>
        <h3>처리 방법과 기간</h3><ul><li>환불은 카카오페이 결제 취소(일부 환불은 부분 취소)로 처리하며, 환불한 만큼의 ${CONFIG.coin}은 회수합니다.</li><li>카카오페이머니: 취소 즉시 잔액으로 돌아갑니다.</li><li>카카오페이에 등록한 카드: 카드사 정책에 따라 영업일 기준 3~7일 안에 승인 취소됩니다.</li></ul>
        <h3>문의처</h3><p>${b.company} · 이메일 ${b.email}${b.phone ? ` · 전화 ${b.phone}` : ''}</p>
        <p>본 환불 정책은 ${b.since}부터 시행합니다.</p>`]
    };
    const [title, html] = docs[kind];
    view.innerHTML = `<div class="page"><h1 class="big-title" style="font-size:34px">${title}</h1><p class="big-sub">시행일 ${b.since}</p><div class="card legal">${html}</div><a class="btn dark" href="#/" style="text-align:center;text-decoration:none">메인으로</a></div>${footer()}`;
  }

  /* ===================== 라우터 ===================== */
  function route() {
    closeModal(); hideTip();
    const h = location.hash.replace(/^#\/?/, '').split('?')[0];
    const [p, arg] = h.split('/');
    window.scrollTo(0, 0);
    setTimeout(afterReturn, 0);
    switch (p) {
      case '': return pageHome();
      case 'saju': return pageSaju();
      case 'result': return pageResult(arg);
      case 'rank': return pageRank();
      case 'join': return pageJoin(arg);
      case 'couple': return pageCouple(arg);
      case 'cjoin': return pageCJoin(arg);
      case 'login': kakaoLogin(); location.hash = '#/box'; return;
      case 'add': return pageAdd(arg);
      case 'share': return pageShare(arg);
      case 'ask': return pageAsk();
      case 'today': return pageToday();
      case 'lotto': if (!CONFIG.lotto) { location.hash = '#/today'; return; } return pageLotto();
      case 'box': return pageBox();
      case 'coin': case 'orders': return pageCoin();
      case 'contact': return pageContact();
      case 'admin': return pageAdmin();
      case 'terms': case 'privacy': case 'refund': return legal(p);
      default: location.hash = '#/';
    }
  }
  window.addEventListener('hashchange', route);
  (async () => {
    try {
      const r = await fetch('/api/config', { credentials: 'same-origin' });
      const cfg = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
      if (cfg && cfg.server) { SRV = { cfg, me: null }; if (cfg.kakaoJsKey) CONFIG.kakao.jsKey = cfg.kakaoJsKey; if (cfg.email) CONFIG.biz.email = cfg.email;
        CONFIG.lotto = !!cfg.lotto; CONFIG.showPacks = true; /* 서버가 보일 묶음만 내려줌 */ if (cfg.packs) CONFIG.packs = cfg.packs; if (cfg.cost) CONFIG.cost = cfg.cost; if (cfg.coinDays) CONFIG.coinDays = cfg.coinDays; if (cfg.phone) CONFIG.biz.phone = cfg.phone; await srvRefresh(); }
    } catch (e) { /* 서버 없음 → 데모 모드 */ }
    route();
  })();
})();
