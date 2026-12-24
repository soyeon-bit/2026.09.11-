/* 매출 장부 내려받기 (엑셀에서 바로 열리는 CSV) — /api/admin/csv?month=2026-12 (비우면 전체) */
const { db, adminOk, readSession, json } = require('../../lib/core');
const KST = t => (t ? new Date(t + 9 * 3600e3).toISOString().replace('T', ' ').slice(0, 19) : '');
// 엑셀 수식으로 읽히는 값(=, +, -, @로 시작)은 앞에 '를 붙여 막아요
const cell = v => {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s) && typeof v !== 'number') s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.split('"').join('""') + '"' : s;
};
module.exports = async (req, res) => {
  const uid = readSession(req); if (!adminOk(req, uid)) return json(res, 403, { error: 'admin' });
  const month = (new URL(req.url, 'http://x').searchParams.get('month') || '').replace(/[^\d-]/g, '').slice(0, 7);
  const pays = (await db.list('payments', 100000)).filter(p => !month || KST(p.at).startsWith(month));
  const rows = [['결제일시(한국)', '주문번호', '회원번호', '닉네임', '상품', '엽전 개수', '결제금액', '결제수단', '상태', '환불일시', '환불사유', '실매출']];
  let total = 0;
  for (const p of pays.reverse()) {
    const o = (await db.get('order:' + p.orderId)) || {}, u = (await db.get('user:' + p.uid)) || {};
    const net = o.status === 'refunded' ? p.amount - (o.refundAmount ?? p.amount) : p.amount; total += net;
    rows.push([KST(p.at), p.orderId, p.uid, u.nick, p.name, p.n, p.amount, o.method || '', o.status === 'refunded' ? (o.refundAmount && o.refundAmount < p.amount ? '부분환불' : '환불') : '결제', KST(o.refundedAt), o.reason || '', net]);
  }
  rows.push(['합계', '', '', '', '', '', '', '', '', '', '', total]);
  const csv = '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="beomseonsaeng_sales_${month || 'all'}.csv"; filename*=UTF-8''${encodeURIComponent(`범선생_매출_${month || '전체'}.csv`)}`);
  res.setHeader('Cache-Control', 'no-store');
  res.end(csv);
};
