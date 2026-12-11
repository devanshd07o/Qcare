import React, { useRef, useState } from 'react';
import { Calendar, Camera, Trash2, Upload } from 'lucide-react';
import { compressClinicalImage } from '../../utils/clinicalImageUpload';

interface HandwrittenReportUploaderProps {
  followUpDate: string;
  onChangeFollowUpDate: (date: string) => void;
  handwrittenImage: string;
  onChangeHandwrittenImage: (dataUrl: string) => void;
  disabled?: boolean;
}

export const HandwrittenReportUploader: React.FC<HandwrittenReportUploaderProps> = ({
  followUpDate,
  onChangeFollowUpDate,
  handwrittenImage,
  onChangeHandwrittenImage,
  disabled = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState('');
  const [processing, setProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError('');
    setProcessing(true);
    try {
      const dataUrl = await compressClinicalImage(file);
      onChangeHandwrittenImage(dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to attach photo.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
      {/* Follow-up Date Selector */}
      <div className="space-y-1">
        <label className="text-[11.5px] font-medium text-[#475569] flex items-center gap-1.5 leading-[1.3]">
          <Calendar className="w-3.5 h-3.5 text-[#087C80]" strokeWidth={1.75} />
          <span>Follow-up visit date (optional)</span>
        </label>
        <input
          type="date"
          disabled={disabled}
          value={followUpDate}
          min={new Date().toISOString().split('T')[0]}
          onChange={e => onChangeFollowUpDate(e.target.value)}
          className="h-10 w-full rounded-[8px] border border-[#CBD5E1] bg-white px-3 text-base sm:text-[13px] text-[#0F172A] tabular-nums outline-none focus:border-[#087C80] disabled:opacity-50"
        />
      </div>

      {/* Handwritten Report / Rx Photo Upload */}
      <div className="space-y-1.5">
        <span className="text-[11.5px] font-medium text-[#475569] flex items-center gap-1.5 leading-[1.3]">
          <Camera className="w-3.5 h-3.5 text-[#087C80]" strokeWidth={1.75} />
          <span>Handwritten report / Rx photo (optional)</span>
        </span>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          disabled={disabled || processing}
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Upload handwritten prescription or report photo"
        />

        {!handwrittenImage ? (
          <button
            type="button"
            disabled={disabled || processing}
            onClick={() => fileInputRef.current?.click()}
            className="h-10 w-full px-3 rounded-[8px] border border-dashed border-[#94A3B8] hover:border-[#087C80] bg-[#F8FAFC] hover:bg-[#F0FDFA]/50 text-[#0F172A] text-[12.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-[#087C80]" strokeWidth={1.75} />
            <span>{processing ? 'Preparing photo...' : 'Capture or Upload Photo'}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2.5 p-2 rounded-[8px] border border-[#CBD5E1] bg-[#F8FAFC]">
            <img
              src={handwrittenImage}
              alt="Handwritten doctor note preview"
              className="w-11 h-11 rounded-[6px] object-cover border border-[#CBD5E1] bg-white shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold text-[#0F172A] truncate">
                Handwritten sheet attached
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                className="text-[11px] font-medium text-[#087C80] hover:underline cursor-pointer"
              >
                Replace photo
              </button>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChangeHandwrittenImage('')}
              aria-label="Remove handwritten photo"
              className="w-8 h-8 rounded-[6px] flex items-center justify-center text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        )}

        {uploadError && (
          <p className="text-[11px] font-medium text-[#B91C1C]">{uploadError}</p>
        )}
      </div>
    </div>
  );
};
