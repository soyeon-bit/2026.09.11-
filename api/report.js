/* 1닢 리포트 본문: 연 사람에게만 전체 + 일주 원고, 아니면 미리보기(1장 전체 + 장마다 첫 단락) */
const { pHash, viewUntil, readSession, body, json } = require('./_lib/core');
const { isOpen } = require('./unlock');
const { saju, ilju, iljuIndex, cleanProfile, profileKey } = require('./_lib/engine');
module.exports = async (req, res) => {
  const b = await body(req);
  const p = cleanProfile(b.p); if (!p) return json(res, 400, { error: 'profile' });
  const S = saju(), r = S.compute(p), chs = S.premiumReport(r, p.name), len = S.reportLength(chs);
  const uid = readSession(req);
  const rec = await isOpen(uid, pHash('r:' + profileKey(p))), open = !!rec;
  if (!open) return json(res, 200, { open: false, len, chapters: chs.map(c => ({ ...c, secs: c.no === 1 ? c.secs : c.secs.slice(0, 1) })) });
  json(res, 200, { open: true, until: viewUntil(rec.at), len, chapters: chs, ilju: ilju(iljuIndex(r)) });
};
