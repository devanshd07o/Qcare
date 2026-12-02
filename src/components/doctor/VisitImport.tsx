import { useState } from 'react';
import { importVisitsAction } from '../../store/useHospitalStore';

export function VisitImport() {
  const [message, setMessage] = useState('');
  return (
    <section className="mb-4 rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">Import visits</h2>
      <p className="my-2 text-sm text-slate-600">Upload a JSON visit list to the current hospital. Imported orders appear in the queue.</p>
      <details className="mb-3 text-sm">
        <summary className="cursor-pointer">File format</summary>
        <pre className="mt-2 overflow-auto bg-slate-50 p-3">{JSON.stringify([{
          visitId: 'visit-001', name: 'Sample Patient', age: 32, gender: 'Female',
          contact: '9876543210', testIds: ['test-cbc']
        }], null, 2)}</pre>
        <p>Use a unique visitId for each visit. Previously imported IDs are skipped.</p>
      </details>
      <input aria-label="Import visits JSON" type="file" accept=".json,application/json" className="max-w-full text-sm"
        onChange={async event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (!file) return;
          try {
            if (file.size > 1024 * 1024) throw new Error('Choose a file under 1 MB.');
            const { imported, skipped } = importVisitsAction(JSON.parse(await file.text()));
            setMessage(`Imported ${imported} visits. Skipped ${skipped} existing visits.`);
          } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Could not read file.');
          }
        }} />
      <p role="status" className="text-sm mt-2">{message}</p>
    </section>
  );
}
