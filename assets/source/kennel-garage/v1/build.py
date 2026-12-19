"""The club garage behind the Dog in the menu. Blender --background --factory-startup --python build.py

The rider stands at the origin facing +Y; the camera looks along +X from about X = -7, so the back wall is at X = +2.6.
"""
import sys
from math import cos, pi, sin, tau
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit as k

b, V, m = k.b, k.V, k.m
WALL = 2.6
BRICK, BRICK_DARK, MORTAR, WOOD, DOOR = '4A2F5E', '3B244E', '2A1A3A', '7A4B52', '54406E'
FLOOR, PINK, PEACH, MINT = '33224A', 'F477DC', 'FFD394', '75E6BF'


def box(p, size, color, tilt=(0, 0, 0)):
    b.ops.mesh.primitive_cube_add(size=1, location=p, rotation=tilt)
    b.context.object.scale = size
    return k.finish(color)


def glow(o):
    o.data.materials.clear()
    o.data.materials.append(emissive)
    return o


def tube(points, w, color):
    for a, z in zip(points, points[1:]):
        glow(k.rod(a, z, w, color, n=6))


def wall_ring(y, z, r, w, color, n=24, x=WALL - .12):
    return k.ring((x, y, z), r, w, color, vertical=True, n=n)


m.clear()
m.asset, m.neutral, m.palette, m.rng = 99, False, set(), __import__('random').Random(11)
rand = m.rng
emissive = b.data.materials.new('Emissive')
before = k.objects()

# Floor and back wall with rows of bricks standing proud of the mortar.
box((-1.5, 0, -.05), (9, 18, .1), FLOOR)
for i in range(-8, 9):
    box((-1.5, i * 1.1, .002), (9, .018, .006), MORTAR)
box((WALL + .1, 0, 2.4), (.2, 18, 5), MORTAR)
for row in range(20):
    for col in range(-9, 10):
        y = col * .92 + (row % 2) * .46
        z = .14 + row * .235
        if abs(y) < 1.75 and z < 3.0 or rand.random() < .07:
            continue
        box((WALL - .01, y, z), (.07 + rand.random() * .04, .85, .19), BRICK if rand.random() < .72 else BRICK_DARK)

# Roller door behind the rider, with warning stripes along the bottom.
for i in range(13):
    box((WALL + .02, 0, .13 + i * .225), (.1, 3.3, .2), DOOR if i % 2 else '5D4878')
for s in (-1, 1):
    box((WALL - .03, s * 1.75, 1.5), (.2, .18, 3.1), '2E1F42')
box((WALL - .05, 0, 3.12), (.3, 3.7, .3), '2E1F42')
for i in range(11):
    box((WALL - .06, -1.5 + i * .3, .14), (.06, .15, .2), k.GOLD if i % 2 else k.PLUM)

# Neon paw over the door.
for y, z, r in ((0, 2.1, .34), (-.46, 2.5, .14), (-.17, 2.72, .15), (.17, 2.72, .15), (.46, 2.5, .14)):
    glow(wall_ring(y, z, r, .035, PINK if r > .3 else k.CYAN))

# Tool board, left of the door.
box((WALL - .08, 3.1, 1.9), (.08, 1.9, 1.5), WOOD)
for y, z, length in ((2.5, 2.2, .5), (2.75, 2.15, .62), (3.0, 2.25, .42)):
    k.rod((WALL - .16, y, z - length / 2), (WALL - .16, y, z + length / 2), .035, k.STEEL, n=6)
    k.ring((WALL - .16, y, z + length / 2 + .06), .075, .028, k.STEEL, vertical=True, n=8, k=4)
k.rod((WALL - .16, 3.4, 1.75), (WALL - .16, 3.4, 2.2), .04, k.CORAL, n=6)
box((WALL - .16, 3.4, 2.26), (.12, .34, .14), k.STEEL)
wall_ring(3.75, 2.1, .23, .035, k.STEEL, 16, WALL - .16)
for i in range(8):
    a = i * tau / 8
    k.rod((WALL - .16, 3.75, 2.1), (WALL - .16, 3.75 + .22 * cos(a), 2.1 + .22 * sin(a)), .018, k.STEEL, n=4)

# Workbench with paint pots and a boom box.
box((WALL - .5, 3.1, .86), (.8, 2.3, .1), WOOD)
for s in (2.05, 4.15):
    box((WALL - .5, s, .42), (.7, .1, .84), '5A3548')
for y, c in ((2.3, k.CORAL), (2.58, k.CYAN), (2.86, k.GOLD)):
    k.rod((WALL - .6, y, .91), (WALL - .6, y, 1.1), .1, k.STEEL, n=10)
    k.rod((WALL - .6, y, 1.08), (WALL - .6, y, 1.12), .105, c, n=10)
box((WALL - .55, 3.65, 1.13), (.26, .8, .42), k.CORAL)
for s in (-1, 1):
    k.ring((WALL - .69, 3.65 + s * .23, 1.12), .12, .028, k.PLUM, vertical=True, n=14, k=4)
    k.ball((WALL - .68, 3.65 + s * .23, 1.12), (.02, .06, .06), k.LAVENDER, 8, 4)

# Tyre stack, crates and a bone on the right.
for i in range(4):
    k.ring((WALL - .8 + .05 * (i % 2), -2.65, .12 + i * .2), .36, .11, '241836' if i % 2 else '3A2A50', n=18, k=6)
for y, z, s, c in ((-3.8, .36, .72, WOOD), (-4.65, .33, .66, '8A5A50'), (-4.15, 1.0, .56, '8A5A50')):
    box((WALL - .7, y, z), (s, s, s), c)
    for e in (-1, 1):
        box((WALL - .7 - s / 2, y + e * s * .42, z), (.05, .09, s * 1.02), '5A3548')
        box((WALL - .7 - s / 2, y, z + e * s * .42), (.05, s * 1.02, .09), '5A3548')
bone = (WALL - .12, -3.4, 2.35)
tube([(bone[0], bone[1] - .5, bone[2]), (bone[0], bone[1] + .5, bone[2])], .04, PEACH)
for sy in (-1, 1):
    for sz in (-1, 1):
        glow(wall_ring(bone[1] + sy * .58, bone[2] + sz * .12, .13, .035, PEACH, 12))

# Bunting and string lights across the top.
wire = [(WALL - .5, -7 + i * .5, 3.75 - .28 * sin(pi * ((i * .5) % 3.5) / 3.5)) for i in range(29)]
for a, z in zip(wire, wire[1:]):
    k.rod(a, z, .012, k.PLUM, n=4)
for i, p in enumerate(wire[1::2]):
    glow(k.ball((p[0], p[1], p[2] - .09), (.07, .07, .09), (PEACH, k.CYAN, PINK, MINT)[i % 4], 8, 5))
k.group(before, 'garage', (0, 0, 0))

# The stand: a round platform with bike rollers. Rollers spin about X.
before = k.objects()
k.rod((0, 0, -.34), (0, 0, -.24), 1.5, '241836', 1.42, n=40)
k.rod((0, 0, -.24), (0, 0, -.14), 1.36, '4B3762', 1.32, n=40)
k.group(before, 'stand', (0, 0, 0))
before = k.objects()
for s in (-1, 1):
    box((s * .42, 0, -.06), (.09, 1.9, .09), k.STEEL)
k.group(before, 'rails', (0, 0, 0))
before = k.objects()
glow(k.ring((0, 0, -.2), 1.4, .035, k.LAVENDER, n=48))
k.group(before, 'stand light', (0, 0, 0))
for name, y in (('roller front', .59), ('roller mid', -.44), ('roller back', -.74)):
    before = k.objects()
    z = -.075
    k.rod((-.4, y, z), (.4, y, z), .075, k.LILAC, n=10)
    for j in range(5):
        a = j * tau / 5
        box((0, y + .076 * cos(a), z + .076 * sin(a)), (.78, .014, .014), k.CORAL, (a, 0, 0))
    k.group(before, name, (0, y, z))

here = Path(__file__).resolve().parent
out = k.RUNTIME / 'kennel-garage/v1'
out.mkdir(parents=True, exist_ok=True)
tris = sum(len(p.vertices) - 2 for o in m.sc.objects if o.type == 'MESH' for p in o.data.polygons)
print('garage triangles', tris, flush=True)
b.ops.export_scene.fbx(filepath=str(out / 'garage.fbx'), axis_forward='-Z', axis_up='Y', apply_unit_scale=True,
                       apply_scale_options='FBX_SCALE_UNITS', bake_anim=False, colors_type='SRGB')
k._studio(here / 'preview.png', (0, 0, 1.6), 8, (900, 600), False, direction=(-9, 0, .7))
