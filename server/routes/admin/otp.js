/* 관리자 2단계 인증
 * GET  → { configured, verified, setupSecret? }  (아직 설정 전이면 새 비밀키를 만들어 보여줘요)
 * POST {code} → 인증 앱 6자리가 맞으면 12시간 동안 장부 열기 */
const { isAdmin, adminVerified, adminSession, otpOk, OTP_SECRET, b32random, readSession, setCookie, body, json } = require('../../lib/core');
module.exports = async (req, res) => {
  const uid = readSession(req); if (!isAdmin(uid)) return json(res, 403, { error: 'admin' });
  if (req.method === 'POST') {
    const { code } = await body(req);
    if (!otpOk(code)) return json(res, 400, { error: '번호가 맞지 않네' });
    setCookie(res, adminSession(uid), 12 * 3600, 'sh_a');
    return json(res, 200, { ok: true });
  }
  const configured = !!OTP_SECRET();
  const secret = configured ? null : b32random(20);
  json(res, 200, { configured, verified: adminVerified(req, uid), setupSecret: secret, setupUri: secret ? `otpauth://totp/${encodeURIComponent('사주한잔:' + uid)}?secret=${secret}&issuer=${encodeURIComponent('사주한잔')}` : null });
};
