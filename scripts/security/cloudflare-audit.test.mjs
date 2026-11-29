import { describe, expect, it, vi } from 'vitest';
import { auditCloudflare, CLOUDFLARE_DOMAIN } from './lib/cloudflare-audit.mjs';

const zone = 'a'.repeat(32);
const env = { CLOUDFLARE_ZONE_ID: zone, CLOUDFLARE_API_TOKEN: 'fixture-token-do-not-log' };
const healthyNs = async () => ['one.ns.cloudflare.com', 'two.ns.cloudflare.com'];
function fixture(overrides = {}) {
  return vi.fn(async (url, options) => {
    if (!url.startsWith('https://api.cloudflare.com/')) return { status: 200, headers: new Headers({ 'cf-ray': 'fixture', 'strict-transport-security': 'max-age=31536000' }) };
    const parsed = new URL(url);
    const endpoint = parsed.pathname.replace(`/client/v4/zones/${zone}`, '');
    if (overrides[endpoint]) return overrides[endpoint](parsed, options);
    let result;
    if (!endpoint) result = { name: CLOUDFLARE_DOMAIN, status: 'active' };
    else if (endpoint.startsWith('/settings/')) result = { value: { ssl: 'strict', always_use_https: 'on', min_tls_version: '1.2', tls_1_3: 'on' }[endpoint.split('/').pop()] };
    else if (endpoint === '/dns_records') result = [{ name: parsed.searchParams.get('name'), type: 'CNAME', proxied: true }];
    else result = { rules: [{ enabled: true, action: 'execute', expression: 'true' }] };
    return { ok: true, status: 200, json: async () => ({ success: true, result }) };
  });
}

describe('Cloudflare read-only audit', () => {
  it('uses only GET/HEAD and sends credentials only to the fixed Cloudflare API', async () => {
    const fetchImpl = fixture();
    const report = await auditCloudflare(env, { fetchImpl, resolveNsImpl: healthyNs });
    expect(report.status).toBe('PASS');
    expect(report.readOnly).toBe(true);
    for (const [url, options] of fetchImpl.mock.calls) {
      if (url.startsWith('https://api.cloudflare.com/')) {
        expect(options.method).toBe('GET');
        expect(options.redirect).toBe('error');
        expect(options.headers.Authorization).toBe(`Bearer ${env.CLOUDFLARE_API_TOKEN}`);
      } else {
        expect(options.method).toBe('HEAD');
        expect(options.headers).toBeUndefined();
      }
    }
    expect(JSON.stringify(report)).not.toContain(env.CLOUDFLARE_API_TOKEN);
  });

  it('keeps missing credentials unverified even if Cloudflare headers are present', async () => {
    const fetchImpl = fixture();
    const report = await auditCloudflare({}, { fetchImpl, resolveNsImpl: healthyNs });
    expect(report.status).toBe('UNVERIFIED');
    expect(fetchImpl.mock.calls.every(([url]) => !url.includes('api.cloudflare.com'))).toBe(true);
  });

  it('stops account inspection if the zone identity is wrong', async () => {
    const fetchImpl = fixture({ '': async () => ({ ok: true, json: async () => ({ success: true, result: { name: 'other.example', status: 'active' } }) }) });
    const report = await auditCloudflare(env, { fetchImpl, resolveNsImpl: healthyNs });
    expect(report.status).toBe('FAIL');
    expect(fetchImpl.mock.calls.filter(([url]) => url.includes('api.cloudflare.com'))).toHaveLength(1);
  });

  it('rejects invalid zone IDs without transmitting a token', async () => {
    const fetchImpl = fixture();
    expect((await auditCloudflare({ ...env, CLOUDFLARE_ZONE_ID: '../other' }, { fetchImpl, resolveNsImpl: healthyNs })).status).toBe('FAIL');
    expect(fetchImpl.mock.calls.every(([url]) => !url.includes('api.cloudflare.com'))).toBe(true);
  });

  it('fails weak TLS and missing proxy coverage', async () => {
    const fetchImpl = fixture({
      '/settings/ssl': async () => ({ ok: true, json: async () => ({ success: true, result: { value: 'flexible' } }) }),
      '/dns_records': async parsed => ({ ok: true, json: async () => ({ success: true, result: [{ name: parsed.searchParams.get('name'), type: 'A', proxied: false }] }) }),
    });
    const report = await auditCloudflare(env, { fetchImpl, resolveNsImpl: healthyNs });
    expect(report.status).toBe('FAIL');
    expect(report.checks.find(check => check.id === 'setting-ssl').status).toBe('FAIL');
    expect(report.checks.find(check => check.id === 'proxy-app.baytmiftah.com').status).toBe('FAIL');
  });

  it('does not pass disabled, skipped or log-only managed rules', async () => {
    for (const rule of [{ enabled: false, action: 'execute' }, { action: 'skip' }, { action: 'log' }, { action: 'execute', expression: 'false' }, { action: 'execute', action_parameters: { overrides: { enabled: false } } }]) {
      const fetchImpl = fixture({ '/rulesets/phases/http_request_firewall_managed/entrypoint': async () => ({ ok: true, json: async () => ({ success: true, result: { rules: [rule] } }) }) });
      const report = await auditCloudflare(env, { fetchImpl, resolveNsImpl: healthyNs });
      expect(report.status).toBe('UNVERIFIED');
    }
  });

  it('keeps forbidden settings and incomplete DNS pagination unverified', async () => {
    const fetchImpl = fixture({
      '/settings/ssl': async () => ({ ok: false, status: 403 }),
      '/dns_records': async () => ({ ok: true, json: async () => ({ success: true, result: [], result_info: { total_pages: 2 } }) }),
    });
    expect((await auditCloudflare(env, { fetchImpl, resolveNsImpl: healthyNs })).status).toBe('UNVERIFIED');
  });

  it('does not include request errors or response bodies in evidence', async () => {
    const fetchImpl = fixture({ '': async () => { throw new Error(env.CLOUDFLARE_API_TOKEN); } });
    const report = await auditCloudflare(env, { fetchImpl, resolveNsImpl: async () => { throw new Error('network'); } });
    expect(report.status).toBe('UNVERIFIED');
    expect(JSON.stringify(report)).not.toContain(env.CLOUDFLARE_API_TOKEN);
  });
});
