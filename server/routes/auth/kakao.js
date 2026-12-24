/* 카카오 로그인: /api/auth/kakao?back=#/saju → 카카오 → 다시 여기로 (code) → 세션 쿠키 → 원래 화면 */
const { db, redis, GIFT, now, kday, makeSession, setCookie, redirect, origin, MOCK, SECRET_OK } = require('../../lib/core');
module.exports = async (req, res) => {
  const u = new URL(req.url, origin(req));
  const cb = origin(req) + '/api/auth/kakao';
  const code = u.searchParams.get('code');
  const back = (s => (/^#\/[\w\/-]*$/.test(s) ? s : '#/'))(decodeURIComponent(u.searchParams.get('state') || u.searchParams.get('back') || '#/'));
  const sep = back.includes('?') ? '&' : '?';
  // 키나 비밀키가 아직 없으면 카카오 오류 화면 대신 사이트에서 '준비 중'을 보여줘요
  if (!MOCK && (!process.env.KAKAO_REST_KEY || !SECRET_OK)) return redirect(res, origin(req) + '/' + back + sep + 'login=unavailable');
  if (!code) {
    if (u.searchParams.get('error')) return redirect(res, origin(req) + '/' + back);
    if (MOCK) return redirect(res, `${cb}?code=mock&state=${encodeURIComponent(back)}`);
    const q = new URLSearchParams({ client_id: process.env.KAKAO_REST_KEY, redirect_uri: cb, response_type: 'code', state: back });
    return redirect(res, 'https://kauth.kakao.com/oauth/authorize?' + q);
  }
  let kid, nick;
  try {
    if (MOCK) { kid = 'mock1'; nick = '테스트손님'; }
    else {
      const t = await fetch('https://kauth.kakao.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: process.env.KAKAO_REST_KEY, redirect_uri: cb, code, ...(process.env.KAKAO_CLIENT_SECRET ? { client_secret: process.env.KAKAO_CLIENT_SECRET } : {}) }) }).then(r => r.json());
      if (!t.access_token) throw new Error('token');
      const p = await fetch('https://kapi.kakao.com/v2/user/me', { headers: { Authorization: 'Bearer ' + t.access_token } }).then(r => r.json());
      if (!p.id) throw new Error('profile');
      kid = String(p.id); nick = (p.kakao_account && p.kakao_account.profile && p.kakao_account.profile.nickname) || (p.properties && p.properties.nickname) || '손님';
    }
  } catch (e) { return redirect(res, origin(req) + '/' + back + (back.includes('?') ? '&' : '?') + 'loginfail=1'); }
  const uid = 'k' + kid;
  const isNew = await db.setnx('user:' + uid, { nick, at: Date.now() });
  if (isNew) {
    await db.push('users', { uid, nick, at: Date.now() });
    await redis(['INCRBY', 'stat:signup:' + kday(), 1]); await redis(['INCRBY', 'stat:signup:total', 1]);
  }
  const again = isNew && await db.get('withdrawn:' + uid);
  if (again) await db.set('gift:share:' + uid, Date.now()); // 탈퇴 후 30일 안 재가입: 선물 다시 안 줌
  if (isNew && !again && GIFT.signup > 0 && now() <= GIFT.until) {
    await redis(['INCRBY', 'tickets:' + uid, GIFT.signup]);
    await db.push('orders:' + uid, { kind: 'gift', name: `회원가입 선물 · 무료 이용권 ${GIFT.signup}장`, price: 0, at: Date.now() });
  }
  setCookie(res, makeSession(uid), 60 * 60 * 24 * 60);
  redirect(res, origin(req) + '/' + back);
};
