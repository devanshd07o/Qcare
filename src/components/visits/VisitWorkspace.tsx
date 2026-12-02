import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ClipboardList, FileText, Plus, Upload } from 'lucide-react';
import { authApi, clearTokens, endStaffSession, hospitalApi, labApi, patientApi, setTokens,
  type ApiDepartment, type ApiHospital, type ApiPatient, type ApiQueueToken, type ApiUser } from '../../api/client';
import { visitsApi, type PatientPass } from '../../api/visits';
import { PortalNavigation } from '../common/PortalNavigation';

const field = 'block mt-1 w-full px-3 py-2 border border-slate-300 rounded-md bg-white text-slate-900';
const action = 'inline-flex items-center rounded-md bg-[#102A43] px-4 py-2 text-sm font-medium text-white disabled:opacity-50';
const panel = 'rounded-lg border border-slate-200 bg-white p-5 space-y-4';
const describe = (err: unknown) => err instanceof Error ? err.message : 'Unable to reach the hospital.';
const labels: Record<string, string> = { verified_by_doctor: 'Verified by doctor', uploaded: 'Awaiting doctor review', in_progress: 'In progress' };
const statusText = (status: string) => labels[status] ?? status.replace(/_/g, ' ');
type Session = { user: ApiUser; hospital: ApiHospital };

function useLive<T>(read: () => Promise<T>, revision = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    setData(undefined);
    setError('');
    const refresh = async () => {
      try {
        const value = await read();
        if (active) { setData(value); setError(''); }
      } catch (e) { if (active) setError(describe(e)); }
      if (active) timer = setTimeout(refresh, 5000);
    };
    void refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [read, revision]);
  return { data, error };
}

function Records({ reports }: { reports: PatientPass['labReports'] }) {
  return <div className="divide-y">{reports.length === 0 && <p>No reports yet.</p>}
    {reports.map(r => <article className="py-3" key={r.id}>
      <h3 className="font-semibold">{r.testName}</h3><p className="text-sm text-teal-800">{statusText(r.status)}</p>
      <p className="whitespace-pre-wrap">{r.summary}</p>
      {r.metrics.map(m => <p key={m.id}>{m.label} · {m.value} {m.unit}</p>)}
      {r.doctorNotes && <p>Doctor’s notes · {r.doctorNotes}</p>}
    </article>)}</div>;
}

function Queue({ tokens }: { tokens: PatientPass['queueTokens'] }) {
  return <div className="divide-y">{!tokens.length && <p>No tests ordered.</p>}
    {tokens.map(t => <div key={t.id} className="flex items-start justify-between py-3 gap-3">
      <div><b>{t.testName}</b><p className="text-sm text-slate-600">{t.tokenNumber} · {t.roomNo}</p></div>
      <span className="capitalize text-sm">{statusText(t.status)}</span></div>)}</div>;
}

function PatientWorkspace({ pass }: { pass: string }) {
  const [view, select] = useState('queue');
  const read = useCallback(async () => (await visitsApi.pass(pass)).patient, [pass]);
  const { data, error } = useLive(read);
  if (!data) return <p role="status">{error || 'Loading visit…'}</p>;
  return <PortalNavigation title="Patient portal" context={data.name} active={view} onSelect={select} items={[
    { id: 'queue', label: 'Visit queue', icon: <ClipboardList size={18}/>, count: data.queueTokens.length },
    { id: 'reports', label: 'Lab reports', icon: <FileText size={18}/>, count: data.labReports.length },
  ]}><section className={panel}><h1 className="text-xl font-semibold">{data.hospital.name}</h1>
    <p className="text-sm break-all">{data.name} · {data.uhid}</p>{error && <p role="alert">{error}</p>}
    {view === 'queue' ? <Queue tokens={data.queueTokens}/> : <Records reports={data.labReports}/>}</section></PortalNavigation>;
}

function Registration({ departments, upload, done }: {
  departments: ApiDepartment[]; upload: boolean; done: (message: string) => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visitId] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join(''));
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      let rows: unknown;
      if (upload) {
        const file = form.get('file') as File;
        if (file.size > 1024 * 1024) throw new Error('Choose a file under 1 MB.');
        rows = JSON.parse(await file.text());
      } else {
        const order = { departmentCode: form.get('department'), testName: String(form.get('test')).trim() };
        rows = [{ visitId, name: form.get('name'), age: Number(form.get('age')),
          gender: form.get('gender'), contact: form.get('contact'), orders: order.testName ? [order] : [] }];
      }
      const result = await visitsApi.import(rows);
      done(`Registered ${result.imported} visits. Skipped ${result.skipped} existing visits.`);
    } catch (e) { setError(describe(e)); } finally { setBusy(false); }
  };
  return <form onSubmit={submit} className={panel}>
    <h1 className="text-xl font-semibold">{upload ? 'Import visits' : 'Register a visit'}</h1>
    {upload ? <>
      <p className="text-sm">Choose up to 100 visits in one JSON file. Reusing a visitId skips that visit.</p>
      <details><summary>File example</summary><pre className="text-xs overflow-auto p-3">{JSON.stringify([{
        visitId: 'external-001', name: 'Sample Patient', age: 32, gender: 'Female', contact: '9876543210',
        orders: [{ departmentCode: departments[0]?.code || 'PATH', testName: 'CBC' }]
      }], null, 2)}</pre></details><p className="text-sm">{departments.map(d => d.code + ' · ' + d.name).join(' / ')}</p>
      <label className="block">Visit file<input required className={field} name="file" type="file" accept=".json"/></label>
    </> : <div className="grid gap-4 sm:grid-cols-2">
      <label>Patient name<input required name="name" minLength={2} maxLength={100} className={field}/></label>
      <label>Age<input required name="age" type="number" min="0" max="130" className={field}/></label>
      <label>Gender<select name="gender" className={field}>{['Female','Male','Other'].map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Contact<input required type="tel" name="contact" minLength={6} maxLength={20} className={field}/></label>
      <label>Department<select name="department" className={field}>{departments.map(d => <option value={d.code} key={d.id}>{d.name}</option>)}</select></label>
      <label>Ordered test (optional)<input name="test" className={field}/></label>
    </div>}
    {error && <p role="alert">{error}</p>}<button disabled={busy} className={action}>{upload ? 'Import visits' : 'Register visit'}</button>
  </form>;
}

function DoctorRecord({ patientId, run, revision }: { patientId: string; run: Run; revision: number }) {
  const read = useCallback(async () => (await patientApi.get(patientId)).patient, [patientId]);
  const { data, error } = useLive<ApiPatient>(read, revision);
  if (!data) return <p role="status">{error || 'Loading record…'}</p>;
  return <section className={panel}><h2 className="text-xl font-semibold">{data.name}</h2>
    {error && <p role="alert">{error}</p>}
    {data.visitPass && <a className="text-teal-800 underline" href={'/visits#' + data.visitPass} target="_blank" rel="noreferrer">Open patient pass</a>}
    <Queue tokens={data.queueTokens || []}/><Records reports={data.labReports}/>
    {data.labReports.filter(r => r.status === 'uploaded').map(r => <button key={r.id} className={action}
      onClick={() => run(() => visitsApi.verify(r.id), 'Report verified.')}>Verify {r.testName}</button>)}</section>;
}

type Run = (operation: () => Promise<unknown>, notice: string) => void;

function DoctorList({ run, revision }: { run: Run; revision: number }) {
  const [query, search] = useState('');
  const [page, paginate] = useState(1);
  const [selected, select] = useState('');
  const read = useCallback(() => patientApi.list(query, page), [query, page]);
  const { data, error } = useLive(read, revision);
  return <div className="space-y-4"><section className={panel}>
    <h1 className="text-xl font-semibold">Patient visits</h1>
    <label className="block">Find a visit<input className={field} value={query} placeholder="Name, contact or UHID"
      onChange={e => { search(e.target.value); paginate(1); select(''); }}/></label>
    {error && <p role="alert">{error}</p>}
    {data?.patients.map(p => <button key={p.id} onClick={() => select(p.id)} className="block text-left w-full border-t py-2">
      <b>{p.name}</b> <span className="text-sm break-all">{p.uhid}</span></button>)}
    {data?.total === 0 && <p>No matching visits.</p>}
    {data && data.pages > 1 && <div className="flex gap-4"><button disabled={page === 1} onClick={() => paginate(page-1)}>Previous</button>
      <span>{page} / {data.pages}</span><button disabled={page >= data.pages} onClick={() => paginate(page+1)}>Next</button></div>}
  </section>{selected && <DoctorRecord key={selected} patientId={selected} run={run} revision={revision}/>}</div>;
}

function LabQueue({ tokens, run }: { tokens: ApiQueueToken[]; run: Run }) {
  return <section className={panel}><h1 className="text-xl font-semibold">Station queue</h1>{!tokens.length && <p>No open orders at this station.</p>}
    {tokens.map(t => <article key={t.id} className="border-t pt-4"><h2 className="font-semibold">{t.tokenNumber} · {t.patient?.name}</h2>
      <p>{t.testName} · {t.roomNo}</p>
      {t.status === 'waiting' ? <button className={action} onClick={() => run(() => labApi.updateTokenStatus(t.id, 'called'), 'Patient called.')}>Call patient</button>
      : <form className="mt-2 space-y-2" onSubmit={e => {
        e.preventDefault();
        const summary = String(new FormData(e.currentTarget).get('findings')).trim();
        if (summary) run(() => labApi.uploadReport({ patientId: t.patientId, departmentId: t.departmentId, testId: t.testId, testName: t.testName, roomNo: t.roomNo, queueTokenId: t.id, summary }), 'Report submitted.');
      }}><label>Report findings<textarea required name="findings" className={field}/></label><button className={action}>Submit report</button></form>}
    </article>)}</section>;
}

function StaffWorkspace({ session }: { session: Session }) {
  const doctor = session.user.role === 'doctor';
  const [view, select] = useState(doctor ? 'patients' : '');
  const [revision, refresh] = useState(0);
  const [notice, notify] = useState('');
  const [busy, setBusy] = useState(false);
  const read = useCallback(async () => {
    const [hospital, queue] = await Promise.all([hospitalApi.get(session.hospital.code), doctor ? Promise.resolve({ tokens: [] }) : labApi.getQueue()]);
    return { departments: hospital.hospital.departments || [], tokens: queue.tokens };
  }, [session, doctor]);
  const { data, error } = useLive(read, revision);
  const departments = data?.departments || [];
  const active = view || departments[0]?.id || '';
  const run: Run = async (op, message) => {
    if (busy) return;
    setBusy(true);
    try { await op(); notify(message); refresh(v => v+1); } catch (e) { notify(describe(e)); } finally { setBusy(false); }
  };
  const items = doctor ? [
    { id: 'patients', label: 'Patient visits', icon: <ClipboardList size={18}/> },
    { id: 'register', label: 'Register visit', icon: <Plus size={18}/> },
    { id: 'import', label: 'Import visits', icon: <Upload size={18}/> },
  ] : departments.map(d => ({ id: d.id, label: d.name, detail: d.room, icon: <ClipboardList size={18}/>,
    count: data?.tokens.filter(t => t.departmentId === d.id).length }));
  let body: ReactNode;
  if (doctor && active === 'patients') body = <DoctorList run={run} revision={revision}/>;
  else if (doctor) body = <Registration key={active} upload={active === 'import'} departments={departments}
    done={message => { notify(message); select('patients'); refresh(v => v+1); }}/>;
  else body = <LabQueue tokens={(data?.tokens || []).filter(t => t.departmentId === active)} run={run}/>;
  return <PortalNavigation title={doctor ? 'Doctor portal' : 'Laboratory'} context={session.hospital.shortName}
    active={active} onSelect={select} items={items}>
    {error && <p role="alert">{error}</p>}{notice && <p role="status" className="mb-3">{notice}</p>}<fieldset disabled={busy}>{body}</fieldset>
  </PortalNavigation>;
}

export default function VisitWorkspace() {
  const [pass, setPass] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    const update = () => setPass(window.location.hash.slice(1));
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const [session, setSession] = useState<Session | null>(() => {
    try { return JSON.parse(sessionStorage.getItem('qcare_connected_staff') || 'null'); } catch { return null; }
  });
  const [error, setError] = useState('');
  const logout = useCallback(() => {
    clearTokens(); sessionStorage.removeItem('qcare_connected_staff'); setSession(null);
  }, []);
  useEffect(() => {
    window.addEventListener('qcare:session-expired', logout);
    return () => window.removeEventListener('qcare:session-expired', logout);
  }, [logout]);
  const login = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const result = await authApi.login(String(f.get('email')), String(f.get('password')));
      if (!['doctor','lab_tech'].includes(result.user.role)) throw new Error('Use a doctor or laboratory staff account.');
      const staff = { user: result.user, hospital: result.hospital };
      setTokens(result.accessToken, result.refreshToken);
      sessionStorage.setItem('qcare_connected_staff', JSON.stringify(staff));
      setSession(staff); setError('');
    } catch (e) { setError(describe(e)); }
  };
  return <div className="min-h-screen bg-slate-50 text-slate-900"><header className="bg-white border-b px-5 py-4 flex justify-between">
    <strong>QCare <span className="font-normal text-slate-600">/ Hospital visits</span></strong>
    {!pass && session && <button onClick={async () => { try { await endStaffSession(); } catch { setError('Signed out locally. Server session revocation could not be confirmed.'); } finally { logout(); } }}>Sign out</button>}</header>
    <main className="max-w-7xl mx-auto p-4 md:p-6">{pass ? <PatientWorkspace key={pass} pass={pass}/> : session ? <StaffWorkspace session={session}/>
      : <form className={panel + ' max-w-sm mx-auto mt-10'} onSubmit={login}><h1 className="text-xl font-semibold">Staff sign in</h1>
        <label className="block">Email<input className={field} name="email" type="email" autoComplete="username" required/></label>
        <label className="block">Password<input className={field} name="password" type="password" autoComplete="current-password" required/></label>
        {error && <p role="alert">{error}</p>}<button className={action}>Sign in</button>
        <a href="/workstation" className="block text-sm underline text-teal-800">Open browser-local workstation</a></form>}</main></div>;
}
