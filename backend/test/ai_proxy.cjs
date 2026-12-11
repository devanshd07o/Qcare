const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');

test('POST /api/ai/qbie validates input and cleanly signals fallback when GROQ_API_KEY is unset', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qcare-ai-'));
  const database = join(dir, 'ai.db');
  writeFileSync(database, '');
  Object.assign(process.env, {
    DATABASE_URL: 'file:' + database,
    NODE_ENV: 'test',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    GROQ_API_KEY: '',
  });
  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy']);

  const { app } = require('../dist/index');
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve) => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api/ai/qbie';

    const invalid = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'public', question: '' }),
    });
    assert.equal(invalid.status, 400);

    const publicOk = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'public', question: 'OPD timing kya hai?', lang: 'en' }),
    });
    assert.equal(publicOk.status, 200);
    const body = await publicOk.json();
    assert.deepEqual(body, { reply: null, configured: false });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});
