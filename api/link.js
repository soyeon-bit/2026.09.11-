/* 공유·초대 링크: 주소에 이름·생년월일을 넣지 않고, 7일 뒤 사라지는 짧은 열쇠만 넣어요.
 * POST {p} → { t }   /   GET ?t=열쇠 → { p } (7일 지나면 없음) */
const crypto = require('crypto');
const { db, body, json } = require('./_lib/core');
const { cleanProfile } = require('./_lib/engine');
const DAYS = 7;
module.exports = async (req, res) => {
  if (req.method === 'POST') {
    const p = cleanProfile((await body(req)).p); if (!p) return json(res, 400, { error: 'profile' });
    const t = crypto.randomBytes(9).toString('base64url');
    await db.set('link:' + t, p, DAYS * 86400);
    return json(res, 200, { t, days: DAYS });
  }
  const t = String(new URL(req.url, 'http://x').searchParams.get('t') || '').replace(/[^\w-]/g, '').slice(0, 20);
  const p = t && await db.get('link:' + t);
  json(res, p ? 200 : 404, p ? { p } : { error: 'expired' });
};
