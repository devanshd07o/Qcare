const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');

test('unified station-login, walk-in register, lab report, discharge+Rx, pharmacy dispense, JSON import, and public pass persist end-to-end', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qcare-workspace-'));
  const database = join(dir, 'workspace.db');
  writeFileSync(database, '');
  Object.assign(process.env, {
    DATABASE_URL: 'file:' + database,
    NODE_ENV: 'test',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  });
  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy']);
  const { prisma } = require('../dist/config/prisma');
  const { app } = require('../dist/index');
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise(resolve => server.once('listening', resolve));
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

    const hosp = await prisma.hospital.create({
      data: { code: 'MAX-01', name: 'Max Saket', shortName: 'Max Saket' },
    });
    const dept = await prisma.department.create({
      data: { hospitalId: hosp.id, code: 'BLD', name: 'Blood Lab', category: 'pathology', room: 'Room 12' },
    });
    await prisma.counter.create({
      data: {
        hospitalId: hosp.id,
        departmentId: dept.id,
        code: 'B-01',
        name: 'Bay Alpha',
        roomNo: 'Room 12',
        technicianName: 'Sunil Kumar',
      },
    });

    const { hashPassword } = require('../dist/utils/auth');
    const passwordHash = await hashPassword('secret-pass-123');
    const pinHash = await hashPassword('1234');

    for (const role of ['doctor', 'lab_tech', 'pharmacist']) {
      await prisma.user.create({
        data: {
          hospitalId: hosp.id,
          role,
          name: `${role} user`,
          email: `${role}@max01.test`,
          passwordHash,
          pinHash,
          identifier: role,
        },
      });
    }

    // Wrong PIN must be rejected
    const badPin = await call('/auth/station-login', {
      method: 'POST',
      data: { hospitalCode: 'MAX-01', role: 'doctor', pin: '9999' },
    });
    assert.equal(badPin.status, 401);

    const docToken = (await call('/auth/station-login', {
      method: 'POST',
      data: { hospitalCode: 'MAX-01', role: 'doctor', pin: '1234' },
    })).body.accessToken;
    const labToken = (await call('/auth/station-login', {
      method: 'POST',
      data: { hospitalCode: 'MAX-01', role: 'lab_tech', pin: '1234' },
    })).body.accessToken;
    const pharmToken = (await call('/auth/station-login', {
      method: 'POST',
      data: { hospitalCode: 'MAX-01', role: 'pharmacist', pin: '1234' },
    })).body.accessToken;

    // 1. Register new walk-in patient
    const reg = await call('/workspace/patients', {
      method: 'POST',
      token: docToken,
      data: {
        id: 'pat-live-1',
        uhid: 'QC-2026-5501',
        qrSessionId: 'QC-5501',
        opdTokenNumber: 'OPD-55',
        name: 'Aarav Mehta',
        age: 34,
        gender: 'Male',
        contact: '9811112222',
        chiefComplaint: 'Fever for 2 days',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.patient.name, 'Aarav Mehta');

    // 2. Prescribe CBC test -> mints queue token in SQLite
    const visitUpd = await call('/workspace/patients/pat-live-1/visit', {
      method: 'PUT',
      token: docToken,
      data: {
        prescribedTests: ['test-cbc'],
        assignedSmartRoute: ['test-cbc'],
        status: 'in_transit',
        doctorReviewStatus: 'awaiting_lab_reports',
        tokens: [
          {
            id: 'tok-live-cbc',
            tokenNumber: 'BLD-01',
            testId: 'test-cbc',
            testName: 'Blood Collection',
            departmentId: 'dept-pathology',
            roomNo: 'Room 12',
          },
        ],
      },
    });
    assert.equal(visitUpd.status, 200);
    assert.equal(visitUpd.body.tokens.length, 1);

    // 3. Lab calls token and submits report
    const called = await call('/workspace/tokens/tok-live-cbc', {
      method: 'PATCH',
      token: labToken,
      data: { status: 'called' },
    });
    assert.equal(called.status, 200);

    const labRep = await call('/workspace/lab-report', {
      method: 'POST',
      token: labToken,
      data: {
        queueTokenId: 'tok-live-cbc',
        summary: 'Mild leukocytosis',
        metrics: [{ label: 'TLC', value: '12500', unit: '/uL', normalRange: '4000-11000', flag: 'high' }],
      },
    });
    assert.equal(labRep.status, 201);

    // 4. Doctor issues Rx with explicit medication ID and discharges
    const rxRes = await call('/prescriptions', {
      method: 'POST',
      token: docToken,
      data: {
        id: 'RX-5501-1',
        patientId: 'pat-live-1',
        diagnosis: 'Acute viral syndrome',
        medications: [
          { id: 'med-5501-1', drugName: 'Dolo 650', dose: '650mg', frequency: 'SOS', duration: '3 days', route: 'Oral' },
        ],
      },
    });
    assert.equal(rxRes.status, 201);

    const disRes = await call('/workspace/patients/pat-live-1/discharge', {
      method: 'POST',
      token: docToken,
      data: { doctorNotes: 'Rest and hydration', doctorSignature: 'Dr. Ananya Sen' },
    });
    assert.equal(disRes.status, 200);

    // 5. Pharmacist dispenses medication
    const dispRes = await call('/pharmacy/dispense', {
      method: 'POST',
      token: pharmToken,
      data: {
        prescriptionId: 'RX-5501-1',
        pharmacyName: 'Max Dispensary',
        medicationIds: ['med-5501-1'],
      },
    });
    assert.equal(dispRes.status, 201);

    // 6. Patient public pass lookup returns complete updated record + anonymized peer queue telemetry
    const peerReg = await call('/workspace/patients', {
      method: 'POST',
      token: docToken,
      data: {
        id: 'pat-live-peer',
        uhid: 'QC-2026-5502',
        qrSessionId: 'QC-5502',
        opdTokenNumber: 'OPD-56',
        name: 'Secret Peer Name',
        age: 41,
        gender: 'Female',
        contact: '9999888877',
        chiefComplaint: 'ECG checkup',
      },
    });
    assert.equal(peerReg.status, 201);

    const peerVisit = await call('/workspace/patients/pat-live-peer/visit', {
      method: 'PUT',
      token: docToken,
      data: {
        prescribedTests: ['test-ecg', 'test-cbc'],
        assignedSmartRoute: ['test-ecg', 'test-cbc'],
        status: 'in_transit',
        doctorReviewStatus: 'awaiting_lab_reports',
        tokens: [
          {
            id: 'tok-live-peer-ecg',
            tokenNumber: 'ECG-99',
            testId: 'test-ecg',
            testName: 'ECG',
            departmentId: 'dept-cardiology',
            roomNo: 'Room 104',
            status: 'waiting',
          },
        ],
      },
    });
    assert.equal(peerVisit.status, 200);

    const passRes = await call('/workspace/public-pass/QC-5501?hospital=MAX-01');
    assert.equal(passRes.status, 200);
    assert.equal(passRes.body.patient.status, 'discharged');
    assert.equal(passRes.body.reports.length, 1);
    assert.equal(passRes.body.prescriptions[0].status, 'fully_dispensed');
    assert.ok(passRes.body.fetchedAt, 'fetchedAt timestamp expected');
    assert.ok(Array.isArray(passRes.body.hospitalActiveTokens), 'hospitalActiveTokens array expected');
    const peerTok = passRes.body.hospitalActiveTokens.find(t => t.tokenNumber === 'ECG-99');
    assert.ok(peerTok, 'peer waiting token should be visible in live lab queue counts');
    assert.notEqual(peerTok.patientName, 'Secret Peer Name');
    assert.equal(peerTok.patientUhid, '');

    const switchRes = await call('/workspace/public-pass/QC-5502/next-test', {
      method: 'PUT',
      data: { hospitalCode: 'MAX-01', testId: 'test-cbc' },
    });
    assert.equal(switchRes.status, 200);
    assert.equal(switchRes.body.currentLockedDestinationTestId, 'test-cbc');

    const resetSwitchRes = await call('/workspace/public-pass/QC-5502/next-test', {
      method: 'PUT',
      data: { hospitalCode: 'MAX-01', testId: null },
    });
    assert.equal(resetSwitchRes.status, 200);
    assert.equal(resetSwitchRes.body.currentLockedDestinationTestId, '');

    // 7. JSON visit import using testIds works idempotently
    const imp1 = await call('/visits', {
      method: 'POST',
      token: docToken,
      data: [{ visitId: 'ext-1', name: 'Import Patient', age: 29, gender: 'Female', contact: '9822334455', testIds: ['test-cbc'] }],
    });
    assert.equal(imp1.status, 201);
    assert.deepEqual(imp1.body, { imported: 1, skipped: 0 });
    const imp2 = await call('/visits', {
      method: 'POST',
      token: docToken,
      data: [{ visitId: 'ext-1', name: 'Import Patient', age: 29, gender: 'Female', contact: '9822334455', testIds: ['test-cbc'] }],
    });
    assert.deepEqual(imp2.body, { imported: 0, skipped: 1 });

    // 8. Doctor publishes Final Lab Report with followUpDate & handwritten sheet photo -> visible in BOTH Patient public-pass AND same-hospital Pharmacy scan
    const tinyHandwrittenJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    const finalDisRes = await call('/workspace/patients/pat-live-1/discharge', {
      method: 'POST',
      token: docToken,
      data: {
        doctorNotes: 'Continue Dolo SOS & return for review.',
        doctorSignature: 'Dr. Ananya Sen',
        followUpDate: '2026-12-25',
        handwrittenImage: tinyHandwrittenJpeg,
        medicationsSummary: 'Dolo 650 (650mg)',
        publishFinalReport: true,
      },
    });
    assert.equal(finalDisRes.status, 200);
    assert.ok(finalDisRes.body.finalReport, 'finalReport should be returned when publishFinalReport=true');
    assert.equal(finalDisRes.body.finalReport.testId, 'final-lab-report');
    assert.equal(finalDisRes.body.finalReport.handwrittenImage, tinyHandwrittenJpeg);

    const pharmScan = await call('/pharmacy/scan/QC-5501', { token: pharmToken });
    assert.equal(pharmScan.status, 200);
    assert.ok(Array.isArray(pharmScan.body.reports), 'pharmacy scan must return hospital-scoped reports');
    const pharmFinalRep = pharmScan.body.reports.find(r => r.testId === 'final-lab-report');
    assert.ok(pharmFinalRep, 'pharmacy scan must include Final Lab Report');
    assert.equal(pharmFinalRep.handwrittenImage, tinyHandwrittenJpeg);

    const updatedPass = await call('/workspace/public-pass/QC-5501?hospital=MAX-01');
    assert.equal(updatedPass.status, 200);
    const patientFinalRep = updatedPass.body.reports.find(r => r.testId === 'final-lab-report');
    assert.ok(patientFinalRep, 'patient public pass must receive Final Lab Report');
    assert.equal(patientFinalRep.handwrittenImage, tinyHandwrittenJpeg);

    // 9. Patient starts a New Checkup -> archives completed checkup & resets active workspace, then Visit #2 works cleanly without overwriting Visit #1
    const newCheckupRes = await call('/workspace/public-pass/QC-5501/new-checkup', {
      method: 'POST',
      data: { hospitalCode: 'MAX-01', chiefComplaint: 'Seasonal cough follow-up' },
    });
    assert.equal(newCheckupRes.status, 200);
    assert.equal(newCheckupRes.body.patient.status, 'registered');
    assert.equal(newCheckupRes.body.patient.doctorReviewStatus, 'awaiting_prescription');
    assert.equal(newCheckupRes.body.patient.chiefComplaint, 'Seasonal cough follow-up');
    assert.equal(newCheckupRes.body.reports.length, 0);
    assert.equal(newCheckupRes.body.prescriptions.length, 0);
    assert.equal(newCheckupRes.body.tokens.length, 0);
    assert.equal(newCheckupRes.body.archivedVisits.length, 1);
    assert.ok(
      newCheckupRes.body.archivedVisits[0].reports.some(
        r => r.testId === 'final-lab-report' && r.handwrittenImage === tinyHandwrittenJpeg
      ),
      'archived visit must retain Final Lab Report with handwritten photo'
    );
    assert.equal(newCheckupRes.body.archivedVisits[0].prescriptions[0].medications[0].drugName, 'Dolo 650');

    // Pharmacy scan after reset sees zero old active prescriptions/reports
    const pharmAfterReset = await call('/pharmacy/scan/QC-5501', { token: pharmToken });
    assert.equal(pharmAfterReset.status, 200);
    assert.equal(pharmAfterReset.body.prescriptions.length, 0);
    assert.equal(pharmAfterReset.body.reports.length, 0);

    // Visit #2 discharge creates its own Final Lab Report without clobbering Visit #1 archive
    const visit2DisRes = await call('/workspace/patients/pat-live-1/discharge', {
      method: 'POST',
      token: docToken,
      data: {
        doctorNotes: 'Cough clear after examination.',
        doctorSignature: 'Dr. Ananya Sen',
        followUpDate: '2027-01-05',
        publishFinalReport: true,
      },
    });
    assert.equal(visit2DisRes.status, 200);
    const visit2Pass = await call('/workspace/public-pass/QC-5501?hospital=MAX-01');
    assert.equal(visit2Pass.status, 200);
    assert.equal(visit2Pass.body.reports.length, 1);
    assert.equal(visit2Pass.body.archivedVisits.length, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await prisma.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
