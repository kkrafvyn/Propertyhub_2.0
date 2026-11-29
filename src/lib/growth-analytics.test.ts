import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: null as {user:{id:string}} | null, rpc: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { auth: { getSession: async () => ({data:{session:mocks.session}}) }, rpc:mocks.rpc } }));
import { growthAnalytics } from "./growth-analytics";
describe("consented activation outbox", () => {
  beforeEach(() => { localStorage.clear(); mocks.session=null; mocks.rpc.mockReset().mockResolvedValue({error:null}); });
  it("does not send or queue events without analytics consent", async () => {
    await growthAnalytics.track("signup_completed",null,"account-a");
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("bm_growth_pending_v1") || "[]")).toEqual([]);
  });
  it("waits for the correct signed-in account, then sends and removes a signup", async () => {
    localStorage.setItem("bm_cookie_consent",JSON.stringify({analytics:true}));
    await growthAnalytics.track("signup_completed",null,"account-a");
    mocks.session={user:{id:"account-b"}}; await growthAnalytics.flush(); expect(mocks.rpc).not.toHaveBeenCalled();
    mocks.session={user:{id:"account-a"}}; await growthAnalytics.flush();
    expect(mocks.rpc).toHaveBeenCalledWith("record_growth_event",{p_event:"signup_completed",p_organization:null});
    expect(JSON.parse(localStorage.getItem("bm_growth_pending_v1")!)).toEqual([]);
  });
  it("retains failed events for retry and clears them when consent is withdrawn", async () => {
    localStorage.setItem("bm_cookie_consent",JSON.stringify({analytics:true})); mocks.session={user:{id:"account-a"}};
    mocks.rpc.mockResolvedValue({error:new Error("offline")});
    await growthAnalytics.track("account_verified");
    expect(JSON.parse(localStorage.getItem("bm_growth_pending_v1")!)).toHaveLength(1);
    localStorage.setItem("bm_cookie_consent",JSON.stringify({analytics:false})); await growthAnalytics.flush();
    expect(JSON.parse(localStorage.getItem("bm_growth_pending_v1")!)).toEqual([]);
  });
});
