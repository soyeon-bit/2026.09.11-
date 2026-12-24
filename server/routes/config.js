const { json, GIFT, MOCK, now, ITEMS, KPAY, SECRET_OK } = require('../lib/core');
// 화면이 알아야 하는 공개 설정만 내려줘요 (시크릿 키는 절대 안 내려감)
module.exports = (req, res) => json(res, 200, {
  server: true,
  kakaoLogin: (!!process.env.KAKAO_REST_KEY && SECRET_OK) || MOCK,
  kakaoJsKey: process.env.KAKAO_JS_KEY || '',
  pay: { ready: KPAY.ready(), test: KPAY.test() },
  prices: Object.fromEntries(Object.entries(ITEMS).map(([k, v]) => [k, v.price])),
  mock: MOCK,
  gift: { until: '2027-01-31', open: now() <= GIFT.until, signup: GIFT.signup, share: GIFT.share },
  email: process.env.CONTACT_EMAIL || 'sajuhanjan.help@gmail.com',
  phone: process.env.BIZ_PHONE || ''
});
