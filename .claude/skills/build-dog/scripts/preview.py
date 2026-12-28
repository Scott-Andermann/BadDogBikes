"""Render Bad Dog Bikes rider source geometry from the repository root with Blender."""
import argparse
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path.cwd() / 'assets/source/riders'))
import kit


DIRECTIONS = {
    'front': (0, 6, 0),
    'side': (6, 0, 0),
    'rear': (0, -6, 0),
    'three-quarter': (4, 5, 1.2),
    'opposite': (-4, 5, 1.2),
    'isometric': (4, 4, 4),
}
VIEWS = {
    'face': ('front', 'three-quarter', 'opposite', 'isometric', 'side'),
    'mounted': ('front', 'three-quarter', 'isometric', 'side', 'rear'),
}


def render(args, mode, view):
    kit.m.clear()
    dog = kit.make(args.dog)
    if mode == 'mounted':
        kit.make('bike-coral-bmx')
        if args.bandana:
            for obj in kit.make('neck-red-bandana'):
                if obj.parent is None:
                    obj.location += Vector(kit.NECK)
    kit.m.sc.frame_set(args.frame)
    bpy.context.view_layer.update()
    meshes = [obj for obj in kit.objects() if obj.type == 'MESH']
    if mode == 'face':
        meshes = [obj for obj in dog if obj.type == 'MESH' and obj.name in ('Head', 'Jaw', 'Ear L', 'Ear R')]
        if not meshes:
            raise ValueError('Face previews require separate head meshes. Use mounted for legacy dogs.')
    direction = Vector(DIRECTIONS[view])
    rotation = (-direction).to_track_quat('-Z', 'Y')
    # Fit actual projected vertices so tall ears and long snouts stay in frame.
    camera_space = rotation.inverted().to_matrix().to_4x4()
    points = []
    for obj in meshes:
        transform = camera_space @ obj.matrix_world
        points.extend(transform @ vertex.co for vertex in obj.data.vertices)
    low = Vector(min(p[i] for p in points) for i in range(3))
    high = Vector(max(p[i] for p in points) for i in range(3))
    center = rotation @ ((low + high) / 2)
    size = 1.13 * max(high.x - low.x, high.y - low.y)
    output = args.output / f'{args.dog}-{mode}-{view}-{args.frame:02}.png'
    kit._studio(output, center, size, (768, 768), False, direction=direction,
                samples=12, rim_tint=(.76, .66, .68))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dog', choices=sorted(p.name for p in kit.SOURCE.glob('dog-*') if any(p.glob('v*/build.py'))))
    parser.add_argument('output', type=Path)
    parser.add_argument('--mode', choices=VIEWS, default='mounted')
    parser.add_argument('--view', choices=DIRECTIONS)
    parser.add_argument('--frame', type=int, choices=range(1, 26), default=7)
    parser.add_argument('--bandana', action='store_true', help='Equip the Red Bandana in mounted views')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    args.output = args.output.resolve()
    for view in ([args.view] if args.view else VIEWS[args.mode]):
        render(args, args.mode, view)
