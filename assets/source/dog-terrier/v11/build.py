"""Fit the v9 Terrier to the small-breed riding proportions."""
import sys
from pathlib import Path

from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit

terrier = kit._load(Path(__file__).resolve().parents[1] / 'v9/build.py', 'terrier_v9')
SIZE = .80
SEAT = Vector(kit.SEAT)


def fit_arm(arm):
    shoulder = arm.location.copy()
    arm.location = SEAT + SIZE * (shoulder - SEAT)
    for vertex in arm.data.vertices:
        # Blend from the smaller shoulder to a full-size grip at the wrist.
        t = max(0, min(1, (vertex.co.y + shoulder.y - .07) / .26))
        reach = t * t * (3 - 2 * t)
        vertex.co = (vertex.co * SIZE).lerp(vertex.co + shoulder - arm.location, reach)
    arm.data.update()


def build(k):
    before = k.objects()
    terrier.build(k)
    for obj in k.objects() - before:
        name = obj.name.split('.')[0]
        if name in ('Haunch', 'Shin'):
            # Keep the crank-keyed axis at its authored length.
            obj.data.transform(Matrix.Diagonal((SIZE, SIZE, 1, 1)))
            if name == 'Haunch':
                # Ease the thigh into the narrower pelvis without moving the knee.
                for vertex in obj.data.vertices:
                    blend = max(0, min(1, 1 - vertex.co.z / .28))
                    vertex.co.x -= obj.location.x * (1 - SIZE) * blend
                obj.data.update()
        elif name in ('Foot', 'paw_left', 'paw_right', 'seat_anchor'):
            continue
        elif name in ('Arm L', 'Arm R'):
            fit_arm(obj)
        else:
            pivot = Vector() if obj.parent else SEAT
            obj.location = pivot + SIZE * (obj.location - pivot)
            if obj.type == 'MESH':
                obj.data.transform(Matrix.Scale(SIZE, 4))
            else:
                obj.scale *= SIZE


if __name__ == '__main__':
    kit.single(__file__, build, changes=['Compact Terrier at 80% of v9 above the saddle with fixed grip, saddle and pedal contacts'],
               rim_tint=(.76, .66, .68), provenance='Blender size adjustment of Terrier v9')
