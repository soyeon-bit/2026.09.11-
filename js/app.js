(function () {
  'use strict';

  /* ===================== 설정 (운영 전 반드시 수정) ===================== */
  const CONFIG = {
    brand: '사주한잔',
    mascot: '범선생',
    coin: '엽전',
    unit: '닢',
    welcomeCoins: 1, // 첫 방문 선물(데모)
    packs: [
      // 1닢 4,900원 확정 / 3·5·10닢 가격은 임시값
      { name: '맛보기', n: 1, price: 4900 },
      { name: '실속 꾸러미', n: 3, price: 12900, pop: true },
      { name: '넉넉 꾸러미', n: 5, price: 19900 },
      { name: '듬뿍 꾸러미', n: 10, price: 34900 }
    ],
    biz: {
      company: '[상호명]', ceo: '[대표자명]', regNo: '[사업자등록번호]', mailOrder: '[통신판매업 신고번호]',
      address: '[사업장 주소(시·구까지만)]', email: 'contact@example.com', since: '2027년 1월 1일'
    }
  };

  /* ===================== 저장소 ===================== */
  const KEY = 'sajuhanjan.v1';
  const store = (() => {
    let s;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s) s = { coins: CONFIG.welcomeCoins, saved: [], temp: {}, unlocked: [], room: null, askDate: null, askLog: [], orders: [], user: null };
    return {
      get: () => s,
      set(fn) { fn(s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
    };
  })();

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = n => n.toLocaleString('ko-KR') + '원';
  const uid = () => Math.random().toString(36).slice(2, 10);
  const view = $('#view');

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
      top.innerHTML = `${logo()}<div class="pill"><a href="#/coin" style="display:flex;gap:6px;align-items:center;text-decoration:none">${IC.coin.replace('<svg', '<svg width="24" height="24"')}<span class="coin">${s.coins}${CONFIG.unit}</span></a><button id="menuBtn" aria-label="메뉴">${IC.menu}</button></div>`;
      $('#menuBtn').onclick = openMenu;
    } else {
      top.className = 'top center';
      top.innerHTML = `<button class="iconbtn left" aria-label="뒤로" onclick="history.length>1?history.back():location.hash='#/'">${IC.back}</button>${logo()}<a class="iconbtn right" href="#/" aria-label="홈">${IC.home.replace('<svg', '<svg width="26" height="26"')}</a>`;
    }
  }
  function tabbar(active) {
    const tabs = [['', '홈', IC.home], ['rank', '관계 지도', IC.star, true], ['saju', '사주풀이', IC.ball], ['box', '보관함', IC.box], ['coin', CONFIG.coin, IC.coin]];
    $('#tabbar').innerHTML = tabs.map(([r, l, ic, hot]) => `<a href="#/${r}" class="${active === r ? 'on' : ''}">${hot ? '<span class="hot">HOT</span>' : ''}${ic}<span>${l}</span></a>`).join('');
  }

  function openMenu() {
    const s = store.get();
    modal(`
      <h3>메뉴</h3>
      <div style="margin:14px 0">${s.user ? `<div class="item" style="cursor:default"><div class="ic">🙂</div><div class="t"><b>${esc(s.user.nick)}님</b><small>카카오 로그인(데모)</small></div><button class="btn ghost small" style="width:auto" id="logout">로그아웃</button></div>` : `<button class="kakao" id="kakaoLogin">💬 카카오로 시작하기</button>`}</div>
      ${[['#/saju', '🔮', '사주풀이'], ['#/rank', '⭐', '관계 지도'], ['#/ask', '🐯', `${CONFIG.mascot}에게 물어보기`], ['#/box', '🗂️', '보관함'], ['#/coin', '🪙', `${CONFIG.coin} 충전`], ['#/contact', '✉️', '문의하기'], ['#/terms', '📄', '이용약관'], ['#/privacy', '🔒', '개인정보처리방침'], ['#/refund', '↩️', '환불 정책']]
        .map(([h, e, t]) => `<a class="item" href="${h}" style="text-decoration:none"><div class="ic">${e}</div><div class="t"><b>${t}</b></div>${IC.chev}</a>`).join('')}
    `, m => {
      $$('a', m).forEach(a => a.addEventListener('click', closeModal));
      const k = $('#kakaoLogin', m); if (k) k.onclick = () => { closeModal(); kakaoLogin(); };
      const lo = $('#logout', m); if (lo) lo.onclick = () => { store.set(s => s.user = null); closeModal(); toast('로그아웃했어요'); route(); };
    });
  }

  function kakaoLogin() {
    // 실제 운영 시: Kakao JS SDK(Kakao.Auth.authorize) + 서버에서 토큰 검증으로 교체
    modal(`<h3>카카오 로그인</h3><p class="sub">지금은 데모 화면이에요. 실제 서비스에서는 카카오 계정으로 로그인한 뒤 사주와 ${CONFIG.coin}이 계정에 저장돼요.</p>
      <input class="input" id="nick" placeholder="닉네임" maxlength="12" style="margin:10px 0">
      <button class="kakao" id="go">💬 카카오로 계속하기 (데모)</button>`, m => {
      $('#go', m).onclick = () => {
        const nick = $('#nick', m).value.trim() || '손님';
        store.set(s => s.user = { nick, at: Date.now() });
        closeModal(); toast(`${nick}님 반가워요!`); route();
      };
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
  function birthForm(opts = {}) {
    const p = opts.preset || {};
    const nameLabel = opts.nameLabel || '이름';
    return `
      <form class="bf" autocomplete="off">
        <label class="label">${nameLabel}</label>
        <input class="input" name="name" maxlength="12" placeholder="${nameLabel} (별명도 괜찮아요)" value="${esc(p.name || '')}" required>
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
        <p class="muted" style="font-size:13px;margin:8px 4px 0">시간을 모르면 시주 없이 풀어드려요. 정확한 풀이엔 시간이 있으면 좋아요.</p>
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
      if (!data.name) return toast('이름을 적어주세요');
      if (!data.gender) return toast('성별을 골라주세요');
      if (!(data.y >= 1900 && data.y <= 2100) || !(data.m >= 1 && data.m <= 12) || !(data.d >= 1 && data.d <= 31)) return toast('생년월일을 다시 확인해주세요');
      if (data.hour !== null && !(data.hour >= 0 && data.hour <= 23)) return toast('시간은 0~23 사이로 적어주세요');
      if (data.calendar === 'solar') {
        const dt = new Date(data.y, data.m - 1, data.d);
        if (dt.getMonth() !== data.m - 1) return toast('없는 날짜예요');
      }
      let result;
      try { result = Saju.compute(data); } catch (err) { return toast(data.calendar === 'leap' ? '그 해에는 해당 윤달이 없어요' : '날짜를 계산할 수 없어요'); }
      onSubmit(data, result, f.save ? f.save.checked : false);
    });
  }

  // 사람마다 그 사람 일간 오행에 맞는 호랑이 (목 아기범 · 화 복숭범 · 토 누렁범 · 금 흰범 · 수 잿빛범 / 범이는 '나')
  const TIGER_EL = ['t6', 't4', 't3', 't2', 't5'];
  function tigerOf(p) {
    let el = 0;
    try { el = Saju.STEM_EL[Saju.compute(p).dayStem]; } catch (e) {}
    return `assets/tigers/face/${TIGER_EL[el]}.webp`;
  }
  function lines(t) { return String(t).replace(/([.!?,])\s+(?=\S)/g, '$1<br>'); } // 문장 끝과 쉼표 뒤마다 줄바꿈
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
        <span>${first ? `<b>${profileLabel(first)}</b><span class="muted">저장된 사주 바로 꺼내보기</span>` : `<b>저장된 사주가 없어요</b><span class="muted">하나 넣어두면 여기서 바로 꺼내 볼 수 있어요</span>`}</span>${IC.chev}
      </button>

      <section class="card hero-card">
        <div class="mascot">${mascot('smile', 'brush')}</div>
        <div class="txt"><h2>내 사주 보기</h2><p class="sub" style="font-size:18px;margin:0">성향, 연애, 일과 돈, 건강까지<br>8가지 주제로 풀어드려요</p></div>
        <div class="price-row"><span class="sub">전체 풀이 1${CONFIG.unit}</span><b>${won(CONFIG.packs[0].price)}</b></div>
        <a class="btn" href="#/saju" style="text-align:center;text-decoration:none">내 사주 보기</a>
      </section>

      <section class="card hero-card">
        <span class="tag">매일 무료</span>
        <div class="mascot" style="top:40px">${mascot('wink', 'fan')}</div>
        <div class="txt"><h2 style="margin-top:12px">${CONFIG.mascot}에게<br>무엇이든 물어보게</h2><p class="sub" style="font-size:17px;margin:0">궁금한 거 하나 적으면<br>사주로 결론부터 답해드려요</p></div>
        <a class="btn ${todayDone ? 'ghost' : ''}" href="#/ask" style="text-align:center;text-decoration:none;margin-top:20px">${todayDone ? '오늘 질문 다시 보기' : '무료 질문 1회'}</a>
      </section>

      <section class="card hero-card">
        <span class="tag red">HOT</span>
        <div class="mascot" style="top:40px">${mascot('smile', 'heart')}</div>
        <div class="txt"><h2 style="margin-top:12px">관계 지도</h2><p class="sub" style="font-size:17px;margin:0">내 사람들을 사주로 자리 매겨<br>그려보는 무료 관계 지도</p></div>
        <a class="btn dark" href="#/rank" style="text-align:center;text-decoration:none;margin-top:20px">${s.room ? '내 지도 보러 가기' : '지도 그리기'}</a>
      </section>
    </div>${footer()}`;
  }

  function footer() {
    const b = CONFIG.biz;
    return `<footer class="foot">
      <div class="links"><a href="#/terms">이용약관</a><a href="#/privacy"><b>개인정보처리방침</b></a><a href="#/refund">환불 정책</a><a href="#/contact">문의하기</a></div>
      <details><summary>사업자 정보</summary>
        <p>상호 ${b.company} · 대표 ${b.ceo}<br>사업자등록번호 ${b.regNo}<br>통신판매업 ${b.mailOrder}<br>${b.address}<br>${b.email}</p>
      </details>
      <p style="margin-top:10px">사주 풀이는 전통 명리학 기반의 참고·오락 콘텐츠예요.<br>© ${new Date().getFullYear()} ${CONFIG.brand}</p>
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
      ${birthForm({ save: true, saveDefault: true, submit: '사주 보러 가기' })}
    </div>`;
    $$('.chips .chip', view).forEach(c => c.onclick = () => location.hash = '#/result/' + c.dataset.id);
    bindBirthForm(view, (data, res, save) => {
      const id = uid();
      const p = { id, ...data, at: Date.now() };
      store.set(s => { if (save) s.saved.unshift(p); else s.temp[id] = p; });
      location.hash = '#/result/' + id;
    });
  }

  /* ===================== 결과 ===================== */
  function elClass(i) { return 'c-' + Saju.EL_KEY[i]; }
  function pageResult(id) {
    header('sub'); tabbar('saju');
    const p = findProfile(id);
    if (!p) { view.innerHTML = `<div class="page empty">사주를 찾을 수 없어요.<br><br><a class="btn" href="#/saju">새로 입력하기</a></div>`; return; }
    const r = Saju.compute(p);
    const s = store.get();
    const unlocked = s.unlocked.includes(id);
    const hl = Saju.headline(r);
    const type = Saju.typeOf(r);
    const colors = ['var(--wood)', 'var(--fire)', 'var(--earth)', 'var(--metal)', 'var(--water)'];
    const maxC = Math.max(4, ...r.counts);
    const nowDy = r.daYun.find(d => r.age >= d.start && r.age <= d.end);
    const topics = Saju.topics(r);

    view.innerHTML = `<div class="page">
      <h1 class="big-title voice">${esc(p.name)} 님 사주일세</h1>
      <p class="big-sub">${CONFIG.mascot}이 풀어드려요 · 양력 ${r.solarStr} · 음력 ${r.lunarStr}${r.hasTime ? ` · ${String(p.hour).padStart(2, '0')}:${String(p.minute || 0).padStart(2, '0')}` : ''}</p>

      <div class="quote"><div class="qh">${CONFIG.mascot}이 딱 보니께</div>${lines(hl.main)}</div>
      <p class="center" style="margin:14px 0 0;font-size:20px">${type.em} <b class="hand" style="font-size:28px">${type.name}</b></p>
      <p class="center hand" style="color:var(--accent);font-size:20px;margin:0">${type.line}</p>

      <h3 class="section-title"><span class="em">🪷</span>사주표</h3>
      <p class="muted" style="font-size:14px;margin:0 0 4px">💡 점선 친 글자를 누르면 뜻이 나와요.</p>
      ${r.hasTime ? '' : '<p class="muted" style="font-size:13px;margin:0 0 10px">시간을 모르면 시주는 계산하지 않아요.</p>'}
      <div class="pillars">
        ${r.pillars.map(pp => `<div class="ph"><span class="dot" data-tip="${esc(Saju.PILLAR_DESC[pp.label])}">${pp.label}</span></div>`).join('')}
        ${r.pillars.map(pp => pp.unknown ? `<div class="cell unknown"><div class="hz">?</div></div>` : cellHtml(pp.stem)).join('')}
        ${r.pillars.map(pp => pp.unknown ? `<div class="cell unknown"><div>시간<br>미상</div></div>` : cellHtml(pp.branch)).join('')}
      </div>

      <h3 class="section-title"><span class="em">🌿</span>오행 균형</h3>
      ${r.counts.map((c, i) => `<div class="bar"><span class="dot" data-tip="${esc(Saju.EL_DESC[i])}">${Saju.EL[i]}</span><div class="track"><div class="fill" style="width:0;background:${colors[i]}" data-w="${(c / maxC) * 100}"></div></div><span>${c}</span></div>`).join('')}

      <h3 class="section-title"><span class="em">⭐</span>용신·기신, 운 좌표</h3>
      <p class="sub"><b class="hand" style="font-size:20px">${r.strength}</b> · 핵심 용신은 ${Saju.EL[r.core]}(${Saju.EL_NAME[r.core]}) — ${r.johu !== null ? '태어난 계절에 꼭 필요한 기운이라,' : '사주의 균형을 잡아주는 기운이라,'} 이 오행이 들어오면 일이 잘 풀려요.</p>
      <div class="yk">
        <div class="box good"><h4>⊕ 용신 (도움)</h4><div class="v">${r.yong.map(i => `${Saju.EL[i]}(${Saju.EL_NAME[i]})`).join(' / ')}</div><p>이 오행 운이 들어오면 잘 풀리는 시기예요.</p></div>
        <div class="box bad"><h4>⊖ 기신 (조심)</h4><div class="v">${r.gi.map(i => `${Saju.EL[i]}(${Saju.EL_NAME[i]})`).join(' / ')}</div><p>이 오행 운이 강할 때는 한 발 물러서요.</p></div>
      </div>

      <h3 class="section-title"><span class="em">🛤️</span>대운, 10년 단위 흐름</h3>
      <p class="sub">현재 만 <b style="color:var(--accent)">${r.manAge}세</b>${nowDy ? ` · ${nowDy.ko} 대운 (${nowDy.start}~${nowDy.end}세)` : ''}</p>
      <div class="grid4">${r.daYun.map(d => `<div class="dy ${d === nowDy ? 'now' : ''}"><small>${d === nowDy ? '지금 ' : ''}${d.start}~${d.end}세</small><b>${d.ko}</b></div>`).join('')}</div>
      <p class="muted" style="font-size:13px">${r.forward ? '순행' : '역행'} · 실제 절기 시각 기준 · 나이는 한국식 세는나이</p>

      <h3 class="section-title"><span class="em">📜</span>8가지 주제 풀이</h3>
      ${unlocked ? '' : `<div class="card line center"><p class="hand" style="font-size:22px;margin:0 0 6px">전체 풀이는 1${CONFIG.unit}이면 열려요</p><p class="muted" style="margin:0 0 14px">지금 ${s.coins}${CONFIG.unit} 있어요 · 한 번 열면 계속 다시 볼 수 있어요</p><button class="btn" id="unlock">${s.coins > 0 ? `1${CONFIG.unit} 내고 전체 풀이 보기` : `${CONFIG.coin} 충전하러 가기`}</button></div>`}
      ${topics.map((t, i) => `<details class="topic" ${unlocked && i === 0 ? 'open' : ''} ${unlocked ? '' : 'data-lock="1"'}>
        <summary><span style="font-size:24px">${t.em}</span>${t.title}<span class="chev">${IC.down}</span></summary>
        <div class="body ${unlocked ? '' : 'locked'}"><div class="hl">${t.hl}</div>${t.ps.map(x => `<p>${x}</p>`).join('')}</div>
      </details>`).join('')}

      <div class="grid2" style="margin-top:26px">
        <button class="btn ghost" id="saveBtn">${s.saved.some(x => x.id === id) ? '보관함에 있어요 ✓' : '보관함에 저장'}</button>
        <button class="btn ghost" id="shareBtn">링크 복사</button>
      </div>
      <a class="btn dark" href="#/" style="text-align:center;text-decoration:none;margin-top:12px">메인으로</a>
    </div>`;

    requestAnimationFrame(() => $$('.fill', view).forEach(f => f.style.width = f.dataset.w + '%'));
    bindTips(view);
    $$('details[data-lock]', view).forEach(d => d.addEventListener('toggle', () => { if (d.open) { d.open = false; unlockFlow(id); } }));
    const ub = $('#unlock'); if (ub) ub.onclick = () => unlockFlow(id);
    $('#saveBtn').onclick = () => {
      store.set(s => { if (!s.saved.some(x => x.id === id)) { s.saved.unshift({ ...p }); delete s.temp[id]; } });
      toast('보관함에 저장했어요'); $('#saveBtn').textContent = '보관함에 있어요 ✓';
    };
    $('#shareBtn').onclick = () => copyLink(`${location.origin}${location.pathname}#/share/${encodeProfile(p)}`);
  }

  function cellHtml(x) {
    return `<div class="cell ${elClass(x.el)}"><span class="el">${Saju.EL[x.el]}</span><div class="hz">${x.hz}</div><div class="ko"><span class="dot" data-tip="${esc(Saju.EL_DESC[x.el])}">${x.ko}</span></div><div class="tg"><span class="dot" data-tip="${esc(Saju.TG_DESC[x.tg] || '')}">${x.tg}</span></div></div>`;
  }

  function unlockFlow(id) {
    const s = store.get();
    if (s.coins <= 0) { toast(`${CONFIG.coin}이 부족해요`); location.hash = '#/coin'; return; }
    modal(`<h3>전체 풀이 열기</h3><p class="sub">1${CONFIG.unit}을 쓰고 8가지 주제 풀이를 모두 열어요.<br>남은 ${CONFIG.coin}: ${s.coins}${CONFIG.unit} → ${s.coins - 1}${CONFIG.unit}</p>
      <button class="btn" id="ok" style="margin-top:14px">1${CONFIG.unit} 쓰고 열기</button><button class="btn ghost" id="no" style="margin-top:10px">다음에 할게요</button>`, m => {
      $('#no', m).onclick = closeModal;
      $('#ok', m).onclick = () => { store.set(s => { s.coins--; s.unlocked.push(id); }); closeModal(); toast('전체 풀이가 열렸어요!'); route(); };
    });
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
  function copyLink(url) {
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('링크를 복사했어요'), () => prompt('아래 링크를 복사하세요', url));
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
          svg += `<g class="pin" data-pid="${x.p.id}"><circle cx="${px}" cy="${py - 9}" r="15" fill="#fffaf2"/><image href="${tigerOf(x.p)}" x="${px - 14}" y="${py - 23}" width="28" height="28" style="clip-path:circle(50%)"/><text x="${px}" y="${py + 15}" class="mg-n">${esc(nm)}</text><text x="${px}" y="${py + 28}" class="mg-sc">${x.c.score}점</text></g>`;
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
        ${birthForm({ nameLabel: '내 이름', submit: '내 관계 지도 만들기' })}
        <p class="notice">지도는 이 기기에만 저장돼요. 친구에게 링크를 보내 함께 채울 수 있어요.</p>
      </div>`;
      bindBirthForm(view, data => {
        store.set(s => s.room = { me: { id: uid(), ...data }, people: [], at: Date.now() });
        route();
      });
      return;
    }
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
      ${ranked.length ? `<div class="grid2" style="margin-top:10px">
        <button class="btn ghost" id="saveMap">🖼️ 이미지 저장</button>
        <button class="btn kakao" id="shareMap">💬 카톡으로 공유</button>
      </div>` : ''}

      ${ranked.length ? `<div class="quote left" style="margin-top:20px"><div class="who">${CONFIG.mascot}의 지도 풀이</div>${
        lines(emptyG.length ? `지금 자네 곁엔 ${emptyG.map(g => `<b>${g.name}</b>`).join(', ')} 자리가 비어 있구먼. ${emptyG[0].sub} 사람을 한 명쯤 곁에 두면 균형이 잡힌다네.` : '다섯 자리가 다 찼구먼! 사람 복이 고루 갖춰진 사람일세.')
      }<br><br>${lines(`궁합 1등은 <b>${esc(ranked[0].p.name)}</b>, ${ranked[0].c.score}점으로 ${ranked[0].g.name} 자리에 있구먼.`)}</div>` : ''}

      <h3 class="section-title"><span class="em">🧭</span>다섯 자리 뜻</h3>
      ${groups.map(g => `<div class="item" style="cursor:default;align-items:flex-start"><div class="ic gt" style="border-color:${EL_COLOR[gEl(g)]}"><img src="assets/tigers/face/${TIGER_EL[gEl(g)]}.webp" alt=""><span style="background:${EL_COLOR[gEl(g)]}">${g.tg}</span></div><div class="t"><b>${g.name} · ${g.sub} 사람 <span class="muted" style="font-weight:400">(${Saju.EL_NAME[gEl(g)]} 기운)</span></b><small style="display:block;margin-top:2px;color:var(--ink-2)">${g.desc}</small>${g.people.length ? `<small style="display:block;margin-top:4px;color:var(--accent-ink)">${g.people.map(x => esc(x.p.name)).join(', ')}</small>` : ''}</div></div>`).join('')}

      <h3 class="section-title"><span class="em">🏆</span>궁합 랭킹</h3>
      ${ranked.length ? ranked.map((x, i) => `<div class="rank ${i === 0 ? 'top1' : ''}" data-pid="${x.p.id}">
          <span class="n">${i + 1}</span>
          <img class="av" src="${tigerOf(x.p)}" alt=""><div class="who"><b>${esc(x.p.name)}</b> <span class="muted" style="font-size:13px">${x.g.name} 자리 · ${x.p.y}</span><small>${x.c.label}${x.c.notes[0] ? ' · ' + x.c.notes[0] : ''}</small></div>
          <span class="sc">${x.c.score}</span>
          <button class="del" data-id="${x.p.id}" aria-label="삭제">✕</button>
        </div>`).join('') : `<div class="empty">아직 지도에 아무도 없어요.<br>사람을 추가하거나 친구에게 링크를 보내보세요.</div>`}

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
    const addPerson = () => modal(`<h3>지도에 사람 추가</h3><p class="sub" style="margin:0">사주를 보고 알맞은 자리에 앉혀드려요.</p>${birthForm({ submit: '궁합 보고 자리 정하기' })}`, m => bindBirthForm(m, data => {
      const g = Saju.relGroup(r, Saju.compute(data));
      store.set(s => s.room.people.push({ id: uid(), ...data })); closeModal(); toast(`${data.name}님은 「${g.name}」 자리예요`); route();
    }));
    const mapBtn = (id, share) => { const b = $(id, view); if (b) b.onclick = () => saveMapImage(me, share); };
    mapBtn('#saveMap', false); mapBtn('#shareMap', true);
    $$('.relmap [data-pid]', view).forEach(el => el.addEventListener('click', () => showCompat(me, byId(el.dataset.pid))));
    $$('.relmap .slot:not([data-pid]), .relmap .mg-empty', view).forEach(el => el.addEventListener('click', addPerson));
    $$('.rank .del', view).forEach(b => b.onclick = () => { store.set(s => s.room.people = s.room.people.filter(p => p.id !== b.dataset.id)); route(); });
    $$('.rank', view).forEach(el => el.addEventListener('click', e => { if (!e.target.closest('.del')) showCompat(me, byId(el.dataset.pid)); }));
    $('#addP').onclick = addPerson;
    $('#invite').onclick = () => copyLink(`${location.origin}${location.pathname}#/join/${encodeProfile(me)}`);
    $('#resetRoom').onclick = () => ask('지금 지도를 지우고 새로 만들까요?', () => { store.set(s => s.room = null); route(); });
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
      if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `${me.name}의 관계 지도`, text: `${CONFIG.brand}에서 그린 내 관계 지도` });
        return;
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(share ? '이미지를 저장했어요. 카톡에 올려 공유해보세요!' : '관계 지도 이미지를 저장했어요');
    } catch (e) { if (!e || e.name !== 'AbortError') toast('이미지를 만들지 못했어요'); }
  }

  function showCompat(me, x) {
    modal(`<h3>${esc(me.name)} ♥ ${esc(x.p.name)}</h3>
      <p class="sub" style="margin:2px 0 0">${esc(x.p.name)}님은 내 지도의 <b>「${x.g.name}」</b> 자리 · ${x.g.sub} 사람</p>
      <p class="center" style="margin:8px 0 0"><span class="hand" style="font-size:56px;font-weight:700;color:var(--accent)">${x.c.score}</span><span class="hand" style="font-size:24px">점</span></p>
      <p class="center hand" style="font-size:24px;margin:0 0 12px">${x.c.label}</p>
      <div class="manual">${x.c.notes.length ? x.c.notes.map(n => `<div class="mi" style="grid-template-columns:24px 1fr"><span>·</span><span class="v">${n}</span></div>`).join('') : '<p class="sub">특별히 부딪히거나 끌리는 요소 없이 무난한 사이예요.</p>'}</div>
      <p class="sub" style="font-size:14px;margin-top:12px">${x.g.desc}</p>
      <p class="notice">궁합 점수는 명리학 기반 참고용 재미 콘텐츠예요.</p>
      <button class="btn" id="cl" style="margin-top:14px">닫기</button>`, m => $('#cl', m).onclick = closeModal);
  }

  function pageJoin(code) {
    header('sub'); tabbar('rank');
    const host = decodeProfile(code);
    if (!host) { view.innerHTML = `<div class="page empty">초대 링크가 올바르지 않아요.</div>`; return; }
    view.innerHTML = `<div class="page">
      <div class="speech-wrap"><p class="speech">${esc(host.name)}님이\n자네와 궁합을 보고 싶다네</p></div>
      <div class="mascot-wrap">${mascot('wink', 'heart')}</div>
      ${birthForm({ submit: '내 궁합 점수 보기' })}
      <p class="notice">입력한 정보는 이 기기에서만 계산돼요.</p>
    </div>`;
    bindBirthForm(view, data => {
      const c = Saju.compat(Saju.compute(host), Saju.compute(data));
      const t = Saju.typeOf(Saju.compute(data));
      view.innerHTML = `<div class="page center">
        <div class="mascot-wrap">${mascot('smile', 'heart')}</div>
        <h1 class="big-title">${esc(host.name)} ♥ ${esc(data.name)}</h1>
        <p><span class="hand" style="font-size:72px;font-weight:700;color:var(--accent)">${c.score}</span><span class="hand" style="font-size:28px">점</span></p>
        <p class="hand" style="font-size:28px;margin-top:0">${c.label}</p>
        <div class="manual" style="text-align:left">${c.notes.map(n => `<p class="hand" style="font-size:20px;margin:4px 0">· ${n}</p>`).join('') || '<p>무난하게 잘 지낼 사이예요.</p>'}</div>
        <p style="margin-top:18px">${esc(data.name)}님은 ${t.em} <b>${t.name}</b></p>
        <a class="btn" href="#/rank" style="text-decoration:none;margin-top:10px">나도 관계 지도 만들기</a>
      </div>`;
    });
  }

  function pageShare(code) {
    const p = decodeProfile(code);
    if (!p) { location.hash = '#/'; return; }
    const id = 'share-' + code.slice(0, 16);
    store.set(s => s.temp[id] = { id, ...p });
    pageResult(id);
  }

  /* ===================== 무료 질문 ===================== */
  function pageAsk() {
    header('sub'); tabbar('');
    const s = store.get();
    const todayKey = new Date().toDateString();
    const done = s.askDate === todayKey;
    const last = s.askLog[0];
    view.innerHTML = `<div class="page">
      <div class="speech-wrap"><p class="speech">뭐든 물어보게,\n결론부터 말해주지</p></div>
      <div class="mascot-wrap">${mascot('wink', 'fan')}</div>
      ${s.saved.length ? `<label class="label">누구의 사주로 볼까요?</label>
        <select class="select" id="who">${s.saved.map(p => `<option value="${p.id}">${esc(p.name)} (${p.y}.${p.m}.${p.d})</option>`).join('')}</select>
        <label class="label">질문</label>
        <textarea class="input" id="q" maxlength="100" placeholder="예) 이번 달에 이직 준비 시작해도 될까요?" ${done ? 'disabled' : ''}></textarea>
        <button class="btn" id="ask" style="margin-top:14px" ${done ? 'disabled' : ''}>${done ? '오늘 무료 질문을 썼어요 · 내일 또 오게' : '무료로 물어보기'}</button>`
      : `<div class="card line center"><p>먼저 사주를 하나 저장해주세요.<br>그 사주로 질문에 답해드려요.</p><a class="btn" href="#/saju" style="text-decoration:none">사주 입력하러 가기</a></div>`}
      <div id="ans">${last && done ? answerHtml(last) : ''}</div>
      ${s.askLog.length > 1 ? `<h3 class="section-title" style="font-size:24px">지난 질문</h3>${s.askLog.slice(done ? 1 : 0, 6).map(a => `<div class="card line" style="padding:16px"><small class="muted">${a.date} · ${esc(a.name)}</small><p style="margin:4px 0"><b>Q. ${esc(a.q)}</b></p><span class="verdict ${a.v}" style="font-size:18px">${a.verdict}</span></div>`).join('')}` : ''}
    </div>`;
    const btn = $('#ask');
    if (btn) btn.onclick = () => {
      const q = $('#q').value.trim();
      if (q.length < 3) return toast('질문을 조금 더 적어주세요');
      const p = findProfile($('#who').value);
      const a = Saju.askAnswer(Saju.compute(p), q, new Date());
      const rec = { ...a, q, name: p.name, date: new Date().toLocaleDateString('ko-KR') };
      store.set(s => { s.askDate = todayKey; s.askLog.unshift(rec); s.askLog = s.askLog.slice(0, 20); });
      route();
    };
  }
  function answerHtml(a) {
    return `<div class="quote left answer"><div class="who">${CONFIG.mascot}의 답</div><p style="margin:0 0 6px;font-size:18px;color:var(--ink-2)">Q. ${esc(a.q)}</p><span class="verdict ${a.v}">${a.verdict}</span><div>${lines(a.text)}</div></div>`;
  }

  /* ===================== 보관함 ===================== */
  function pageBox() {
    header('sub'); tabbar('box');
    const s = store.get();
    view.innerHTML = `<div class="page">
      <h1 class="big-title">보관함</h1>
      <p class="big-sub">저장한 사주가 이름별로 모여 있어요</p>
      ${s.saved.length ? s.saved.map(p => `<div class="item" data-id="${p.id}"><div class="ic">${p.gender === 'F' ? '👩' : '👨'}</div><div class="t"><b>${esc(p.name)}</b><small>${p.calendar === 'solar' ? '양력' : '음력'} ${p.y}.${p.m}.${p.d}${p.hour !== null ? ` ${p.hour}시` : ''} · ${s.unlocked.includes(p.id) ? '전체 풀이 열림' : '기본 풀이'}</small></div><button class="del btn ghost small" style="width:auto;padding:8px 12px" data-del="${p.id}">삭제</button></div>`).join('')
      : `<div class="empty"><div class="mascot-wrap">${mascot('sleepy', 'zzz')}</div>아직 저장된 사주가 없어요.<br><br><a class="btn" href="#/saju" style="text-decoration:none">사주 입력하러 가기</a></div>`}
      ${s.orders.length ? `<h3 class="section-title" style="font-size:24px">충전 내역</h3>${s.orders.map(o => `<div class="row between" style="padding:8px 4px;border-bottom:1px solid var(--line)"><span>${o.date} · ${o.name}</span><b>${won(o.price)}</b></div>`).join('')}` : ''}
    </div>`;
    $$('.item', view).forEach(el => el.addEventListener('click', e => {
      if (e.target.dataset.del) {
        const id = e.target.dataset.del; ask('이 사주를 삭제할까요?', () => { store.set(s => { s.saved = s.saved.filter(x => x.id !== id); }); route(); });
        return;
      }
      location.hash = '#/result/' + el.dataset.id;
    }));
  }

  /* ===================== 충전 ===================== */
  function pageCoin() {
    header('sub'); tabbar('coin');
    const base = CONFIG.packs[0].price;
    view.innerHTML = `<div class="page">
      <div class="bigcoin-wrap"><img class="bigcoin" src="assets/coin/coin.png" alt="${CONFIG.coin}"></div>
      <h1 class="big-title">${CONFIG.mascot}에게 ${CONFIG.coin} 주기</h1>
      <p class="big-sub">${CONFIG.unit} 하나로 풀이 한 번. 어떤 메뉴든 자유롭게.</p>
      <p class="wallet">지금 지갑 ${store.get().coins}${CONFIG.unit}</p>
      <div class="grid2">${CONFIG.packs.map((p, i) => {
        const per = Math.round(p.price / p.n / 10) * 10;
        const dc = Math.round((1 - p.price / (base * p.n)) * 100);
        return `<div class="pack ${p.pop ? 'pop' : ''}">${p.pop ? '<span class="tag badge hand" style="font-size:16px">인기</span>' : ''}
          <div class="nm">${p.name}</div><img class="cimg${p.n >= 10 ? ' pouch' : ''}" src="assets/coin/c${p.n}.webp" alt="" loading="lazy"><div class="ct">${p.n}${CONFIG.unit}</div><div class="pr">${won(p.price)}</div>
          <div class="dc">${dc > 0 ? dc + '% 할인' : ''}</div><div class="per">${CONFIG.unit}당 ${won(per)}</div>
          <button class="btn small ${p.pop ? '' : 'dark'}" data-i="${i}">구매하기</button></div>`;
      }).join('')}</div>
      <h3 class="section-title" style="font-size:26px">${CONFIG.coin}으로 풀어볼 수 있는 메뉴</h3>
      ${[['🔮', '내 사주 전체 풀이', '성향·연애·일과 돈·건강·관계·적성·신년운세·한마디'], ['🎊', '신년운세', '전체 풀이에 포함'], ['⭐', '관계 지도', '무료'], ['🐯', `${CONFIG.mascot}에게 질문`, '하루 1회 무료']]
        .map(([e, t, d]) => `<div class="item" style="cursor:default"><div class="ic">${e}</div><div class="t"><b>${t}</b><small>${d}</small></div></div>`).join('')}
      <p class="notice">충전한 ${CONFIG.coin}은 이 기기/계정에 보관돼요.</p>
    </div>`;
    $$('.pack button', view).forEach(b => b.onclick = () => checkout(CONFIG.packs[+b.dataset.i]));
  }

  function checkout(pack) {
    modal(`<h3>${pack.name} · ${pack.n}${CONFIG.unit}</h3>
      <p class="row between" style="margin:6px 0"><span class="sub">결제 금액</span><b style="font-size:22px">${won(pack.price)}</b></p>
      <div class="agree">
        <label><input type="checkbox" id="all"> 전체 동의</label>
        <label><input type="checkbox" class="ag"> [필수] 이용약관 동의 <a href="#/terms" target="_blank">보기</a></label>
        <label><input type="checkbox" class="ag"> [필수] 개인정보 수집·이용 동의 <a href="#/privacy" target="_blank">보기</a></label>
        <label><input type="checkbox" class="ag"> [필수] 환불 정책 확인 <a href="#/refund" target="_blank">보기</a></label>
      </div>
      <p class="muted" style="font-size:13px">디지털 콘텐츠 특성상 풀이를 연 뒤에는 청약철회가 제한될 수 있어요.</p>
      <button class="btn" id="pay" disabled style="background:#fee500;color:#191600">카카오페이로 결제하기</button>
      <p class="notice">⚠️ 데모 모드: 실제 결제 없이 ${CONFIG.coin}이 충전돼요.<br>운영 시 카카오페이 결제 API(서버) 연동이 필요해요.</p>`, m => {
      const all = $('#all', m), ags = $$('.ag', m), pay = $('#pay', m);
      const sync = () => { pay.disabled = !ags.every(a => a.checked); all.checked = ags.every(a => a.checked); };
      all.onchange = () => { ags.forEach(a => a.checked = all.checked); sync(); };
      ags.forEach(a => a.onchange = sync);
      pay.onclick = () => {
        store.set(s => { s.coins += pack.n; s.orders.unshift({ name: pack.name, price: pack.price, n: pack.n, date: new Date().toLocaleDateString('ko-KR') }); });
        closeModal(); route(); payFx(pack.n);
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
        h += `<img class="c" src="assets/coin/coin.png" alt="" style="width:${46 + (i % 3) * 8}px;left:${10 + (i * 53) % 230}px;--y:${150 + (i * 37) % 70}px;animation-delay:${d.toFixed(2)}s;rotate:${(i * 47) % 60 - 30}deg">`;
      }
      for (let i = 0; i < 10; i++) h += `<i class="sp" style="left:${20 + i * 27}px;top:${60 + (i % 4) * 30}px;animation-delay:${(.9 + i * .05).toFixed(2)}s"></i>`;
    } else {
      const pos = [[118, 196], [70, 200], [166, 200], [94, 160], [142, 160]];
      pos.slice(0, Math.min(n, 5)).forEach(([x, y], i) => { const d = i * .18; lands.push(d + .68); h += `<img class="c" src="assets/coin/coin.png" alt="" style="left:${x}px;--y:${y}px;animation-delay:${d.toFixed(2)}s">`; });
    }
    const end = Math.max(...lands) + .3;
    const msg = big ? `${n}${CONFIG.unit}이라니, 두둑하구먼!` : `${CONFIG.coin} ${n}${CONFIG.unit} 받았네!`;
    const f = document.createElement('div');
    f.className = 'payfx';
    f.innerHTML = `<div class="card" role="dialog" aria-label="충전 완료">${h}
      <div class="msg" style="animation-delay:${end.toFixed(2)}s">${msg}</div>
      <div class="sub" style="animation-delay:${(end + .2).toFixed(2)}s">지갑 ${coins}${CONFIG.unit} · 고맙네, 잘 쓰겠네</div>
      <button class="btn ok" style="animation-delay:${(end + .4).toFixed(2)}s">풀이 보러 가기</button></div>`;
    document.body.appendChild(f);
    lands.forEach(t => jingle(t));
    const close = go => { f.remove(); if (go) { const s = store.get(); location.hash = s.saved[0] ? '#/result/' + s.saved[0].id : '#/saju'; } };
    $('.ok', f).onclick = () => close(true);
    f.onclick = e => { if (e.target === f) close(false); };
    window.addEventListener('hashchange', () => f.remove(), { once: true });
  }

  /* ===================== 문의 ===================== */
  function pageContact() {
    header('sub'); tabbar('');
    const cats = [
      ['⚠️', '오류 문의', '풀이가 안 떴나요?', '결제는 됐는데 풀이가 안 보이면 결제일시·금액과 함께 알려주세요.'],
      ['💬', '피드백', '이렇게 바뀌면 좋겠어요', '불편했던 점, 있었으면 하는 기능을 편하게 적어주세요.'],
      ['⭐', '리뷰 남기기', `${CONFIG.mascot} 어땠나요?`, '풀이가 얼마나 맞았는지, 좋았던 점을 들려주세요.'],
      ['🔄', '환불 요청', `${CONFIG.coin} 환불하고 싶어요`, '결제 계정, 결제일시·금액, 결제 수단, 환불 사유를 적어주세요.']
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
          <textarea class="input" name="msg" placeholder="내용을 적어주세요" required style="margin-top:10px"></textarea>
          <button class="btn" style="margin-top:12px">보내기</button>
        </form>
        <p class="notice">메일 앱이 열리지 않으면 ${CONFIG.biz.email} 로 보내주세요.</p>`, m => {
        $('#cf', m).onsubmit = ev => {
          ev.preventDefault();
          const f = ev.target;
          const body = `문의 유형: ${t}\n회신 이메일: ${f.email.value}\n\n${f.msg.value}`;
          location.href = `mailto:${CONFIG.biz.email}?subject=${encodeURIComponent(`[${CONFIG.brand}] ${t}`)}&body=${encodeURIComponent(body)}`;
          closeModal(); toast('메일 앱으로 연결할게요');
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
        <h3>제2조 (정의)</h3><ol><li>"서비스"란 회사가 제공하는 사주 풀이 콘텐츠와 관계 지도(궁합) 등 관련 기능을 말합니다.</li><li>"이용자"란 본 약관에 따라 서비스를 이용하는 자를 말합니다.</li><li>"${CONFIG.coin}"이란 유료 콘텐츠 이용을 위해 구매하는 서비스 내 이용권을 말합니다.</li><li>"콘텐츠"란 서비스가 생성하는 사주 풀이 결과물을 말합니다.</li></ol>
        <h3>제3조 (약관의 효력 및 변경)</h3><p>본 약관은 서비스 화면에 게시함으로써 효력이 발생합니다. 회사는 관련 법령을 위배하지 않는 범위에서 약관을 변경할 수 있으며, 변경 시 시행일 7일 전부터 서비스 내 공지합니다.</p>
        <h3>제4조 (서비스의 제공)</h3><p>회사는 사주 풀이, 신년운세, 관계 지도(궁합 점수), 일일 질문 등의 서비스를 제공합니다. 서비스는 연중무휴 24시간 제공을 원칙으로 하되 점검·장애·천재지변 등으로 일시 중단될 수 있습니다.</p>
        <h3>제5조 (이용자의 의무)</h3><p>이용자는 타인의 개인정보를 도용하거나 동의 없이 입력해서는 안 되며, 콘텐츠를 영리 목적으로 무단 복제·배포하거나 서비스 운영을 방해해서는 안 됩니다.</p>
        <h3>제6조 (결제 및 환불)</h3><p>유료 서비스의 결제 방법과 환불 조건·절차는 별도의 환불 정책에 따릅니다.</p>
        <h3>제7조 (콘텐츠의 성격 및 면책)</h3><p>서비스가 제공하는 사주 풀이는 전통 명리학 기반의 참고·오락 목적 콘텐츠이며, 의학·법률·재무·진로 등 전문 분야의 조언을 대체하지 않습니다. 회사의 귀책사유로 인한 손해에 대해서는 관계 법령에 따른 책임을 부담합니다.</p>
        <h3>제8조 (저작권)</h3><p>콘텐츠의 저작권은 회사에 귀속되며, 이용자는 본인이 받은 풀이를 비영리 개인적 용도로 활용·공유할 수 있습니다.</p>
        <h3>제9조 (분쟁 해결)</h3><p>본 약관에 명시되지 않은 사항은 관련 법령 및 일반 상관례에 따릅니다.</p>
        <h3>제10조 (사업자 정보)</h3><p>상호 ${b.company} · 대표자 ${b.ceo} · 사업자등록번호 ${b.regNo} · 통신판매업신고 ${b.mailOrder} · 이메일 ${b.email}</p>
        <p>부칙. 본 약관은 ${b.since}부터 시행합니다.</p>`],
      privacy: ['개인정보처리방침', `
        <p>${b.company}(이하 "회사")는 「개인정보 보호법」을 준수하며 이용자의 개인정보를 안전하게 처리하기 위해 다음과 같이 개인정보처리방침을 수립·공개합니다.</p>
        <h3>1. 수집 항목 및 방법</h3><ul><li>필수: 이름(또는 별명), 성별, 생년월일, 양력/음력 구분</li><li>선택: 출생 시각</li><li>카카오 로그인 시: 카카오 회원번호, 프로필 닉네임</li><li>결제 시: 결제 금액, 결제 일시, 주문번호 (결제 수단 정보는 결제대행사가 직접 처리)</li><li>자동 수집: 접속 로그, 쿠키, 서비스 이용 기록</li></ul>
        <p>관계 지도에 다른 사람의 정보를 입력하는 경우 그 사람의 동의를 받은 뒤 입력해주세요.</p>
        <h3>2. 이용 목적</h3><ul><li>사주 풀이 및 궁합 콘텐츠 생성·제공</li><li>유료 서비스 결제 처리 및 환불</li><li>고객 문의 응대, 서비스 개선 및 통계</li></ul>
        <h3>3. 보유 및 이용 기간</h3><ul><li>계약·청약철회 기록, 대금 결제 기록: 5년 (전자상거래법)</li><li>소비자 불만·분쟁 처리 기록: 3년 (전자상거래법)</li><li>접속 로그: 3개월 (통신비밀보호법)</li><li>사주 입력 정보: 이용자가 삭제하거나 탈퇴하면 지체 없이 파기</li></ul>
        <h3>4. 제3자 제공</h3><p>회사는 이용자의 동의, 법령상 요구, 결제 처리에 필요한 최소 정보 제공 외에는 개인정보를 외부에 제공하지 않습니다.</p>
        <h3>5. 처리 위탁</h3><table><tr><th>수탁업체</th><th>위탁 업무</th></tr><tr><td>[호스팅 업체]</td><td>웹 호스팅 및 인프라</td></tr><tr><td>카카오페이 주식회사</td><td>결제 처리</td></tr><tr><td>[분석 도구]</td><td>이용 통계 분석</td></tr></table>
        <h3>6. 정보주체의 권리</h3><p>이용자는 언제든지 개인정보 열람·정정·삭제·처리정지를 요구할 수 있으며, 아래 책임자에게 이메일로 요청하면 지체 없이 조치합니다.</p>
        <h3>7. 안전성 확보 조치</h3><p>전송 구간 암호화(HTTPS), 접근 권한 최소화, 접근 기록 관리 등 필요한 조치를 합니다.</p>
        <h3>8. 개인정보 보호책임자</h3><p>책임자: ${b.ceo} · 이메일: ${b.email}</p>
        <h3>9. 변경</h3><p>본 방침이 변경되는 경우 시행일 7일 전부터 공지합니다. 본 방침은 ${b.since}부터 시행합니다.</p>`],
      refund: ['환불 정책', `
        <p>${B}는 즉시 생성되는 디지털 콘텐츠 서비스로, 전자상거래법 제17조 제2항에 따라 청약철회가 제한될 수 있습니다. 다만 회사는 이용자 보호를 위해 다음 기준을 운영합니다.</p>
        <h3>1. 환불이 가능한 경우</h3><ul><li>구매 후 사용하지 않은 ${CONFIG.coin}: 결제일로부터 7일 이내 전액 환불</li><li>결제 완료 후 풀이가 생성되지 않은 경우: 100% 환불</li><li>시스템 오류로 풀이 결과를 받지 못한 경우: 100% 환불</li></ul>
        <h3>2. 환불이 제한되는 경우</h3><ul><li>이미 ${CONFIG.coin}을 사용해 풀이가 열린 경우</li><li>이용자가 생년월일 등을 잘못 입력해 생긴 결과</li><li>풀이 내용에 대한 주관적 만족도를 이유로 한 요청</li></ul>
        <h3>3. 신청 방법</h3><p>문의하기 또는 이메일(${b.email})로 결제 계정, 결제일시·금액, 결제 수단, 환불 사유를 보내주세요. 영업일 기준 3일 이내에 회신합니다.</p>
        <h3>4. 처리 기간</h3><ul><li>카카오페이·간편결제: 영업일 기준 3~5일</li><li>신용카드: 카드사 정책에 따라 영업일 기준 5~7일</li></ul>
        <p>본 환불 정책은 ${b.since}부터 시행합니다.</p>`]
    };
    const [title, html] = docs[kind];
    view.innerHTML = `<div class="page"><h1 class="big-title" style="font-size:34px">${title}</h1><p class="big-sub">시행일 ${b.since}</p><div class="card legal">${html}</div><a class="btn dark" href="#/" style="text-align:center;text-decoration:none">메인으로</a></div>`;
  }

  /* ===================== 라우터 ===================== */
  function route() {
    closeModal(); hideTip();
    const h = location.hash.replace(/^#\/?/, '');
    const [p, arg] = h.split('/');
    window.scrollTo(0, 0);
    switch (p) {
      case '': return pageHome();
      case 'saju': return pageSaju();
      case 'result': return pageResult(arg);
      case 'rank': return pageRank();
      case 'join': return pageJoin(arg);
      case 'share': return pageShare(arg);
      case 'ask': return pageAsk();
      case 'box': return pageBox();
      case 'coin': return pageCoin();
      case 'contact': return pageContact();
      case 'terms': case 'privacy': case 'refund': return legal(p);
      default: location.hash = '#/';
    }
  }
  window.addEventListener('hashchange', route);
  route();
})();
