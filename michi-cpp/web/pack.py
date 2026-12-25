"""Sorts the game's files into packs that a browser fetches when it needs them: python3 web/pack.py <output folder>"""
import gzip, json, os, re, struct, sys
from concurrent.futures import ThreadPoolExecutor
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
out = sys.argv[1]
os.makedirs(out, exist_ok=True)

def walk(d): return sorted(os.path.relpath(os.path.join(r, f), A).replace(os.sep, '/') for r, _, fs in os.walk(os.path.join(A, d)) for f in fs if not f.startswith('.'))
def with_pictures(pk):
    b = open(os.path.join(A, 'data', pk), 'rb').read()
    head = b[4:4 + struct.unpack('<I', b[:4])[0]].decode()
    names = sorted(set(re.findall(r'"([0-9a-f]{16}\.(?:png|jpg))"', head)))
    return ['data/' + pk] + ['data/tex/' + n for n in names]

data = sorted(os.listdir(os.path.join(A, 'data')))
packs = {'base': ['credits.txt'] + walk('logo') + walk('mat') + walk('maps') + walk('pbr') + ['data/' + f for f in data if f.endswith('.json')] + with_pictures('people.pk') + with_pictures('ai.pk')}
base = set(packs['base'])
for f in data:
    if f.startswith(('world', 'veh_')) and f.endswith('.pk'): packs[f[:-3]] = [x for x in with_pictures(f) if x not in base]
for s in ('day', 'dusk', 'night', 'overcast'): packs['sky_' + s] = [f'ibl/{s}_ibl.ktx', f'ibl/{s}_skybox.ktx']
packs['voice'] = walk('voice')

def write(item):
    name, files = item
    body = [open(os.path.join(A, f), 'rb').read() for f in files]
    head = json.dumps([[f, len(b)] for f, b in zip(files, body)]).encode()
    z = gzip.compress(struct.pack('<I', len(head)) + head + b''.join(body), 9, mtime=0)
    open(os.path.join(out, name + '.pack'), 'wb').write(z)
    return name, len(z)
with ThreadPoolExecutor(4) as t: sizes = dict(t.map(write, packs.items()))
json.dump(sizes, open(os.path.join(out, 'packs.json'), 'w'))
start = sum(sizes[k] for k in ('base', 'sky_day', 'world', 'veh_compact-rhd'))
for k, v in sizes.items(): print(f'{k:20} {v / 1e6:6.1f} MB')
print(f'to start: {start / 1e6:.1f} MB, all: {sum(sizes.values()) / 1e6:.1f} MB')
