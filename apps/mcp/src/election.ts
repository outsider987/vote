// The 2022 and 2026 results in one shape. Only votes and names: no photos, birth dates or court records.
import council2022 from "../../../data/council-2022.json";
import mayor2022 from "../../../data/mayor-2022.json";
import towns2022 from "../../../data/mayor-2022-towns.json";
import results2026 from "../../../data/results-2026.json";

export type Year = 2022 | 2026;
export interface Candidate { no: number; name: string; party: string; votes: number; pct: number; elected: boolean }
export interface Race {
  year: Year;
  office: "mayor" | "council";
  county: string;
  /** Councillor districts only: number, kind of seat and the townships in it. */
  district?: string;
  type?: string;
  area?: string[];
  seats: number;
  turnoutPct: number;
  /** Most votes first. */
  candidates: Candidate[];
}
export interface TownVotes { year: Year; county: string; town: string; candidates: Pick<Candidate, "name" | "party" | "votes" | "pct">[] }

const TYPE: Record<string, string> = { T1: "區域", T2: "平地原住民", T3: "山地原住民" };
// Redrawn for 2026, so the 2022 township lists do not hold there (same rule as apps/web/src/model/live.ts).
const REDRAWN_2026 = new Set(["10004", "10018"]);

interface Tally {
  seats: number;
  candidates: { no: number; name: string; party: string; votes: number; pct: number; mark: string | null }[];
  turnout: { electors: number; cast: number };
}
const live = results2026 as unknown as Record<"mayors" | "mayorTowns" | "councils", Record<string, Tally>>;
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 10000) / 100 : 0);
const byVotes = (a: { votes: number }, b: { votes: number }) => b.votes - a.votes;
const pick = (list: Candidate[]) =>
  list.map(({ no, name, party, votes, pct, elected }) => ({ no, name, party, votes, pct, elected })).sort(byVotes);
const from2026 = (t: Tally) => ({
  seats: t.seats,
  turnoutPct: percent(t.turnout.cast, t.turnout.electors),
  candidates: pick(t.candidates.map((c) => ({ ...c, elected: c.mark === "elected" }))),
});

const countyName = new Map(mayor2022.counties.map((c) => [c.code, c.name]));
export const COUNTIES = [...countyName.values()] as [string, ...string[]];
const areas = new Map(council2022.counties.flatMap((c) => c.districts.map((d) => [d.id, d.towns.map((t) => t.name)] as const)));
const mayorOf = new Map(mayor2022.counties.map((c) => [c.code, new Map(c.candidates.map((x) => [String(x.no), x]))]));

export const races: Race[] = [
  ...mayor2022.counties.map((c): Race => ({
    year: 2022, office: "mayor", county: c.name, seats: 1, turnoutPct: c.turnout, candidates: pick(c.candidates),
  })),
  ...council2022.counties.flatMap((c) => c.districts.map((d): Race => ({
    year: 2022, office: "council", county: c.name, district: d.no, type: d.type, area: areas.get(d.id),
    seats: d.seats, turnoutPct: d.turnout, candidates: pick(d.candidates),
  }))),
  ...Object.entries(live.mayors).map(([code, t]): Race => ({ year: 2026, office: "mayor", county: countyName.get(code)!, ...from2026(t) })),
  ...Object.entries(live.councils).map(([id, t]): Race => {
    const [code, type, no] = id.split("-") as [string, string, string];
    return {
      year: 2026, office: "council", county: countyName.get(code)!, district: no, type: TYPE[type],
      area: REDRAWN_2026.has(code) ? undefined : areas.get(id), ...from2026(t),
    };
  }),
];

export const townVotes: TownVotes[] = Object.entries(towns2022).flatMap(([code, towns]) => towns.flatMap((t): TownVotes[] => {
  const county = countyName.get(code)!;
  return [
    {
      year: 2022, county, town: t.name,
      candidates: Object.entries(t.votes).map(([no, votes]) => {
        const { name, party } = mayorOf.get(code)!.get(no)!;
        return { name, party, votes, pct: percent(votes, t.valid) };
      }).sort(byVotes),
    },
    {
      year: 2026, county, town: t.name,
      candidates: live.mayorTowns[t.code]!.candidates.map(({ name, party, votes, pct }) => ({ name, party, votes, pct })).sort(byVotes),
    },
  ];
}));

/** One line per county: who won and by how much. */
export function mayorSummary(year: Year) {
  return races.filter((r) => r.year === year && r.office === "mayor").map((r) => {
    const winner = r.candidates.find((c) => c.elected)!;
    const second = r.candidates.find((c) => !c.elected)!;
    return {
      county: r.county, winner: winner.name, party: winner.party, votes: winner.votes, pct: winner.pct,
      runnerUp: second.name, runnerUpParty: second.party,
      marginVotes: winner.votes - second.votes, marginPct: Math.round((winner.pct - second.pct) * 100) / 100,
      turnoutPct: r.turnoutPct,
    };
  });
}

export function findCandidate(name: string) {
  return races.flatMap((r) => r.candidates.filter((c) => c.name.includes(name)).map((c) => ({
    year: r.year, office: r.office, county: r.county, district: r.district, ...c,
  })));
}
