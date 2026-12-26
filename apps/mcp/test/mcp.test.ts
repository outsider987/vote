import { describe, expect, it } from "vitest";
import { COUNTIES, mayorSummary, races, townVotes } from "../src/election";
import worker from "../src/index";

const rpc = async (method: string, params: unknown) => {
  const response = await worker.fetch(new Request("https://example.test/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
  const body = await response.text();
  return JSON.parse(body.startsWith("{") ? body : body.split("\n").find((line) => line.startsWith("data: {"))!.slice(6));
};
const call = async (name: string, args: unknown) => {
  const { result, error } = await rpc("tools/call", { name, arguments: args });
  const isError = !!error || !!result.isError;
  return { isError, value: isError ? null : JSON.parse(result.content[0].text) };
};

describe("results", () => {
  it("has every race of both years, each with as many winners as seats", () => {
    const count = (year: number, office: string) => races.filter((r) => r.year === year && r.office === office).length;
    expect([count(2022, "mayor"), count(2026, "mayor"), count(2022, "council"), count(2026, "council")]).toEqual([22, 22, 215, 221]);
    for (const r of races) expect(r.candidates.filter((c) => c.elected).length, `${r.year} ${r.county} ${r.district ?? ""}`).toBe(r.seats);
  });
  it("adds the townships up to the county", () => {
    for (const r of races.filter((x) => x.office === "mayor")) for (const c of r.candidates) {
      const towns = townVotes.filter((t) => t.year === r.year && t.county === r.county);
      expect(towns.reduce((a, t) => a + t.candidates.find((x) => x.name === c.name)!.votes, 0), `${r.year} ${r.county} ${c.name}`).toBe(c.votes);
    }
  });
  it("gives the margin over the runner-up", () => {
    expect(mayorSummary(2026).find((r) => r.county === "臺北市"))
      .toMatchObject({ winner: "蔣萬安", runnerUp: "沈伯洋", marginVotes: 781665 - 664586, turnoutPct: 72.14 });
    expect(COUNTIES).toHaveLength(22);
  });
});

describe("server", () => {
  it("lists read-only tools and holds no personal fields", async () => {
    const tools: { name: string; annotations: { readOnlyHint: boolean } }[] = (await rpc("tools/list", {})).result.tools;
    expect(tools.map((t) => t.name)).toEqual(["mayor_results", "mayor_votes_by_town", "council_results", "find_candidate"]);
    expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
    expect(JSON.stringify([races, townVotes])).not.toMatch(/birth|photo|gender|platform/);
  });
  it("answers, and refuses what it does not have", async () => {
    expect((await call("mayor_results", { year: 2026 })).value).toHaveLength(22);
    expect((await call("mayor_results", { year: 2022, county: "高雄市" })).value.candidates[0]).toMatchObject({ name: "陳其邁", elected: true });
    expect((await call("mayor_votes_by_town", { year: 2026, county: "高雄市" })).value).toHaveLength(38);
    const fengshan = (await call("council_results", { year: 2026, county: "高雄市", town: "鳳山區" })).value;
    expect(fengshan.length).toBeGreaterThan(0);
    expect(fengshan.every((r: { area: string[] }) => r.area.includes("鳳山區"))).toBe(true);
    expect((await call("find_candidate", { name: "蔣萬安" })).value.shown.map((r: { year: number }) => r.year)).toEqual([2022, 2026]);
    expect((await call("council_results", { year: 2026, county: "高雄市", district: 99 })).isError).toBe(true);
    expect((await call("mayor_results", { year: 2018 })).isError).toBe(true);
  });
});
