import type {
  ArchivedVisitRecord,
  ClinicalReport,
  Hospital,
  Patient,
  Prescription,
} from '../types';
import { sanitizeClinicalImageUrl } from './clinicalImageUpload';

function escapeHtml(raw: string | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderReportBlockHtml(report: ClinicalReport): string {
  const isFinal = report.testId === 'final-lab-report';
  const metricsRows = (report.metrics || [])
    .map(
      m => `<tr>
        <td>${escapeHtml(m.label)}</td>
        <td><strong>${escapeHtml(m.value)}</strong></td>
        <td>${escapeHtml(m.unit)}</td>
        <td>${escapeHtml(m.normalRange)}</td>
        <td>${escapeHtml(m.flag || 'normal')}</td>
      </tr>`
    )
    .join('');
  const safePhoto = sanitizeClinicalImageUrl(report.handwrittenImage);
  const photoHtml = safePhoto
    ? `<div style="margin-top:10px;">
        <div class="sub-label">Doctor Handwritten Sheet / Prescription Photo</div>
        <img src="${escapeHtml(safePhoto)}" alt="Handwritten note" style="max-width:100%;max-height:420px;border:1px solid #cbd5e1;border-radius:6px;margin-top:4px;display:block;" />
      </div>`
    : '';

  return `<div class="report-card ${isFinal ? 'final-card' : ''}">
    <div class="report-head">
      <div>
        <strong>${escapeHtml(report.testName)}</strong>
        ${isFinal ? '<span class="pill">Final Lab Report</span>' : ''}
      </div>
      <span class="muted">${escapeHtml(report.timestamp || '')} · ${escapeHtml(report.roomNo || '')}</span>
    </div>
    ${report.summary ? `<p class="summary">${escapeHtml(report.summary)}</p>` : ''}
    ${report.doctorNotes ? `<p class="note"><strong>Doctor Advice:</strong> ${escapeHtml(report.doctorNotes)}</p>` : ''}
    ${report.followUpDate ? `<p class="note"><strong>Follow-Up Visit:</strong> ${escapeHtml(report.followUpDate)}</p>` : ''}
    ${
      metricsRows
        ? `<table>
            <thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Reference</th><th>Flag</th></tr></thead>
            <tbody>${metricsRows}</tbody>
          </table>`
        : ''
    }
    ${photoHtml}
  </div>`;
}

/**
 * Compiles one or more archived visits (plus optional active-visit reports/prescriptions)
 * into a standalone printable & downloadable HTML clinical history dossier.
 */
export function downloadCompiledHistoryHtml(
  patient: Patient,
  hospital: Hospital,
  archivedVisits: ArchivedVisitRecord[],
  currentReports: ClinicalReport[] = [],
  currentPrescriptions: Prescription[] = [],
  filenamePrefix?: string
): void {
  const visitSections = archivedVisits
    .map((v, idx) => {
      const visitDate = v.completedAt
        ? new Date(v.completedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
        : '';
      const sortedReports = [...(v.reports || [])].sort(
        (a, b) => (a.testId === 'final-lab-report' ? 0 : 1) - (b.testId === 'final-lab-report' ? 0 : 1)
      );
      const rxListHtml = (v.prescriptions || [])
        .map(rx => {
          const rxPhoto = sanitizeClinicalImageUrl(rx.handwrittenImage);
          const medItems = (rx.medications || [])
            .map(
              m =>
                `<li><strong>${escapeHtml(m.drugName)}</strong> ${escapeHtml(m.dose)} — ${escapeHtml(m.frequency)} · ${escapeHtml(m.duration)}${m.instructions ? ` (${escapeHtml(m.instructions)})` : ''}</li>`
            )
            .join('');
          return `<div class="rx-box">
            <div class="sub-label">Prescribed Medicines · ${escapeHtml(rx.id)} (${escapeHtml(rx.status.replace('_', ' '))})</div>
            <ul>${medItems}</ul>
            ${rx.followUpDate ? `<div class="muted" style="margin-top:4px;">Follow-Up: ${escapeHtml(rx.followUpDate)}</div>` : ''}
            ${rxPhoto && !sortedReports.some(r => sanitizeClinicalImageUrl(r.handwrittenImage) === rxPhoto) ? `<img src="${escapeHtml(rxPhoto)}" alt="Rx photo" style="max-width:100%;max-height:380px;border:1px solid #cbd5e1;border-radius:6px;margin-top:8px;" />` : ''}
          </div>`;
        })
        .join('');

      return `<section class="visit-block">
        <div class="visit-header">
          <div>
            <h2>Checkup #${archivedVisits.length - idx} · Token ${escapeHtml(v.opdTokenNumber || 'OPD')}</h2>
            <div class="muted">${escapeHtml(visitDate)} · ${escapeHtml(v.doctorName)} ${v.doctorRoom ? `(${escapeHtml(v.doctorRoom)})` : ''}</div>
          </div>
          ${v.followUpDate ? `<span class="pill">Follow-Up: ${escapeHtml(v.followUpDate)}</span>` : ''}
        </div>
        <div class="meta-strip">
          <span><strong>Chief Complaint:</strong> ${escapeHtml(v.chiefComplaint)}</span>
          ${v.diagnosis ? `<span><strong>Diagnosis:</strong> ${escapeHtml(v.diagnosis)}</span>` : ''}
        </div>
        ${v.doctorNotes ? `<div class="advice-box"><strong>Doctor Notes:</strong> ${escapeHtml(v.doctorNotes)}</div>` : ''}
        ${sortedReports.map(renderReportBlockHtml).join('')}
        ${rxListHtml}
      </section>`;
    })
    .join('');

  const activeSection =
    currentReports.length > 0 || currentPrescriptions.length > 0
      ? `<section class="visit-block">
          <div class="visit-header">
            <div>
              <h2>Current Active Visit · Token ${escapeHtml(patient.opdTokenNumber || 'OPD')}</h2>
              <div class="muted">${escapeHtml(patient.registrationTime || 'Today')} · ${escapeHtml(patient.prescribedDoctorName)}</div>
            </div>
          </div>
          ${[...currentReports]
            .sort((a, b) => (a.testId === 'final-lab-report' ? 0 : 1) - (b.testId === 'final-lab-report' ? 0 : 1))
            .map(renderReportBlockHtml)
            .join('')}
          ${currentPrescriptions
            .map(
              rx => `<div class="rx-box">
                <div class="sub-label">Current Prescription · ${escapeHtml(rx.id)}</div>
                <ul>${rx.medications
                  .map(m => `<li><strong>${escapeHtml(m.drugName)}</strong> ${escapeHtml(m.dose)} — ${escapeHtml(m.frequency)} · ${escapeHtml(m.duration)}</li>`)
                  .join('')}</ul>
              </div>`
            )
            .join('')}
        </section>`
      : '';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(patient.name)} — Compiled Clinical History (${escapeHtml(hospital.shortName || hospital.name)})</title>
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;background:#f8fafc;margin:0;padding:24px;}
    .page{max-width:860px;margin:0 auto;background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:28px;}
    .top{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;border-bottom:2px solid #087c80;padding-bottom:14px;margin-bottom:20px;}
    h1{margin:0;font-size:20px;color:#102a43;}
    h2{margin:0;font-size:15px;color:#102a43;}
    .muted{font-size:12px;color:#64748b;margin-top:3px;}
    .patient-bar{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:20px;font-size:12.5px;}
    .visit-block{border:1px solid #cbd5e1;border-radius:8px;padding:16px;margin-bottom:18px;page-break-inside:avoid;}
    .visit-header{display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:10px;}
    .meta-strip{display:flex;flex-wrap:wrap;gap:14px;font-size:12.5px;margin-bottom:10px;}
    .advice-box{background:#f0fdfa;border:1px solid #99f6e4;border-radius:6px;padding:10px 12px;font-size:12.5px;margin-bottom:12px;}
    .report-card{border:1px solid #e2e8f0;border-radius:6px;padding:12px;margin-bottom:10px;background:#fff;}
    .final-card{border-color:#087c80;background:#f0fdfa/40;}
    .report-head{display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:6px;font-size:13px;}
    .pill{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;background:#087c80;color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;}
    .summary,.note{margin:4px 0;font-size:12.5px;line-height:1.5;}
    table{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px;}
    th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;}
    th{background:#f8fafc;color:#475569;font-weight:600;}
    .rx-box{background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;margin-top:10px;font-size:12.5px;}
    .sub-label{font-size:11px;font-weight:700;text-transform:uppercase;color:#102a43;margin-bottom:4px;}
    ul{margin:4px 0 0 18px;padding:0;}
    li{margin:3px 0;}
    .footer{margin-top:20px;border-top:1px solid #e2e8f0;padding-top:10px;font-size:11px;color:#64748b;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;}
  </style>
</head>
<body>
  <div class="page">
    <div class="top">
      <div>
        <h1>${escapeHtml(hospital.name)}</h1>
        <div class="muted">${escapeHtml(hospital.address || '')}${hospital.contactNumber ? ` · ${escapeHtml(hospital.contactNumber)}` : ''}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;font-weight:700;color:#087c80;text-transform:uppercase;">Compiled Medical History</div>
        <div class="muted">Generated ${escapeHtml(new Date().toLocaleString())}</div>
      </div>
    </div>
    <div class="patient-bar">
      <div><strong>Patient:</strong> ${escapeHtml(patient.name)}</div>
      <div><strong>UHID:</strong> ${escapeHtml(patient.uhid)}</div>
      <div><strong>Age / Gender:</strong> ${escapeHtml(String(patient.age))}Y / ${escapeHtml(patient.gender)}</div>
      <div><strong>Compiled Checkups:</strong> ${archivedVisits.length}${currentReports.length > 0 ? ' + Active' : ''}</div>
    </div>
    ${visitSections}
    ${activeSection}
    <div class="footer">
      <span>QCare Hospital Clinical Record · Compiled Patient Dossier</span>
      <span>Hospital Code: ${escapeHtml(hospital.code)}</span>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenamePrefix || patient.uhid || 'patient'}-compiled-history.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
