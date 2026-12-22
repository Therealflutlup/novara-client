import json, sys, random
sys.path.insert(0, '/tmp/cosgen')
from render import iso_render, wing_pair
from PIL import Image, ImageDraw
D = json.load(open('/tmp/cosgen/new.json'))
R = '/tmp/nc/'
# Icons
for k, v in D['hats'].items(): iso_render(v, 64).save(R + f'launcher/src/cosm/hat/{k}.png')
for k, v in D['wings'].items(): iso_render(wing_pair(v), 64, head=False, yaw=200, pitch=10).save(R + f'launcher/src/cosm/wings/{k}.png')
SH = {'heart': ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
      'square': ['XXX', 'XXX', 'XXX'], 'spark': ['..X..', '..X..', 'XXXXX', '..X..', '..X..']}
def hexc(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
def particle_icon(kind, cols, trail=False, seed=1):
    random.seed(seed)
    im = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if not trail: d.rectangle([28, 14, 35, 52], fill=(40, 42, 50, 255))
    pos = [(10 + i * 9, 50 - i * 8) for i in range(6)] if trail else [(8, 12), (46, 10), (6, 34), (50, 32), (12, 52), (44, 52), (27, 4)]
    shape = SH.get(kind, SH['square'])
    for i, (x, y) in enumerate(pos):
        s = (1 + i // 2) if trail else 2
        c = hexc(cols[i % len(cols)])
        for yy, row in enumerate(shape):
            for xx, ch in enumerate(row):
                if ch == 'X': d.rectangle([x + xx * s, y + yy * s, x + xx * s + s - 1, y + yy * s + s - 1], fill=c)
    return im
for (i, n, p, e) in D['auras']:
    k, c = D['pcol'][p]; particle_icon(k, c, False, hash(i) % 100).save(R + f'launcher/src/cosm/aura/{i}.png')
for (i, n, p, e) in D['trails']:
    k, c = D['pcol'][p]; particle_icon(k, c, True, hash(i) % 100).save(R + f'launcher/src/cosm/trail/{i}.png')
# Java
def fmt(v):
    s = ('%.3f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s
def enc(bx): return ';'.join(','.join(fmt(v) for v in b[:6]) + ',' + '%08X' % (b[6] & 0xFFFFFFFF) + (',1' if b[7] else '') for b in bx)
hl = ''.join('        hat("%s", "%s", parse("%s"));\n' % (k, D['hn'][k], enc(v)) for k, v in D['hats'].items())
wl = ''.join('        wing("%s", "%s", parse("%s"));\n' % (k, D['wn'][k], enc(v)) for k, v in D['wings'].items())
al = ''.join('        aura("%s", new Aura("%s", ParticleTypes.%s, %d));\n' % tuple(t) for t in D['auras'])
tl = ''.join('        trail("%s", new Aura("%s", ParticleTypes.%s, %d));\n' % tuple(t) for t in D['trails'])
for d in ('mod', 'mod-1.21.11', 'mod-26.3'):
    p = R + d + '/src/main/java/de/flutlup/novara/cosmetics/CosmeticRegistry.java'
    s = open(p).read()
    if 'hat("cowboy"' in s: print('schon drin', d); continue
    a = s.index('        // ---------------- Fluegel'); s = s[:a] + '        // Neue Huete (tools/cosgen)\n' + hl + '\n' + s[a:]
    a = s.index('        // ---------------- Haustiere'); s = s[:a] + '        // Neue Fluegel (tools/cosgen)\n' + wl + '\n' + s[a:]
    a = s.index('        // ---------------- Spuren'); s = s[:a] + al + '\n' + s[a:]
    a = s.index('        trail("leaf"'); a = s.index('\n', a) + 1; s = s[:a] + tl + s[a:]
    open(p, 'w').write(s); print('ok', d)
# Launcher-Modelle
p = R + 'launcher/src/cosm-models.js'; s = open(p).read()
pre, js = s.split('window.GRANIT_MODELS = ', 1)
M = json.loads(js.rstrip().rstrip(';'))
M['hats'].update(D['hats']); M['wings'].update(D['wings'])
open(p, 'w').write(pre + 'window.GRANIT_MODELS = ' + json.dumps(M, separators=(',', ':')) + ';\n')
# Launcher-Partikel
p = R + 'launcher/src/cosm3d.js'; s = open(p).read()
aj = ' '.join("%s: ['%s', %s]," % (i, D['pcol'][pp][0], json.dumps(D['pcol'][pp][1]).replace('"', "'")) for (i, n, pp, e) in D['auras'])
tj = ' '.join("%s: ['%s', %s]," % (i, D['pcol'][pp][0], json.dumps(D['pcol'][pp][1]).replace('"', "'")) for (i, n, pp, e) in D['trails'])
s = s.replace("wax: ['spark', ['#fbbf24', '#fde68a']],", "wax: ['spark', ['#fbbf24', '#fde68a']],\n      " + aj, 1)
s = s.replace("leaf: ['square', ['#4ade80', '#16a34a']],", "leaf: ['square', ['#4ade80', '#16a34a']],\n      " + tj, 1)
open(p, 'w').write(s)
print('fertig')
