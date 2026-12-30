#!/usr/bin/env python3
"""Finds surfaces of a map that lie in the same place, and so flicker, and moves the smaller one 2 mm forward.
    python3 tools/flicker.py world_old.pk          lists them
    python3 tools/flicker.py --fix world_old.pk    repairs them (export.mjs does this for every map)"""
import array, json, math, os, struct, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def mul(m, x, y, z):
    return m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]


def triangles(f, out):
    b = open(f, "rb").read()
    n = struct.unpack("<I", b[:4])[0]
    H = json.loads(b[4 : 4 + n])
    b = memoryview(b)[4 + n :]
    F = lambda at, k: array.array("f", bytes(b[at : at + 4 * k]))
    with open(out, "wb") as o:
        for mi, m in enumerate(H["meshes"]):
            g, mats = H["geos"][m["geo"]], m["mats"]
            far = lambda q: q.get("vertexColors") and q["roughness"] == 1 and "map" not in q  # the hills
            if all(H["mats"][k].get("polygonOffset") or far(H["mats"][k]) for k in mats):
                continue
            col = F(g["col"], 4 * g["n"]) if g["col"] >= 0 else None
            p = F(g["pos"], 3 * g["n"])
            ix = array.array("I", bytes(b[g["idx"] : g["idx"] + 4 * g["ni"]])) if g["ni"] else array.array("I", range(g["n"]))
            of = [mats[0]] * (len(ix) // 3)
            if len(mats) > 1:
                for s, c, k in g["groups"]:
                    for t in range(s // 3, min((s + c) // 3, len(of))):
                        of[t] = mats[min(k, len(mats) - 1)]
            tex = F(g["uv"], 2 * g["n"]) if g["uv"] >= 0 and any("map" in H["mats"][k] for k in mats) else None
            c = m.get("count", 0)
            inst = F(m["inst"], 16 * c) if c else None
            for k in range(max(c, 1)):
                M = inst[16 * k : 16 * k + 16] if c else m["m"]
                if not any(M[:3]):
                    continue
                M, part = list(M), m.get("node", -1)
                while 0 <= part < len(H["nodes"]):  # a door, a wheel: where it sits on the car
                    for x in range(3):
                        M[12 + x] += H["nodes"][part]["p"][x]
                    part, root = H["nodes"][part]["parent"], part
                    if part < 0:
                        M[12] += 30 * root  # the other drivers' cars all stand in one place in their file
                w = array.array("f")
                for i in range(0, len(p), 3):
                    w.extend(mul(M, p[i], p[i + 1], p[i + 2]))
                flip = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]) < 0
                rec = []
                for t in range(0, len(ix) - 2, 3):
                    q = H["mats"][of[t // 3]]
                    if q.get("polygonOffset") or (q.get("transparent") and q.get("opacity", 1) < 0.02):
                        continue
                    a, e, d = ix[t : t + 3]
                    if flip:
                        e, d = d, e
                    paint = 0
                    if col and q.get("vertexColors"):
                        paint = sum(round(31 * min(1, max(0, col[4 * a + n]))) << 5 * n for n in range(3))
                    A, B, C = w[3 * a : 3 * a + 3], w[3 * e : 3 * e + 3], w[3 * d : 3 * d + 3]
                    U = [tex[2 * x : 2 * x + 2] for x in (a, e, d)] if tex and "map" in q else [(0, 0)] * 3
                    rec.append(struct.pack("<9f5i6f", *A, *B, *C, mi, of[t // 3], k, t // 3 * 2, paint, *U[0], *U[1], *U[2]))
                    if q.get("side") == 2:  # seen from behind as well
                        rec.append(struct.pack("<9f5i6f", *A, *C, *B, mi, of[t // 3], k, t // 3 * 2 + 1, paint, *U[0], *U[2], *U[1]))
                o.write(b"".join(rec))
    return H


def find(f, pairs=""):
    exe, tri = HERE + "/../build/flicker", HERE + "/../build/" + os.path.basename(f) + ".tri"
    if not os.path.exists(exe) or os.path.getmtime(exe) < os.path.getmtime(HERE + "/flicker.cpp"):
        os.makedirs(HERE + "/../build", exist_ok=True)
        subprocess.check_call(["c++", "-O2", "-std=c++20", HERE + "/flicker.cpp", "-o", exe])
    H = triangles(f, tri)
    return H, subprocess.check_output([exe, tri] + ([pairs] if pairs else []), text=True).splitlines(), tri


def show(f, all=True):
    H, lines, tri = find(f)
    os.remove(tri)
    name = lambda k: (lambda q: f"{int(k)}:{q.get('map') or q.get('surface') or ''}#" + "".join("%02x" % round(255 * min(1, max(0, c)) ** 0.4545) for c in q["color"]))(H["mats"][int(k)])
    for l in lines:
        w = l.split()
        if w[0] == "total":
            print(f"{os.path.basename(f)}: {w[2]} pairs of triangles share a place, {w[1]} m²", flush=True)
        elif all:
            print(f"{w[0]:>9} m² {w[1]:>6}  {name(w[2]):28} {name(w[3]):28} at {w[4]} {w[5]} {w[6]}")


STEP = 0.002


def fix(f):
    """Every flat patch of a model that shares its place with a larger one steps forward."""
    HIT = struct.Struct("<9f5i6f")
    H, _, tri = find(f, f + ".hit")
    T = open(tri, "rb").read()
    hit = array.array("i", open(f + ".hit", "rb").read())
    os.remove(tri), os.remove(f + ".hit")
    b = open(f, "rb").read()
    n = struct.unpack("<I", b[:4])[0]
    head, b = b[: 4 + n], bytearray(b[4 + n :])
    parts = {}  # geo → (positions, corners, patch of each triangle, area of each patch)

    def part(gi):
        if gi in parts:
            return parts[gi]
        g = H["geos"][gi]
        p = array.array("f", bytes(b[g["pos"] : g["pos"] + 12 * g["n"]]))
        ix = array.array("I", bytes(b[g["idx"] : g["idx"] + 4 * g["ni"]])) if g["ni"] else array.array("I", range(g["n"]))
        up, area, nor, at = list(range(len(ix) // 3)), [], [], {}

        def top(a):
            while up[a] != a:
                up[a] = up[up[a]]
                a = up[a]
            return a

        for t in range(len(up)):
            A, B, C = (p[3 * i : 3 * i + 3] for i in ix[3 * t : 3 * t + 3])
            u, v = [B[k] - A[k] for k in range(3)], [C[k] - A[k] for k in range(3)]
            w = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
            l = math.sqrt(w[0] ** 2 + w[1] ** 2 + w[2] ** 2) or 1e-12
            w = tuple(x / l for x in w)
            area.append(l / 2), nor.append(w)
            # the two halves of a quad, and triangles that share a corner number
            if t and w[0] * nor[t - 1][0] + w[1] * nor[t - 1][1] + w[2] * nor[t - 1][2] > 0.9999:
                a, c = ({tuple(p[3 * i : 3 * i + 3]) for i in ix[3 * s : 3 * s + 3]} for s in (t, t - 1))
                if len(a & c) >= 2:
                    up[top(t)] = top(t - 1)
            if g["ni"]:
                for i in ix[3 * t : 3 * t + 3]:
                    k = (i, round(w[0], 2), round(w[1], 2), round(w[2], 2))
                    if k in at:
                        up[top(t)] = top(at[k])
                    at[k] = t
        own = [top(t) for t in range(len(up))]
        size = {}
        for t, o in enumerate(own):
            size[o] = size.get(o, 0) + area[t]
        parts[gi] = p, ix, own, size, nor
        return parts[gi]

    near, big, back, scale = {}, {}, {}, {}
    for q in range(0, len(hit), 2):
        ids = []
        for i in hit[q : q + 2]:
            r = HIT.unpack_from(T, i * HIT.size)
            m = H["meshes"][r[9]]
            P = part(m["geo"])
            t = r[12] // 2
            k = (m["geo"], P[2][t])
            if k not in scale:
                a, c = P[1][3 * t : 3 * t + 2]
                here = math.dist(P[0][3 * a : 3 * a + 3], P[0][3 * c : 3 * c + 3])
                there = math.dist(r[0:3], r[6:9] if r[12] % 2 else r[3:6]) if m["m"] else 0
                scale[k] = there / here if here > 1e-9 and there > 1e-9 else 1
                scale[k] = min(100, max(0.01, scale[k]))
                big[k] = P[3][k[1]] * scale[k] ** 2
            back[k, len(ids)] = r[12] % 2
            back.setdefault(k, r[12] % 2)
            ids.append(k)
        if ids[0] != ids[1]:
            near.setdefault(ids[0], set()).add(ids[1])
            near.setdefault(ids[1], set()).add(ids[0])
    level = {}
    for k in sorted(near, key=lambda k: (-round(big[k], 3), k)):
        used = {level[o] for o in near[k] if o in level}
        level[k] = next(n for n in range(max(used, default=-1) + 1 if max(used, default=-1) < 5 else 0, 99) if n not in used)
    moved = {}
    for (gi, o), n in level.items():
        if not n:
            continue
        p, ix, own, _, nor = parts[gi]
        for t, w in enumerate(own):
            if w == o:
                for i in ix[3 * t : 3 * t + 3]:
                    if (gi, i, o) not in moved:
                        moved[gi, i, o] = 1
                        for a in range(3):
                            p[3 * i + a] += nor[t][a] * STEP * n / scale[gi, o] * (-1 if back[gi, o] else 1)
    for gi in {g for (g, _), n in level.items() if n}:
        g = H["geos"][gi]
        b[g["pos"] : g["pos"] + 12 * g["n"]] = parts[gi][0].tobytes()
    open(f, "wb").write(head + b)
    print(f"{os.path.basename(f)}: {sum(n > 0 for n in level.values())} patches moved, at most {max(level.values(), default=0) * STEP * 1000:.0f} mm", flush=True)


if __name__ == "__main__":
    for f in [a for a in sys.argv[1:] if a[0] != "-"]:
        f = f if os.path.exists(f) else HERE + "/../assets/data/" + f
        if "--fix" in sys.argv:
            fix(f), fix(f)  # what stepped forward may meet something else
        show(f, "--fix" not in sys.argv)
