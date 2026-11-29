export async function deliverHealthAlert({ url, summary, previousHealthy = null, emailTo = '', emailFrom = '', resendApiKey = '', forceTest = false, fetchImpl = fetch }) {
  const recovered = summary.healthy && previousHealthy === false;
  const useEmail = !url?.trim() && emailTo.trim() && emailFrom.trim() && resendApiKey.trim();
  if (!url?.trim() && !useEmail) return { status: 'not_configured' };
  if (summary.healthy && !recovered && !forceTest) return { status: 'not_required' };
  const kind = forceTest ? 'test' : recovered ? 'recovery' : 'failure';
  const label = forceTest ? 'TEST' : recovered ? 'RECOVERED' : 'FAILED';
  try {
    const checks = summary.checks.filter(check => forceTest || check.level === 'fail');
    const response = await fetchImpl(useEmail ? 'https://api.resend.com/emails' : url, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', ...(useEmail ? { Authorization: `Bearer ${resendApiKey}`, 'Idempotency-Key': `baytmiftah-health-${kind}-${summary.checkedAt}` } : {}) },
      body: JSON.stringify(useEmail ? {
        from: emailFrom, to: [emailTo], subject: `BaytMiftah operations ${label}`,
        text: `BaytMiftah health check ${label} at ${summary.checkedAt}\n\n${forceTest ? 'This is the requested alert-delivery test. No action is required.\n\n' : ''}${checks.map(check => `${check.name}: ${check.level}`).join('\n')}`,
      } : { text: `BaytMiftah health check ${label} at ${summary.checkedAt}`, healthy: summary.healthy, checks }),
    });
    if (!response.ok) { await response.body?.cancel(); return { status: 'failed', httpStatus: response.status }; }
    if (useEmail) {
      const payload = await response.json();
      if (typeof payload.id !== 'string' || !payload.id) return { status: 'failed', httpStatus: response.status };
      // API acceptance is recorded separately from confirmed email delivery.
      return { status: 'accepted', channel: 'email', providerId: payload.id, httpStatus: response.status, kind };
    }
    await response.body?.cancel();
    return { status: 'delivered', httpStatus: response.status, kind };
  } catch { return { status: 'failed' }; }
}
