import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({approvals: vi.fn(), exceptions: vi.fn(), ledger: vi.fn(), result: {data: [] as any[], error: null as any}}));
vi.mock("./approval-center.service", () => ({approvalCenterService: {getPendingApprovals: mocks.approvals}}));
vi.mock("./exception-center.service", () => ({exceptionCenterService: {getOperationalExceptions: mocks.exceptions}}));
vi.mock("./agentic-ai-orchestrator.service", () => ({agenticAIOrchestratorService: {getLedgerEntriesLive: mocks.ledger}}));
vi.mock("./supabase", () => ({supabase: {from: () => { const query: any = {}; for (const name of ["select","eq","not","order","limit"]) query[name]=()=>query; query.then=(resolve:any)=>Promise.resolve(mocks.result).then(resolve); return query; }}}));
import { workQueueService } from "./work-queue.service";
beforeEach(() => {mocks.approvals.mockResolvedValue([]);mocks.exceptions.mockResolvedValue([]);mocks.ledger.mockResolvedValue([]);mocks.result={data:[],error:null};});
it("puts older critical work ahead of newer routine items and preserves recency within a priority", async () => {
 mocks.exceptions.mockResolvedValue([{id:"routine",title:"Routine",description:"",severity:"info",occurredAt:"2026-11-17"},{id:"old",title:"Critical older",description:"",severity:"critical",occurredAt:"2026-11-10"},{id:"recent",title:"Critical newer",description:"",severity:"critical",occurredAt:"2026-11-16"}]);
 const items=await workQueueService.getOrgWork("org");
 expect(items.map(item=>item.title)).toEqual(["Critical newer","Critical older","Routine"]);
});
it("propagates task loading failure instead of reporting an empty queue", async () => {
 mocks.result={data:[],error:new Error("offline")};
 await expect(workQueueService.getOrgWork("org")).rejects.toThrow("offline");
});
it("does not load organization work when a personal queue has no user", async () => {
 await expect(workQueueService.getMyWork("org")).rejects.toThrow("Sign in");
 await expect(workQueueService.getWorkQueue("org")).rejects.toThrow("Sign in");
 expect(mocks.approvals).not.toHaveBeenCalled();
});
it("reports approval and exception failures instead of claiming there is no work", async () => {
 mocks.approvals.mockRejectedValueOnce(new Error("Approvals unavailable"));
 await expect(workQueueService.getOrgWork("org")).rejects.toThrow("Approvals unavailable");
 mocks.exceptions.mockRejectedValueOnce(new Error("Exceptions unavailable"));
 await expect(workQueueService.getOrgWork("org")).rejects.toThrow("Exceptions unavailable");
});
it("puts an overdue task ahead of newer tasks without a due date", async () => {
 mocks.result.data = [{id:"new",title:"Routine",status:"open",created_at:"2026-11-24"},{id:"old",title:"Overdue",status:"open",created_at:"2026-01-01",due_at:"2020-01-01"}];
 expect((await workQueueService.getOrgWork("org")).map(item=>[item.title,item.urgency])).toEqual([["Overdue","high"],["Routine","medium"]]);
});
