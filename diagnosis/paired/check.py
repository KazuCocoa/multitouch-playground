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
assert len(records) == len(routes) == 12
for batch, order in enumerate([1, 0]):
    rows = [json.loads(line) for line in (root/f'order{order}/raw.jsonl').read_text().splitlines()]
    assert len(rows) == 6
    for index, row in enumerate(rows):
        k = batch*6 + index
        sent = row['calls'][0]['input']['arguments']['actions']
        assert not row['calls'][0]['error'] and records[k] == sent
        assert routes[k] == f'route=Recap paths={len(sent)}'
        if index:
            assert row['task'] == 'swap' and len(sent) == 4
            assert all(len(p['actions']) == 9 for p in sent)
            assert sum(a == {'type':'pause','duration':0} for p in sent for a in p['actions']) == 12
            if (root.parent/'pr403').exists():
                old = (root.parent/f'pr403/run{order}/raw.jsonl').read_text().splitlines()
                assert sent == json.loads(old[index])['calls'][0]['input']['arguments']['actions']
print('Both orders matched. All 10 swaps retained their explicit pauses and used Recap.')
