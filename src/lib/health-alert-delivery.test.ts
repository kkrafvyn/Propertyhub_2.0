import { describe, expect, it, vi } from "vitest";
import { deliverHealthAlert } from "../../scripts/ops/lib/deliver-health-alert.mjs";
const failure = {healthy:false,checkedAt:"2026-11-15T12:00:00Z",checks:[{name:"database",level:"fail"},{name:"web",level:"ok"}]};
describe("health alert delivery evidence", () => {
  it("records missing configuration without pretending delivery",async()=>{
    const send=vi.fn(); expect(await deliverHealthAlert({url:"",summary:failure,fetchImpl:send})).toEqual({status:"not_configured"});expect(send).not.toHaveBeenCalled();
  });
  it("records acknowledged failures and recovery notifications",async()=>{
    const send=vi.fn().mockResolvedValue(new Response(null,{status:200}));
    expect(await deliverHealthAlert({url:"https://alerts.example.test",summary:failure,fetchImpl:send})).toMatchObject({status:"delivered",kind:"failure"});
    const body=JSON.parse(send.mock.calls[0][1].body);expect(body.checks).toHaveLength(1);
    expect(await deliverHealthAlert({url:"https://alerts.example.test",summary:{...failure,healthy:true,checks:[]},previousHealthy:false,fetchImpl:send})).toMatchObject({status:"delivered",kind:"recovery"});
  });
  it("records HTTP and network failure separately from success",async()=>{
    expect(await deliverHealthAlert({url:"https://alerts.example.test",summary:failure,fetchImpl:async()=>new Response(null,{status:503})})).toEqual({status:"failed",httpStatus:503});
    expect(await deliverHealthAlert({url:"https://alerts.example.test",summary:failure,fetchImpl:async()=>{throw new Error('offline')}})).toEqual({status:"failed"});
  });
  it("records email acceptance separately from delivery and can send a requested test",async()=>{
    const send=vi.fn().mockResolvedValue(new Response(JSON.stringify({id:"provider-test"}),{status:200}));
    const result=await deliverHealthAlert({url:"",emailTo:"owner@example.test",emailFrom:"ops@example.test",resendApiKey:"server-only-test",summary:{...failure,healthy:true},forceTest:true,fetchImpl:send});
    expect(result).toMatchObject({status:"accepted",channel:"email",providerId:"provider-test",kind:"test"});
    expect(send.mock.calls[0][0]).toBe("https://api.resend.com/emails");
    expect(JSON.parse(send.mock.calls[0][1].body)).toMatchObject({to:["owner@example.test"],subject:"BaytMiftah operations TEST"});
    expect(JSON.stringify(result)).not.toContain("server-only-test");
  });
});
