import { useState } from 'react';
import { Upload } from 'lucide-react';
import {
  hydrateHospitalWorkspaceAction,
  importVisitsAction,
  useHospitalStore,
} from '../../store/useHospitalStore';
import { canSyncBackend, fetchHospitalSnapshotFromBackend } from '../../api/syncBridge';
import { visitsApi } from '../../api/visits';

export function VisitImport() {
  const { currentHospital } = useHospitalStore();
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [importing, setImporting] = useState(false);

  return (
    <section className="mb-4 rounded-[10px] border border-[#E2E8F0] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#0F172A] tracking-[-0.01em]">
            Import Visits (JSON)
          </h2>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Upload structured visit records for {currentHospital.shortName}. Persists to the database and queues diagnostic orders automatically.
          </p>
        </div>

        <label className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-[#102A43] hover:bg-[#193C5C] px-4 text-[13px] font-medium text-white cursor-pointer transition-colors duration-150 shrink-0">
          <Upload className="w-4 h-4" strokeWidth={1.75} />
          <span>{importing ? 'Importing…' : 'Upload JSON'}</span>
          <input
            aria-label="Import visits JSON"
            type="file"
            accept=".json,application/json"
            disabled={importing}
            className="sr-only"
            onChange={async event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              setImporting(true);
              setIsError(false);
              setMessage('');
              try {
                if (file.size > 1024 * 1024) throw new Error('Choose a file under 1 MB.');
                const parsed = JSON.parse(await file.text());

                if (canSyncBackend()) {
                  const res = await visitsApi.import(parsed);
                  const snap = await fetchHospitalSnapshotFromBackend(currentHospital.code);
                  if (snap) hydrateHospitalWorkspaceAction(snap);
                  setMessage(`Imported ${res.imported} visits to database. Skipped ${res.skipped} existing visits.`);
                } else {
                  const { imported, skipped } = importVisitsAction(parsed);
                  setMessage(`Imported ${imported} visits. Skipped ${skipped} existing visits.`);
                }
              } catch (error) {
                setIsError(true);
                setMessage(error instanceof Error ? error.message : 'Could not read file.');
              } finally {
                setImporting(false);
              }
            }}
          />
        </label>
      </div>

      <details className="mt-3 text-[12.5px] text-[#475569]">
        <summary className="cursor-pointer font-medium text-[#087C80] hover:text-[#066569]">
          View JSON schema format
        </summary>
        <pre className="mt-2 overflow-auto rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[12px] text-[#0F172A]">
          {JSON.stringify(
            [
              {
                visitId: 'visit-001',
                name: 'Sample Patient',
                age: 32,
                gender: 'Female',
                contact: '9876543210',
                chiefComplaint: 'Routine blood panel',
                testIds: ['test-cbc'],
              },
            ],
            null,
            2
          )}
        </pre>
        <p className="mt-1.5 text-[12px] text-[#64748B]">
          Each unique <code>visitId</code> is imported once per hospital; re-uploading skips existing IDs.
        </p>
      </details>

      {message && (
        <p
          role="status"
          className={`mt-3 text-[13px] font-medium ${isError ? 'text-rose-700' : 'text-[#087C80]'}`}
        >
          {message}
        </p>
      )}
    </section>
  );
}
