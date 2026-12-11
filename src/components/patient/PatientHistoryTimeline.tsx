import React, { useState } from 'react';
import {
  Activity,
  FileText,
  Pill,
  CheckCircle2,
  Download,
  Package,
  Clock,
  Layers,
  Calendar,
  RotateCcw,
} from 'lucide-react';
import { Patient, ClinicalReport } from '../../types';
import { HISTORICAL_PATIENT_RECORDS } from '../../data/historicalPatientsData';
import { useHospitalStore, belongsToHospital } from '../../store/useHospitalStore';
import { sanitizeClinicalImageUrl } from '../../utils/clinicalImageUpload';
import { downloadCompiledHistoryHtml } from '../../utils/compileHistoryReport';

interface PatientHistoryTimelineProps {
  patient: Patient;
  reports: ClinicalReport[];
  onViewReports?: () => void;
  onViewPrescriptions?: () => void;
  onStartNewCheckup?: (reason?: string) => void;
  language?: 'en' | 'hi';
}

export const PatientHistoryTimeline: React.FC<PatientHistoryTimelineProps> = ({
  patient,
  reports,
  onViewReports,
  onViewPrescriptions,
  onStartNewCheckup,
  language = 'en',
}) => {
  const {
    currentHospital,
    queueTokens,
    prescriptions,
    dispenseRecords,
    archivedVisits,
  } = useHospitalStore();
  const hi = language === 'hi';

  const [showCompiledMatrix, setShowCompiledMatrix] = useState(false);

  const patientArchivedVisits = archivedVisits.filter(
    v =>
      belongsToHospital(v, currentHospital) &&
      (v.patientId === patient.id || v.patientUhid.toUpperCase() === patient.uhid.toUpperCase())
  );

  const matchingHistory = HISTORICAL_PATIENT_RECORDS.filter(
    h => h.uhid === patient.uhid || h.name.toLowerCase() === patient.name.toLowerCase()
  );

  const patientTokens = queueTokens.filter(
    t => t.patientId === patient.id && t.status !== 'cancelled'
  );
  const patientPrescriptions = prescriptions.filter(
    rx => rx.patientId === patient.id || rx.patientUhid.toUpperCase() === patient.uhid.toUpperCase()
  );
  const patientDispenses = dispenseRecords.filter(
    d => d.patientId === patient.id || d.patientUhid.toUpperCase() === patient.uhid.toUpperCase()
  );

  const measuredMetrics = reports.flatMap(r =>
    r.metrics.map(m => ({
      ...m,
      testName: r.testName,
      timestamp: r.timestamp,
    }))
  );

  const allCompiledMetrics = [
    ...measuredMetrics.map(m => ({
      visitLabel: patient.opdTokenNumber || 'Current',
      ...m,
    })),
    ...patientArchivedVisits.flatMap((v, idx) =>
      (v.reports || []).flatMap(r =>
        (r.metrics || []).map(m => ({
          visitLabel: `#${patientArchivedVisits.length - idx} · ${v.opdTokenNumber || 'OPD'}`,
          ...m,
          testName: r.testName,
          timestamp: v.completedAt
            ? new Date(v.completedAt).toLocaleDateString()
            : r.timestamp,
        }))
      )
    ),
  ];

  const isCompleted =
    patient.status === 'discharged' || patient.doctorReviewStatus === 'completed';

  const encounterStatusLabel = isCompleted
    ? 'Checkup Complete'
    : patient.doctorReviewStatus === 'reports_ready'
      ? 'Reports Ready'
      : patient.prescribedTests.length > 0
        ? 'In Diagnostics'
        : 'Ready for Doctor / New Visit';

  const totalCompilableVisits =
    patientArchivedVisits.length + (reports.length > 0 || patientPrescriptions.length > 0 ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* 0. Archived Visits & Compile All Reports Header */}
      <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#087C80]" strokeWidth={1.75} />
                <span>{hi ? 'पिछली रिपोर्ट्स और मेडिकल इतिहास' : 'Past Checkups & Compiled Reports History'}</span>
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E6F4F4] text-[#087C80] border border-[#087C80]/25 tabular-nums">
                {patientArchivedVisits.length} {hi ? 'पिछले चेकअप' : 'archived'}
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-1 max-w-prose leading-relaxed">
              {hi
                ? 'आपके हर पूरे चेकअप की लैब रिपोर्ट्स, हस्तलिखित डॉक्टर पर्ची और दवाइयाँ यहाँ सुरक्षित रहती हैं। आप सभी को एक रिपोर्ट में संकलित कर सकते हैं।'
                : 'Completed checkup reports, prescriptions, and handwritten doctor notes stay archived here. Compile all visits into a single dossier anytime.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {totalCompilableVisits > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setShowCompiledMatrix(prev => !prev)}
                  className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-[8px] border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5 text-[#087C80]" />
                  <span>{showCompiledMatrix ? (hi ? 'तुलना छुपाएँ' : 'Hide Matrix') : (hi ? 'संकलित मान देखें' : 'Compare Metrics')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCompiledHistoryHtml(
                      patient,
                      currentHospital,
                      patientArchivedVisits,
                      reports,
                      patientPrescriptions
                    )
                  }
                  className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-[8px] bg-[#087C80] hover:bg-[#066569] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{hi ? 'संपूर्ण इतिहास संकलित करें' : 'Compile All History Reports'}</span>
                </button>
              </>
            )}

            {isCompleted && onStartNewCheckup && (
              <button
                type="button"
                onClick={() => onStartNewCheckup()}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-[8px] bg-[#102A43] hover:bg-[#193b5c] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{hi ? 'नया चेकअप शुरू करें' : 'New Checkup'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Compiled Biomarkers & Lab Parameters Comparison */}
        {showCompiledMatrix && allCompiledMetrics.length > 0 && (
          <div className="rounded-[8px] border border-[#CBD5E1] overflow-x-auto bg-[#F8FAFC]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-white border-b border-[#E2E8F0] text-[#475569]">
                  <th className="py-2.5 px-3 font-semibold">Checkup</th>
                  <th className="py-2.5 px-3 font-semibold">Report</th>
                  <th className="py-2.5 px-3 font-semibold">Parameter</th>
                  <th className="py-2.5 px-3 font-semibold">Result</th>
                  <th className="py-2.5 px-3 font-semibold">Reference</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {allCompiledMetrics.map((row, idx) => (
                  <tr key={`${row.label}-${idx}`}>
                    <td className="py-2 px-3 font-semibold text-[#102A43] tabular-nums whitespace-nowrap">{row.visitLabel}</td>
                    <td className="py-2 px-3 text-[#475569]">{row.testName}</td>
                    <td className="py-2 px-3 font-medium text-[#0F172A]">{row.label}</td>
                    <td className="py-2 px-3 font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {row.value} {row.unit}
                    </td>
                    <td className="py-2 px-3 text-[#64748B] tabular-nums">{row.normalRange}</td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          row.flag === 'normal'
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : row.flag === 'critical'
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {row.flag}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Archived Completed Checkups */}
        {patientArchivedVisits.length === 0 ? (
          <div className="p-4 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B] max-w-prose leading-relaxed">
            {hi
              ? 'पिछला कोई संकलित चेकअप अभी नहीं है। जब आपका चेकअप पूरा हो और आप "नया चेकअप" शुरू करें, तब पुरानी सभी रिपोर्ट्स यहाँ स्वतः आ जाएंगी।'
              : 'No archived checkups yet. Once a checkup is completed and you start a New Checkup, all previous reports and medicines move safely here.'}
          </div>
        ) : (
          <div className="space-y-4">
            {patientArchivedVisits.map((visit, vIdx) => {
              const visitNum = patientArchivedVisits.length - vIdx;
              const sortedReports = [...(visit.reports || [])].sort(
                (a, b) => (a.testId === 'final-lab-report' ? 0 : 1) - (b.testId === 'final-lab-report' ? 0 : 1)
              );
              return (
                <article
                  key={visit.archiveId}
                  className="rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#0F172A] tabular-nums">
                          {hi ? `चेकअप #${visitNum}` : `Checkup #${visitNum}`} · Token #{visit.opdTokenNumber || 'OPD'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
                          Archived Complete
                        </span>
                        {visit.followUpDate && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E6F4F4] text-[#087C80] border border-[#087C80]/25 tabular-nums">
                            <Calendar className="w-3 h-3" />
                            Follow-Up: {visit.followUpDate}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        {visit.completedAt ? new Date(visit.completedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''} · {visit.doctorName} {visit.doctorRoom ? `(${visit.doctorRoom})` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        downloadCompiledHistoryHtml(
                          patient,
                          currentHospital,
                          [visit],
                          [],
                          [],
                          `${patient.uhid}-checkup-${visitNum}`
                        )
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-white border border-[#CBD5E1] hover:border-[#087C80] text-[#087C80] text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{hi ? 'यह विज़िट डाउनलोड करें' : 'Download Visit Dossier'}</span>
                    </button>
                  </div>

                  <div className="text-xs text-[#334155] space-y-1">
                    <div>
                      <strong>{hi ? 'मुख्य समस्या:' : 'Complaint:'}</strong> {visit.chiefComplaint}
                      {visit.diagnosis ? ` · Diagnosis: ${visit.diagnosis}` : ''}
                    </div>
                    {visit.doctorNotes && (
                      <div className="p-2.5 rounded-[6px] bg-white border border-[#E2E8F0] text-[#102A43]">
                        <strong>{hi ? 'डॉक्टर सलाह:' : 'Doctor Advice:'}</strong> {visit.doctorNotes}
                      </div>
                    )}
                  </div>

                  {/* Archived Reports inside this past visit */}
                  {sortedReports.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#475569] tabular-nums">
                        {hi ? `रिपोर्ट्स (${sortedReports.length})` : `Archived Reports (${sortedReports.length})`}
                      </div>
                      {sortedReports.map(rep => {
                        const isFinal = rep.testId === 'final-lab-report';
                        const validPhoto = sanitizeClinicalImageUrl(rep.handwrittenImage);
                        return (
                          <div
                            key={rep.id}
                            className={`p-3.5 rounded-[8px] border bg-white space-y-2 ${
                              isFinal ? 'border-[#087C80]/40 bg-[#F0FDFA]/40' : 'border-[#E2E8F0]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-[#0F172A]">{rep.testName}</span>
                                {isFinal && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#087C80] text-white">
                                    Final Lab Report
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-[#64748B] tabular-nums">{rep.timestamp}</span>
                            </div>
                            {rep.summary && (
                              <p className="text-xs text-[#475569] leading-relaxed">{rep.summary}</p>
                            )}
                            {rep.metrics && rep.metrics.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px]">
                                {rep.metrics.map((m, mIdx) => (
                                  <div
                                    key={`${rep.id}-hm-${mIdx}`}
                                    className="px-2.5 py-1.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 min-w-0"
                                  >
                                    <span className="text-[#475569]">{m.label}</span>
                                    <span className="font-semibold text-[#0F172A] tabular-nums break-words max-w-full">
                                      {m.value}{m.unit ? ` ${m.unit}` : ''}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {validPhoto && (
                              <div className="pt-1 space-y-1">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-semibold text-[#102A43]">Doctor Handwritten Note Photo</span>
                                  <a
                                    href={validPhoto}
                                    download={`${visit.patientUhid}-${rep.id}.jpg`}
                                    className="font-semibold text-[#087C80] hover:underline"
                                  >
                                    Download Photo
                                  </a>
                                </div>
                                <img
                                  src={validPhoto}
                                  alt="Archived handwritten doctor sheet"
                                  className="max-h-48 w-auto rounded-[6px] border border-[#CBD5E1] bg-white object-contain"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Archived Medicines inside this past visit */}
                  {(visit.prescriptions || []).length > 0 && (
                    <div className="p-3 rounded-[8px] bg-white border border-[#E2E8F0] space-y-1.5 text-xs">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#087C80]">
                        {hi ? 'दवाइयाँ' : 'Prescribed Medicines'}
                      </div>
                      <ul className="space-y-1 text-[#0F172A]">
                        {visit.prescriptions.flatMap(rx =>
                          rx.medications.map(m => (
                            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                              <span>
                                <strong>{m.drugName}</strong> ({m.dose})
                              </span>
                              <span className="text-[#64748B] tabular-nums">
                                {m.frequency} · {m.duration}
                              </span>
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 1. Latest Measured Readings (Active Checkup) */}
      <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 flex-wrap gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0F172A] tracking-tight flex items-center gap-2 leading-tight">
              <Activity className="w-4 h-4 text-[#087C80]" strokeWidth={1.75} />
              <span>{hi ? 'मौजूदा चेकअप रीडिंग' : 'Current Visit Readings'}</span>
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums max-w-prose">
              Checked at {patient.registrationTime || 'Today'} · {currentHospital.name}
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#102A43] bg-[#F8FAFC] px-2.5 py-1 rounded-[6px] border border-[#E2E8F0] inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" />
            <span>{encounterStatusLabel}</span>
          </span>
        </div>

        {measuredMetrics.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {measuredMetrics.slice(0, 8).map((metric, i) => {
              const isNormal = metric.flag === 'normal';
              const isCrit = metric.flag === 'critical';
              return (
                <div
                  key={`${metric.label}-${i}`}
                  className={`p-3 rounded-[8px] border space-y-0.5 ${
                    isCrit
                      ? 'bg-[#FEF2F2]/60 border-[#FECACA]'
                      : !isNormal
                        ? 'bg-[#FFFBEB]/70 border-[#FDE68A]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                  }`}
                >
                  <span className="text-[11px] font-medium text-[#64748B] block truncate" title={metric.label}>
                    {metric.label}
                  </span>
                  <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                    {metric.value} <span className="text-[11px] font-normal text-[#64748B]">{metric.unit}</span>
                  </div>
                  <span
                    className={`text-[10px] font-semibold uppercase inline-block ${
                      isNormal ? 'text-[#047857]' : isCrit ? 'text-[#B91C1C]' : 'text-[#B45309]'
                    }`}
                  >
                    {metric.flag}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-3.5 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B] max-w-prose leading-relaxed">
            No lab readings added for the current checkup yet — new test values appear automatically once completed.
          </div>
        )}
      </div>

      {/* 2. Chronological Visit Timeline */}
      <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 flex-wrap gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0F172A] tracking-tight leading-tight">
              {hi ? 'मौजूदा विज़िट टाइमलाइन' : 'Current Visit Timeline'}
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5 max-w-prose">
              Your check-in, tests, reports, prescriptions, and pharmacy pickup for this visit.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[36px] text-xs font-semibold text-[#087C80] hover:text-[#066569] bg-white hover:bg-[#F8FAFC] px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Print Summary</span>
          </button>
        </div>

        <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-[#E2E8F0]">
          {patientDispenses.map(disp => (
            <div key={disp.id} className="relative space-y-2">
              <div className="absolute -left-[27px] top-1 w-4 h-4 rounded-full bg-emerald-600 ring-4 ring-emerald-100" />
              <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Package className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="text-xs font-black text-emerald-900 uppercase tracking-wider">
                      Pharmacy Dispensed
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 font-semibold tabular-nums">
                    {new Date(disp.dispensedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900">
                  {disp.medicationsDispensed.join(', ')}
                </p>
                <p className="text-xs text-slate-600 max-w-prose">
                  Dispensed by {disp.pharmacistName} at {disp.pharmacyName || 'Hospital Pharmacy'}.
                </p>
              </div>
            </div>
          ))}

          {patientPrescriptions.map(rx => (
            <div key={rx.id} className="relative space-y-2">
              <div className="absolute -left-[27px] top-1 w-4 h-4 rounded-full bg-teal-600 ring-4 ring-teal-100" />
              <div className="p-4 rounded-2xl bg-teal-50/40 border border-teal-200/80 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Pill className="w-3.5 h-3.5 text-teal-700" />
                    <span className="text-xs font-semibold text-[#0F172A] tabular-nums">
                      Medicines Prescribed ({rx.medications.length})
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-teal-200 text-teal-800 uppercase">
                      {rx.status.replace('_', ' ')}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 font-semibold tabular-nums">
                    {new Date(rx.issuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-xs text-slate-700 font-medium max-w-prose">
                  {rx.medications.length} medication(s) prescribed by {rx.doctorName}:{' '}
                  {rx.medications.map(m => `${m.drugName} (${m.dose})`).join(', ')}
                </p>
                {onViewPrescriptions && (
                  <button
                    type="button"
                    onClick={onViewPrescriptions}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-teal-800 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Pill className="w-3 h-3 text-teal-700" />
                    <span>View Prescription</span>
                  </button>
                )}
              </div>
            </div>
          ))}

          {reports.map(rep => (
            <div key={rep.id} className="relative space-y-2">
              <div className="absolute -left-[27px] top-1 w-4 h-4 rounded-full bg-[#087C80] ring-4 ring-[#E6F4F4]" />
              <div className="p-4 rounded-[8px] bg-white border border-[#E2E8F0] space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#087C80]" />
                    <span className="text-xs font-semibold text-[#0F172A]">{rep.testName}</span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-[6px] border ${
                      rep.status === 'verified_by_doctor'
                        ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                        : 'bg-[#F8FAFC] text-[#102A43] border-[#E2E8F0]'
                    }`}>
                      {rep.status === 'verified_by_doctor' ? 'Doctor Reviewed' : 'Report Ready'}
                    </span>
                  </div>
                  <span className="text-xs text-[#64748B] font-medium tabular-nums">{rep.timestamp}</span>
                </div>
                <p className="text-xs text-[#475569] max-w-prose">{rep.summary}</p>
                <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-[#64748B]">
                  <span>{rep.roomNo}</span>
                  {onViewReports && (
                    <button
                      type="button"
                      onClick={onViewReports}
                      className="text-xs font-semibold text-[#087C80] hover:underline cursor-pointer"
                    >
                      Open Report
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}

          <div className="relative space-y-2">
            <div className="absolute -left-[27px] top-1 w-4 h-4 rounded-full bg-teal-700 ring-4 ring-teal-100" />
            <div className="p-4 sm:p-5 rounded-2xl bg-teal-50/40 border border-teal-200/80 shadow-2xs space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Active Hospital Visit
                  </span>
                  <span className="text-[10px] font-bold text-teal-800 bg-teal-100 px-2 py-0.5 rounded-md">
                    {encounterStatusLabel}
                  </span>
                </div>
                <span className="text-xs text-slate-500 font-semibold tabular-nums">
                  {patient.registrationTime || 'Today'} • Token #{patient.opdTokenNumber || 'OPD'}
                </span>
              </div>

              <p className="text-sm font-bold text-slate-900">
                OPD Consultation with {patient.prescribedDoctorName} ({patient.prescribedDoctorRoom || currentHospital.doctorRoom || 'Consultation Room'})
              </p>
              <p className="text-xs text-slate-600 max-w-prose leading-relaxed">
                Primary Complaint: "{patient.chiefComplaint || patient.currentIllness || patient.symptoms || 'General clinical evaluation'}".
                {patientTokens.length > 0
                  ? ` ${patientTokens.length} active/completed diagnostic queue token(s) assigned.`
                  : ' Ready for doctor evaluation or diagnostic orders.'}
              </p>

              {patientTokens.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {patientTokens.map(tok => (
                    <span
                      key={tok.id}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-slate-200 text-slate-700 tabular-nums"
                    >
                      <Clock className="w-2.5 h-2.5 text-teal-700" />
                      <span>#{tok.tokenNumber} · {tok.testName || tok.testId} ({tok.status.replace('_', ' ')})</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {matchingHistory.map((item, idx) => (
            <div key={item.id || idx} className="relative space-y-2">
              <div className="absolute -left-[27px] top-1 w-4 h-4 rounded-full bg-slate-300 ring-4 ring-white" />
              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Prior Hospital Visit
                  </span>
                  <span className="text-xs text-slate-400 font-semibold tabular-nums">{item.visitDate}</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">
                  Consultation with {item.prescribedDoctorName}
                </h4>
                <p className="text-xs text-slate-600 max-w-prose">{item.chiefComplaint}</p>
                {item.diagnosisNotes && (
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700 italic max-w-prose">
                    "{item.diagnosisNotes}"
                  </div>
                )}
                {item.testNames && item.testNames.length > 0 && (
                  <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                    <span className="text-[10px] text-slate-400 font-semibold">Completed:</span>
                    {item.testNames.map((tName, tIdx) => (
                      <span key={tIdx} className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                        {tName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
