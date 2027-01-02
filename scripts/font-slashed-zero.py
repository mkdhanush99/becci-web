# Add a diagonal slash to the "zero" glyph of a variable TrueType font (wght axis masters at -1 / +1).
import sys, math
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
src, dst = sys.argv[1], sys.argv[2]
f = TTFont(src); glyf = f["glyf"]; gvar = f["gvar"] if "gvar" in f else None
name = f.getBestCmap()[0x30]; g = glyf[name]; g.expand(glyf)
import copy
fullc, ctrl = glyf._getCoordinatesAndControls(name, f["hmtx"].metrics, None)
full_ends = ctrl.endPts
coords = list(g.coordinates); ends = list(g.endPtsOfContours); n = len(coords)
vars_ = gvar.variations.get(name, []) if gvar else []
from fontTools.varLib.iup import iup_delta
def full_deltas(v):
    w = copy.deepcopy(v)
    if any(d is None for d in w.coordinates):
        w.calcInferredDeltas(fullc, full_ends)
    return w.coordinates[:n]
def contours(pts):
    out=[]; s=0
    for e in ends: out.append(pts[s:e+1]); s=e+1
    return out
def geom(pts):
    cs = contours(pts)
    bb = [(min(p[0] for p in c), min(p[1] for p in c), max(p[0] for p in c), max(p[1] for p in c)) for c in cs]
    outer = max(range(len(bb)), key=lambda i:(bb[i][2]-bb[i][0])*(bb[i][3]-bb[i][1]))
    inner = [i for i in range(len(bb)) if i!=outer][0]
    return bb[outer], bb[inner]
def slash(pts):
    (ox0,oy0,ox1,oy1),(ix0,iy0,ix1,iy1) = geom(pts)
    stem = ix0-ox0
    t = max(stem*0.62, 18)
    # from inside the bottom-left of the counter to top-right, ending in the strokes
    ax, ay = ix0 + (ix1-ix0)*0.02, iy0 + (iy1-iy0)*0.06
    bx, by = ix1 - (ix1-ix0)*0.02, iy1 - (iy1-iy0)*0.06
    dx, dy = bx-ax, by-ay; L = math.hypot(dx,dy); nx, ny = -dy/L*t/2, dx/L*t/2
    # clockwise (TrueType outer direction)
    return [(ax+nx, ay+ny), (bx+nx, by+ny), (bx-nx, by-ny), (ax-nx, ay-ny)]
base = slash(coords)
# orientation check: make it clockwise
area = sum(base[i][0]*base[(i+1)%4][1]-base[(i+1)%4][0]*base[i][1] for i in range(4))
if area > 0: base = base[::-1]
new_vars = []
for v in vars_:
    d = full_deltas(v)
    master = [(coords[i][0]+d[i][0], coords[i][1]+d[i][1]) for i in range(n)]
    s = slash(master)
    a = sum(s[i][0]*s[(i+1)%4][1]-s[(i+1)%4][0]*s[i][1] for i in range(4))
    if a > 0: s = s[::-1]
    sd = [(round(s[i][0]-base[i][0]), round(s[i][1]-base[i][1])) for i in range(4)]
    v.coordinates = list(v.coordinates[:n]) + sd + list(v.coordinates[n:])
g.coordinates = GlyphCoordinates(coords + [(round(x),round(y)) for x,y in base])
g.endPtsOfContours = ends + [n+3]
g.flags = bytearray(list(g.flags) + [1,1,1,1])
g.numberOfContours += 1
g.recalcBounds(glyf)
f.save(dst)
print(name, "ok", base)
