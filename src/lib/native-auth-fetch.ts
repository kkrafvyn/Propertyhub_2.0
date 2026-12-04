import { Capacitor, CapacitorHttp } from '@capacitor/core';

/** Use the native network stack for auth in the packaged iOS WebView. */
export const nativeAuthFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (Capacitor.getPlatform() !== 'ios' || !new URL(url).pathname.startsWith('/auth/v1/')) {
    return fetch(input, init);
  }
  const request = new Request(input, init);
  if (request.signal.aborted) throw new DOMException('Request aborted', 'AbortError');
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => { headers[key] = value; });
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text();
  const response = await CapacitorHttp.request({
    url: request.url,
    method: request.method,
    headers,
    data: body && request.headers.get('content-type')?.includes('application/json') ? JSON.parse(body) : body,
    responseType: 'json',
    connectTimeout: 10_000,
    readTimeout: 15_000,
  });
  if (request.signal.aborted) throw new DOMException('Request aborted', 'AbortError');
  return new Response(response.status === 204 ? null : typeof response.data === 'string' ? response.data : JSON.stringify(response.data), {
    status: response.status,
    headers: response.headers,
  });
};
