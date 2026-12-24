const { json, setCookie } = require('../../lib/core');
module.exports = (req, res) => { setCookie(res, '', 0); json(res, 200, { ok: true }); };
