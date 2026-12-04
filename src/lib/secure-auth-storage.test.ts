import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const native = vi.hoisted(() => ({
  getCredentials: vi.fn(), setCredentials: vi.fn(), deleteCredentials: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('capacitor-native-biometric', () => ({ NativeBiometric: native }));
import { secureAuthStorage } from './secure-auth-storage';
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
afterEach(() => vi.useRealTimers());
it('reads the session from native secure storage', async () => {
  native.getCredentials.mockResolvedValue({ username: 'session', password: 'token' });
  expect(await secureAuthStorage.getItem('session')).toBe('token');
});
it('allows session restoration to finish when the native bridge never replies', async () => {
  native.getCredentials.mockReturnValue(new Promise(() => {}));
  const result = secureAuthStorage.getItem('session');
  await vi.advanceTimersByTimeAsync(8_000);
  expect(await result).toBeNull();
});
it('rejects a stalled session save rather than leaving sign-in pending', async () => {
  native.setCredentials.mockReturnValue(new Promise(() => {}));
  const result = expect(secureAuthStorage.setItem('session', 'token')).rejects.toThrow('Secure sign-in storage did not respond');
  await vi.advanceTimersByTimeAsync(8_000);
  await result;
});

it('keeps a PKCE verifier from overwriting the signed-in session', async () => {
  const entries = new Map<string, {username:string;password:string}>();
  native.setCredentials.mockImplementation(async ({server,username,password}) => {entries.set(server,{username,password});});
  native.getCredentials.mockImplementation(async ({server}) => {
    if(!entries.has(server))throw new Error('Not found');
    return entries.get(server);
  });
  native.deleteCredentials.mockImplementation(async ({server}) => {entries.delete(server);});
  await secureAuthStorage.setItem('session','session-token');
  await secureAuthStorage.setItem('session-code-verifier','pkce-verifier');
  expect(await secureAuthStorage.getItem('session')).toBe('session-token');
  expect(await secureAuthStorage.getItem('session-code-verifier')).toBe('pkce-verifier');
  await secureAuthStorage.removeItem('session-code-verifier');
  expect(await secureAuthStorage.getItem('session')).toBe('session-token');
});

it('reads the previous Keychain entry and removes it during sign-out', async () => {
  native.getCredentials.mockImplementation(async ({server}) => {
    if(server !== 'com.baymiftah.app.auth') throw new Error('Not found');
    return {username:'session',password:'legacy-token'};
  });
  expect(await secureAuthStorage.getItem('session')).toBe('legacy-token');
  await secureAuthStorage.removeItem('session');
  expect(native.deleteCredentials).toHaveBeenCalledWith({server:'com.baymiftah.app.auth'});
});
