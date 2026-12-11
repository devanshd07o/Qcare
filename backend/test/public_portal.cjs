const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');

test('public contact inquiry, multi-hospital self-registration, and tenant isolation persist end-to-end', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qcare-public-portal-'));
  const database = join(dir, 'public_portal.db');
  writeFileSync(database, '');
  Object.assign(process.env, {
    DATABASE_URL: 'file:' + database,
    NODE_ENV: 'test',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  });

  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy']);
  const { prisma } = require('../dist/config/prisma');
  const { hashPassword } = require('../dist/utils/auth');
  const { app } = require('../dist/index');
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve) => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    const call = async (path, { method = 'GET', data, token } = {}) => {
      const response = await fetch(base + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: data !== undefined ? JSON.stringify(data) : undefined,
      });
      return { status: response.status, body: await response.json() };
    };

    const passwordHash = await hashPassword('secret-pass-123');
    const pinHash = await hashPassword('1234');

    const maxHosp = await prisma.hospital.create({
      data: { code: 'MAX-01', name: 'Max Super Speciality Hospital, Saket', shortName: 'Max Saket' },
    });
    const apolloHosp = await prisma.hospital.create({
      data: { code: 'APOLLO-02', name: 'Indraprastha Apollo Hospitals', shortName: 'Apollo Delhi' },
    });

    await prisma.user.create({
      data: {
        hospitalId: maxHosp.id,
        role: 'doctor',
        name: 'Dr. Ananya Sen',
        email: 'ananya@max01.test',
        passwordHash,
        pinHash,
        identifier: 'Chamber 204',
      },
    });
    await prisma.user.create({
      data: {
        hospitalId: apolloHosp.id,
        role: 'doctor',
        name: 'Dr. Rajesh Verma',
        email: 'rajesh@apollo02.test',
        passwordHash,
        pinHash,
        identifier: 'Chamber 101',
      },
    });

    // 1. Hospital contact inquiry validation + persistence
    const badInquiry = await call('/contact', {
      method: 'POST',
      data: { hospitalName: 'A', contactName: 'B', email: 'not-an-email', message: 'hi' },
    });
    assert.equal(badInquiry.status, 400);

    const okInquiry = await call('/contact', {
      method: 'POST',
      data: {
        hospitalName: 'Fortis Escorts Heart Institute',
        city: 'New Delhi',
        contactName: 'Dr. Vivek Mehra',
        email: 'vivek.mehra@fortis.example',
        phone: '9811002233',
        message: 'Interested in connecting 4 OPD counters and ECG queue routing.',
      },
    });
    assert.equal(okInquiry.status, 201);
    assert.equal(okInquiry.body.status, 'received');
    assert.ok(okInquiry.body.id);

    const inquiryRow = await prisma.hospitalInquiry.findUnique({ where: { id: okInquiry.body.id } });
    assert.ok(inquiryRow);
    assert.equal(inquiryRow.hospitalName, 'Fortis Escorts Heart Institute');

    // 2. Public registration rejects bad hospital & short phone
    const badHospReg = await call('/workspace/public-register', {
      method: 'POST',
      data: {
        hospitalCode: 'NONEXISTENT-99',
        name: 'Karan Kapoor',
        email: 'karan@example.com',
        contact: '9811223344',
        age: 34,
        gender: 'Male',
      },
    });
    assert.equal(badHospReg.status, 404);

    // 3. Register new patient into APOLLO-02
    const apolloReg = await call('/workspace/public-register', {
      method: 'POST',
      data: {
        hospitalCode: 'APOLLO-02',
        name: 'Neha Malhotra',
        email: 'neha.malhotra@example.com',
        contact: '+91 9811223344',
        age: 29,
        gender: 'Female',
        chiefComplaint: 'Persistent migraine for 4 days',
      },
    });
    assert.equal(apolloReg.status, 201);
    assert.equal(apolloReg.body.hospital.code, 'APOLLO-02');
    assert.equal(apolloReg.body.patient.name, 'Neha Malhotra');
    assert.equal(apolloReg.body.patient.email, 'neha.malhotra@example.com');
    assert.equal(apolloReg.body.patient.contact, '9811223344');
    assert.equal(apolloReg.body.patient.prescribedDoctorName, 'Dr. Rajesh Verma');
    assert.match(apolloReg.body.patient.uhid, /^QC-\d{4}-/);
    assert.match(apolloReg.body.patient.qrSessionId, /^QC-/);
    assert.match(apolloReg.body.patient.opdTokenNumber, /^OPD-\d+/);
    assert.ok(apolloReg.body.fetchedAt);
    assert.ok(Array.isArray(apolloReg.body.hospitalActiveTokens));

    // 4. Registered patient is visible ONLY in APOLLO-02 doctor workspace, NOT in MAX-01
    const apolloLogin = await call('/auth/station-login', {
      method: 'POST',
      data: { hospitalCode: 'APOLLO-02', role: 'doctor', pin: '1234' },
    });
    const maxLogin = await call('/auth/station-login', {
      method: 'POST',
      data: { hospitalCode: 'MAX-01', role: 'doctor', pin: '1234' },
    });

    const apolloWs = await call('/workspace/APOLLO-02', { token: apolloLogin.body.accessToken });
    const maxWs = await call('/workspace/MAX-01', { token: maxLogin.body.accessToken });
    assert.equal(apolloWs.status, 200);
    assert.equal(maxWs.status, 200);

    assert.ok(apolloWs.body.patients.some((p) => p.uhid === apolloReg.body.patient.uhid));
    assert.ok(!maxWs.body.patients.some((p) => p.uhid === apolloReg.body.patient.uhid));

    // 5. Public pass lookup works with newly issued QR session ID
    const passRes = await call(`/workspace/public-pass/${encodeURIComponent(apolloReg.body.patient.qrSessionId)}?hospital=APOLLO-02`);
    assert.equal(passRes.status, 200);
    assert.equal(passRes.body.patient.name, 'Neha Malhotra');
    assert.equal(passRes.body.patient.email, 'neha.malhotra@example.com');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
