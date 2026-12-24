/* 커플 궁합·재회운이 열려 있는지 (열람 기간 안인지) 확인 */
const { pHash, viewUntil, readSession, body, json } = require('../lib/core');
const { keyOf, isOpen } = require('./unlock');
module.exports = async (req, res) => {
  const uid = readSession(req); if (!uid) return json(res, 200, { open: false });
  const k = keyOf(await body(req)); if (!k) return json(res, 400, { error: 'profile' });
  const r = await isOpen(uid, pHash(k.raw));
  json(res, 200, { open: !!r, until: r ? viewUntil(r.at) : null });
};
