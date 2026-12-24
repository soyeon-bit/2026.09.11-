const { json, GIFT, MOCK, now, salePacks, COST, COIN_DAYS, KPAY, SECRET_OK } = require('../lib/core');
// 화면이 알아야 하는 공개 설정만 내려줘요 (시크릿 키는 절대 안 내려감)
module.exports = (req, res) => json(res, 200, {
  server: true,
  kakaoLogin: (!!process.env.KAKAO_REST_KEY && SECRET_OK) || MOCK,
  kakaoJsKey: process.env.KAKAO_JS_KEY || '',
  pay: { ready: KPAY.ready(), test: KPAY.test() },
  packs: salePacks(), cost: COST, coinDays: COIN_DAYS,
  mock: MOCK,
  gift: { until: '2027-01-31', open: now() <= GIFT.until, signup: GIFT.signup, share: GIFT.share },
  email: process.env.CONTACT_EMAIL || 'sajuhanjan.help@gmail.com',
  phone: process.env.BIZ_PHONE || '010-3277-6959',
  lotto: process.env.SHOW_LOTTO === '1' // 행운 번호 뽑기 (카카오페이 심사 끝나면 1)
});
