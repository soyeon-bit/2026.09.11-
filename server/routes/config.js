const { json, GIFT, MOCK, now, packsNow } = require('../lib/core');
// 화면이 알아야 하는 공개 설정만 내려줘요 (시크릿 키는 절대 안 내려감)
module.exports = (req, res) => json(res, 200, {
  server: true,
  kakaoLogin: !!process.env.KAKAO_REST_KEY || MOCK,
  kakaoJsKey: process.env.KAKAO_JS_KEY || '',
  tossClientKey: process.env.TOSS_CLIENT_KEY || 'test_ck_D5GePWvyJnrK0W0k6q8gLzN97Eoq',
  testPay: !process.env.TOSS_CLIENT_KEY || String(process.env.TOSS_CLIENT_KEY).startsWith('test_'),
  mock: MOCK,
  gift: { until: '2027-01-31', open: now() <= GIFT.until, signup: GIFT.signup, share: GIFT.share },
  packs: packsNow(),
  email: process.env.CONTACT_EMAIL || 'sajuhanjan.help@gmail.com'
});
