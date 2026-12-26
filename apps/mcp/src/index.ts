import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { COUNTIES, findCandidate, mayorSummary, races, townVotes } from "./election";

const FOUND_MAX = 30;
const year = z.union([z.literal(2022), z.literal(2026)]).describe("Election year");
const county = z.enum(COUNTIES).describe("County or city, in Traditional Chinese");
const annotations = { readOnlyHint: true, openWorldHint: false };
const answer = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }] });

function buildServer() {
  const server = new McpServer({ name: "taiwan-local-elections", version: "1.0.0" }, {
    instructions: "Final results of Taiwan's 2022 and 2026 local elections: 22 county and city mayors and every councillor district. "
      + "Votes come from the Central Election Commission; this is not an official service. Names, parties and places are in Traditional Chinese. "
      + "In 2022 嘉義市 voted for its mayor on 18 December, after a candidate died.",
  });
  server.registerTool("mayor_results", {
    title: "Mayor results",
    description: "Without a county: the winner, runner-up and margin in all 22 counties, enough to compare or rank them. With a county: every candidate there.",
    inputSchema: z.object({ year, county: county.optional() }),
    annotations,
  }, async ({ year, county }) => answer(county
    ? races.find((r) => r.year === year && r.office === "mayor" && r.county === county)
    : mayorSummary(year)));
  server.registerTool("mayor_votes_by_town", {
    title: "Mayor votes by township",
    description: "Votes for each mayor candidate in every township or district of one county.",
    inputSchema: z.object({ year, county }),
    annotations,
  }, async ({ year, county }) => answer(townVotes.filter((t) => t.year === year && t.county === county).map(({ town, candidates }) => ({ town, candidates }))));
  server.registerTool("council_results", {
    title: "Councillor results",
    description: "Councillor candidates, votes and who was elected in one county. Narrow it with a township (e.g. 鳳山區) or a district number. "
      + "2026 districts in 新竹縣 and 新竹市 were redrawn and carry no township list: use the district number there.",
    inputSchema: z.object({ year, county, town: z.string().max(20).optional(), district: z.number().int().positive().optional() }),
    annotations,
  }, async ({ year, county, town, district }) => {
    const found = races.filter((r) => r.year === year && r.office === "council" && r.county === county
      && (!town || r.area?.includes(town)) && (!district || Number(r.district) === district));
    return found.length ? answer(found) : { ...answer({ error: "No such district. Ask again without town and district to see them all." }), isError: true };
  });
  server.registerTool("find_candidate", {
    title: "Find a candidate",
    description: "Every race a person stood in, in both years, for mayor or councillor. Two different people can share a name.",
    inputSchema: z.object({ name: z.string().trim().min(2).max(40).describe("Full or partial name in Traditional Chinese") }),
    annotations,
  }, async ({ name }) => {
    const found = findCandidate(name);
    return answer({ total: found.length, shown: found.slice(0, FOUND_MAX) });
  });
  return server;
}

const handler = createMcpHandler(buildServer);

export default {
  async fetch(request: Request): Promise<Response> {
    const { origin, pathname } = new URL(request.url);
    if (pathname === "/mcp") return handler.fetch(request);
    if (pathname !== "/") return new Response("Not found\n", { status: 404 });
    return new Response(`Taiwan local election results, 2022 and 2026, as an MCP server.

Add this address to your AI app as a custom connector:
${origin}/mcp

Claude Code:
claude mcp add --transport http taiwan-elections ${origin}/mcp

Then ask: "Which 2026 mayor race was the closest?"

The map: https://vote.outsider987.workers.dev/
Votes: Central Election Commission. Not an official service.
`, { headers: { "content-type": "text/plain; charset=utf-8" } });
  },
};
