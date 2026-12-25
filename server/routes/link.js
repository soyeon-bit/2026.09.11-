/* 공유·초대 링크: 주소에 이름·생년월일을 넣지 않고, 7일 뒤 사라지는 짧은 열쇠만 넣어요.
 * POST {p}            → { t }        공유 링크
 * POST {p, invite:1}  → { t, k }     초대 링크 (k는 초대한 사람 기기에만 남는 답장 열쇠)
 * POST ?reply=t {p}   → { ok }       초대받은 사람이 생일을 넣으면 초대한 사람 앞으로 답장을 맡겨요
 * POST ?replies {list:[{t,k}]} → { got:[{t, ps}] }  초대한 사람이 자기 답장만 꺼내가요
 * GET  ?t=열쇠        → { p }        (7일 지나면 없음) */
const crypto = require('crypto');
const { db, body, json } = require('../lib/core');
const { cleanProfile, profileKey } = require('../lib/engine');
const DAYS = 7, TTL = DAYS * 86400, MAX_REPLIES = 50;
const tok = v => String(v || '').replace(/[^\w-]/g, '').slice(0, 20);
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  if (req.method === 'POST') {
    const b = await body(req);
    if (q.has('reply')) {
      const t = tok(q.get('reply')), p = cleanProfile(b.p);
      if (!t || !p) return json(res, 400, { error: 'bad' });
      if (!(await db.get('own:' + t))) return json(res, 404, { error: 'expired' });
      const list = (await db.get('reply:' + t)) || [];
      if (!list.some(x => profileKey(x) === profileKey(p) && x.name === p.name)) list.push(p);
      await db.set('reply:' + t, list.slice(-MAX_REPLIES), TTL);
      return json(res, 200, { ok: true });
    }
    if (q.has('replies')) {
      const want = (Array.isArray(b.list) ? b.list : []).slice(0, 20), got = [];
      for (const w of want) {
        const t = tok(w && w.t), k = String((w && w.k) || '');
        const own = t && await db.get('own:' + t);
        if (!own || !k || !same(own, k)) continue;
        const ps = (await db.get('reply:' + t)) || [];
        if (ps.length) got.push({ t, ps });
      }
      return json(res, 200, { got });
    }
    const p = cleanProfile(b.p); if (!p) return json(res, 400, { error: 'profile' });
    const t = crypto.randomBytes(9).toString('base64url');
    await db.set('link:' + t, p, TTL);
    if (b.invite) { const k = crypto.randomBytes(12).toString('base64url'); await db.set('own:' + t, k, TTL); return json(res, 200, { t, k, days: DAYS }); }
    return json(res, 200, { t, days: DAYS });
  }
  const t = tok(q.get('t'));
  const p = t && await db.get('link:' + t);
  json(res, p ? 200 : 404, p ? { p } : { error: 'expired' });
};
