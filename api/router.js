/* 사주한잔 API 라우터 — Vercel Hobby 요금제는 함수 12개까지라, 모든 /api/* 요청을 이 함수 하나가 받아요.
 * vercel.json의 rewrites가 /api/<경로>?… 를 /api/router?__p=<경로>&… 로 넘겨주고,
 * 여기서 server/routes/<경로>.js 처리기를 불러요. 손님이 보는 주소(/api/auth/kakao, /api/pay/approve 등)는 그대로예요.
 * 처리기 목록을 글자 그대로 적어둬야 Vercel이 묶어 올릴 파일을 찾을 수 있어요. */
const ROUTES = {
  'config': () => require('../server/routes/config'),
  'me': () => require('../server/routes/me'),
  'link': () => require('../server/routes/link'),
  'check': () => require('../server/routes/check'),
  'unlock': () => require('../server/routes/unlock'),
  'report': () => require('../server/routes/report'),
  'auth/kakao': () => require('../server/routes/auth/kakao'),
  'auth/logout': () => require('../server/routes/auth/logout'),
  'auth/withdraw': () => require('../server/routes/auth/withdraw'),
  'pay/order': () => require('../server/routes/pay/order'),
  'pay/approve': () => require('../server/routes/pay/approve'),
  'pay/cancel': () => require('../server/routes/pay/cancel'),
  'pay/fail': () => require('../server/routes/pay/fail'),
  'gift/share': () => require('../server/routes/gift/share'),
  'admin/stats': () => require('../server/routes/admin/stats'),
  'admin/refund': () => require('../server/routes/admin/refund'),
  'admin/grant': () => require('../server/routes/admin/grant'),
  'admin/csv': () => require('../server/routes/admin/csv'),
  'admin/otp': () => require('../server/routes/admin/otp'),
  'cron/cleanup': () => require('../server/routes/cron/cleanup'),
};

module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x');
  // rewrites로 들어오면 __p에, 직접 들어오면(로컬 시험 서버) 주소 자체에 경로가 있어요
  let p = u.searchParams.get('__p');
  if (p == null) p = u.pathname.replace(/^\/api\/?/, '');
  p = String(p).replace(/^\/+|\/+$/g, '').replace(/\.js$/, '');
  u.searchParams.delete('__p');
  if (u.searchParams.get('path') === p) u.searchParams.delete('path'); // Vercel이 함께 붙이는 값
  const load = Object.prototype.hasOwnProperty.call(ROUTES, p) && ROUTES[p];
  if (!load) { res.statusCode = 404; res.setHeader('Content-Type', 'application/json; charset=utf-8'); return res.end('{"error":"not found"}'); }
  // 처리기들은 req.url에서 쿼리(code, paymentKey, t, month …)를 읽으니 원래 주소 모양으로 돌려놔요
  req.url = '/api/' + p + (u.search || '');
  if (req.query && typeof req.query === 'object') { delete req.query.__p; if (req.query.path === p) delete req.query.path; }
  try { await load()(req, res); }
  catch (e) { let msg; try { msg = require('../server/lib/core').redact(e); } catch (x) { msg = '오류 내용을 가리지 못해 숨겼어요'; } console.error('[api]', p, msg); if (!res.headersSent) { res.statusCode = 500; res.setHeader('Content-Type', 'application/json; charset=utf-8'); } res.end('{"error":"server"}'); }
};
module.exports.ROUTES = ROUTES;
