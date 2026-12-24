const { json, readSession, me } = require('../lib/core');
module.exports = async (req, res) => {
  const uid = readSession(req);
  if (!uid) return json(res, 200, { user: null });
  json(res, 200, { user: await me(uid) });
};
