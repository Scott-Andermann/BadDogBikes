"""Export a cleaned route with Blender. Invoked by scripts/import-route.py."""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

KIT = Path(__file__).resolve().parent
sys.path[:0] = [str(KIT), str(KIT.parent / 'track-kit')]

from route_world import RouteWorld, make_sky


def export(mesh, name, runtime, route=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh.build(name)
    if route:
        for i in (0, 100, 200):
            if i >= len(route['points']):
                continue
            marker = bpy.data.objects.new(f'rl_check_{i}', None)
            marker.location = route['points'][i]
            bpy.context.scene.collection.objects.link(marker)
    bpy.ops.export_scene.fbx(filepath=str(runtime / f'{name}.fbx'), axis_forward='-Z', axis_up='Y',
                             apply_unit_scale=True, apply_scale_options='FBX_SCALE_UNITS',
                             bake_space_transform=True, mesh_smooth_type='FACE', use_mesh_modifiers=True)


def previews(mesh, source):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.view_settings.view_transform = 'Standard'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'VERTEX'
    scene.world = bpy.data.worlds.new('Night')
    camera = bpy.data.objects.new('Lens', bpy.data.cameras.new('Lens'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = 'ORTHO'
    xs, ys = zip(*mesh.positions)
    centre = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, 0))
    extent = max(max(xs) - min(xs), max(ys) - min(ys))
    camera.data.clip_end = max(5000, extent * 2)
    camera.location = (centre.x, centre.y, max(mesh.heights) + 430)
    camera.data.ortho_scale = extent + 190
    scene.render.resolution_x = scene.render.resolution_y = 1600
    scene.render.filepath = str(source / 'preview.png')
    bpy.ops.render.render(write_still=True)

    marks = range(36, int(mesh.stations[-1]) - 36, 4)
    peak = max(marks, key=lambda m: abs(mesh.at(m + 30)[2] - mesh.at(m - 30)[2]))
    p, d, z = mesh.at(peak)
    d = d.normalized()
    camera.location = Vector((p.x - d.x * 69 + d.y * 43, p.y - d.y * 69 - d.x * 43, z + 37))
    camera.rotation_euler = (Vector((p.x, p.y, z + 3)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.ortho_scale = 165
    scene.render.resolution_x, scene.render.resolution_y = 1400, 900
    scene.render.filepath = str(source / 'profile.png')
    bpy.ops.render.render(write_still=True)


def build(source, runtime):
    route = json.loads((source / 'route.json').read_text(encoding='utf-8'))
    mesh = RouteWorld(route)
    if route['theme'] == 'rainforest':
        # The board can move to either verge or overhead to clear another bend.
        path = runtime / 'racing-line.json'
        line = json.loads(path.read_text(encoding='utf-8'))
        line['boards'] = []
        for trap in route['traps']:
            centre, _, z = mesh.at(trap['cornerMeters'])
            board = mesh.board(trap)
            x, y = centre if board is None else board
            line['boards'].append([x, y, z])
        path.write_text(json.dumps(line) + '\n', encoding='utf-8')
    sky = make_sky(route['theme'])
    layout = json.loads((runtime / 'layout.json').read_text(encoding='utf-8'))
    meta = dict(
        id=route['id'], loop=route['loop'], revision='v1', role='race environment', theme=route['theme'],
        triangles=mesh.triangles(), tiles=len(mesh.tiles), skyTriangles=sky.triangles(),
        lengthMeters=layout['lengthMeters'], climbMeters=layout['climbMeters'],
        traps=len(route['traps']), shortcuts=0, materials=['Base', 'Emissive'],
    )
    export(sky, 'sky', runtime)
    export(mesh, 'track', runtime, route)
    previews(mesh, source)
    (source / 'meta.json').write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    source, runtime = map(Path, sys.argv[sys.argv.index('--') + 1:])
    try:
        build(source, runtime)
    except AssertionError as error:
        print(f'ROUTE BUILD: {error}', file=sys.stderr)
        raise
