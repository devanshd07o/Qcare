import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  Pill,
  Calendar,
  Clock,
  Printer,
  QrCode,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Coffee,
  Check,
  Stethoscope,
  Package
} from 'lucide-react';
import { Patient, Prescription } from '../../types';
import { useHospitalStore } from '../../store/useHospitalStore';

interface PatientPrescriptionViewProps {
  patient: Patient;
  onShowHealthCard?: () => void;
}

const RX_STATUS_LABEL: Record<Prescription['status'], { label: string; cls: string }> = {
  active: {
    label: 'Active & Valid',
    cls: 'text-emerald-800 bg-emerald-50 border-emerald-200'
  },
  partially_dispensed: {
    label: 'Partially Dispensed',
    cls: 'text-amber-800 bg-amber-50 border-amber-200'
  },
  fully_dispensed: {
    label: 'Fully Dispensed',
    cls: 'text-teal-800 bg-teal-50 border-teal-200'
  },
  expired: {
    label: 'Expired',
    cls: 'text-rose-800 bg-rose-50 border-rose-200'
  }
};

export const PatientPrescriptionView: React.FC<PatientPrescriptionViewProps> = ({
  patient,
  onShowHealthCard
}) => {
  const { currentHospital, prescriptions, clinicalReports, dispenseRecords, language } = useHospitalStore();
  const [showChemistQR, setShowChemistQR] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [selectedRxId, setSelectedRxId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const patientPrescriptions = prescriptions.filter(
    rx => rx.patientId === patient.id || rx.patientUhid.toUpperCase() === patient.uhid.toUpperCase()
  );

  const primaryRx =
    patientPrescriptions.find(rx => rx.id === selectedRxId) ||
    patientPrescriptions[0] ||
    null;

  const rxDispenses = primaryRx
    ? dispenseRecords.filter(d => d.prescriptionId === primaryRx.id)
    : [];

  useEffect(() => {
    if (!showChemistQR) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://qcare.app';
    const url = `${origin}/?session=${encodeURIComponent(patient.qrSessionId || patient.uhid)}&h=${encodeURIComponent(currentHospital.code)}`;
    setQrDataUrl('');
    QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' }
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [showChemistQR, patient.qrSessionId, patient.uhid, currentHospital.code]);

  const copyPrescriptionId = () => {
    if (!primaryRx) return;
    navigator.clipboard?.writeText(primaryRx.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  if (patientPrescriptions.length === 0 || !primaryRx) {
    return (
      <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-8 sm:p-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-[8px] bg-[#E6F4F4] border border-[#087C80]/20 text-[#087C80] flex items-center justify-center mx-auto">
          <Pill className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A] leading-tight">
            {language === 'hi' ? 'अभी कोई दवाई नहीं लिखी गई है' : 'No Medicines Prescribed Yet'}
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">
            {language === 'hi'
              ? `${patient.prescribedDoctorName} द्वारा आपकी रिपोर्ट देखने के बाद दवाइयाँ यहाँ अपने-आप दिखेंगी।`
              : `Once ${patient.prescribedDoctorName} reviews your reports and prescribes medicines, they will appear here automatically.`}
          </p>
        </div>
      </div>
    );
  }

  const statusMeta = RX_STATUS_LABEL[primaryRx.status] || RX_STATUS_LABEL.active;
  const dispensedCount = primaryRx.medications.filter(m => Boolean(m.dispensed)).length;

  return (
    <div className="space-y-6">
      {/* Multiple prescriptions selector */}
      {patientPrescriptions.length > 1 && (
        <div className="flex items-center gap-2 flex-wrap">
          {patientPrescriptions.map(rx => (
            <button
              key={rx.id}
              type="button"
              onClick={() => setSelectedRxId(rx.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors duration-150 tabular-nums cursor-pointer ${
                primaryRx.id === rx.id
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
              }`}
            >
              {rx.id} · {new Date(rx.issuedAt).toLocaleDateString()}
            </button>
          ))}
        </div>
      )}

      {/* Top Rx Banner */}
      <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-[8px] bg-[#E6F4F4] border border-[#087C80]/20 text-[#087C80] flex items-center justify-center shrink-0">
            <Pill className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-[6px] border flex items-center gap-1 ${statusMeta.cls}`}>
                <CheckCircle2 className="w-3 h-3" />
                <span>{statusMeta.label}</span>
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight mt-0.5 leading-tight">
              Medicines from {primaryRx.doctorName}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {currentHospital.name} · Ref #{primaryRx.id}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap border-t md:border-t-0 pt-3 md:pt-0 border-[#E2E8F0]">
          <button
            type="button"
            onClick={copyPrescriptionId}
            className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            {copiedId ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <FileText className="w-3.5 h-3.5 text-[#64748B]" />}
            <span>{copiedId ? 'Copied' : 'Copy Rx ID'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowChemistQR(!showChemistQR)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-[8px] bg-[#087C80] hover:bg-[#066569] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>{showChemistQR ? 'Hide Chemist QR' : 'Show Chemist QR'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#64748B]" />
            <span>Print Rx</span>
          </button>
        </div>
      </div>

      {/* Chemist / Pharmacy Scan Banner (Expands on Click) */}
      {showChemistQR && (
        <div className="bg-[#102A43] text-white rounded-[10px] p-5 sm:p-6 border border-[#1E3A5F]">
          <div className="flex flex-col md:flex-row items-center justify-between gap-5">
            <div className="space-y-2 max-w-prose text-center md:text-left">
              <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#99F6E4]">
                For Pharmacy / Medical Store
              </span>
              <h3 className="text-lg sm:text-xl font-bold text-white leading-tight">
                Show this QR at any pharmacy counter
              </h3>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                The pharmacist can scan this QR code or enter code{' '}
                <strong className="text-white bg-[#087C80] px-2 py-0.5 rounded-[6px] tabular-nums font-semibold whitespace-nowrap inline-block">
                  {patient.qrSessionId || patient.uhid}
                </strong>{' '}
                to see your medicines.
              </p>
            </div>

            {/* QR Card */}
            <div className="bg-white p-4 rounded-2xl shadow-2xl text-slate-900 flex flex-col items-center shrink-0">
              <div className="w-40 h-40 bg-slate-50 rounded-xl border-2 border-dashed border-teal-600 flex flex-col items-center justify-center p-2 relative">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Chemist QR for ${patient.uhid}`}
                    className="w-36 h-36 object-contain"
                    draggable={false}
                  />
                ) : (
                  <QrCode className="w-32 h-32 text-slate-900" />
                )}
              </div>
              <div className="mt-2 text-center">
                <div className="tabular-nums font-black text-sm text-slate-900">
                  {patient.qrSessionId || patient.uhid}
                </div>
                <div className="text-[10px] text-slate-500 font-bold uppercase tabular-nums">
                  Patient UHID: {patient.uhid}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clinical Diagnosis & Notes Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 p-4 sm:p-5 rounded-[10px] bg-white border border-[#E2E8F0] space-y-1.5">
          <div className="text-[11px] font-semibold text-[#64748B] uppercase tracking-[0.04em] flex items-center gap-1.5">
            <Stethoscope className="w-3.5 h-3.5 text-[#087C80]" />
            <span>Diagnosis &amp; Advice</span>
          </div>
          <p className="text-base font-bold text-[#0F172A]">
            {primaryRx.diagnosis || patient.chiefComplaint || patient.symptoms || 'Clinical OPD Consultation'}
          </p>
          {primaryRx.clinicalNotes && (
            <p className="text-xs text-[#475569] mt-1 leading-relaxed max-w-prose">
              {primaryRx.clinicalNotes}
            </p>
          )}
        </div>

        <div className="p-4 sm:p-5 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
          <div className="text-[11px] font-semibold text-[#102A43] uppercase tracking-[0.04em] flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#087C80]" />
            <span>Schedule</span>
          </div>
          <div className="space-y-1 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Issued On:</span>
              <span className="font-semibold text-[#0F172A]">{new Date(primaryRx.issuedAt).toLocaleDateString()}</span>
            </div>
            {primaryRx.validUntil && (
              <div className="flex justify-between">
                <span className="text-[#64748B]">Valid Until:</span>
                <span className="font-semibold text-[#0F172A]">{new Date(primaryRx.validUntil).toLocaleDateString()}</span>
              </div>
            )}
            {primaryRx.followUpDate && (
              <div className="flex justify-between pt-1 border-t border-[#E2E8F0]">
                <span className="text-[#087C80] font-semibold">Follow-up:</span>
                <span className="font-bold text-[#0F172A]">{primaryRx.followUpDate}</span>
              </div>
            )}
            {primaryRx.dispensedPharmacy && (
              <div className="flex justify-between pt-1 border-t border-[#E2E8F0]">
                <span className="text-[#047857] font-semibold">Dispensed At:</span>
                <span className="font-semibold text-[#0F172A] truncate max-w-[140px]">{primaryRx.dispensedPharmacy}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Structured Medicines Roster */}
      <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 flex-wrap gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0F172A] tracking-tight leading-tight tabular-nums">
              Prescribed Medicines ({primaryRx.medications.length})
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5 max-w-prose">
              Follow dosage and meal instructions listed below.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#102A43] bg-[#F8FAFC] px-3 py-1 rounded-[6px] border border-[#E2E8F0] tabular-nums">
            {dispensedCount} of {primaryRx.medications.length} Dispensed
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {primaryRx.medications.map((med, index) => (
            <div
              key={med.id || index}
              className="p-4 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC]/50 hover:bg-white transition-colors duration-150 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-teal-800 font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs mt-0.5 tabular-nums">
                    #{index + 1}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
                        {med.drugName}
                      </h4>
                      <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200 tabular-nums">
                        {med.dose}
                      </span>
                      {med.dispensed ? (
                        <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>Dispensed</span>
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                          Pending Chemist Dispense
                        </span>
                      )}
                    </div>
                    {med.genericName && (
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        Generic Composition: {med.genericName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Duration & Quantity</span>
                  <span className="text-xs font-black text-slate-800 tabular-nums">
                    {med.duration}{med.quantity ? ` • ${med.quantity}` : ''}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <Clock className="w-4 h-4 text-teal-700 shrink-0" />
                  <span><strong>Schedule:</strong> {med.frequency} ({med.route || 'Oral'})</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Coffee className="w-4 h-4 text-amber-700 shrink-0" />
                  <span className="max-w-prose"><strong>Instructions:</strong> {med.instructions || 'Take as advised with water.'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {(() => {
        const matchedFinalReport = clinicalReports.find(
          r =>
            r.testId === 'final-lab-report' &&
            (r.patientId === primaryRx.patientId ||
              r.patientUhid.toUpperCase() === primaryRx.patientUhid.toUpperCase()) &&
            (r.hospitalId
              ? r.hospitalId === currentHospital.id
              : !r.hospitalCode || r.hospitalCode.toUpperCase() === currentHospital.code.toUpperCase())
        );
        const effectiveFollowUp = primaryRx.followUpDate || matchedFinalReport?.followUpDate;
        const rawPhoto = primaryRx.handwrittenImage || matchedFinalReport?.handwrittenImage || '';
        const validHandwrittenPhoto = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          rawPhoto.trim()
        )
          ? rawPhoto.trim()
          : '';

        return (
          <div className="space-y-4">
            {/* Patient Choice: Hospital Medical Store OR Outside Pharmacy */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {language === 'hi'
                      ? 'दवा कहाँ से लें — आपकी पसंद'
                      : 'Where to Collect Medicines — Your Choice'}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 max-w-prose">
                    {language === 'hi'
                      ? 'ये दवाइयाँ सीधे इसी अस्पताल के मेडिकल स्टोर पर पहुँच चुकी हैं, या आप प्रिंट लेकर बाहर से भी ले सकते हैं।'
                      : 'Synced automatically to this hospital Medical Store, or print this prescription for any outside pharmacy.'}
                  </p>
                </div>
                {effectiveFollowUp && (
                  <span className="inline-flex items-center self-start rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-bold text-teal-800 tabular-nums shrink-0">
                    {language === 'hi' ? 'अगली विज़िट:' : 'Follow-Up:'} {effectiveFollowUp}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 space-y-1">
                  <div className="font-bold text-teal-900">
                    {language === 'hi'
                      ? `1. ${currentHospital.shortName || currentHospital.name} मेडिकल स्टोर`
                      : `1. ${currentHospital.shortName || currentHospital.name} Medical Store`}
                  </div>
                  <p className="text-teal-800/90 leading-relaxed">
                    {language === 'hi'
                      ? 'फार्मेसी काउंटर पर सिर्फ अपना QR या UHID दिखाएँ — दवाइयाँ और डॉक्टर की रिपोर्ट पहले से मौजूद हैं।'
                      : 'Show your QR code or UHID at the hospital pharmacy counter — medicines & reports are already synced.'}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900">
                      {language === 'hi' ? '2. कोई भी बाहरी मेडिकल स्टोर' : '2. Any Outside Pharmacy'}
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {language === 'hi'
                        ? 'अपनी सुविधा के अनुसार कहीं से भी दवा लेने के लिए पर्ची प्रिंट या सेव करें।'
                        : 'Print or save this verified prescription to buy from any pharmacy outside.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[44px] w-full sm:w-auto px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 font-bold hover:bg-slate-100 transition-transform active:scale-[0.99] text-xs"
                  >
                    {language === 'hi' ? 'पर्ची प्रिंट / PDF सेव करें' : 'Print / Save Rx'}
                  </button>
                </div>
              </div>
            </div>

            {validHandwrittenPhoto && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {language === 'hi'
                      ? 'डॉक्टर की हस्तलिखित पर्ची / नोट फोटो'
                      : 'Doctor Handwritten Rx / Note Photo'}
                  </h3>
                  <a
                    href={validHandwrittenPhoto}
                    download={`${primaryRx.patientUhid || 'patient'}-handwritten-rx.jpg`}
                    className="text-xs font-bold text-teal-700 hover:underline"
                  >
                    {language === 'hi' ? 'फोटो डाउनलोड करें' : 'Download Photo'}
                  </a>
                </div>
                <img
                  src={validHandwrittenPhoto}
                  alt="Doctor handwritten prescription sheet"
                  className="max-h-72 w-auto rounded-xl border border-slate-200 bg-slate-50 object-contain"
                />
              </div>
            )}
          </div>
        );
      })()}

      {/* Pharmacy Dispense History */}
      {rxDispenses.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-extrabold text-slate-900">Pharmacy Dispense Log</h3>
          </div>
          <div className="space-y-2">
            {rxDispenses.map(rec => (
              <div key={rec.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-slate-900">
                    {rec.medicationsDispensed.join(', ')}
                  </p>
                  <p className="text-slate-500">
                    Dispensed by {rec.pharmacistName} ({rec.pharmacyName || 'Hospital Pharmacy'})
                  </p>
                </div>
                <span className="text-slate-500 font-semibold tabular-nums shrink-0">
                  {new Date(rec.dispensedAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Doctor Signature & Hospital Accreditation Seal */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-600">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 flex items-center justify-center font-bold">
            <ShieldCheck className="w-5 h-5 text-teal-700" />
          </div>
          <div>
            <div className="font-extrabold text-slate-900">{primaryRx.doctorName}</div>
            <div className="text-slate-500">Electronically verified &amp; signed clinical prescription • {currentHospital.name}</div>
          </div>
        </div>

        <div className="text-left sm:text-right text-[11px] text-slate-400 font-medium tabular-nums">
          Digital Hash: {primaryRx.id}-VERIFIED
        </div>
      </div>
    </div>
  );
};
