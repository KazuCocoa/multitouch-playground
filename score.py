import csv, json, sys, statistics, math
from pathlib import Path
from collections import defaultdict, Counter

root = Path(sys.argv[1] if len(sys.argv) > 1 else "runs")
median = statistics.median


def write(name, rows):
    with (root / (name + ".csv")).open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def score(r):
    t = r["task"]
    e = r["events"]
    layout = r["layout"]
    keys = ["C4", "E", "G", "B", "C5"][: {"four": 4, "five": 5}.get(t, 3)]
    target = dict(tap=100, hold=800, four=500, five=500, swap=900, swipe=500)[t]
    start = [x for x in e if x["phase"] == "began"]
    first = start[: len(keys)]
    skew = (
        1000 * (max(x["t"] for x in first) - min(x["t"] for x in first))
        if first
        else None
    )
    peak = max([x["active"] for x in e] + [0])
    groups = defaultdict(list)
    for x in e:
        groups[x["id"]].append(x)
    swap = t == "swap"
    expected = keys + (["F"] if swap else [])
    ok = (
        Counter(x["key"] for x in start) == Counter(expected)
        and len(groups) == len(expected)
        and peak == len(keys)
        and skew is not None
        and skew <= 35
        and e[-1]["active"] == 0
    )
    durations = []
    outer = []
    middle = []
    times = {}
    coords = dict(zip(["C4", "D", "E", "F", "G", "A", "B", "C5"], layout["points"]))
    for g in groups.values():
        a, b = g[0], g[-1]
        key = a["key"]
        d = (b["t"] - a["t"]) * 1000
        durations.append(d)
        times[key] = (a["t"], b["t"])
        (outer if key in ["C4", "G"] else middle).append(d)
        ok &= (
            a["phase"] == "began"
            and b["phase"] == "ended"
            and all(x["phase"] == "moved" for x in g[1:-1])
        )
        ok &= abs(d - (400 if swap and key in ["E", "F"] else target)) <= 60
        if key not in coords:
            ok = False
            continue
        p = coords[key]

        def dist(x, dy=0):
            return math.hypot(x["x"] - p["x"], x["y"] - p["y"] - dy)

        ok &= dist(a) <= 5
        if t == "swipe":
            ok &= (
                len(g) > 2
                and dist(b, -round(layout["height"] * 0.18)) <= 10
                and all(abs(x["x"] - p["x"]) <= 10 for x in g)
            )
        else:
            ok &= all(x["key"] == key and dist(x) <= 5 for x in g)
    gap = None
    if swap and Counter(x["key"] for x in start) == Counter(expected):
        gap = 1000 * (times["F"][0] - times["E"][1])
        ok &= abs(gap - 100) <= 60 and all(
            k in times and times[k][0] < times["E"][1] < times["F"][0] < times[k][1]
            for k in ["C4", "G"]
        )
    calls = r["calls"]
    alt = r["tool"] == "agent" and t in ["swap", "swipe"]

    def med(x):
        return median(x) if x else None

    return dict(
        device=r["device"],
        tool=r["tool"],
        task=t,
        mode="alternative" if alt else "direct",
        i=r["i"],
        passed=int(ok),
        errors=sum(c["error"] for c in calls),
        peak=peak,
        contacts=len(start),
        skewMs=skew,
        holdMs=med(durations),
        outerMs=med(outer),
        innerMs=med(middle),
        gapMs=gap,
        elapsedMs=sum(c["ms"] for c in calls) + (100 if alt and swap else 0),
        calls=len(calls),
        inputBytes=sum(c["req"] for c in calls),
        textBytes=sum(c["res"] for c in calls),
    )


rows = []
groups = defaultdict(list)
for line in (root / "raw.jsonl").read_text().splitlines():
    r = json.loads(line)
    if r["i"] == 0:
        continue
    x = score(r)
    rows.append(x)
    groups[(x["device"], x["tool"], x["task"])].append(x)


def rounded(row):
    return {k: round(v, 2) if type(v) == float else v for k, v in row.items()}


write("trials", list(map(rounded, rows)))
summary = []
for k, rr in sorted(groups.items()):
    x = rr[0]
    s = {n: x[n] for n in ["device", "tool", "task", "mode"]}
    s.update(
        success=sum(z["passed"] for z in rr),
        n=len(rr),
        errors=sum(z["errors"] for z in rr),
        maxPeak=max(z["peak"] for z in rr),
    )
    for col in list(x)[8:]:
        vals = [z[col] for z in rr if z[col] is not None]
        s[col] = median(vals) if vals else None
    summary.append(rounded(s))
write("summary", summary)
