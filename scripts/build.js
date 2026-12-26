/* 배포용 빌드: public/ 폴더를 만들어요.
 * - 1닢 리포트 원고(js/saju.js의 @report-start~@report-end, data/ilju/0~59.json)는 공개 파일에서 빼요.
 *   그 원고는 서버(api/router.js → server/routes/)만 읽어요.
 * - titles.json(일주 별명·한 줄 소개)은 무료 화면에서 쓰니 남겨요. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'public');
fs.rmSync(out, { recursive: true, force: true });
const copy = (rel) => { const s = path.join(root, rel), d = path.join(out, rel); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.cpSync(s, d, { recursive: true }); };
['index.html', 'css', 'assets', 'js/app.js', 'js/lunar.js', 'js/bum.js', 'data/ilju/titles.json'].forEach(copy);
for (const f of ['favicon.ico', 'robots.txt']) if (fs.existsSync(path.join(root, f))) copy(f);
const src = fs.readFileSync(path.join(root, 'js/saju.js'), 'utf8');
const a = src.indexOf('/*@report-start'), b = src.indexOf('/*@report-end*/');
if (a < 0 || b < a) throw new Error('saju.js에 @report 표시가 없어요');
fs.writeFileSync(path.join(out, 'js/saju.js'), src.slice(0, a) + '/* 1닢 리포트 원고는 서버에 있어요 */' + src.slice(b + '/*@report-end*/'.length));
console.log('public/ 빌드 완료 · saju.js', src.length, '→', fs.statSync(path.join(out, 'js/saju.js')).size, 'bytes');
// 새 버전 알림: 빌드마다 다른 표식을 version.json과 index.html에 같이 넣어요
const ver = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 12) || String(Date.now());
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ v: ver }));
const ih = path.join(out, 'index.html');
fs.writeFileSync(ih, fs.readFileSync(ih, 'utf8').replace('<script src="js/lunar.js">', `<script>window.BUILD_V=${JSON.stringify(ver)}</script><script src="js/lunar.js">`));
