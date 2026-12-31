"""Verify tick preservation at the driver boundary and strip local log metadata."""
import json
import sys
from pathlib import Path

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent
server = root / 'server.log'
proof = root / 'ticks.jsonl'
if server.exists():
    assert json.loads((root/'status.json').read_text())['value']['supportsW3CActionTicks'] is True
    data = server.read_text().split('Preprocessed actions: ')[1:]
    records = [json.JSONDecoder().raw_decode(part.lstrip())[0] for part in data]
    proof.write_text(''.join(json.dumps(a, separators=(',', ':')) + '\n' for a in records))
    routes = [line.split('MT403 ')[1] for line in (root/'wda.log').read_text().splitlines() if 'MT403 ' in line]
    (root/'routes.txt').write_text('\n'.join(routes)+'\n')
records = [json.loads(line) for line in proof.read_text().splitlines()]
routes = (root/'routes.txt').read_text().splitlines()
rows=[json.loads(line) for name in ['raw','film'] for line in (root/(name+'.jsonl')).read_text().splitlines() if json.loads(line)['tool']=='appium']
assert len(rows)==len(routes)==len(records)==36
for row,route,ticks in zip(rows,routes,records):
    sent=row['calls'][0]['input']['arguments']['actions']
    assert sent==ticks
    expected='ordinary' if row['task']=='swipe' else 'Recap'
    assert route==f'route={expected} paths={len(sent)}'
    if row['task']=='swap':
        assert sum(a=={'type':'pause','duration':0} for p in sent for a in p['actions'])==12
print('All 36 action arrays matched the driver log and expected WDA routes.')

for name, count in [('raw', 31), ('film', 5)]:
    dataset = [json.loads(line) for line in (root / (name + '.jsonl')).read_text().splitlines()]
    assert len(dataset) == count * 2
    for tool in ('appium', 'agent'):
        trials = [r for r in dataset if r['tool'] == tool]
        assert len(trials) == count and trials[0]['i'] == 0
        assert len({(r['i'], r['task']) for r in trials}) == count
        for trial in trials:
            assert trial['layout'] == rows[0]['layout']
            assert all(not c['error'] for c in trial['calls'])
            events = trial['events']
            assert events and events[-1]['active'] == 0
            if trial['task'] == 'swap':
                starts = [e for e in events if e['phase'] == 'began']
                assert len(starts) == (4 if tool == 'appium' else 6)
                for note in ['C4', 'G']:
                    ids = {e['id'] for e in starts if e['key'] == note}
                    assert len(ids) == (1 if tool == 'appium' else 2)
            if trial['task'] == 'swipe':
                assert max(e['active'] for e in events) == (3 if tool == 'appium' else 1)
print('Layouts, requests, outer note IDs and swipe peaks verified for measured and filmed runs.')
