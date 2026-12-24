/* 서버 공통: 저장소(Upstash Redis REST 또는 개발용 메모리), 세션 쿠키, 요청/응답 도우미 */
const crypto = require('crypto');

/* Vercel 환경변수: 복사·붙여넣기로 앞뒤에 들어간 공백·줄바꿈을 지우고 읽어요.
 * (SESSION_SECRET은 일부러 그대로 읽어요 — 바꾸면 지금 로그인한 사람들이 로그아웃돼요) */
const TRIM_ENV = ['KAKAOPAY_SECRET_KEY', 'KAKAOPAY_CID', 'KAKAO_REST_KEY', 'KAKAO_JS_KEY', 'KAKAO_CLIENT_SECRET', 'ADMIN_TOTP_SECRET', 'RESEND_API_KEY', 'NOTIFY_EMAIL'];
const env = name => String(process.env[name] || '').trim();
/* 로그 가리기: 키 값이 오류 메시지에 섞여도 Vercel 로그에는 [이름]만 남게 해요 */
const SECRET_ENV = [...TRIM_ENV.filter(n => n !== 'NOTIFY_EMAIL' && n !== 'KAKAOPAY_CID' && n !== 'KAKAO_JS_KEY'), 'SESSION_SECRET', 'CRON_SECRET', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN'];
function redact(v) {
  let s = typeof v === 'string' ? v : v instanceof Error ? (v.stack || v.message) : (() => { try { return JSON.stringify(v); } catch (e) { return String(v); } })();
  if (s === undefined) return '';
  for (const n of SECRET_ENV) {
    const raw = process.env[n]; if (!raw) continue;
    for (const x of new Set([raw, raw.trim()])) if (x.length >= 6) s = s.split(x).join('[' + n + ']');
  }
  return s.replace(/(SECRET_KEY|Bearer|KakaoAK)\s+[^\s"',)]+/gi, '$1 ***').replace(/\b(DEV|PRD)[0-9A-F]{16,}\b/gi, '***');
}

/* 엽전 묶음 (가격은 서버가 정해요 — 화면 값은 보여주기용). 카카오페이로 묶음 하나씩 결제 */
const PACKS = [
  { n: 1, price: 4900, name: '맛보기' },
  { n: 3, price: 12900, name: '실속 꾸러미', pop: true },
  { n: 5, price: 19900, name: '넉넉 꾸러미' },
  { n: 10, price: 34900, name: '듬뿍 꾸러미' }
];
// 1·3·5·10닢 네 가지를 팔아요. (급할 때 Vercel에 SHOW_PACKS=0 을 넣으면 1닢만 팔아요)
const salePacks = () => (process.env.SHOW_PACKS === '0' ? PACKS.filter(p => p.n === 1) : PACKS);
const UNIT_PRICE = PACKS[0].price; // 일부 쓴 묶음을 환불할 때 쓴 닢을 이 값으로 빼요
const COIN_DAYS = 365; // 산 엽전 유효기간(일) — 약관·환불 정책과 같이 바꿔요
/* 메뉴마다 1닢 */
const COST = { report: 1, couple: 1, reunion: 1 };
const MENU_NAME = { report: '내 사주 전체 풀이', couple: '커플 궁합', reunion: '재회운' };
const menuOf = (kind, mode) => (kind === 'report' ? 'report' : kind === 'couple' ? (mode === 'broke' ? 'reunion' : 'couple') : null);
const MOCK_ = process.env.MOCK_EXTERNAL === '1';
const now = () => (MOCK_ && process.env.FAKE_NOW ? Date.parse(process.env.FAKE_NOW) : Date.now());

/* ---------- 카카오페이 온라인 단건결제 (준비 → 승인 → 취소) ----------
 * KAKAOPAY_SECRET_KEY: 카카오페이 개발자센터의 Secret key (테스트는 dev 키, 심사 후 운영 키)
 * KAKAOPAY_CID: 가맹점 코드 (테스트 TC0ONETIME → 심사 후 발급받은 CID) */
const KPAY = {
  cid: () => env('KAKAOPAY_CID') || 'TC0ONETIME',
  test: () => (env('KAKAOPAY_CID') || 'TC0ONETIME') === 'TC0ONETIME',
  ready: () => MOCK_ || !!env('KAKAOPAY_SECRET_KEY')
};
async function kakaopay(path, data) {
  let r;
  try {
    r = await fetch('https://open-api.kakaopay.com/online/v1/payment/' + path, {
      method: 'POST', headers: { Authorization: 'SECRET_KEY ' + env('KAKAOPAY_SECRET_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ cid: KPAY.cid(), ...data })
    });
  } catch (e) { throw new Error(redact('카카오페이 연결 실패: ' + (e && e.message))); } // 오류 문구에 키가 섞여도 가려서 던져요
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const err = new Error(redact(j.error_message || j.msg || ('kakaopay ' + r.status))); err.detail = JSON.parse(redact(j) || '{}'); throw err; }
  return j;
}
/* 관리자: Vercel 설정의 ADMIN_UIDS에 회원번호(k로 시작)를 쉼표로 넣어요 */
const isAdmin = uid => !!uid && String(process.env.ADMIN_UIDS || (MOCK_ ? 'kmock1' : '')).split(',').map(x => x.trim()).includes(uid);
const kday = (t = now()) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
// 가입·공유 선물은 카카오페이 심사 동안 꺼 둬요. 심사 통과 후 Vercel에 SHOW_GIFT=1 을 넣으면 켜져요.
const giftOn = () => process.env.SHOW_GIFT === '1' && now() <= GIFT.until;
const GIFT = { // 회원가입 선물: 2027년 1월까지 한정
  until: Date.parse('2027-01-31T23:59:59+09:00'),
  signup: Number(process.env.GIFT_SIGNUP ?? 0), // 가입만 해도 주는 닢 (0이면 공유해야 줌)
  share: Number(process.env.GIFT_SHARE ?? 1)    // 가입 후 친구에게 공유하면 주는 닢 (계정당 한 번)
};

/* ---------- 저장소 ---------- */
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = global.__memdb || (global.__memdb = new Map());
const memExp = global.__memexp || (global.__memexp = new Map());
async function redis(cmd) {
  if (!URL_) { // 개발용 메모리 저장소
    const [op, k, ...a] = cmd;
    switch (op) {
      case 'GET': { const e = memExp.get(k); if (e && e < Date.now()) { mem.delete(k); memExp.delete(k); } return mem.has(k) ? mem.get(k) : null; }
      case 'SET': { if (a.includes('NX') && mem.has(k)) return null; mem.set(k, String(a[0])); const i = a.indexOf('EX'); if (i > 0) memExp.set(k, Date.now() + Number(a[i + 1]) * 1000); else memExp.delete(k); return 'OK'; }
      case 'RPUSH': { const l = mem.get(k) || []; l.push(...a); mem.set(k, l); return l.length; }
      case 'HDEL': { const h = mem.get(k) || {}; let n = 0; for (const f of a) if (f in h) { delete h[f]; n++; } return n; }
      case 'INCRBY': { const v = Number(mem.get(k) || 0) + Number(a[0]); mem.set(k, String(v)); return v; }
      case 'DEL': return mem.delete(k) ? 1 : 0;
      case 'LPUSH': { const l = mem.get(k) || []; l.unshift(a[0]); mem.set(k, l); return l.length; }
      case 'LRANGE': return (mem.get(k) || []).slice(Number(a[0]), Number(a[1]) + 1);
      case 'HSET': { const h = mem.get(k) || {}; h[a[0]] = a[1]; mem.set(k, h); return 1; }
      case 'HGETALL': { const h = mem.get(k) || {}; return Object.entries(h).flat(); }
      case 'HGET': return (mem.get(k) || {})[a[0]] ?? null;
      default: throw new Error('memdb: ' + op);
    }
  }
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const db = {
  get: async k => { const v = await redis(['GET', k]); return v == null ? null : JSON.parse(v); },
  set: (k, v, ex) => redis(ex ? ['SET', k, JSON.stringify(v), 'EX', ex] : ['SET', k, JSON.stringify(v)]),
  hdel: (k, ...f) => redis(['HDEL', k, ...f]),
  /* 목록을 조건에 맞는 것만 남기고 다시 써요 (보관 기간 지난 기록 파기용) */
  async rewrite(k, keep) { const all = await db.list(k, 1000000), left = all.filter(keep); if (left.length === all.length) return 0; await redis(['DEL', k]); if (left.length) await redis(['RPUSH', k, ...left.map(x => JSON.stringify(x))]); return all.length - left.length; },
  setnx: async (k, v) => (await redis(['SET', k, JSON.stringify(v), 'NX'])) === 'OK',
  incr: (k, n) => redis(['INCRBY', k, n]).then(Number),
  del: k => redis(['DEL', k]),
  push: (k, v) => redis(['LPUSH', k, JSON.stringify(v)]),
  list: async (k, n = 50) => (await redis(['LRANGE', k, 0, n - 1])).map(x => JSON.parse(x)),
  hset: (k, f, v) => redis(['HSET', k, f, JSON.stringify(v)]),
  hget: async (k, f) => { const v = await redis(['HGET', k, f]); return v == null ? null : JSON.parse(v); },
  hall: async k => { const a = await redis(['HGETALL', k]); const o = {}; for (let i = 0; i < a.length; i += 2) o[a[i]] = JSON.parse(a[i + 1]); return o; }
};

/* ---------- 세션 쿠키 (HMAC 서명) ---------- */
/* 비밀키가 없으면 배포 서버(Vercel)에서는 로그인을 아예 막아요 — 기본값으로 돌면 누구나 가짜 로그인을 만들 수 있어서 */
const SECRET = process.env.SESSION_SECRET || (MOCK_ || !process.env.VERCEL ? 'dev-only-secret' : '');
const SECRET_OK = !!SECRET && (SECRET.length >= 16 || MOCK_ || !process.env.VERCEL);
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
function makeSession(uid) {
  if (!SECRET_OK) throw new Error('SESSION_SECRET');
  const v = Buffer.from(JSON.stringify({ uid, t: Date.now() })).toString('base64url');
  return v + '.' + sign(v);
}
function readSession(req) {
  if (!SECRET_OK) return null;
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)sh_s=([^;]+)/);
  if (!m) return null;
  const [v, s] = m[1].split('.');
  if (!v || !s || s.length !== sign(v).length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sign(v)))) return null;
  try { const o = JSON.parse(Buffer.from(v, 'base64url').toString()); return Date.now() - o.t < 1000 * 60 * 60 * 24 * 60 ? o.uid : null; } catch (e) { return null; }
}
function setCookie(res, val, maxAge, name = 'sh_s') {
  const secure = process.env.VERCEL ? '; Secure' : '';
  const prev = res.getHeader && res.getHeader('Set-Cookie');
  const c = `${name}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
  res.setHeader('Set-Cookie', prev ? [].concat(prev, c) : c);
}

/* ---------- 개인정보 보관 원칙 ----------
 * - 사주 입력 원본(이름·생년월일시)은 서버에 저장하지 않아요. 손님 기기(보관함)에만 있어요.
 * - 열람 기록은 생년월일을 그대로 두지 않고, 되돌릴 수 없는 열쇠(HMAC)로만 남겨요.
 * - 열람 기간: 결제(열기)한 날부터 VIEW_DAYS일. 지나면 기록이 자동으로 지워져요.
 * - 결제·주문 기록: 전자상거래법에 따라 5년 보관 후 파기. */
const VIEW_DAYS = Number(process.env.VIEW_DAYS || 365);
const PAY_KEEP_DAYS = 365 * 5 + 30;
const pHash = key => crypto.createHmac('sha256', SECRET + ':profile').update(key).digest('base64url').slice(0, 32);
const viewUntil = at => at + VIEW_DAYS * 86400e3;

/* ---------- 관리자 2단계 인증 (구글 OTP 같은 인증 앱 6자리) ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32decode(s) { let bits = '', out = []; for (const ch of String(s).replace(/=+$/, '').toUpperCase().replace(/\s/g, '')) { const v = B32.indexOf(ch); if (v < 0) continue; bits += v.toString(2).padStart(5, '0'); } for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); }
function b32random(n = 20) { return [...crypto.randomBytes(n)].map(b => B32[b % 32]).join(''); }
function totp(secret, t = Date.now(), step = 0) {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(t / 30000) + step));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(c).digest(), o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
const OTP_SECRET = () => env('ADMIN_TOTP_SECRET').replace(/\s+/g, '') || (MOCK_ ? 'JBSWY3DPEHPK3PXP' : '');
const otpOk = code => { const s = OTP_SECRET(); return !!s && /^\d{6}$/.test(String(code)) && [-1, 0, 1].some(k => totp(s, Date.now(), k) === String(code)); };
function adminSession(uid) { const v = Buffer.from(JSON.stringify({ uid, exp: Date.now() + 12 * 3600e3 })).toString('base64url'); return v + '.' + sign(v + ':admin'); }
function adminVerified(req, uid) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)sh_a=([^;]+)/); if (!m) return false;
  if (!SECRET_OK) return false;
  const [v, sg] = m[1].split('.'); if (!v || !sg || sg !== sign(v + ':admin')) return false;
  try { const o = JSON.parse(Buffer.from(v, 'base64url').toString()); return o.uid === uid && o.exp > Date.now(); } catch (e) { return false; }
}
/* 관리자 요청: 관리자 회원 + 12시간 안에 OTP 확인을 마친 경우만 */
const adminOk = (req, uid) => isAdmin(uid) && adminVerified(req, uid);

/* ---------- 요청/응답 ---------- */
async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = []; for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch (e) { return {}; }
}
function json(res, code, obj) { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); }
function redirect(res, url) { res.statusCode = 302; res.setHeader('Location', url); res.end(); }
function origin(req) { const h = req.headers['x-forwarded-host'] || req.headers.host; const p = req.headers['x-forwarded-proto'] || (h && h.startsWith('localhost') ? 'http' : 'https'); return `${p}://${h}`; }
const MOCK = MOCK_; // 로컬 시험용: 카카오 로그인·카카오페이 호출을 흉내내요

async function me(uid) {
  const u = await db.get('user:' + uid); if (!u) return null;
  const coins = Number(await redis(['GET', 'coins:' + uid]) || 0);
  const orders = await db.list('orders:' + uid, 30);
  const giftOpen = giftOn();
  return { uid, nick: u.nick, admin: isAdmin(uid), coins, viewDays: VIEW_DAYS, orders, gift: { open: giftOpen, share: GIFT.share, shared: !!u.sharedGift, until: '2027-01-31' } };
}

/* 결제 실패 알림: 카카오페이 준비·승인이 실패하면 사장님께 메일 (같은 종류는 30분에 한 번만 — 메일 폭탄 방지) */
async function payAlert(step, info) {
  try {
    const first = (await redis(['SET', 'alert:pay:' + step, String(Date.now()), 'NX', 'EX', 1800])) === 'OK';
    if (!first) return false;
    const STEP = { ready: '결제 준비(카카오페이 결제창 열기)', approve: '결제 승인' };
    const when = new Date(now()).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
    return await notifyOwner(`⚠️ [범선생] ${STEP[step] || step} 실패`,
      `손님이 결제하려다 ${STEP[step] || step} 단계에서 막혔어요.\n\n시각: ${when}\n상품: ${info.name || ''} (${(info.amount || 0).toLocaleString('ko-KR')}원)\n회원번호: ${info.uid || ''}${info.orderId ? `\n주문번호: ${info.orderId}` : ''}\n오류: ${redact(info.error || '')}\n\n${step === 'approve' ? '돈은 빠져나가지 않았어요 (승인 전 단계).\n' : ''}확인할 것\n1. Vercel → Logs 에서 [kakaopay ${step}] 줄 보기 (키는 *** 로 가려져 있어요)\n2. Vercel 환경변수 KAKAOPAY_SECRET_KEY · KAKAOPAY_CID 확인 → Redeploy\n3. 카카오페이 개발자센터 공지(점검 중인지)\n\n같은 오류는 30분 동안 다시 보내지 않아요.`);
  } catch (e) { return false; }
}
/* 사장님 알림 메일 (Resend): RESEND_API_KEY · NOTIFY_EMAIL을 넣으면 켜져요. 실패해도 결제에는 영향 없어요 */
async function notifyOwner(subject, text) {
  const to = env('NOTIFY_EMAIL');
  if (MOCK_) { await db.push('notify:log', { subject, text, at: Date.now() }); return true; }
  if (!to || !env('RESEND_API_KEY')) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env('RESEND_API_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.NOTIFY_FROM || '범선생 알림 <onboarding@resend.dev>', to: to.split(',').map(x => x.trim()), subject, text }) });
    return r.ok;
  } catch (e) { return false; }
}

module.exports = { env, redact, payAlert, PACKS, salePacks, giftOn, UNIT_PRICE, COIN_DAYS, COST, MENU_NAME, menuOf, KPAY, kakaopay, SECRET_OK, VIEW_DAYS, PAY_KEEP_DAYS, pHash, viewUntil, b32random, totp, otpOk, OTP_SECRET, adminSession, adminVerified, adminOk, notifyOwner, now, isAdmin, kday, GIFT, db, redis, makeSession, readSession, setCookie, body, json, redirect, origin, MOCK, me };
