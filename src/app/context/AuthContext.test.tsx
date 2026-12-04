import { act } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  listener: null as null | ((event: string, session: unknown) => unknown),
  locked: false,
  ensureProfile: vi.fn(),
  track: vi.fn().mockResolvedValue(null),
  unsubscribe: vi.fn(),
  getSession: vi.fn(),
}));
vi.mock('../../lib/supabase', () => ({ supabase: {
  auth: {
    signInWithPassword: mocks.signIn,
    getSession: mocks.getSession,
    onAuthStateChange: vi.fn((callback) => { mocks.listener=callback; return {data:{subscription:{unsubscribe:mocks.unsubscribe}}}; }),
  },
  rpc: vi.fn().mockResolvedValue({error:null}),
} }));
vi.mock('../../lib/user.service', () => ({userService:{
  ensureUserProfile: mocks.ensureProfile,
  hasOrganizationMembership: vi.fn().mockResolvedValue(false),
}}));
vi.mock('../../lib/consumer-context.service', () => ({consumerContextService:{getConsumerContext:vi.fn().mockResolvedValue({})}}));
vi.mock('../../lib/security/session-tracking', () => ({trackUserSession:mocks.track}));
vi.mock('../../lib/desktop-oauth', () => ({subscribeDesktopOAuthCallback:vi.fn(() => () => {})}));
vi.mock('../../lib/native-oauth', () => ({subscribeNativeOAuthCallback:vi.fn(() => () => {})}));
function Status() { const auth=useAuth();return <div>{auth.profile?.full_name ?? 'No profile'}</div>; }
const session={user:{id:'review-user',email:'review@example.invalid',user_metadata:{role:'agent'}}};

beforeEach(() => {
  vi.useFakeTimers();mocks.locked=false;mocks.ensureProfile.mockReset();mocks.track.mockClear();
  mocks.getSession.mockResolvedValue({data:{session:null},error:null});
  mocks.ensureProfile.mockImplementation(async () => {
    if(mocks.locked)throw new Error('Profile query attempted under the Supabase auth lock');
    return {id:'review-user',full_name:'Review Demo'};
  });
});

it('finishes startup when the session is valid but the profile request stalls', async () => {
  mocks.getSession.mockResolvedValue({data:{session},error:null});
  mocks.ensureProfile.mockReturnValue(new Promise(() => {}));
  function Startup() { const auth=useAuth();return <div>{auth.loading ? 'Restoring session' : `Ready: ${auth.user?.id}`}</div>; }
  render(<AuthProvider><Startup /></AuthProvider>);
  await act(async () => {await Promise.resolve();});
  expect(screen.getByText('Restoring session')).toBeInTheDocument();
  await act(async () => {await vi.advanceTimersByTimeAsync(8_000);});
  expect(screen.getByText('Ready: review-user')).toBeInTheDocument();
});

it('does not restore an old profile after the user signs out', async () => {
  let resolveProfile: (value: unknown) => void = () => {};
  mocks.ensureProfile.mockReturnValue(new Promise(resolve => {resolveProfile=resolve;}));
  render(<AuthProvider><Status /></AuthProvider>);
  await act(async () => {await Promise.resolve();});
  act(() => {mocks.listener?.('SIGNED_IN',session);});
  await act(async () => {await vi.advanceTimersByTimeAsync(0);});
  act(() => {mocks.listener?.('SIGNED_OUT',null);});
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
    resolveProfile({id:'review-user',full_name:'Stale profile'});
    await Promise.resolve();
  });
  expect(screen.getByText('No profile')).toBeInTheDocument();
});
afterEach(() => {vi.useRealTimers();});
describe('AuthProvider auth lock regression', () => {
  it('returns from the auth callback before making profile or session requests', async () => {
    render(<AuthProvider><Status /></AuthProvider>);
    await act(async () => { await Promise.resolve(); });
    mocks.locked=true;
    act(() => { expect(mocks.listener?.('SIGNED_IN',session)).toBeUndefined(); });
    expect(mocks.ensureProfile).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
    mocks.locked=false;
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText('Review Demo')).toBeTruthy();
    expect(mocks.track).toHaveBeenCalledWith('review-user');
  });
  it('cancels deferred profile work when the provider unmounts', async () => {
    const view=render(<AuthProvider><Status /></AuthProvider>);
    await act(async () => { await Promise.resolve(); });
    act(() => {mocks.listener?.('SIGNED_IN',session);});
    view.unmount();
    await act(async () => {await vi.advanceTimersByTimeAsync(0);});
    expect(mocks.ensureProfile).not.toHaveBeenCalled();
    expect(mocks.unsubscribe).toHaveBeenCalled();
  });
});

it('ends a stalled password sign-in with a recoverable error', async () => {
  mocks.signIn.mockReturnValue(new Promise(() => {}));
  let signIn: ReturnType<typeof useAuth>['signIn'] | undefined;
  function Capture() { signIn = useAuth().signIn; return null; }
  render(<AuthProvider><Capture /></AuthProvider>);
  await act(async () => { await Promise.resolve(); });
  let result: Promise<unknown>;
  act(() => { result = signIn!(' ws@example.com ', 'password').catch(error => error); });
  await act(async () => { await vi.advanceTimersByTimeAsync(25_000); });
  expect(await result!).toMatchObject({ message: expect.stringContaining('Sign-in is taking too long') });
  expect(mocks.signIn).toHaveBeenCalledWith({email:'ws@example.com',password:'password'});
});
