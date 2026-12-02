const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');

test('registered and imported visits share queue and report history across roles', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qcare-test-'));
  const database = join(dir, 'visits.db');
  writeFileSync(database, '');
  Object.assign(process.env, {
    DATABASE_URL: 'file:' + database, NODE_ENV: 'test',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  });
  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy']);
  const { prisma } = require('../dist/config/prisma');
  const { app } = require('../dist/index');
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    const call = async (path, { method = 'GET', data, token, pass } = {}) => {
      const response = await fetch(base + path, { method, headers: {
        'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }),
        ...(pass && { 'X-QR-Session': pass }),
      }, body: data && JSON.stringify(data) });
      return { status: response.status, body: await response.json() };
    };
    const hospital = await prisma.hospital.create({ data: { code: 'TEST', name: 'Test hospital', shortName: 'Test' } });
    await prisma.department.create({ data: { hospitalId: hospital.id, code: 'LAB', name: 'Laboratory', category: 'lab' } });
    const { hashPassword } = require('../dist/utils/auth');
    const passwordHash = await hashPassword('temporary-test-password');
    const tokens = {};
    for (const role of ['doctor', 'lab_tech']) {
      const email = role + '@example.test';
      await prisma.user.create({ data: { email, role, passwordHash, hospitalId: hospital.id, identifier: role, name: role } });
      const result = await call('/auth/login', { method: 'POST', data: { email, password: 'temporary-test-password' } });
      assert.equal(result.status, 200);
      tokens[role] = result.body.accessToken;
    }
    const row = { visitId: 'visit-1', name: 'Example Patient', age: 25, gender: 'Other',
      contact: '9876543210', orders: [{ departmentCode: 'LAB', testName: 'Example test' }] };
    const submit = data => call('/visits', { method: 'POST', token: tokens.doctor, data });
    assert.equal((await submit([row, { ...row, orders: [{ departmentCode: 'INVALID', testName: 'Other' }] }])).status, 400);
    assert.equal(await prisma.patient.count(), 0);
    assert.deepEqual((await submit([row])).body, { imported: 1, skipped: 0 });
    assert.deepEqual((await submit([row])).body, { imported: 0, skipped: 1 });
    const token = (await call('/lab/queue', { token: tokens.lab_tech })).body.tokens[0];
    const patient = (await call('/patients/' + token.patientId, { token: tokens.doctor })).body.patient;
    const pass = patient.visitPass;
    assert.equal((await call('/visits/pass', { pass })).body.patient.queueTokens[0].status, 'waiting');
    await call('/lab/queue/' + token.id + '/status', { method: 'PATCH', token: tokens.lab_tech, data: { status: 'called' } });
    const report = () => call('/lab/reports', { method: 'POST', token: tokens.lab_tech, data: {
      patientId: patient.id, testName: token.testName, testId: token.testId, departmentId: token.departmentId,
      queueTokenId: token.id, summary: 'Synthetic result',
    } });
    const uploaded = await report();
    assert.equal(uploaded.status, 201);
    assert.equal((await report()).body.report.id, uploaded.body.report.id);
    assert.equal(await prisma.medicalHistoryEntry.count({ where: { type: 'lab_report' } }), 1);
    await call('/lab/reports/' + uploaded.body.report.id + '/verify', { token: tokens.doctor, method: 'PATCH', data: {} });
    const final = (await call('/visits/pass', { pass })).body.patient;
    assert.equal(final.queueTokens[0].status, 'completed');
    assert.equal(final.labReports[0].status, 'verified_by_doctor');
    assert.equal(final.labReports[0].summary, 'Synthetic result');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await prisma.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
