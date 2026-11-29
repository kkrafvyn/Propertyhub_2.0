import { inspectReleaseExposure } from 'bla-agents';

export function inspectTrialExposure(directory, options = {}) {
  const report = inspectReleaseExposure(directory, { maxFiles: 4096, maxTotalBytes: 128 * 1024 * 1024, ...options });
  const passed = report.status === 'complete' && report.findings.length === 0;
  return {
    passed,
    scope: report.scope,
    filesInspected: report.filesInspected,
    bytesRead: report.bytesRead,
    findings: report.findings,
    limitations: report.limitations,
    networkAccessed: report.networkAccessed,
    runtimeEquivalence: 'not-tested',
  };
}
