import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiFetch, resolveApiBase } from './client';
import { authenticateStationBackend } from './syncBridge';

describe('API Client Production Fallback Guards', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('falls back to /api cleanly when empty or on non-localhost hosts', () => {
    expect(resolveApiBase('')).toBe('/api');
    expect(resolveApiBase('http://localhost:4000/api', 'qcare-hospital.netlify.app')).toBe('/api');
    expect(resolveApiBase('http://localhost:4000/api', 'localhost')).toBe('http://localhost:4000/api');
    expect(resolveApiBase('https://qcare-api.onrender.com/api/', 'qcare-hospital.netlify.app')).toBe(
      'https://qcare-api.onrender.com/api'
    );
  });

  it('rejects non-JSON 404 HTML responses cleanly as unreachable backend', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response('<!doctype html><html><body>Not Found</body></html>', {
        status: 404,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    );

    await expect(apiFetch('/auth/station-login', { method: 'POST' })).rejects.toThrow(
      /Backend API unavailable \(non-JSON response\)/i
    );

    const authResult = await authenticateStationBackend('MAX-01', 'doctor', '1234');
    expect(authResult.ok).toBe(false);
    if (!authResult.ok) {
      expect(authResult.unreachable).toBe(true);
    }
  });
});
