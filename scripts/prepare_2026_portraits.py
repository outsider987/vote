"""Shrink the 2026 CEC portraits the poller downloaded into the site's portrait folder.

Run `npm run import-candidates -- --config <config> --photos` first. The web
derives each path from the roster in candidates.json, so a candidate gets a
portrait exactly when its `photo` field is set there.
Output: apps/web/public/portraits/2026/C1/{county}/{no}.webp and
T/{county}/{T1|T2|T3}-{district}-{no}.webp, the same layout as 2022.
"""

import json
from pathlib import Path

from prepare_2022_profiles import save_portrait


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "apps/poller/out"
PORTRAITS = ROOT / "apps/web/public/portraits/2026"


def main():
    roster = json.loads((OUT / "candidates.json").read_text())
    assert roster["election"] == "2026-local", roster["election"]
    jobs = [(c, PORTRAITS / "C1" / county / f'{c["no"]}.webp') for county, cands in roster["mayors"].items() for c in cands]
    jobs += [(c, PORTRAITS / "T" / d["county"] / f'{key.split("-")[1]}-{d["no"]}-{c["no"]}.webp')
             for key, d in roster["councils"].items() for c in d["candidates"]]
    written = 0
    for candidate, target in jobs:
        source = OUT / candidate.get("photo", "-")
        # a CDN redirect can leave its homepage where a JPEG should be; such a candidate gets no portrait
        if not source.is_file() or source.read_bytes()[:2] != b"\xff\xd8":
            candidate.pop("photo", None)
            continue
        save_portrait(source.read_bytes(), target)
        written += 1
    (OUT / "candidates.json").write_text(json.dumps(roster, ensure_ascii=False))
    print(f"wrote {written} of {len(jobs)} portraits; {len(jobs) - written} have none in candidates.json")


if __name__ == "__main__":
    main()
