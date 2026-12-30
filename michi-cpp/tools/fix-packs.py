#!/usr/bin/env python3
"""Repairs the exported data (run by export.mjs after an export, or by hand: python3 tools/fix-packs.py).

Cars    Each wheel is cut out again: whole pieces that lie inside the tyre's circle, turning about the tyre's own
        middle. (The export cuts by triangle, which leaves half a tyre on the body and a bit of the arch on the wheel.)
        The other drivers' cars get turning wheels too: nodes "<name>#frontL", "#frontR" (they steer) and "#rear".
World   Surfaces that lie at exactly the same height, and so flicker, are moved a millimetre or two apart.
"""
import array, collections, glob, json, math, os, struct

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../assets/data/")


class Pack:
    def __init__(s, f):
        s.file = f
        b = open(f, "rb").read()
        n = struct.unpack("<I", b[:4])[0]
        s.h = json.loads(b[4 : 4 + n])
        s.b = bytearray(b[4 + n :])

    def save(s):
        s.h["extra"]["fixed"] = 1
        t = json.dumps(s.h, ensure_ascii=False, separators=(",", ":")).encode()
        t += b" " * (-len(t) % 4)
        open(s.file, "wb").write(struct.pack("<I", len(t)) + t + bytes(s.b))

    def floats(s, at, n):
        return array.array("f", bytes(s.b[at : at + 4 * n]))

    def put(s, a):
        at = len(s.b)
        s.b += a.tobytes()
        return at

    def origin(s, i):
        p = [0, 0, 0]
        while i >= 0:
            p = [p[k] + s.h["nodes"][i]["p"][k] for k in range(3)]
            i = s.h["nodes"][i]["parent"]
        return p

    def under(s, i, name):
        while i >= 0:
            if s.h["nodes"][i]["name"].startswith(name):
                return True
            i = s.h["nodes"][i]["parent"]
        return False


class Shape:
    """The triangles of a mesh, in the car's own space, with everything needed to write them again."""

    def __init__(s, pk, mi):
        m = pk.h["meshes"][mi]
        g = pk.h["geos"][m["geo"]]
        s.mi, s.m, M, o = mi, m, m["m"], pk.origin(m["node"])
        p, q = pk.floats(g["pos"], 3 * g["n"]), pk.floats(g["nor"], 3 * g["n"])
        s.uv = pk.floats(g["uv"], 2 * g["n"]) if g["uv"] >= 0 else None
        s.col = pk.floats(g["col"], 4 * g["n"]) if g["col"] >= 0 else None
        s.pos = [tuple(M[k] * p[i] + M[4 + k] * p[i + 1] + M[8 + k] * p[i + 2] + M[12 + k] + o[k] for k in range(3)) for i in range(0, len(p), 3)]
        # normals: the matrices here are turns with one or two scales, so the cofactors do
        c = [M[5] * M[10] - M[6] * M[9], M[6] * M[8] - M[4] * M[10], M[4] * M[9] - M[5] * M[8], M[2] * M[9] - M[1] * M[10], M[0] * M[10] - M[2] * M[8], M[1] * M[8] - M[0] * M[9], M[1] * M[6] - M[2] * M[5], M[2] * M[4] - M[0] * M[6], M[0] * M[5] - M[1] * M[4]]
        s.nor = []
        for i in range(0, len(q), 3):
            v = [c[k] * q[i] + c[3 + k] * q[i + 1] + c[6 + k] * q[i + 2] for k in range(3)]
            l = math.sqrt(sum(x * x for x in v)) or 1
            s.nor.append(tuple(x / l for x in v))
        ix = array.array("I", bytes(pk.b[g["idx"] : g["idx"] + 4 * g["ni"]])) if g["ni"] else range(g["n"])
        s.tri = [(ix[i], ix[i + 1], ix[i + 2]) for i in range(0, len(ix) - 2, 3)]


def pieces(shapes):
    """Connected pieces: lists of (shape, triangle), joined where corners touch."""
    up = {}

    def find(a):
        while up[a] != a:
            up[a] = up[up[a]]
            a = up[a]
        return a

    key = lambda v: (round(v[0] * 5000), round(v[1] * 5000), round(v[2] * 5000))
    for s in shapes:
        for t in s.tri:
            k = [key(s.pos[i]) for i in t]
            for x in k:
                up.setdefault(x, x)
            a = find(k[0])
            for x in k[1:]:
                up[find(x)] = a
    out = collections.defaultdict(list)
    for s in shapes:
        for t in s.tri:
            out[find(key(s.pos[t[0]]))].append((s, t))
    return list(out.values())


def box(tris):
    v = [s.pos[i] for s, t in tris for i in t]
    return [min(p[k] for p in v) for k in range(3)], [max(p[k] for p in v) for k in range(3)]


def write(pk, node, at, mat, tris, like):
    """A new mesh of these triangles, around `at`."""
    pos, nor, uv, col, idx, seen = array.array("f"), array.array("f"), array.array("f"), array.array("f"), array.array("I"), {}
    has = all(s.uv is not None for s, _ in tris)
    hasc = all(s.col is not None for s, _ in tris)
    for s, t in tris:
        for i in t:
            k = (s.mi, i)
            if k not in seen:
                seen[k] = len(seen)
                pos.extend(s.pos[i][c] - at[c] for c in range(3))
                nor.extend(s.nor[i])
                if has:
                    uv.extend(s.uv[2 * i : 2 * i + 2])
                if hasc:
                    col.extend(s.col[4 * i : 4 * i + 4])
            idx.append(seen[k])
    g = {"n": len(seen), "pos": pk.put(pos), "nor": pk.put(nor), "uv": pk.put(uv) if has else -1, "col": pk.put(col) if hasc else -1, "steer": -1, "ni": len(idx), "idx": pk.put(idx), "groups": None}
    pk.h["geos"].append(g)
    r = {k: v for k, v in like.items() if k not in ("geo", "m", "node", "mats")}
    r.update(node=node, geo=len(pk.h["geos"]) - 1, mats=[mat], m=[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    pk.h["meshes"].append(r)


def corners(parts, name):
    """Finds the four tyres: big round pieces that stand on the ground. → {(left, front): (centre, radius, x0, x1)}"""
    tyres = []
    for p in parts:
        a, b = box(p)
        h, l, w = b[1] - a[1], b[2] - a[2], b[0] - a[0]
        if 0.4 < h < 0.9 and abs(h - l) < 0.07 * h and w < 0.4 and a[1] < 0.06 and abs(a[0] + b[0]) > 0.6:
            tyres.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, h / 2, a[0], b[0]))
    out = {}
    if not tyres:
        return out
    mid = (min(t[2] for t in tyres) + max(t[2] for t in tyres)) / 2
    for t in sorted(tyres, key=lambda t: t[3]):
        k = (t[0] > 0, t[2] > mid)
        o = out.get(k)
        out[k] = (t[:3], t[3], min(t[4], o[2]) if o else t[4], max(t[5], o[3]) if o else t[5])
    return out


def wheels(parts, W):
    """Sorts pieces: which wheel does each belong to?"""
    belongs, loose = {}, collections.defaultdict(list)
    for n, p in enumerate(parts):
        a, b = box(p)
        for k, (c, r, x0, x1) in W.items():
            if a[0] < x0 - 0.05 or b[0] > x1 + 0.05 or not (c[1] - r * 1.03 < a[1] and b[1] < c[1] + r * 1.03 and c[2] - r * 1.03 < a[2] and b[2] < c[2] + r * 1.03):
                continue
            if any(math.hypot(s.pos[i][1] - c[1], s.pos[i][2] - c[2]) > r * 1.02 for s, t in p for i in t):
                continue
            off = math.hypot((a[1] + b[1]) / 2 - c[1], (a[2] + b[2]) / 2 - c[2])
            size = max(b[1] - a[1], b[2] - a[2])
            if off < 0.012 + 0.03 * size:
                belongs[n] = k
            else:
                loose[(k, p[0][0].m["mats"][0])].append((n, a, b))
            break
    for (k, _), l in loose.items():  # nuts, spokes and marks: together they lie evenly round the hub
        c = W[k][0]
        y = (min(a[1] for _, a, b in l) + max(b[1] for _, a, b in l)) / 2 - c[1]
        z = (min(a[2] for _, a, b in l) + max(b[2] for _, a, b in l)) / 2 - c[2]
        if len(l) > 2 and math.hypot(y, z) < 0.03:
            for n, _, _ in l:
                belongs[n] = k
    return belongs


def cut(pk, meshes, name):
    shapes = [Shape(pk, i) for i in meshes]
    by = collections.defaultdict(list)
    for s in shapes:
        by[s.m["mats"][0]].append(s)
    parts = [p for l in by.values() for p in pieces(l)]
    W = corners(parts, name)
    return shapes, parts, W, wheels(parts, W)


def single(pk, m):
    return len(m["mats"]) == 1 and "count" not in m


def car(f):
    pk = Pack(f)
    name = os.path.basename(f)[4:-3]
    if pk.h["extra"].get("bike") or pk.h["extra"].get("fixed"):
        return
    use = [i for i, m in enumerate(pk.h["meshes"]) if single(pk, m) and (pk.under(m["node"], "shell") or pk.under(m["node"], "wheel"))]
    shapes, parts, W, belongs = cut(pk, use, name)
    if len(W) != 4:
        return print(f"{name}: found {len(W)} tyres, left as it was")
    N = pk.h["nodes"]
    node = {}
    for i, q in enumerate(N):
        if not q["name"].startswith("wheel"):
            continue
        o = pk.origin(i)
        node[(o[0] > 0, q["name"].startswith("wheelF"))] = i
    shell = next(i for i, q in enumerate(N) if q["name"] == "shell")
    old = {k: pk.origin(i) for k, i in node.items()}
    for k, i in node.items():
        N[N[i]["parent"] if N[i]["parent"] >= 0 and N[N[i]["parent"]]["name"].startswith("pivot") else i]["p"] = list(W[k][0])
    groups = collections.defaultdict(list)
    for n, p in enumerate(parts):
        groups[(belongs.get(n), p[0][0].m["mats"][0])] += p
    gone = set(use)
    base = pk.origin(shell)
    like = {}
    for s in shapes:
        like.setdefault(s.m["mats"][0], s.m)
    keep = [m for i, m in enumerate(pk.h["meshes"]) if i not in gone]
    pk.h["meshes"] = keep
    for (k, mat), tris in groups.items():
        write(pk, node[k] if k else shell, W[k][0] if k else base, mat, tris, like[mat])
    pk.save()
    print(name, " ".join(f"{'L' if k[0] else 'R'}{'F' if k[1] else 'R'} ({', '.join('%.2f' % x for x in c)}) r{r:.3f} moved {math.dist(c, old[k]) * 100:.0f} cm" for k, (c, r, _, _) in sorted(W.items(), reverse=True)))


def others(f):
    pk = Pack(f)
    if pk.h["extra"].get("fixed"):
        return
    N = pk.h["nodes"]
    for t in pk.h["extra"]["types"]:
        if t["two"]:
            continue
        name = t["style"] + "|" + t["real"]
        body = next(i for i, q in enumerate(N) if q["name"] == name)
        use = [i for i, m in enumerate(pk.h["meshes"]) if m["node"] == body and m.get("role") == "static" and single(pk, m) and not pk.h["mats"][m["mats"][0]]["transparent"]]
        shapes, parts, W, belongs = cut(pk, use, name)
        if len(W) != 4:
            print(f"others {name}: found {len(W)} tyres, left as it was")
            continue
        axle = {}
        for key in ("frontL", "frontR", "rear"):
            a, b = W[(True, key != "rear")], W[(False, key != "rear")]
            c = [{"frontL": a[0][0], "frontR": b[0][0], "rear": 0}[key], (a[0][1] + b[0][1]) / 2, (a[0][2] + b[0][2]) / 2]
            axle[key] = (len(N), c, (a[1] + b[1]) / 2)
            N.append({"name": f"{name}#{key}", "parent": -1, "p": c, "q": [0, 0, 0, 1], "s": [1, 1, 1], "radius": axle[key][2]})
        groups = collections.defaultdict(list)
        for n, p in enumerate(parts):
            k = belongs.get(n)
            groups[(("rear" if not k[1] else "frontL" if k[0] else "frontR") if k else None, p[0][0].m["mats"][0])] += p
        like = {s.m["mats"][0]: s.m for s in shapes}
        touched = {mat for (k, mat) in groups if k is not None}
        drop = {s.mi for s in shapes if s.m["mats"][0] in touched}
        pk.h["meshes"] = [m if i not in drop else None for i, m in enumerate(pk.h["meshes"])]
        for (k, mat), tris in groups.items():
            if mat in touched:
                write(pk, axle[k][0] if k is not None else body, axle[k][1] if k is not None else [0, 0, 0], mat, tris, like[mat])
        pk.h["meshes"] = [m for m in pk.h["meshes"] if m]
        print("others", name, " ".join(f"{k} z {c[2]:.2f} r {r:.3f}" for k, (_, c, r) in axle.items()))
    pk.save()


def clip(poly, a, b, c):
    """The part of a flat polygon where a·x + b·z ≤ c."""
    out = []
    for i, q in enumerate(poly):
        r = poly[i - 1]
        d, e = a * r[0] + b * r[2] - c, a * q[0] + b * q[2] - c
        if (d > 0) != (e > 0):
            t = d / (d - e)
            out.append([r[k] + (q[k] - r[k]) * t for k in range(3)])
        if e <= 0:
            out.append(q)
    return out


def bends(pk):
    """Where the outer roads turn a corner: the block inside is rounded off (it stuck out into the road as a square
    of grass or asphalt), with pavement and kerb round the curve, and the corner outside is paved."""
    H = pk.h
    M = json.load(open(DATA + "map.json"))
    R, HALF, WALK = M["map"]["bendRadius"], 4, 3
    at = {i["id"]: i["position"] for i in M["map"]["intersections"]}
    arms = collections.defaultdict(list)
    for r in M["roads"]:
        a, b = r["def"]["from"], r["def"]["to"]
        arms[a].append((r["dir"]["x"], r["dir"]["z"]))
        arms[b].append((-r["dir"]["x"], -r["dir"]["z"]))
    turns = [(at[k], v) for k, v in arms.items() if k in at and len(v) == 2 and abs(v[0][0] * v[1][0] + v[0][1] * v[1][1]) < 0.1]
    lay = {}
    for mi, m in enumerate(H["meshes"]):
        sf = H["mats"][m["mats"][0]].get("surface")
        if sf in ("asphalt", "concrete", "grass") and single(pk, m) and m["m"][:3] == [1, 0, 0]:
            lay.setdefault(sf, []).append(mi)
    new = collections.defaultdict(list)  # mesh → triangles to add
    pave = lay["concrete"][0]
    N = 24
    for c, v in turns:
        dx, dz = sum(a[0] for a in v), sum(a[1] for a in v)  # from the corner towards the middle of the curve
        cx, cz = c["x"] + R * dx, c["z"] + R * dz
        sx, sz = -dx, -dz
        P = lambda r, i: (cx + sx * r * math.cos(math.pi / 2 * i / N), cz + sz * r * math.sin(math.pi / 2 * i / N))
        r0, r1, r2 = R - HALF - WALK, R - HALF, R + HALF + WALK

        def flat(pts, y, mesh):
            for i in range(1, len(pts) - 1):
                t = [[pts[0][0], y, pts[0][1]], [pts[i][0], y, pts[i][1]], [pts[i + 1][0], y, pts[i + 1][1]]]
                if (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) < 0:
                    t[1], t[2] = t[2], t[1]
                new[mesh].append((t, (0, 1, 0)))

        edge = r2
        for i in range(N):
            a, b = P(r0, i), P(r0, i + 1)
            d, e = P(r1, i), P(r1, i + 1)
            flat([a, d, e, b], 0.1515, pave)
            n = (sx * math.cos(math.pi / 2 * (i + 0.5) / N), 0, sz * math.sin(math.pi / 2 * (i + 0.5) / N))
            t = [[[d[0], 0, d[1]], [e[0], 0, e[1]], [e[0], 0.1515, e[1]]], [[d[0], 0, d[1]], [e[0], 0.1515, e[1]], [d[0], 0.1515, d[1]]]]
            for q in t:
                u, w = [q[1][k] - q[0][k] for k in range(3)], [q[2][k] - q[0][k] for k in range(3)]
                if (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[0] * w[1] - u[1] * w[0]) * n[2] < 0:
                    q[1], q[2] = q[2], q[1]
                new[pave].append((q, n))
            # outside: from the curve to the square corner
            a, b = P(R + HALF + 0.2, i), P(R + HALF + 0.2, i + 1)
            far = lambda q: (cx + (q[0] - cx) * k, cz + (q[1] - cz) * k)
            k = min(edge / max(abs(a[0] - cx), 1e-6), edge / max(abs(a[1] - cz), 1e-6))
            A = far(a)
            k = min(edge / max(abs(b[0] - cx), 1e-6), edge / max(abs(b[1] - cz), 1e-6))
            flat([a, A, far(b), b], 0.1515, pave)
        for sf in ("asphalt", "grass"):
            for mi in lay[sf]:
                g = H["geos"][H["meshes"][mi]["geo"]]
                p = pk.floats(g["pos"], 3 * g["n"])
                ix = array.array("I", bytes(pk.b[g["idx"] : g["idx"] + 4 * g["ni"]])) if g["ni"] else array.array("I", range(g["n"]))
                keep = array.array("I")
                for q in range(0, len(ix) - 2, 3):
                    t = [list(p[3 * i : 3 * i + 3]) for i in ix[q : q + 3]]
                    if min(v[1] for v in t) < 0.1 or max(v[1] for v in t) > 0.2:
                        keep.extend(ix[q : q + 3])
                        continue
                    # what lies in the quarter of the curve, out to the road's far edge
                    inner = clip(clip(clip(clip(t, -sx, 0, -sx * cx), 0, -sz, -sz * cz), sx, 0, sx * cx + r1), 0, sz, sz * cz + r1)
                    if len(inner) < 3 or max(math.hypot(v[0] - cx, v[2] - cz) for v in inner) < r0 + 0.01:
                        keep.extend(ix[q : q + 3])
                        continue
                    rest = [clip(t, sx, 0, sx * cx)]  # the piece before the quarter, then beside it
                    u = clip(t, -sx, 0, -sx * cx)
                    rest.append(clip(u, 0, sz, sz * cz))
                    w = clip(u, 0, -sz, -sz * cz)
                    rest.append(clip(w, sx, 0, sx * cx + r1) and clip(clip(w, -sx, 0, -sx * cx - r1), 0, 1, 1e9))
                    w = clip(w, sx, 0, sx * cx + r1)
                    rest.append(clip(w, 0, -sz, -sz * cz - r1))
                    for i in range(N):  # rounded
                        a, b = P(r0 + 0.02, i), P(r0 + 0.02, i + 1)
                        nx, nz = sx * math.cos(math.pi / 2 * (i + 0.5) / N), sz * math.sin(math.pi / 2 * (i + 0.5) / N)
                        inner = clip(inner, nx, nz, nx * a[0] + nz * a[1])
                    rest.append(inner)
                    for poly in rest:
                        for i in range(1, len(poly) - 1):
                            new[mi].append(([poly[0], poly[i], poly[i + 1]], (0, 1, 0)))
                g["idx"], g["ni"] = pk.put(keep), len(keep)
    for mi, tris in new.items():
        m = H["meshes"][mi]
        g = H["geos"][m["geo"]]
        n = g["n"]
        pos, nor = pk.floats(g["pos"], 3 * n), pk.floats(g["nor"], 3 * n)
        uv = pk.floats(g["uv"], 2 * n) if g["uv"] >= 0 else None
        col = pk.floats(g["col"], 4 * n) if g["col"] >= 0 else None
        ix = array.array("I", bytes(pk.b[g["idx"] : g["idx"] + 4 * g["ni"]])) if g["ni"] else array.array("I", range(n))
        for t, up in tris:
            if up[1] == 1 and (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) < 0:
                t = [t[0], t[2], t[1]]
            for v in t:
                ix.append(n)
                n += 1
                pos.extend(v)
                nor.extend(up)
                if uv is not None:
                    uv.extend((v[0] / 4, v[2] / 4))
                if col is not None:
                    col.extend((1, 1, 1, 1))
        g.update(n=n, pos=pk.put(pos), nor=pk.put(nor), ni=len(ix), idx=pk.put(ix), groups=None)
        if uv is not None:
            g["uv"] = pk.put(uv)
        if col is not None:
            g["col"] = pk.put(col)
    print(f"world: {len(turns)} bends rounded off and paved")


def world(f):
    pk = Pack(f)
    if pk.h["extra"].get("fixed"):
        return
    H = pk.h
    order = [i for i, m in enumerate(H["meshes"]) if single(pk, m) and m["m"][:3] == [1, 0, 0] and H["geos"][m["geo"]]["n"] >= 12 and (H["mats"][m["mats"][0]].get("surface") in ("asphalt", "concrete", "grass"))]
    moved = 0
    for mi in order:
        m = H["meshes"][mi]
        g = H["geos"][m["geo"]]
        p = pk.floats(g["pos"], 3 * g["n"])
        ix = array.array("I", bytes(pk.b[g["idx"] : g["idx"] + 4 * g["ni"]])) if g["ni"] else array.array("I", range(g["n"]))
        up = list(range(g["n"]))

        def find(a):
            while up[a] != a:
                up[a] = up[up[a]]
                a = up[a]
            return a

        spot = {}
        for i in range(0, len(ix) - 2, 3):
            for j in ix[i + 1 : i + 3]:
                up[find(j)] = find(ix[i])
        for i in range(0, g["n"]):  # corners shared within one flat strip
            k = (round(p[3 * i], 3), round(p[3 * i + 1], 4), round(p[3 * i + 2], 3))
            if k in spot and i - spot[k] < 8:
                up[find(i)] = find(spot[k])
            spot[k] = i
        cells = collections.defaultdict(list)  # half-metre squares → (height, piece)
        for q in range(0, len(ix) - 2, 3):
            a, b, c = (p[3 * i : 3 * i + 3] for i in ix[q : q + 3])
            d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
            if abs(d) < 1e-6 or max(a[1], b[1], c[1]) - min(a[1], b[1], c[1]) > 0.02:
                continue
            for i in range(math.ceil(min(a[0], b[0], c[0]) * 2 - 0.5), math.floor(max(a[0], b[0], c[0]) * 2 - 0.5) + 1):
                for j in range(math.ceil(min(a[2], b[2], c[2]) * 2 - 0.5), math.floor(max(a[2], b[2], c[2]) * 2 - 0.5) + 1):
                    x, z = i / 2 + 0.25, j / 2 + 0.25
                    u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d
                    v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
                    if u >= 0 and v >= 0 and u + v <= 1:
                        cells[(i, j)].append((u * a[1] + v * b[1] + (1 - u - v) * c[1], find(ix[q])))
        near = collections.defaultdict(set)
        for l in cells.values():
            for i in range(len(l)):
                for j in range(i):
                    if l[i][1] != l[j][1] and abs(l[i][0] - l[j][0]) < 0.0012:
                        near[l[i][1]].add(l[j][1])
                        near[l[j][1]].add(l[i][1])
        level = {}
        for a in sorted(near, key=lambda a: (-len(near[a]), a)):
            used = {level[b] for b in near[a] if b in level}
            level[a] = next(n for n in range(99) if n not in used)
        if not level:
            continue
        for i in range(g["n"]):
            n = level.get(find(i), 0)
            if n:
                p[3 * i + 1] += 0.0015 * n
                moved += 1
        pk.b[g["pos"] : g["pos"] + 12 * g["n"]] = p.tobytes()
        print(f"world: {H['mats'][m['mats'][0]]['surface']} mesh {mi}: {len(level)} strips, up to {max(level.values()) * 1.5:.1f} mm")
    for mi in order:  # flat pieces that face the ground cannot be seen from above: turn them over
        g = H["geos"][H["meshes"][mi]["geo"]]
        p = pk.floats(g["pos"], 3 * g["n"])
        nor = pk.floats(g["nor"], 3 * g["n"])
        ix = array.array("I", bytes(pk.b[g["idx"] : g["idx"] + 4 * g["ni"]])) if g["ni"] else array.array("I", range(g["n"]))
        turned = 0
        for q in range(0, len(ix) - 2, 3):
            a, b, c = (p[3 * i : 3 * i + 3] for i in ix[q : q + 3])
            y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
            if y < -1e-6 and max(a[1], b[1], c[1]) - min(a[1], b[1], c[1]) < 0.01 and min(a[1], b[1], c[1]) > -0.01 and max(a[1], b[1], c[1]) < 0.4:
                ix[q + 1], ix[q + 2] = ix[q + 2], ix[q + 1]
                for i in ix[q : q + 3]:
                    nor[3 * i : 3 * i + 3] = array.array("f", [0, 1, 0])
                turned += 1
        if turned:
            g["ni"], g["idx"] = len(ix), pk.put(ix)
            pk.b[g["nor"] : g["nor"] + 12 * g["n"]] = nor.tobytes()
            print(f"world: {turned} triangles of mesh {mi} turned over")
    for mi, m in enumerate(H["meshes"]):  # the river's banks end level with the pavement
        g = H["geos"][m["geo"]]
        if H["mats"][m["mats"][0]]["color"][0] < 0.28 and "count" not in m and g["n"] > 1000 and not H["mats"][m["mats"][0]].get("surface"):
            p = pk.floats(g["pos"], 3 * g["n"])
            if min(p[1::3]) < -2.4 and abs(max(p[1::3]) - 0.15) < 1e-3:
                for i in range(1, len(p), 3):
                    if p[i] > 0.14:
                        p[i] = 0.10
                pk.b[g["pos"] : g["pos"] + 12 * g["n"]] = p.tobytes()
                print("world: river banks lowered under the pavement")
    if f.endswith("world.pk"):
        bends(pk)  # the other maps have rounded corners already
    # The far hills were smooth domes: give them ridges and valleys.
    def noise(x, z):
        i, j = math.floor(x), math.floor(z)
        f, g = x - i, z - j
        f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
        r = lambda a, b: (math.sin(a * 127.1 + b * 311.7) * 43758.5453) % 1
        return (r(i, j) * (1 - f) + r(i + 1, j) * f) * (1 - g) + (r(i, j + 1) * (1 - f) + r(i + 1, j + 1) * f) * g

    def shape(x, z):
        ridge = lambda k: 1 - abs(2 * noise(x / k, z / k + k) - 1)
        return 0.42 + 0.55 * ridge(260) + 0.38 * ridge(110) + 0.16 * ridge(48)

    seen, hills = {}, []
    for mi, m in enumerate(H["meshes"]):
        q = H["mats"][m["mats"][0]]
        if single(pk, m) and q["vertexColors"] and q["roughness"] == 1 and "map" not in q and m["m"][12:15] == [0, 0, 0]:
            g = H["geos"][m["geo"]]
            hills.append((g, pk.floats(g["pos"], 3 * g["n"])))
    for g, p in hills:
        for i in range(0, len(p), 3):
            if p[i + 1] > 0:
                p[i + 1] *= shape(p[i], p[i + 2])
        for t in range(0, len(p) - 8, 9):
            a, b, c = p[t : t + 3], p[t + 3 : t + 6], p[t + 6 : t + 9]
            u, v = [b[k] - a[k] for k in range(3)], [c[k] - a[k] for k in range(3)]
            w = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
            for q in (a, b, c):
                n = seen.setdefault((round(q[0], 1), round(q[2], 1)), [0, 0, 0])
                for k in range(3):
                    n[k] += w[k] * (1 if w[1] >= 0 else -1)
    for g, p in hills:
        nor = array.array("f")
        for i in range(0, len(p), 3):
            n = seen[(round(p[i], 1), round(p[i + 2], 1))]
            l = math.sqrt(sum(x * x for x in n)) or 1
            nor.extend(x / l for x in n)
        pk.b[g["pos"] : g["pos"] + 12 * g["n"]] = p.tobytes()
        pk.b[g["nor"] : g["nor"] + 12 * g["n"]] = nor.tobytes()
    print(f"world: {len(hills)} pieces of hill shaped")
    pk.save()


def layers(f):
    """Different surfaces at exactly the same height: lots go 6 mm under the pavement beside them, and the
    arrows and words painted on the road lie on top of each other instead of in the same place."""
    pk = Pack(f)
    if pk.h["extra"].get("layers"):
        return
    H, done, rank = pk.h, set(), {}
    for m in H["meshes"]:
        q, g = H["mats"][m["mats"][0]], H["geos"][m["geo"]]
        if not single(pk, m) or m["geo"] in done:
            continue
        off, p = q.get("polygonOffset", 0), None
        if off > 0 and q.get("surface"):
            p, by, lo, hi = pk.floats(g["pos"], 3 * g["n"]), -0.006, 0.149, 0.1512
        elif off < 0 and q.get("transparent"):
            k = rank.setdefault(m["mats"][0], len(rank))
            p, by, lo, hi = pk.floats(g["pos"], 3 * g["n"]), 0.0008 * (k % 10), 0.013, 0.015
        if p is None or not by:
            continue
        for i in range(1, len(p), 3):
            if lo <= p[i] <= hi:
                p[i] += by
        pk.b[g["pos"] : g["pos"] + 12 * g["n"]] = p.tobytes()
        done.add(m["geo"])
    H["extra"]["layers"] = 1
    pk.save()
    print(f"{os.path.basename(f)}: {len(done)} surfaces moved apart")


def ground(f):
    world(f)
    layers(f)


if __name__ == "__main__":
    from multiprocessing import Pool

    with Pool(4) as pool:
        jobs = [pool.apply_async(others, (DATA + "ai.pk",))] + [pool.apply_async(ground, (f,)) for f in sorted(glob.glob(DATA + "world*.pk"))]
        jobs += [pool.apply_async(car, (f,)) for f in sorted(glob.glob(DATA + "veh_*.pk"))]
        for j in jobs:
            j.get()
