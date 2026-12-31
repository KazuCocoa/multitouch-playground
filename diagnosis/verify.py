"""Compare records at the XCTest boundary with app-observed contact lifetimes."""
import csv
import json
from collections import Counter
from pathlib import Path
import sys

root = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent / "results"

def load(file):
    return [json.loads(line) for line in (root/file).read_text().splitlines()]

def records(name):
    for line in Path(name+'.log').read_text().splitlines():
        if 'MTTRACE {' in line:
            yield json.loads(line.split('MTTRACE ')[1])

def groups(events):
    # Separate gestures by the runner's explicit 450ms idle interval.
    trials=[]
    for e in events:
        if not trials or (trials[-1][-1]["active"]==0 and e["t"]-trials[-1][-1]["t"]>.3):
            trials.append([])
        trials[-1].append(e)
    return trials

def timeline(name,i,record,events):
    t0=events[0]['t']
    def ms(e): return round((e['t']-t0)*1000)
    starts=[e for e in events if e['phase']=='began']
    paths=[[e for e in events if e['id']==a['id']] for a in starts]
    stable=all(all((e['x'],e['y'])==(p[0]['x'],p[0]['y']) for e in p) for p in paths)
    expected={'C4':(0,900),'E':(0,400),'G':(0,900),'F':(500,900)}
    matched=(Counter(a['key'] for a in starts)==Counter(expected.keys()) and stable and
             all(p[-1]['phase']=='ended' and
                 all(abs(x-y)<=60 for x,y in zip((ms(p[0]),ms(p[-1])),expected[p[0]['key']])) for p in paths))
    return dict(run=name,trial=i,case=record['case'],contacts=len(starts),
                stationary=stable,swapOK=matched if record['case'] not in
                ['simultaneous','releaseOnly','delayedOnly','zeroGap','finalControl','releaseSorted','together'] else '',
                timeline=' '.join(f"{ms(e)}:{e['id']}:{e['key']}:{e['phase']}" for e in events if e['phase']!='moved'))

if '--extract' in sys.argv:
    root.mkdir(exist_ok=True,parents=True)
    if Path('finaltest/sorted/raw.jsonl').exists():
        (root/'final-mcp.jsonl').write_bytes(Path('finaltest/sorted/raw.jsonl').read_bytes())
        (root/'final.jsonl').write_text(''.join(json.dumps(x)+'\n' for x in records('finaltest/sorted')))
    for n in ['wdadiag','direct','clean','postScene27','more','sorted']:
        if not Path(n+'.log').exists():continue
        (root/(n+'.jsonl')).write_text(''.join(json.dumps(x)+'\n' for x in records(n)))
        if n not in ['wdadiag','sorted']:(root/(n+'.ndjson')).write_bytes(Path(n+'.ndjson').read_bytes())
    if Path('sorted/raw.jsonl').exists():
        (root/'sorted-mcp.jsonl').write_bytes(Path('sorted/raw.jsonl').read_bytes())
    (root/'mcp.jsonl').write_bytes(Path('wdadiag/raw.jsonl').read_bytes())

assert (root/'clean.jsonl').exists() and (root/'direct.jsonl').exists()
rows=[]
wda=load('wdadiag.jsonl')[1:]
mcp=load('mcp.jsonl')[1:]
assert len(wda)==len(mcp)==5
for i,(r,t) in enumerate(zip(wda,mcp),1):
    assert not t['calls'][0]['error'] and t['task']=='swap'
    rows.append(timeline('MCP',i,dict(r,case='swap'),t['events']))
if (root/'sorted.jsonl').exists():
    ordered=load('sorted.jsonl')[1:]
    after=load('sorted-mcp.jsonl')[1:]
    assert len(ordered)==len(after)==5
    for i,(r,t) in enumerate(zip(ordered,after),1):
        assert r['paths']==[wda[i-1]['paths'][j] for j in [0,2,1,3]]
        rows.append(timeline('MCP-ordered',i,dict(r,case='swap'),t['events']))
if (root/'final.jsonl').exists():
    rec=load('final.jsonl')[1:]
    assert rec==ordered
    trials=load('final-mcp.jsonl')[1:]
    assert len(trials)==5
    for i,(r,t) in enumerate(zip(rec,trials),1):
        assert not t['calls'][0]['error']
        rows.append(timeline('MCP-final',i,dict(r,case='swap'),t['events']))
for n in ['direct','clean','postScene27','more']:
    if not (root/(n+'.jsonl')).exists():continue
    rec=load(n+'.jsonl')
    trial=groups(load(n+'.ndjson'))
    assert len(rec)==len(trial),(n,len(rec),len(trial))
    if n in ['direct','clean']:
        swaps=[dict(x,case='wda') for x in rec if x['case']=='swap']
        assert swaps==wda, 'Dispatch records differ'
    for i,(r,t) in enumerate(zip(rec,trial),1):
        rows.append(timeline(n,i,r,t))
with (root/'comparison.csv').open('w') as f:
    writer=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
print('All five WDA boundary traces match standalone XCTest (type, time, point, display, orientation).')
for run in sorted(set(r['run'] for r in rows)):
    swaps=[r for r in rows if r['run']==run and r['case']=='swap']
    if swaps:print(run,sum(r['swapOK'] for r in swaps),'/',len(swaps),'passed')
