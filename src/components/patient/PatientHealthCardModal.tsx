import React, { useState, useEffect } from 'react';
import {
  X,
  QrCode,
  Printer,
  Check,
  ShieldCheck,
  Droplet,
  Copy
} from 'lucide-react';
import QRCode from 'qrcode';
import { Patient, Hospital } from '../../types';

interface PatientHealthCardModalProps {
  patient: Patient;
  hospital: Hospital;
  onClose: () => void;
}

export const PatientHealthCardModal: React.FC<PatientHealthCardModalProps> = ({
  patient,
  hospital,
  onClose
}) => {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://qcare.app';
    const url = `${origin}/?session=${encodeURIComponent(patient.qrSessionId || 'QC-9411')}&h=${encodeURIComponent(hospital.code)}`;
    setQrDataUrl('');
    QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' }
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [patient.qrSessionId, hospital.code]);

  const copyUhid = () => {
    navigator.clipboard?.writeText(patient.uhid);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const bloodGroup = (patient as typeof patient & { bloodGroup?: string }).bloodGroup;
  const passCode = patient.qrSessionId || 'QC-PASS';

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#102A43]/[0.16] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="health-card-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-[12px] border border-[#E2E8F0] shadow-[0_12px_36px_rgba(15,23,42,0.18)] max-w-[380px] sm:max-w-[620px] w-full overflow-hidden">
        {/* Clean Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 bg-[#F8FAFC]">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#087C80] shrink-0" strokeWidth={1.75} />
            <h2
              id="health-card-modal-title"
              className="font-semibold text-[13px] sm:text-sm text-[#0F172A] truncate"
            >
              QCare Digital Health Card
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close health card"
            className="w-9 h-9 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#475569] flex items-center justify-center transition-colors duration-150 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Landscape Wallet/ID Card Body (~1.65:1 ratio on sm+ desktop, clean compact pass on 390px mobile) */}
        <div className="p-4 sm:p-6 space-y-4">
          <div className="relative rounded-[12px] bg-gradient-to-br from-[#102A43] via-[#102A43] to-[#0B3B49] text-white border border-[#1E3A5F] shadow-[0_8px_24px_rgba(16,42,67,0.22)] overflow-hidden">
            {/* Top accent bar */}
            <div className="h-1.5 w-full bg-[#087C80]" />

            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-stretch sm:justify-between gap-4 sm:gap-5">
              {/* Left Identity Zone */}
              <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                {/* Hospital Header */}
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/12">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-[8px] bg-[#087C80] text-white flex items-center justify-center font-bold text-sm shrink-0">
                      Q
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs sm:text-[13px] text-white leading-snug">
                        {hospital.name}
                      </div>
                      <div className="text-[11px] text-[#99F6E4]/85 tabular-nums">
                        Center {hospital.code} · Digital Health Pass
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold tracking-[0.04em] uppercase bg-white/12 text-[#99F6E4] border border-white/15 px-2 py-0.5 rounded-[6px]">
                    Active
                  </span>
                </div>

                {/* Patient Name & Attributes */}
                <div className="space-y-1.5 min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8] block">
                    Patient Name
                  </span>
                  <h3 className="text-lg sm:text-[22px] font-bold text-white tracking-[-0.01em] leading-tight truncate">
                    {patient.name}
                  </h3>
                  <div className="flex items-center gap-2 flex-wrap text-xs text-slate-200 tabular-nums pt-0.5">
                    <span>{patient.age}Y · {patient.gender}</span>
                    {bloodGroup && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-white/10 text-amber-200 font-semibold text-[11px]">
                        <Droplet className="w-3 h-3 fill-current" />
                        <span>{bloodGroup}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* UHID / OPD / Registered Strip */}
                <div className="pt-3 border-t border-white/12 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 text-xs">
                  <div className="shrink-0">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.05em] text-[#94A3B8] block">
                      UHID Number
                    </span>
                    <span className="font-semibold text-white tabular-nums whitespace-nowrap block mt-0.5">
                      {patient.uhid}
                    </span>
                  </div>
                  <div className="shrink-0">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.05em] text-[#94A3B8] block">
                      OPD Token
                    </span>
                    <span className="font-semibold text-[#99F6E4] tabular-nums whitespace-nowrap block mt-0.5">
                      #{patient.opdTokenNumber || 'OPD'}
                    </span>
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.05em] text-[#94A3B8] block">
                      Registered
                    </span>
                    <span className="font-semibold text-white tabular-nums whitespace-nowrap block mt-0.5">
                      {patient.registrationTime || 'Today'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Scannable QR Zone */}
              <div className="sm:w-[172px] shrink-0 bg-white rounded-[10px] p-3 flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-3 text-center text-[#0F172A]">
                <div className="w-24 h-24 sm:w-[132px] sm:h-[132px] border border-[#E2E8F0] rounded-[8px] flex items-center justify-center p-1.5 bg-white shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR Pass ${passCode}`}
                      className="w-full h-full object-contain"
                      draggable={false}
                    />
                  ) : (
                    <QrCode className="w-20 h-20 text-[#0F172A]" />
                  )}
                </div>
                <div className="text-left sm:text-center min-w-0 flex-1 sm:flex-initial">
                  <div className="tabular-nums font-bold text-sm text-[#0F172A] tracking-wide">
                    {passCode}
                  </div>
                  <div className="text-[11px] text-[#64748B] leading-snug mt-0.5">
                    Show at doctor desk, labs &amp; pharmacy
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={copyUhid}
              className="min-h-[44px] px-3 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5 text-[#64748B]" />}
              <span>{copied ? 'UHID Copied' : 'Copy UHID'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-3 rounded-[8px] bg-[#087C80] hover:bg-[#066569] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Card</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
