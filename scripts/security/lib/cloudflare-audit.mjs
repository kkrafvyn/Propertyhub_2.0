export const CLOUDFLARE_DOMAIN = 'baytmiftah.com';
export const CLOUDFLARE_HOSTS = [CLOUDFLARE_DOMAIN, `www.${CLOUDFLARE_DOMAIN}`, `app.${CLOUDFLARE_DOMAIN}`];
const apiBase = 'https://api.cloudflare.com/client/v4';

export async function auditCloudflare(env, { fetchImpl = fetch, resolveNsImpl } = {}) {
  const checks = [];
  const add = (id, status, reason, evidence = {}) => checks.push({ id, status, reason, ...evidence });
  try {
    const servers = await resolveNsImpl(CLOUDFLARE_DOMAIN);
    const cloudflare = servers.length > 0 && servers.every(server => /\.ns\.cloudflare\.com\.?$/i.test(server));
    add('public-nameservers', cloudflare ? 'PASS' : 'UNVERIFIED', cloudflare ? 'Standard Cloudflare nameservers observed.' : 'Cloudflare activation is not confirmed by the current nameservers.', { nameservers: servers });
  } catch {
    add('public-nameservers', 'UNVERIFIED', 'Public DNS lookup failed.');
  }
  for (const host of CLOUDFLARE_HOSTS) {
    try {
      const response = await fetchImpl(`https://${host}/`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(15000) });
      const atEdge = Boolean(response.headers.get('cf-ray'));
      add(`edge-${host}`, atEdge ? 'PASS' : 'UNVERIFIED', atEdge ? 'Cloudflare response header observed; this does not prove WAF coverage.' : 'Cloudflare edge coverage was not observed.', { httpStatus: response.status });
      if (response.status >= 500) add(`availability-${host}`, 'FAIL', 'The public site returned a server error.', { httpStatus: response.status });
      add(`hsts-${host}`, 'INFO', response.headers.has('strict-transport-security') ? 'HSTS header observed.' : 'HSTS header not observed; review compatibility before enabling it.');
    } catch {
      add(`edge-${host}`, 'UNVERIFIED', 'Public HTTPS inspection failed.');
    }
  }

  const token = env.CLOUDFLARE_API_TOKEN;
  const zone = env.CLOUDFLARE_ZONE_ID;
  if (!token || !zone) {
    add('account-configuration', 'UNVERIFIED', 'Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ZONE_ID for read-only access to this zone.');
    return finish(checks);
  }
  if (!/^[a-f0-9]{32}$/i.test(zone)) {
    add('account-configuration', 'FAIL', 'CLOUDFLARE_ZONE_ID must be a 32-character zone identifier.');
    return finish(checks);
  }
  async function get(resource, parameters = '') {
    try {
      const response = await fetchImpl(`${apiBase}/zones/${zone}${resource}${parameters}`, {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!response.ok) return { ok: false, httpStatus: response.status };
      const body = await response.json();
      return body.success === true ? { ok: true, result: body.result, pagination: body.result_info } : { ok: false, httpStatus: response.status };
    } catch {
      return { ok: false };
    }
  }
  const account = await get('');
  if (!account.ok) {
    add('zone-access', 'UNVERIFIED', 'Could not read the Cloudflare zone. Check token permissions.', { httpStatus: account.httpStatus });
    return finish(checks);
  }
  if (account.result?.name !== CLOUDFLARE_DOMAIN) {
    add('zone-identity', 'FAIL', 'The configured zone does not match baytmiftah.com. No further account data was read.');
    return finish(checks);
  }
  add('zone-active', account.result.status === 'active' ? 'PASS' : 'FAIL', account.result.status === 'active' ? 'Cloudflare zone is active.' : 'Cloudflare zone is awaiting activation or is inactive.');

  const settings = [
    ['ssl', value => ['strict', 'origin_pull'].includes(value), 'Use Full (strict) TLS after verifying the origin certificate.'],
    ['always_use_https', value => value === 'on', 'Redirect HTTP to HTTPS.'],
    ['min_tls_version', value => Number(value) >= 1.2, 'Allow TLS 1.2 or newer.'],
    ['tls_1_3', value => value === 'on', 'Enable TLS 1.3.'],
  ];
  for (const [setting, acceptable, recommendation] of settings) {
    const response = await get(`/settings/${setting}`);
    if (!response.ok || !response.result || !Object.hasOwn(response.result, 'value')) {
      add(`setting-${setting}`, 'UNVERIFIED', 'Zone setting could not be read.', { httpStatus: response.httpStatus });
    } else {
      const passed = acceptable(response.result.value);
      add(`setting-${setting}`, passed ? 'PASS' : 'FAIL', passed ? 'Setting meets the configured policy.' : recommendation);
    }
  }
  for (const host of CLOUDFLARE_HOSTS) {
    const response = await get('/dns_records', `?name=${encodeURIComponent(host)}&per_page=100`);
    if (!response.ok || !Array.isArray(response.result) || response.pagination?.total_pages > 1) {
      add(`proxy-${host}`, 'UNVERIFIED', 'DNS inspection was unavailable or incomplete.');
      continue;
    }
    const records = response.result.filter(record => record.name === host && ['A', 'AAAA', 'CNAME'].includes(record.type));
    const proxied = records.length > 0 && records.every(record => record.proxied === true);
    add(`proxy-${host}`, proxied ? 'PASS' : 'FAIL', proxied ? 'Web DNS records are proxied.' : 'Cloudflare proxy coverage is missing for this web hostname. Review the migration before changing it.');
  }
  for (const phase of ['http_request_firewall_managed', 'http_request_firewall_custom', 'http_ratelimit']) {
    const response = await get(`/rulesets/phases/${phase}/entrypoint`);
    const rules = response.ok && Array.isArray(response.result?.rules) ? response.result.rules : null;
    const enabled = rules?.filter(rule => rule.enabled !== false && rule.expression !== 'false' && rule.action !== 'skip' && (phase !== 'http_request_firewall_managed' || (rule.action === 'execute' && rule.action_parameters?.overrides?.enabled !== false))).length || 0;
    if (phase === 'http_request_firewall_managed') {
      add(phase, enabled > 0 ? 'PASS' : 'UNVERIFIED', enabled > 0 ? 'Enabled managed-rule entries observed; effectiveness and overrides need separate review.' : 'Enabled managed WAF rules could not be confirmed.', { enabledRuleCount: enabled });
    } else {
      add(phase, 'INFO', rules ? 'Rule count recorded; presence does not establish sufficient protection.' : 'Optional rule configuration could not be read.', { enabledRuleCount: enabled });
    }
  }
  return finish(checks);
}

function finish(checks) {
  return {
    status: checks.some(check => check.status === 'FAIL') ? 'FAIL' : checks.some(check => check.status === 'UNVERIFIED') ? 'UNVERIFIED' : 'PASS',
    domain: CLOUDFLARE_DOMAIN,
    readOnly: true,
    checks,
    limitations: ['Configuration and public headers only; no attack simulation or origin-bypass test.', 'No DNS, TLS, firewall, account or billing settings are changed.'],
  };
}
