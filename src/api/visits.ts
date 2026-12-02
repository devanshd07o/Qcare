import { apiFetch, type ApiLabReport, type ApiQueueToken } from './client';

export interface VisitOrder {
  departmentCode: string;
  testName: string;
}

export interface VisitInput {
  visitId: string;
  name: string;
  age: number;
  gender: string;
  contact: string;
  orders: VisitOrder[];
}

export interface PatientPass {
  name: string;
  uhid: string;
  hospital: { name: string };
  queueTokens: Pick<ApiQueueToken, 'id' | 'tokenNumber' | 'testName' | 'roomNo' | 'status'>[];
  labReports: Pick<ApiLabReport, 'id' | 'testName' | 'summary' | 'status' | 'doctorNotes' | 'metrics'>[];
}

export const visitsApi = {
  import: (rows: unknown) => apiFetch<{ imported: number; skipped: number }>('/visits', {
    method: 'POST', body: JSON.stringify(rows),
  }),
  pass: (pass: string) => apiFetch<{ patient: PatientPass }>('/visits/pass', {
    headers: { 'X-QR-Session': pass }, cache: 'no-store',
  }, false),
  verify: (id: string) => apiFetch('/lab/reports/' + id + '/verify', {
    method: 'PATCH', body: '{}',
  }),
};
