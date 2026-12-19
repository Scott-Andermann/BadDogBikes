# Rig parts: how to build one

`kit.py` holds the shared Blender helpers. Each part is one `assets/source/<asset-id>/<revision>/build.py`:

```python
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit

def build(k):
    k.ring((0, 0, 0), .16, .04, k.GOLD)   # position, radius, tube width, hex color without '#'

if __name__ == '__main__':
    kit.single(__file__, build, changes=['one short phrase per signature detail'])
```

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
"$B" --background --factory-startup --python assets/source/<asset-id>/v1/build.py        # FBX, thumb.png, meta.json
"$B" --background --factory-startup --python assets/source/riders/kit.py -- fit /path/out.png dog-terrier,bike-coral-bmx,head-visor-cap,neck-bell-collar  dog-greyhound,bike-paper-fixie
```

`fit` draws whole Rigs side by side using each part's newest revision. Asset IDs are `<slot>-<catalog id>` (`src/progression/catalog.ts`).

## Coordinates

Meters, Z up, the rider faces **+Y**, X is across. Every Dog sits on every Bike with no adjustment, so these points are fixed:

| Point | Where |
| --- | --- |
| Saddle / `seat_anchor` | (0, -.24, .79) |
| Handlebar center; grips | (0, .39, 1.08); X ±.225 (the paws close around X .14–.31) |
| Crank center; pedals | (0, -.06, .35); X ±.195, radius .15 |
| Wheel centers; radius | (0, ±.59, .34) by default; .34, so tires touch Z = 0 |
| `socket_head` | (0, .16, 1.57): the center of the skull, an ellipsoid of radii (.257, .235, .245) |
| `socket_neck` | (0, .105, 1.325): neck radius about .14–.155 |
| `socket_trail` | (0, -.93, .33), behind the rear wheel |

Head and Neck parts are modeled around their own origin, which lands on the socket.

## Nodes Unity looks for

- Bike empties: `saddle`, `bars`, `crank_center`, `wheel_front`, `wheel_rear`, `socket_trail`. Wheel meshes are named `<something> wheel` with their origin at the hub; Unity spins them. `Crank arms` and `Pedal` objects carry the 25-frame `crank` action.
- Dog empties: `socket_head`, `socket_neck`, `seat_anchor`, `paw_left`, `paw_right`. The legs carry the 25-frame `pedal` action.
- Dog meshes from v3 on are separate, unkeyed nodes with their origin at the joint: `Head` (parent of `socket_head`, `Jaw`, `Ear L`, `Ear R`), `Tail`, `Arm L`, `Arm R`. Unity poses these for idle life and signature moves (`SignatureMoves.cs`). L is -X.

## Look

Low-poly flat shading with vertex colors only, no textures. Heavy simple shapes, one signature detail that reads at 60 px, light grunge (chips, tape, frayed edges). Budgets: Dog 4,500 triangles, Bike 5,000, Head or Neck 1,200.
