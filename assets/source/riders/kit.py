"""Shared Blender kit for Rig parts. See README.md beside this file.

Blender --background --factory-startup --python assets/source/riders/kit.py -- thumb <asset-id> [...]
Blender --background --factory-startup --python assets/source/riders/kit.py -- fit <out.png> <dog,bike,head,neck> [...]
"""
from pathlib import Path
from math import pi
import importlib.util, json, sys, zlib
import bpy as b
from mathutils import Matrix, Vector as V

SOURCE = Path(__file__).resolve().parents[1]
RUNTIME = SOURCE.parent / 'runtime'


def _load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sys.path.insert(0, str(SOURCE / 'riders'))
v3 = _load(SOURCE / 'riders/v3/models.py', 'rider_models_v3')
m = _load(SOURCE / 'riders/v2/models.py', 'rider_models_v2')
ball, rod, ring, empty, group, key, pedal, finish = m.ball, m.rod, m.ring, m.empty, m.group, m.key, m.pedal, m.finish
# Palette: plum, aubergine, cream, lavender, cyan, coral, gold, lilac, then weathering.
PLUM, AUBERGINE, CREAM, LAVENDER, CYAN, CORAL, GOLD, LILAC = m.P, m.D, m.F, m.W, m.C, m.R, m.G, m.L
MUD, RUST, STEEL, SCAR = m.mud, m.rust, m.steel, m.scar
SEAT, BAR, HEAD, NECK, CRANK = m.seat, m.bar, m.head, m.neck, m.cr


def objects():
    """Snapshot of the scene; pass it to group() to collect everything made since."""
    return set(m.sc.objects)


def rng():
    return m.rng


def parent(child, to):
    """Parents child to `to`, keeping it where it is."""
    b.context.view_layer.update()
    world = child.matrix_world.copy()
    child.parent = to
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.matrix_basis = to.matrix_world.inverted() @ world
    b.context.view_layer.update()


def role_of(asset_id):
    parts = asset_id.split('-')
    return parts[1] if parts[0] == 'placeholder' else parts[0]


def latest(asset_id):
    return max((SOURCE / asset_id).glob('v*/build.py'), key=lambda p: int(p.parent.name[1:]))


def make(asset_id, build=None):
    """Builds one part at its own origin and returns its objects."""
    path = latest(asset_id)
    if build is None and path.parent.name == 'v2' and asset_id in m.ids:
        return m.build(m.ids.index(asset_id))
    legacy = build is None and path.parent.name == 'v3' and asset_id in v3.BUILDERS
    if build is None and not legacy:
        build = _load(path, 'part_' + asset_id.replace('-', '_')).build
    m.asset, m.neutral, m.palette = 99, False, set()
    m.rng = __import__('random').Random(zlib.crc32(asset_id.encode()))
    before = objects()
    role = role_of(asset_id)
    if role in ('dog', 'bike'):
        m.action = b.data.actions.new('pedal' if role == 'dog' else 'crank')
        m.sc.name = m.action.name
        m.action.use_cyclic = True
    import smooth
    for module in (smooth, v3):
        module.sc, module.mat, module.rng = m.sc, m.mat, m.rng
        module.action = getattr(m, 'action', None)
    if legacy:
        v3.BUILDERS[asset_id]()
        if v3.loose():
            v3.finish(asset_id)
    else:
        build(sys.modules[__name__])
    if any(o.type == 'MESH' and not o.get('done') for o in objects() - before):
        group(before, asset_id, (0, 0, 0))
    m.sc.frame_set(1)
    return objects() - before


def _bounds(objs):
    b.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in objs if o.type == 'MESH' for v in o.data.vertices]
    return [V([fn(p[j] for p in pts) for j in range(3)]) for fn in (min, max)]


def _studio(path, center, size, res, transparent, direction=(5, 3.4, 1.38), samples=16, rim_tint=(.33, .87, .94)):
    sc = m.sc
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising = samples, True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = transparent
    sc.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    sc.view_settings.view_transform = 'Standard'
    sc.world = b.data.worlds.new('Studio')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes.get('Background').inputs[0].default_value = (.72, .69, .84, 1)
    for place, energy, tint in (((3, 4, 6), 1.6, (1, 1, 1)), ((-4, -5, 3), 2.2, rim_tint)):
        b.ops.object.light_add(type='SUN', location=place)
        sun = b.context.object
        sun.data.energy, sun.data.use_shadow, sun.data.color = energy, False, tint
        sun.rotation_euler = (-sun.location).to_track_quat('-Z', 'Y').to_euler()
    b.ops.object.camera_add(location=V(center) + V(direction))
    cam = sc.camera = b.context.object
    cam.rotation_euler = (V(center) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type, cam.data.ortho_scale = 'ORTHO', size
    path.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(path)
    b.ops.render.render(write_still=True)


def _frame(asset_id, objs):
    """Center and size of the picture: Dogs are cropped to a portrait, everything else fits whole."""
    lo, hi = _bounds(objs)
    if role_of(asset_id) == 'dog':
        socket = next((o for o in objs if o.name.split('.')[0] == 'socket_head'), None)
        if socket:
            size = socket.matrix_world.to_scale().x
            return socket.matrix_world.translation + V((0, -.04, .05)) * size, 1.15 * size
        return V((0, .12, 1.62)), 1.15
    return (lo + hi) / 2, max(hi - lo) * 1.16


def thumb(asset_id, objs=None, *, rim_tint=(.33, .87, .94)):
    """Transparent 320 px picture used by the app for item tiles."""
    if objs is None:
        m.clear()
        objs = make(asset_id)
    center, size = _frame(asset_id, objs)
    _studio(RUNTIME / asset_id / latest(asset_id).parent.name / 'thumb.png', center, size, (320, 320), True, rim_tint=rim_tint)


def single(file, build, changes, paletteRoles=None, *, rim_tint=(.33, .87, .94),
           provenance='Blender script by GPT 6.3 Astra'):
    """Builds, exports and photographs the part whose build.py is `file`."""
    src = Path(file).resolve().parent
    asset_id, revision = src.parent.name, src.name
    role = role_of(asset_id)
    m.clear()
    objs = make(asset_id, build)
    meshes = [o for o in objs if o.type == 'MESH']
    triangles = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
    if role != 'trail':
        anim = role in ('dog', 'bike')
        out = RUNTIME / asset_id / revision
        out.mkdir(parents=True, exist_ok=True)
        lo, hi = _bounds(objs)
        d = hi - lo
        meta = dict(id=asset_id, revision=revision, changes=changes, role=role, bounds=[round(x, 4) for x in (d.x, d.z, d.y)],
                    triangles=triangles, sockets=sorted(o.name for o in objs if o.type == 'EMPTY'),
                    nodes=sorted(o.name for o in meshes), actions=[m.action.name] if anim else [],
                    paletteRoles=paletteRoles or {}, colors=sorted('#' + c for c in m.palette),
                    fitConvention='See assets/source/riders/README.md', provenance=provenance)
        (src / 'meta.json').write_text(json.dumps(meta, indent=2) + '\n')
        b.ops.export_scene.fbx(filepath=str(out / (asset_id + '.fbx')), axis_forward='-Z', axis_up='Y', apply_unit_scale=True,
                               apply_scale_options='FBX_SCALE_UNITS', bake_anim=anim, bake_anim_use_all_actions=False,
                               bake_anim_use_nla_strips=False, bake_anim_simplify_factor=0.01 if role == 'dog' else 0, colors_type='SRGB')
    print('BUILT', asset_id, revision, triangles, 'triangles', flush=True)
    thumb(asset_id, objs, rim_tint=rim_tint)


def fit(out, rigs):
    """Renders whole Rigs side by side to check parts together: 'dog-husky,bike-coral-bmx,head-visor-cap'."""
    m.clear()
    columns = min(4, len(rigs))
    rows = -(-len(rigs) // columns)
    across = V((-3.4, 5, 0)).normalized()
    for n, rig in enumerate(rigs):
        col, row = n % columns, n // columns
        offset = across * (col - (columns - 1) / 2) * 2.35 + V((0, 0, 2.4 * ((rows - 1) / 2 - row)))
        sockets = {'head': (HEAD, 1), 'neck': (NECK, 1)}
        for asset_id in sorted(rig.split(','), key=lambda item: role_of(item) != 'dog'):
            role = role_of(asset_id)
            at, scale = sockets.get(role, ((0, 0, 0), 1))
            parts = make(asset_id)
            if role == 'dog':
                b.context.view_layer.update()
                for obj in parts:
                    slot = obj.name.split('.')[0].removeprefix('socket_')
                    if slot in sockets:
                        sockets[slot] = (obj.matrix_world.translation.copy(), obj.matrix_world.to_scale().x)
            for o in parts:
                o.animation_data_clear()
                if o.parent is None:
                    o.location = offset + V(at) + o.location * scale
                    o.scale *= scale
    unit = 360 if len(rigs) > 1 else 1000
    _studio(Path(out), (0, 0, 1.05), max(columns * 2.35, rows * 2.4), (unit * columns, unit * rows), False)


def pose(out, dogs):
    """One row per dog. Copy the rest hierarchy before turning each set of joints."""
    m.clear()
    across = V((-3.4, 5, 0)).normalized()
    for row, dog in enumerate(dogs):
        originals = make(dog)
        for o in originals:
            o.animation_data_clear()
        for col, (pitch, yaw, jaw, ear, tail, arm) in enumerate([
                (0, 0, 0, 0, 0, 0), (36, 0, 28, 40, 40, 0),
                (-24, 25, 0, -40, -40, 0), (0, -25, 28, 0, 0, 105)]):
            copies = {o: o.copy() for o in originals}
            offset = across * ((col - 1.5) * 2.1) + V((0, 0, 2.35 * ((len(dogs) - 1) / 2 - row)))
            angles = {'Head': (pitch, 0, -yaw), 'Jaw': (-jaw, 0, 0),
                      'Ear L': (ear, -.4 * ear, 0), 'Ear R': (ear, .4 * ear, 0),
                      'Tail': (-tail, 0, 0), 'Arm R': (arm, 0, 0)}
            for original, o in copies.items():
                m.sc.collection.objects.link(o)
                if original.parent:
                    o.parent = copies[original.parent]
                else:
                    o.location += offset
                name = original.name.split('.')[0]
                if name in angles:
                    o.rotation_euler = [a * pi / 180 for a in angles[name]]
        for o in originals:
            b.data.objects.remove(o, do_unlink=True)
    _studio(Path(out), (0, -.08, 1.16), max(8.4, len(dogs) * 2.35),
            (1680, 470 * len(dogs)), False, direction=(5, 3.4, .65))


if __name__ == '__main__' and '--' in sys.argv:
    sys.modules['kit'] = sys.modules[__name__]
    command, *args = sys.argv[sys.argv.index('--') + 1:]
    if command == 'thumb':
        for part in args:
            thumb(part)
    elif command == 'fit':
        fit(args[0], args[1:])
    elif command == 'pose':
        pose(args[0], args[1:])
