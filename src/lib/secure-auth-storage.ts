import { Capacitor } from "@capacitor/core";

const NATIVE_STORAGE_SERVER = "com.baymiftah.app.auth";
const storageServer = (key: string) => `${NATIVE_STORAGE_SERVER}.${key}`;

type NativeBiometricApi = {
  setCredentials(input: { username: string; password: string; server: string }): Promise<void>;
  getCredentials(input: { server: string }): Promise<{ username: string; password: string }>;
  deleteCredentials(input: { server: string }): Promise<void>;
};

let nativeBiometricPromise: Promise<NativeBiometricApi | null> | null = null;
class SecureStorageTimeoutError extends Error {}

async function getNativeBiometric() {
  if (!Capacitor.isNativePlatform()) return null;
  nativeBiometricPromise ??= import("capacitor-native-biometric")
    .then((module) => module.NativeBiometric as NativeBiometricApi)
    .catch(() => null);
  return nativeBiometricPromise;
}

async function withStorageTimeout<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new SecureStorageTimeoutError(
          "Secure sign-in storage did not respond. Close and reopen the app, then try again."
        )), 8_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    const nativeBiometric = await getNativeBiometric();
    if (!nativeBiometric) return localStorage.getItem(key);

    try {
      let credentials;
      try {
        credentials = await withStorageTimeout(nativeBiometric.getCredentials({ server: storageServer(key) }));
      } catch (error) {
        if (error instanceof SecureStorageTimeoutError) throw error;
        // Read sessions written before each Supabase storage key had its own
        // Keychain entry. Never return a different key's PKCE verifier/session.
        credentials = await withStorageTimeout(nativeBiometric.getCredentials({ server: NATIVE_STORAGE_SERVER }));
      }
      return credentials.username === key ? credentials.password : null;
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    const nativeBiometric = await getNativeBiometric();
    if (!nativeBiometric) {
      localStorage.setItem(key, value);
      return;
    }

    await withStorageTimeout(nativeBiometric.setCredentials({
      username: key,
      password: value,
      server: storageServer(key),
    }));
  },

  async removeItem(key: string): Promise<void> {
    const nativeBiometric = await getNativeBiometric();
    if (!nativeBiometric) {
      localStorage.removeItem(key);
      return;
    }

    for (const server of [storageServer(key), NATIVE_STORAGE_SERVER]) {
      try {
        const credentials = await withStorageTimeout(nativeBiometric.getCredentials({ server }));
        if (credentials.username === key) {
          await withStorageTimeout(nativeBiometric.deleteCredentials({ server }));
        }
      } catch {
        // Treat missing native credentials as already removed.
      }
    }
  },
};
