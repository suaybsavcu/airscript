const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function yukle(env) {
  return spawnSync(process.execPath, ['-e', `require('./middleware/auth')`], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, DB_PATH: ':memory:', ...env },
    encoding: 'utf8',
  });
}

test('üretimde örnek ya da boş JWT_SECRET ile sunucu açılmaz', () => {
  for (const JWT_SECRET of ['', 'change-this-to-a-long-random-string']) {
    const res = yukle({ NODE_ENV: 'production', JWT_SECRET });
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /JWT_SECRET/);
  }
  assert.equal(yukle({ NODE_ENV: 'production', JWT_SECRET: 'uzun-rastgele-deger' }).status, 0);
  assert.equal(yukle({ NODE_ENV: 'development', JWT_SECRET: '' }).status, 0);
});
