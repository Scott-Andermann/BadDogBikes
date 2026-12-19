"""Renders the exported FBX files with an approximation of Race/Toon.shader.

[FRAME=n] [RIG=dog,bike,head,neck] blender -b -P compare.py -- OUT.png VIEW REVISION [REVISION ...]
"""
import bpy, os, sys
from math import *
from pathlib import Path
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[3]
out, view, *revs = sys.argv[sys.argv.index('--') + 1:]
VIEWS = {'side': ((5, 3.4, 1.4), (0, 0, 1.02), 2.35), 'back': ((2.4, -5, 2.2), (0, 0, 1.02), 2.35), 'face': ((4, 4.6, .9), (0, .2, 1.55), 1.15),
         'front': ((.8, 6, .5), (0, .2, 1.1), 2.1), 'profile': ((6, 0, .3), (0, 0, 1.02), 2.35)}
eye, center, size = VIEWS[view]
rig = os.environ.get('RIG', 'dog-terrier,bike-coral-bmx,head-visor-cap,neck-red-bandana').split(',')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    return m, m.node_tree.nodes, m.node_tree.links


toon, n, l = material('toon')
geo, col = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeVertexColor')
dot = n.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; dot.inputs[1].default_value = V((.5, .45, .8)).normalized()
half = n.new('ShaderNodeMath'); half.operation = 'MULTIPLY_ADD'; half.inputs[1].default_value = .5; half.inputs[2].default_value = .5
ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.interpolation = 'CONSTANT'
ramp.color_ramp.elements[0].color = (.5, .46, .62, 1)
ramp.color_ramp.elements[1].position = .55
mid = ramp.color_ramp.elements.new(.3); mid.color = (.78, .74, .83, 1)
mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
emit, end = n.new('ShaderNodeEmission'), n.new('ShaderNodeOutputMaterial')
l.new(geo.outputs['Normal'], dot.inputs[0]); l.new(dot.outputs['Value'], half.inputs[0]); l.new(half.outputs[0], ramp.inputs[0])
l.new(col.outputs[0], mul.inputs[6]); l.new(ramp.outputs[0], mul.inputs[7]); l.new(mul.outputs[2], emit.inputs[0]); l.new(emit.outputs[0], end.inputs[0])

line, n, l = material('line')
geo, mix, clear_, ink, end = [n.new('ShaderNode' + k) for k in ('NewGeometry', 'MixShader', 'BsdfTransparent', 'Emission', 'OutputMaterial')]
ink.inputs[0].default_value = (.009, .005, .018, 1)
l.new(geo.outputs['Backfacing'], mix.inputs[0]); l.new(clear_.outputs[0], mix.inputs[1]); l.new(ink.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], end.inputs[0])

right = V((-(center[1] - eye[1]), center[0] - eye[0], 0)).normalized() * -1


def load(name, rev, at):
    path = ROOT / 'runtime' / name / rev / (name + '.fbx')
    if not path.exists():
        path = ROOT / 'runtime' / name / 'v1' / (name + '.fbx')
    old = set(sc.objects)
    bpy.ops.import_scene.fbx(filepath=str(path), colors_type='SRGB')
    new = [o for o in sc.objects if o not in old]
    sc.frame_set(int(os.environ.get('FRAME', 1)))
    bpy.context.view_layer.update()
    for o, pose in [(o, o.matrix_world.copy()) for o in new]:
        o.animation_data_clear()
        o.parent = None
        pose.translation += V(at)
        o.matrix_world = pose
    bpy.context.view_layer.update()
    for o in [o for o in new if o.type == 'MESH']:
        o.data.materials.clear(); o.data.materials.append(toon)
        hull = o.copy(); hull.data = o.data.copy(); sc.collection.objects.link(hull)
        for v, nrm in zip(hull.data.vertices, [v.normal.copy() for v in o.data.vertices]):
            scale = o.matrix_world.to_scale()
            v.co += nrm * .009 / abs(scale.x)
        hull.data.materials.clear(); hull.data.materials.append(line)


for i, rev in enumerate(revs):
    at = right * (i - (len(revs) - 1) / 2) * size * .9
    for name, p in zip(rig, ((0, 0, 0), (0, 0, 0), (0, .16, 1.57), (0, .105, 1.325))):
        load(name, rev.split('-')[0], at + V(p)) if not (rev.endswith('-bare') and name[:4] in ('head', 'neck')) else None

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam); sc.camera = cam
cam.location = V(center) + V(eye)
cam.rotation_euler = (-V(eye)).to_track_quat('-Z', 'Y').to_euler()
cam.data.type = 'ORTHO'
cam.data.ortho_scale = size * max(1, len(revs) * .9 + .05)
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.2, .19, .36, 1)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False
sc.render.resolution_y = 900; sc.render.resolution_x = int(900 * max(1, len(revs) * .9 + .05))
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
