import { installTrufflehog } from './lib/trufflehog-tool.mjs';

installTrufflehog().catch(() => {
  console.error('TruffleHog installation failed. No unverified binary was executed.');
  process.exitCode = 1;
});
