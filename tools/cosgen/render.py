import json, math, sys
from PIL import Image, ImageDraw
D = json.load(open('/tmp/cosgen/new.json'))
def col(c, f=1.0):
    a = (c >> 24) & 255; r, g, b = (c >> 16) & 255, (c >> 8) & 255, c & 255
    return (min(255, int(r * f)), min(255, int(g * f)), min(255, int(b * f)), a)
def iso_render(boxes, size=64, head=True, yaw=35, pitch=28, scale=None, wings=False):
    S = 4
    W = size * S
    img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    dr = ImageDraw.Draw(img)
    ya, pa = math.radians(yaw), math.radians(pitch)
    def proj(x, y, z):
        # Minecraft: y nach unten, z vorne negativ -> Kamera vorne-rechts-oben
        X = x * math.cos(ya) - z * math.sin(ya)
        Z = x * math.sin(ya) + z * math.cos(ya)
        Y = y * math.cos(pa) - Z * math.sin(pa)
        Dd = y * math.sin(pa) + Z * math.cos(pa)
        return X, Y, Dd
    allb = list(boxes)
    if head:
        allb = [[-4, -8, -4, 4, 0, 4, 0xFF5A5C62, False]] + allb
    pts = [proj(x, y, z) for b in allb for x in (b[0], b[3]) for y in (b[1], b[4]) for z in (b[2], b[5])]
    minx, maxx = min(p[0] for p in pts), max(p[0] for p in pts)
    miny, maxy = min(p[1] for p in pts), max(p[1] for p in pts)
    sc = scale or (W * 0.86) / max(maxx - minx, maxy - miny)
    cx, cy = (minx + maxx) / 2, (miny + maxy) / 2
    faces = []
    for b in allb:
        x1, y1, z1, x2, y2, z2, c, g = b
        F = [((x1, y1, z1), (x2, y1, z1), (x2, y1, z2), (x1, y1, z2), 1.15),  # oben (y1 klein = oben)
             ((x1, y2, z1), (x2, y2, z1), (x2, y2, z2), (x1, y2, z2), 0.5),
             ((x1, y1, z1), (x2, y1, z1), (x2, y2, z1), (x1, y2, z1), 0.85),  # vorne
             ((x1, y1, z2), (x2, y1, z2), (x2, y2, z2), (x1, y2, z2), 0.8),
             ((x1, y1, z1), (x1, y1, z2), (x1, y2, z2), (x1, y2, z1), 0.7),
             ((x2, y1, z1), (x2, y1, z2), (x2, y2, z2), (x2, y2, z1), 1.0)]
        for f in F:
            P = [proj(*v) for v in f[:4]]
            depth = sum(p[2] for p in P) / 4
            faces.append((depth, [((p[0] - cx) * sc + W / 2, (p[1] - cy) * sc + W / 2) for p in P], col(c, 1.2 if g else f[4])))
    faces.sort(key=lambda t: -t[0])
    for _, poly, cc in faces:
        dr.polygon(poly, fill=cc)
    return img.resize((size, size), Image.LANCZOS)
def wing_pair(bx):
    out = []
    for b in bx:
        x1, y1, z1, x2, y2, z2, c, g = b
        out.append([x1 + 1.5, y1, z1 + 2.2, x2 + 1.5, y2, z2 + 2.2, c, g])
        out.append([-x2 - 1.5, y1, z1 + 2.2, -x1 - 1.5, y2, z2 + 2.2, c, g])
    out.append([-4, -4, -2, 4, 10, 2, 0xFF5A5C62, False])
    return out
if __name__ == '__main__':
    tiles = []
    for k, v in D['hats'].items(): tiles.append(iso_render(v, 128))
    for k, v in D['wings'].items(): tiles.append(iso_render(wing_pair(v), 128, head=False, yaw=180 + 20, pitch=10))
    c = Image.new('RGBA', (138 * 8, 138 * ((len(tiles) + 7) // 8)), (40, 42, 48, 255))
    for i, t in enumerate(tiles): c.alpha_composite(t, ((i % 8) * 138, (i // 8) * 138))
    c.save('/tmp/cosgen/preview.png')
