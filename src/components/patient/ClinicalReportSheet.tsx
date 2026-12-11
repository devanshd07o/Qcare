import React, { useState, useEffect } from 'react';
import {
  Printer,
  Download,
  FileText,
  ArrowLeft,
  Search,
  Upload,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Stethoscope,
} from 'lucide-react';
import { ClinicalReport, Patient } from '../../types';
import { useHospitalStore } from '../../store/useHospitalStore';

interface ClinicalReportSheetProps {
  reports: ClinicalReport[];
  patient?: Patient;
  patientUhid: string;
  patientName: string;
  initialTestId?: string | null;
  prefillUploadTest?: { testId: string; testName: string } | null;
  archivedVisitsCount?: number;
  onOpenHistory?: () => void;
  onConsumePrefill?: () => void;
  onBack?: () => void;
}

type ReportFilter = 'all' | 'attention' | 'normal';

function getReportHealthMeta(report: ClinicalReport) {
  const hasCritical =
    report.isCritical || report.metrics.some(m => m.flag === 'critical');
  const hasAbnormal =
    hasCritical || report.metrics.some(m => m.flag === 'high' || m.flag === 'low');

  if (hasCritical) {
    return {
      category: 'attention' as const,
      badgeLabel: 'Needs Urgent Attention',
      badgeClass: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
      accentBorder: 'border-l-[#DC2626]',
    };
  }
  if (hasAbnormal) {
    return {
      category: 'attention' as const,
      badgeLabel: 'Needs Attention',
      badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
      accentBorder: 'border-l-[#D97706]',
    };
  }
  return {
    category: 'normal' as const,
    badgeLabel: 'All Normal',
    badgeClass: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
    accentBorder: 'border-l-[#047857]',
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadFormattedHospitalReportHtml(
  report: ClinicalReport,
  hospitalName: string,
  hospitalCode: string,
  patient?: Patient
) {
  const rowsHtml =
    report.metrics.length > 0
      ? report.metrics
          .map(
            m => `
        <tr>
          <td>${escapeHtml(m.label)}</td>
          <td style="font-weight:600;color:${
            m.flag === 'critical'
              ? '#b91c1c'
              : m.flag === 'high' || m.flag === 'low'
                ? '#b45309'
                : '#0f172a'
          }">${escapeHtml(m.value)} ${escapeHtml(m.unit || '')}</td>
          <td>${escapeHtml(m.normalRange || '—')}</td>
          <td style="text-transform:uppercase;font-size:11px;font-weight:700">${escapeHtml(m.flag)}</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="4">${escapeHtml(report.summary)}</td></tr>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(report.testName)} - ${escapeHtml(report.patientName)}</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; }
  .sheet { max-width: 820px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 28px 32px; }
  .letterhead { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #102a43; padding-bottom: 14px; gap: 16px; }
  .hosp { font-size: 20px; font-weight: 700; color: #102a43; margin: 0; }
  .sub { font-size: 12px; color: #475569; margin-top: 3px; }
  .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px 16px; margin-top: 16px; font-size: 12px; }
  .label { color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; display: block; }
  .title { font-size: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid #0f172a; padding-bottom: 6px; margin: 20px 0 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; border-bottom: 1px solid #cbd5e1; padding: 8px; background: #f8fafc; }
  td { padding: 10px 8px; border-bottom: 1px solid #e2e8f0; }
  .notes { margin-top: 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 14px; font-size: 13px; line-height: 1.5; }
  .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 12px; color: #475569; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="letterhead">
      <div>
        <h1 class="hosp">${escapeHtml(hospitalName)}</h1>
        <div class="sub">Diagnostic Laboratory &amp; Clinical Report · Center ${escapeHtml(hospitalCode)}</div>
      </div>
      <div style="text-align:right;font-size:12px;">
        <strong>DIAGNOSTIC REPORT</strong>
        <div class="sub">${escapeHtml(report.timestamp)}</div>
      </div>
    </div>
    <div class="meta">
      <div><span class="label">Patient Name</span><strong>${escapeHtml(report.patientName)}</strong></div>
      <div><span class="label">Age / Gender</span><strong>${patient ? `${patient.age}Y / ${escapeHtml(patient.gender)}` : 'OPD Patient'}</strong></div>
      <div><span class="label">UHID</span><strong>${escapeHtml(report.patientUhid)}</strong></div>
      <div><span class="label">Referred By</span><strong>${escapeHtml(patient?.prescribedDoctorName || 'Attending Physician')}</strong></div>
      <div><span class="label">Reported By</span><strong>${escapeHtml(report.technicianName)}</strong></div>
      <div><span class="label">Status</span><strong>${report.status === 'verified_by_doctor' ? 'Doctor Reviewed' : 'Lab Ready'}</strong></div>
    </div>
    <div class="title">${escapeHtml(report.testName)}</div>
    <table>
      <thead>
        <tr>
          <th>Test Parameter</th>
          <th>Observed Value</th>
          <th>Normal Range</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    ${(() => {
      const followUpHtml = report.followUpDate
        ? `<div class="notes" style="margin-top:12px;background:#f0fdfa;border-color:#99f6e4;">
            <span class="label" style="margin-bottom:4px;color:#0f766e;">Recommended Follow-Up Date</span>
            <div style="font-weight:700;color:#115e59;">${escapeHtml(report.followUpDate)}</div>
          </div>`
        : '';
      const validHandwritten =
        typeof report.handwrittenImage === 'string' &&
        /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(report.handwrittenImage.trim())
          ? report.handwrittenImage.trim()
          : '';
      const photoHtml = validHandwritten
        ? `<div class="notes" style="margin-top:12px;">
            <span class="label" style="margin-bottom:6px;">Doctor Handwritten Sheet / Prescription Photo</span>
            <img src="${escapeHtml(validHandwritten)}" alt="Doctor handwritten note" style="max-width:100%;max-height:520px;border:1px solid #cbd5e1;border-radius:6px;display:block;" />
          </div>`
        : '';
      return `<div class="notes">
      <span class="label" style="margin-bottom:4px;">Interpretation &amp; Advice</span>
      <div>${escapeHtml(report.doctorNotes || report.summary)}</div>
    </div>${followUpHtml}${photoHtml}`;
    })()}
    <div class="footer">
      <div>Prepared at ${escapeHtml(report.roomNo || hospitalName)}</div>
      <div><strong>${escapeHtml(report.doctorSignature || patient?.prescribedDoctorName || 'Medical Officer')}</strong> · Authorized Signatory</div>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${report.patientUhid}_${report.testName.replace(/[^a-z0-9]+/gi, '_')}_Report.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ClinicalReportSheet: React.FC<ClinicalReportSheetProps> = ({
  reports,
  patient,
  patientUhid,
  patientName,
  initialTestId,
  prefillUploadTest,
  archivedVisitsCount = 0,
  onOpenHistory,
  onConsumePrefill,
  onBack,
}) => {
  const { currentHospital, tests, uploadExternalPatientReport, prescriptions, language } = useHospitalStore();
  const hi = language === 'hi';

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReportFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Upload Outside Report Modal state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadTestId, setUploadTestId] = useState<string>('external-upload');
  const [uploadTestName, setUploadTestName] = useState('');
  const [uploadLabName, setUploadLabName] = useState('');
  const [uploadSummary, setUploadSummary] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadFileLabel, setUploadFileLabel] = useState('');
  const [uploadMetrics, setUploadMetrics] = useState<
    { label: string; value: string; unit: string; normalRange: string; flag: 'normal' | 'high' | 'low' | 'critical' }[]
  >([{ label: '', value: '', unit: '', normalRange: '', flag: 'normal' }]);

  useEffect(() => {
    if (initialTestId) {
      const match = reports.find(r => r.testId === initialTestId);
      if (match) setSelectedReportId(match.id);
      onConsumePrefill?.();
    }
  }, [initialTestId, reports, onConsumePrefill]);

  useEffect(() => {
    if (prefillUploadTest) {
      setUploadTestId(prefillUploadTest.testId);
      setUploadTestName(prefillUploadTest.testName);
      setShowUploadModal(true);
      onConsumePrefill?.();
    }
  }, [prefillUploadTest, onConsumePrefill]);

  const pendingPrescribedTests = (patient?.prescribedTests || [])
    .filter(tId => !(patient?.completedTests || []).includes(tId))
    .map(tId => tests.find(t => t.id === tId))
    .filter(Boolean);

  const selectedReport = selectedReportId ? reports.find(r => r.id === selectedReportId) || null : null;

  const openBlankUpload = () => {
    setUploadTestId('external-upload');
    setUploadTestName('');
    setUploadLabName('');
    setUploadSummary('');
    setUploadNotes('');
    setUploadFileLabel('');
    setUploadMetrics([{ label: '', value: '', unit: '', normalRange: '', flag: 'normal' }]);
    setShowUploadModal(true);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return;
    const resolvedName = uploadTestName.trim();
    if (!resolvedName) return;

    const cleanMetrics = uploadMetrics.filter(m => m.label.trim() && m.value.trim());
    const resolvedSummary =
      uploadSummary.trim() ||
      (cleanMetrics.length > 0
        ? `${resolvedName}: ${cleanMetrics.map(m => `${m.label} ${m.value} ${m.unit}`.trim()).join(', ')}`
        : uploadFileLabel
          ? `Attached report document (${uploadFileLabel}) uploaded by patient.`
          : `${resolvedName} uploaded by patient.`);

    const beforeCount = reports.length;
    uploadExternalPatientReport({
      patientId: patient.id,
      testId: uploadTestId,
      testName: resolvedName,
      labName: uploadLabName.trim() || 'Outside Diagnostic Lab',
      summary: resolvedSummary,
      notes: uploadFileLabel
        ? `${uploadNotes.trim()}${uploadNotes.trim() ? ' · ' : ''}File: ${uploadFileLabel}`
        : uploadNotes.trim(),
      metrics: cleanMetrics,
    });
    setShowUploadModal(false);
    setSelectedReportId(null);
    void beforeCount;
  };

  // ══════════════════════════════════════════════════════════════════════
  // FOCUSED HOSPITAL DIAGNOSTIC REPORT DOCUMENT VIEW (Single Report)
  // ══════════════════════════════════════════════════════════════════════
  if (selectedReport) {
    const meta = getReportHealthMeta(selectedReport);
    const isPatientUpload = selectedReport.counterId === 'external' || selectedReport.technicianName.startsWith('Patient Upload');

    return (
      <div className="space-y-4">
        {/* Document Controls Bar (hidden in print) */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-2.5 bg-white border border-[#E2E8F0] rounded-[10px] px-4 py-3">
          <button
            type="button"
            onClick={() => setSelectedReportId(null)}
            className="min-h-[38px] px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{hi ? 'सभी रिपोर्ट पर वापस जाएँ' : 'All Reports'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadFormattedHospitalReportHtml(
                  selectedReport,
                  currentHospital.name,
                  currentHospital.code,
                  patient
                )
              }
              className="min-h-[38px] px-3.5 py-1.5 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#087C80]" />
              <span>Download Report</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-3.5 py-1.5 rounded-[8px] bg-[#087C80] hover:bg-[#066569] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Official Hospital Paper Report Sheet */}
        <article className="max-w-[840px] mx-auto bg-white border border-[#CBD5E1] rounded-[8px] shadow-[0_2px_10px_rgba(15,23,42,0.05)] overflow-hidden">
          {/* Hospital Letterhead Header */}
          <header className="px-5 sm:px-8 py-5 border-b-2 border-[#102A43] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[8px] bg-[#102A43] text-white flex items-center justify-center font-bold text-base shrink-0">
                Q
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-base sm:text-lg text-[#102A43] leading-tight">
                  {currentHospital.name}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Department of Diagnostic &amp; Laboratory Services · {currentHospital.city} ({currentHospital.code})
                </p>
              </div>
            </div>

            <div className="sm:text-right shrink-0">
              <div
                className={`text-[11px] font-bold uppercase tracking-[0.06em] ${
                  selectedReport.testId === 'final-lab-report' ? 'text-[#087C80]' : 'text-[#102A43]'
                }`}
              >
                {selectedReport.testId === 'final-lab-report'
                  ? 'FINAL LAB REPORT & FOLLOW-UP'
                  : 'DIAGNOSTIC TEST REPORT'}
              </div>
              <div className="text-xs text-[#64748B] tabular-nums mt-0.5">
                {selectedReport.timestamp}
              </div>
            </div>
          </header>

          {/* Patient & Sample Metadata Box */}
          <div className="mx-4 sm:mx-8 mt-5 rounded-[6px] border border-[#CBD5E1] bg-[#F8FAFC] grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 p-4 text-xs">
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                Patient Name
              </span>
              <span className="font-semibold text-[#0F172A] block truncate mt-0.5">
                {selectedReport.patientName}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                Age / Gender
              </span>
              <span className="font-semibold text-[#0F172A] tabular-nums block mt-0.5">
                {patient ? `${patient.age} Years · ${patient.gender}` : 'OPD Patient'}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                Patient UHID
              </span>
              <span className="font-semibold text-[#102A43] tabular-nums block mt-0.5">
                {selectedReport.patientUhid}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                Referring Doctor
              </span>
              <span className="font-medium text-[#0F172A] block truncate mt-0.5">
                {patient?.prescribedDoctorName || 'Doctor'}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                {isPatientUpload ? 'Lab / Source' : 'Performed By'}
              </span>
              <span className="font-medium text-[#0F172A] block truncate mt-0.5">
                {selectedReport.technicianName}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                Overall Result
              </span>
              <span
                className={`inline-block mt-0.5 px-2 py-0.5 rounded-[6px] text-[10px] font-semibold border ${meta.badgeClass}`}
              >
                {meta.badgeLabel}
              </span>
            </div>
          </div>

          {/* Investigation Heading */}
          <div className="mx-4 sm:mx-8 mt-6 pb-2 border-b border-[#0F172A] flex items-baseline justify-between gap-2 flex-wrap">
            <h3 className="text-[15px] font-bold uppercase tracking-[0.04em] text-[#0F172A]">
              {selectedReport.testName}
            </h3>
            {selectedReport.technicalName && selectedReport.technicalName !== selectedReport.testName && (
              <span className="text-xs text-[#64748B]">{selectedReport.technicalName}</span>
            )}
          </div>

          {/* Diagnostic Results Table */}
          <div className="mx-4 sm:mx-8 mt-3">
            {selectedReport.metrics.length > 0 ? (
              <>
                {/* Desktop Crisp Clinical Table */}
                <table className="hidden sm:table w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                      <th className="text-left py-2.5 px-3">Test Parameter</th>
                      <th className="text-left py-2.5 px-3">Observed Value</th>
                      <th className="text-left py-2.5 px-3">Normal Range</th>
                      <th className="text-right py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {selectedReport.metrics.map((metric, idx) => {
                      const isNormal = metric.flag === 'normal';
                      const isCrit = metric.flag === 'critical';
                      const rowBg = isCrit
                        ? 'bg-[#FEF2F2]/70'
                        : !isNormal
                          ? 'bg-[#FFFBEB]/70'
                          : 'bg-white';
                      const valueColor = isCrit
                        ? 'text-[#B91C1C] font-bold'
                        : !isNormal
                          ? 'text-[#B45309] font-bold'
                          : 'text-[#0F172A] font-semibold';
                      const pillClass = isCrit
                        ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                        : !isNormal
                          ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                          : 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]';

                      return (
                        <tr key={idx} className={rowBg}>
                          <td className="py-3 px-3 font-medium text-[#0F172A]">{metric.label}</td>
                          <td className={`py-3 px-3 tabular-nums ${valueColor}`}>
                            {metric.value}{' '}
                            {metric.unit && (
                              <span className="text-xs font-normal text-[#64748B]">{metric.unit}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs text-[#475569] tabular-nums">
                            {metric.normalRange || '—'}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-[6px] text-[10px] font-semibold uppercase border ${pillClass}`}
                            >
                              {metric.flag}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Mobile Zero-Overflow Parameter Rows */}
                <div className="sm:hidden border border-[#E2E8F0] rounded-[8px] divide-y divide-[#E2E8F0] overflow-hidden">
                  {selectedReport.metrics.map((metric, idx) => {
                    const isNormal = metric.flag === 'normal';
                    const isCrit = metric.flag === 'critical';
                    const pillClass = isCrit
                      ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                      : !isNormal
                        ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                        : 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]';

                    return (
                      <div
                        key={idx}
                        className={`p-3 space-y-1.5 ${
                          isCrit ? 'bg-[#FEF2F2]/60' : !isNormal ? 'bg-[#FFFBEB]/60' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[13px] text-[#0F172A]">{metric.label}</span>
                          <span
                            className={`px-2 py-0.5 rounded-[6px] text-[10px] font-semibold uppercase border shrink-0 ${pillClass}`}
                          >
                            {metric.flag}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                          <span
                            className={`font-bold text-sm ${
                              isCrit ? 'text-[#B91C1C]' : !isNormal ? 'text-[#B45309]' : 'text-[#0F172A]'
                            }`}
                          >
                            {metric.value} {metric.unit}
                          </span>
                          <span className="text-[#64748B]">Normal: {metric.normalRange || '—'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="p-4 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] leading-relaxed">
                {selectedReport.summary}
              </div>
            )}
          </div>

          {/* Interpretation & Doctor Advice */}
          <div className="mx-4 sm:mx-8 mt-5 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569] block">
                {language === 'hi' ? 'डॉक्टर सलाह और निष्कर्ष' : 'Interpretation & Advice'}
              </span>
              {selectedReport.followUpDate && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4F4] border border-[#087C80]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#087C80] tabular-nums">
                  {language === 'hi' ? 'अगली विज़िट:' : 'Follow-Up:'} {selectedReport.followUpDate}
                </span>
              )}
            </div>
            <p className="text-[13px] text-[#0F172A] leading-[1.6] max-w-prose">
              {selectedReport.summary}
            </p>
            {selectedReport.doctorNotes && (
              <p className="text-[13px] text-[#102A43] font-medium pt-1.5 border-t border-[#E2E8F0]">
                {language === 'hi' ? 'डॉक्टर नोट:' : 'Doctor Note:'} {selectedReport.doctorNotes}
              </p>
            )}
            {selectedReport.technicianNotes && (
              <p className="text-xs text-[#64748B]">
                Additional Note: {selectedReport.technicianNotes}
              </p>
            )}
          </div>

          {(() => {
            const linkedRxList =
              selectedReport.testId === 'final-lab-report'
                ? prescriptions.filter(
                    p =>
                      (p.patientId === selectedReport.patientId ||
                        p.patientUhid.toUpperCase() === selectedReport.patientUhid.toUpperCase()) &&
                      (p.hospitalId
                        ? p.hospitalId === currentHospital.id
                        : !p.hospitalCode || p.hospitalCode.toUpperCase() === currentHospital.code.toUpperCase())
                  )
                : [];
            const validPhoto =
              typeof selectedReport.handwrittenImage === 'string' &&
              /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(
                selectedReport.handwrittenImage.trim()
              )
                ? selectedReport.handwrittenImage.trim()
                : '';

            return (
              <>
                {linkedRxList.length > 0 && (
                  <div className="mx-4 sm:mx-8 mt-4 rounded-[6px] border border-[#087C80]/25 bg-[#F0FDFA] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-[#087C80]">
                        {language === 'hi'
                          ? 'लिखी गई दवाइयाँ (मेडिकल स्टोर से लिंक)'
                          : 'Prescribed Medicines (Linked to Hospital Store)'}
                      </span>
                      <span className="text-[11px] font-semibold text-[#115E59] tabular-nums">
                        {linkedRxList.reduce((sum, rx) => sum + rx.medications.length, 0)}{' '}
                        {language === 'hi' ? 'दवाइयाँ' : 'items'}
                      </span>
                    </div>
                    <ul className="divide-y divide-[#087C80]/15 text-[13px]">
                      {linkedRxList.flatMap(rx =>
                        rx.medications.map(med => (
                          <li key={med.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#0F172A]">
                              {med.drugName}{' '}
                              <span className="font-normal text-[#475569]">{med.dose}</span>
                            </span>
                            <span className="text-xs text-[#0F766E] tabular-nums">
                              {med.frequency} · {med.duration}
                            </span>
                          </li>
                        ))
                      )}
                    </ul>
                    <p className="text-[11px] text-[#0F766E]">
                      {language === 'hi'
                        ? 'आप ये दवाइयाँ इसी अस्पताल के मेडिकल स्टोर से QR दिखाकर या किसी भी बाहर के मेडिकल स्टोर से पर्ची प्रिंट दिखाकर ले सकते हैं।'
                        : 'Collect via QR at this hospital medical store or print your prescription for any outside pharmacy.'}
                    </p>
                  </div>
                )}

                {validPhoto && (
                  <div className="mx-4 sm:mx-8 mt-4 rounded-[6px] border border-[#E2E8F0] bg-white p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-[#102A43]">
                        {language === 'hi'
                          ? 'डॉक्टर की हस्तलिखित रिपोर्ट / पर्ची'
                          : 'Doctor Handwritten Report / Note Photo'}
                      </span>
                      <a
                        href={validPhoto}
                        download={`${selectedReport.patientUhid || 'patient'}-doctor-handwritten-note.jpg`}
                        className="text-xs font-semibold text-[#087C80] hover:underline"
                      >
                        {language === 'hi' ? 'फोटो डाउनलोड करें' : 'Download Photo'}
                      </a>
                    </div>
                    <img
                      src={validPhoto}
                      alt="Doctor handwritten clinical note"
                      className="max-h-72 w-auto rounded-[6px] border border-[#CBD5E1] bg-[#F8FAFC] object-contain"
                    />
                    <details className="text-xs text-[#475569]">
                      <summary className="cursor-pointer font-semibold text-[#087C80] select-none py-1">
                        {language === 'hi' ? 'बड़ा आकार देखें' : 'View full-width photo'}
                      </summary>
                      <img
                        src={validPhoto}
                        alt="Doctor handwritten clinical note enlarged"
                        className="mt-2 w-full rounded-[6px] border border-[#CBD5E1] bg-white object-contain"
                      />
                    </details>
                  </div>
                )}
              </>
            );
          })()}

          {/* Official Sign-Off Footer */}
          <footer className="mx-4 sm:mx-8 mt-6 mb-6 pt-4 border-t border-[#CBD5E1] flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-xs text-[#64748B]">
            <div>
              <div>*** End of Report ***</div>
              <div className="mt-0.5">
                {isPatientUpload
                  ? `Source: ${selectedReport.technicianName}`
                  : `Performed at ${selectedReport.roomNo || currentHospital.shortName} · ${selectedReport.technicianName}`}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="font-semibold text-[#0F172A] flex items-center sm:justify-end gap-1.5">
                <Stethoscope className="w-3.5 h-3.5 text-[#087C80]" />
                <span>
                  {selectedReport.doctorSignature || patient?.prescribedDoctorName || 'Attending Physician'}
                </span>
              </div>
              <div className="text-[11px] text-[#64748B]">
                {selectedReport.status === 'verified_by_doctor'
                  ? 'Reviewed & Signed Off'
                  : 'For Doctor Consultation Review'}
              </div>
            </div>
          </footer>
        </article>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════
  // SCALABLE REPORTS INBOX VIEW (Supports 1 to 50+ Reports Cleanly)
  // ══════════════════════════════════════════════════════════════════════
  const attentionCount = reports.filter(r => getReportHealthMeta(r).category === 'attention').length;
  const normalCount = reports.length - attentionCount;

  const filteredReports = reports
    .filter(r => {
      const meta = getReportHealthMeta(r);
      if (filter === 'attention' && meta.category !== 'attention') return false;
      if (filter === 'normal' && meta.category !== 'normal') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          r.testName.toLowerCase().includes(q) ||
          r.summary.toLowerCase().includes(q) ||
          r.metrics.some(m => m.label.toLowerCase().includes(q))
        );
      }
      return true;
    })
    .sort((a, b) => {
      const aFinal = a.testId === 'final-lab-report' ? 0 : 1;
      const bFinal = b.testId === 'final-lab-report' ? 0 : 1;
      return aFinal - bFinal;
    });

  return (
    <div className="space-y-5">
      {/* Top Reports Header + Upload Action */}
      <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold text-[#0F172A] leading-tight">
              {hi ? `मेरी जांच रिपोर्ट्स (${reports.length})` : `Diagnostic Reports (${reports.length})`}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {hi
                ? 'किसी भी रिपोर्ट पर टैप करके पूरा अस्पताल रिपोर्ट पेज खोलें।'
                : 'Select any test below to view its formatted hospital report sheet.'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {patient && (
              <button
                type="button"
                onClick={openBlankUpload}
                className="min-h-[38px] px-3.5 py-2 rounded-[8px] bg-[#087C80] hover:bg-[#066569] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{hi ? 'बाहरी रिपोर्ट अपलोड करें' : 'Upload Outside Report'}</span>
              </button>
            )}

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-[38px] px-3 py-2 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#64748B]" />
                <span>{hi ? 'यात्रा पर वापस' : 'Journey'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & Search Bar (Shown when reports exist) */}
        {reports.length > 0 && (
          <div className="pt-3 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Filter reports">
              {(
                [
                  { id: 'all', label: `All (${reports.length})` },
                  { id: 'attention', label: `Needs Attention (${attentionCount})` },
                  { id: 'normal', label: `Normal (${normalCount})` },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-[8px] text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#102A43] text-white border-[#102A43]'
                      : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {reports.length > 2 && (
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search test report..."
                  className="w-full h-9 pl-8 pr-3 rounded-[8px] border border-[#CBD5E1] bg-white text-base md:text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#087C80]"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Empty State vs Clean Summary List */}
      {reports.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-[10px] border border-[#E2E8F0] space-y-3">
          <div className="w-11 h-11 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#64748B] mx-auto">
            <FileText className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-[#0F172A]">
            {hi ? 'अभी कोई रिपोर्ट उपलब्ध नहीं है' : 'No Reports Ready Yet'}
          </h3>
          <p className="text-xs text-[#64748B] max-w-md mx-auto leading-relaxed">
            {hi
              ? 'लैब द्वारा जांच पूरी होते ही आपकी रिपोर्ट यहाँ जुड़ जाएगी। यदि आपके पास पहले से बाहर की रिपोर्ट है तो ऊपर "अपलोड करें" पर टैप करें।'
              : 'Your test results will appear here automatically once completed by the lab, or you can upload an outside report anytime.'}
          </p>
          {archivedVisitsCount > 0 && onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-[8px] bg-[#E6F4F4] border border-[#087C80]/30 text-[#087C80] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>
                {hi
                  ? `पिछले ${archivedVisitsCount} चेकअप की रिपोर्ट्स इतिहास में देखें व संकलित करें`
                  : `View & Compile ${archivedVisitsCount} Archived Checkup(s) in History`}
              </span>
            </button>
          )}
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-[10px] border border-[#E2E8F0] text-xs text-[#64748B]">
          No reports match your current filter.
        </div>
      ) : (
        <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] divide-y divide-[#E2E8F0] overflow-hidden">
          {filteredReports.map(report => {
            const meta = getReportHealthMeta(report);
            const firstKeyMetric =
              report.metrics.find(m => m.flag !== 'normal') || report.metrics[0];
            const previewLine = firstKeyMetric
              ? `${firstKeyMetric.label}: ${firstKeyMetric.value} ${firstKeyMetric.unit}`.trim() +
                (firstKeyMetric.normalRange ? ` (Normal: ${firstKeyMetric.normalRange})` : '')
              : report.summary;
            const isPatientUpload =
              report.counterId === 'external' || report.technicianName.startsWith('Patient Upload');

            return (
              <button
                key={report.id}
                type="button"
                onClick={() => setSelectedReportId(report.id)}
                className={`w-full text-left p-4 sm:px-5 hover:bg-[#F8FAFC] border-l-4 ${meta.accentBorder} flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-150 cursor-pointer`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-[15px] text-[#0F172A]">
                      {report.testName}
                    </h3>
                    {report.testId === 'final-lab-report' && (
                      <span className="inline-flex items-center rounded-full bg-[#E6F4F4] border border-[#087C80]/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#087C80]">
                        {language === 'hi' ? 'अंतिम रिपोर्ट · फॉलो-अप' : 'Final Lab Report · Follow-Up'}
                      </span>
                    )}
                    {report.followUpDate && (
                      <span className="inline-flex items-center rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#334155] tabular-nums">
                        {language === 'hi' ? 'फॉलो-अप:' : 'Follow-Up:'} {report.followUpDate}
                      </span>
                    )}
                    {report.handwrittenImage && (
                      <span className="inline-flex items-center rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                        {language === 'hi' ? 'हस्तलिखित फोटो' : 'Handwritten Note Photo'}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[10px] font-semibold border ${meta.badgeClass}`}
                    >
                      {meta.badgeLabel}
                    </span>
                    {report.status === 'verified_by_doctor' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-semibold bg-[#F8FAFC] text-[#102A43] border border-[#E2E8F0]">
                        <CheckCircle2 className="w-3 h-3 text-[#047857]" />
                        <span>Doctor Reviewed</span>
                      </span>
                    )}
                    {isPatientUpload && (
                      <span className="px-2 py-0.5 rounded-[6px] text-[10px] font-semibold bg-[#F1F5F9] text-[#475569]">
                        Outside Report
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#334155] font-medium truncate max-w-2xl">
                    {previewLine}
                  </p>

                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    {report.timestamp} · {report.roomNo || currentHospital.shortName}
                    {report.metrics.length > 0 ? ` · ${report.metrics.length} reading(s)` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#087C80] shrink-0">
                  <span>{hi ? 'रिपोर्ट खोलें' : 'Open Report'}</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Upload Outside / Prior Report Modal */}
      {showUploadModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#102A43]/[0.16] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-report-title"
          onClick={e => {
            if (e.target === e.currentTarget) setShowUploadModal(false);
          }}
        >
          <div className="bg-white rounded-[12px] border border-[#E2E8F0] shadow-[0_12px_36px_rgba(15,23,42,0.18)] max-w-lg w-full overflow-hidden my-auto">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Upload className="w-4 h-4 text-[#087C80] shrink-0" />
                <h3 id="upload-report-title" className="font-semibold text-sm text-[#0F172A] truncate">
                  {hi ? 'बाहरी जांच रिपोर्ट जोड़ें' : 'Upload Outside Diagnostic Report'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                aria-label="Close upload modal"
                className="w-9 h-9 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#475569] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="p-3 rounded-[8px] bg-[#F0FDFA] border border-[#087C80]/20 text-xs text-[#102A43] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#087C80] shrink-0 mt-0.5" />
                <span>
                  Entered values are automatically formatted into a structured hospital report sheet visible to your doctor.
                </span>
              </div>

              {pendingPrescribedTests.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Match Pending Test (Optional)
                  </label>
                  <select
                    value={uploadTestId}
                    onChange={e => {
                      const val = e.target.value;
                      setUploadTestId(val);
                      if (val !== 'external-upload') {
                        const found = pendingPrescribedTests.find(t => t?.id === val);
                        if (found) setUploadTestName(found.name);
                      }
                    }}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-base md:text-sm text-[#0F172A] focus:outline-none focus:border-[#087C80]"
                  >
                    <option value="external-upload">Other / General Outside Report</option>
                    {pendingPrescribedTests.map(
                      t =>
                        t && (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        )
                    )}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Test Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={uploadTestName}
                    onChange={e => setUploadTestName(e.target.value)}
                    placeholder="e.g. Blood Sugar Fasting"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#CBD5E1] text-base md:text-sm text-[#0F172A] focus:outline-none focus:border-[#087C80]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Lab / Clinic Name
                  </label>
                  <input
                    type="text"
                    value={uploadLabName}
                    onChange={e => setUploadLabName(e.target.value)}
                    placeholder="e.g. Dr. Lal PathLabs"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#CBD5E1] text-base md:text-sm text-[#0F172A] focus:outline-none focus:border-[#087C80]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Attach Report File (Optional)
                </label>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setUploadFileLabel(file.name);
                      if (!uploadTestName.trim()) {
                        setUploadTestName(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
                      }
                    }
                  }}
                  className="w-full text-xs text-[#475569] file:mr-3 file:py-2 file:px-3 file:rounded-[8px] file:border file:border-[#E2E8F0] file:text-xs file:font-semibold file:bg-[#F8FAFC] file:text-[#0F172A] hover:file:bg-[#F1F5F9]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#334155]">
                    Test Readings (Shown in Report Table)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setUploadMetrics(prev => [
                        ...prev,
                        { label: '', value: '', unit: '', normalRange: '', flag: 'normal' },
                      ])
                    }
                    className="text-xs font-semibold text-[#087C80] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add row</span>
                  </button>
                </div>

                {uploadMetrics.map((m, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-2 sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={m.label}
                      onChange={e =>
                        setUploadMetrics(prev =>
                          prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                        )
                      }
                      placeholder="Parameter (e.g. Hb)"
                      className="sm:col-span-4 h-9 px-2.5 rounded-[6px] border border-[#CBD5E1] bg-white text-base md:text-xs"
                    />
                    <input
                      type="text"
                      value={m.value}
                      onChange={e =>
                        setUploadMetrics(prev =>
                          prev.map((row, i) => (i === idx ? { ...row, value: e.target.value } : row))
                        )
                      }
                      placeholder="Value (e.g. 13.5)"
                      className="sm:col-span-2 h-9 px-2.5 rounded-[6px] border border-[#CBD5E1] bg-white text-base md:text-xs"
                    />
                    <input
                      type="text"
                      value={m.unit}
                      onChange={e =>
                        setUploadMetrics(prev =>
                          prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                        )
                      }
                      placeholder="Unit"
                      className="sm:col-span-2 h-9 px-2.5 rounded-[6px] border border-[#CBD5E1] bg-white text-base md:text-xs"
                    />
                    <select
                      value={m.flag}
                      onChange={e =>
                        setUploadMetrics(prev =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, flag: e.target.value as typeof m.flag } : row
                          )
                        )
                      }
                      className="sm:col-span-3 h-9 px-2 rounded-[6px] border border-[#CBD5E1] bg-white text-base md:text-xs"
                    >
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="low">Low</option>
                      <option value="critical">Critical</option>
                    </select>
                    {uploadMetrics.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setUploadMetrics(prev => prev.filter((_, i) => i !== idx))}
                        className="sm:col-span-1 h-9 flex items-center justify-center text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                        aria-label="Remove row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Summary / Report Result *
                </label>
                <textarea
                  rows={2}
                  required={uploadMetrics.every(m => !m.label.trim() || !m.value.trim())}
                  value={uploadSummary}
                  onChange={e => setUploadSummary(e.target.value)}
                  placeholder="e.g. All readings within normal limits, carried from outside lab."
                  className="w-full p-2.5 rounded-[8px] border border-[#CBD5E1] text-base md:text-xs text-[#0F172A] focus:outline-none focus:border-[#087C80]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="min-h-[40px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-[8px] bg-[#087C80] hover:bg-[#066569] text-white text-xs font-semibold cursor-pointer"
                >
                  Generate Hospital Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
