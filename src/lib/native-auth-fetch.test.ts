import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ platform: 'ios', request: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => mocks.platform }, CapacitorHttp: { request: mocks.request } }));
import { nativeAuthFetch } from './native-auth-fetch';
beforeEach(() => { vi.clearAllMocks(); mocks.platform = 'ios'; });
it('sends JSON auth requests through iOS and returns a Fetch response', async () => {
  mocks.request.mockResolvedValue({ status: 200, data: { access_token: 'test-token' }, headers: {'content-type':'application/json'} });
  const response = await nativeAuthFetch('https://example.supabase.co/auth/v1/token?grant_type=password', {
    method:'POST',headers:{'content-type':'application/json',apikey:'public-key'},body:JSON.stringify({email:'demo@example.com',password:'test'}),
  });
  expect(mocks.request).toHaveBeenCalledWith(expect.objectContaining({ method:'POST',data:{email:'demo@example.com',password:'test'},readTimeout:15_000 }));
  expect(await response.json()).toEqual({access_token:'test-token'});
});
it('preserves invalid-credential responses for Supabase to handle', async () => {
  mocks.request.mockResolvedValue({status:400,data:{error_code:'invalid_credentials'},headers:{}});
  const response = await nativeAuthFetch('https://example.supabase.co/auth/v1/token');
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({error_code:'invalid_credentials'});
});
it('keeps non-auth requests on the existing fetch transport', async () => {
  const fallback=vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response('{}'));
  await nativeAuthFetch('https://example.supabase.co/rest/v1/users');
  expect(fallback).toHaveBeenCalledOnce();expect(mocks.request).not.toHaveBeenCalled();fallback.mockRestore();
});
