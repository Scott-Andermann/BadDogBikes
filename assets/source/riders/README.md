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
| `socket_head` | (0, .16, 1.57): the center of the skull, an ellipsoid of radii (.25, .225, .235) |
| `socket_neck` | (0, .105, 1.325): neck tube radius about .12 |
| `socket_trail` | (0, -.93, .33), behind the rear wheel |

Head and Neck parts are modeled around their own origin, which lands on the socket.

## Nodes Unity looks for

- Bike empties: `saddle`, `bars`, `crank_center`, `wheel_front`, `wheel_rear`, `socket_trail`. Wheel meshes are named `<something> wheel` with their origin at the hub; Unity spins them. `Crank arms` and `Pedal` objects carry the 25-frame `crank` action.
- Dog empties: `socket_head`, `socket_neck`, `seat_anchor`, `paw_left`, `paw_right`. The legs carry the 25-frame `pedal` action.
- Dog meshes from v4 on are separate, unkeyed nodes with their origin at the joint: `Head` (parent of `socket_head`, `Jaw`, `Ear L`, `Ear R`), `Tail`, `Arm L`, `Arm R`. Unity poses these for idle life and signature moves (`SignatureMoves.cs`). L is -X.

## Look

Smooth shading and vertex colors only. Give each part one recognizable feature at 60 px. Triangle budgets are 14,000 per Dog, 4,000 per Head or Neck and 5,000 per Bike.

## Smooth builds

Copy the import setup and main guard below into each revision. The loader calls `build(k)` for previews. Keep export inside the guard. Use six-digit hex colors without a leading hash.

### Head example

Model around local zero. This example sits on top of the skull. Check brim clearance against eyes and ears on both breeds.

```python
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s

def build(k):
    s.ball((0, 0, .19), (.21, .19, .105), s.CORAL)
    s.loop(.205, .185, .17, .023, .012, s.GOLD)
    s.ball((0, .195, .165), (.17, .115, .016), s.CREAM)

if __name__ == '__main__':
    s.single(__file__, build, changes=['Coral dome with a gold band'])
```

### Dog workflow

Start with `../dog-greyhound/v4/build.py`. Keep the same skull at socket_head and neck at socket_neck on every Dog so all accessories fit. Use `skull` and `neck` unchanged. Vary muzzle, ears, body, coat and tail.

1. Fuse the torso with the neck, add the bib and finish Body. Start the tail inside the rump and call `joint('Tail', TAIL)`.
2. Build the skull, cheeks and muzzle. Use `mouth_surface` before placing the smile, then add eyes, nose and brows. Save the object returned by `finish_head()`.
3. Add beard details before `jaw(head)`. Build and finish each ear separately, including its fur. Keep ear roots inside the skull. Every finish consumes all loose meshes.
4. Call `arms(coat, lit)` and `legs(coat, lit, False)`. Check the entire pose sheet and a fit with gear before shipping.

### Surfaces and hats

- Unity draws only the outside of a surface, but Blender's renders show both sides. Close any sheet that can be seen from behind. `mesh` turns open shells the right way out, but it can't fix rings that fold through each other: sweep a bend with `tube`.
- Make hats full and round, with the ears coming through them. A hat cut away around the ears looks like a strap from behind.

### Shared coats and hats

`rider_coats.py`, `heavy_dogs.py` and `compact_dogs.py` hold parts shared by Dogs of a similar build. `prize_heads.py` builds the ten hats from the first catalog; `millinery.py` has the crown, brim, peak and band for the newer ten.

### Helper reference

- `mesh(verts, faces, color)` welds coincident vertices, turns every piece to face outward and shades smoothly.
- `rgb(hex)` converts a palette color to an RGB vector.
- `paint(obj, color)` adds vertex colors from a hex string or position function.
- `ball(center, radii, color, n, r, rot)` makes a rotated ellipsoid with n segments and r rings.
- `spline(points, n)` interpolates a path over n intervals.
- `tube(points, color, n, k, flat, side, cap)` sweeps k-sided rings along (x, y, z, radius) controls.
- `lock(root, direction, normal, length, width, color, lift)` sweeps a tapered fur tuft.
- `skin(parts, color, voxel, tris, smooth)` fuses meshes and reduces them toward a triangle target.
- `surface(*objects)` returns a ray query taking origin and outward direction, yielding point and normal or None.
- `sheet(point, nu, nv, color, under, thick)` builds a closed two-tone cloth from a unit-square mapping.
- `lathe(origin, axis, profile, color, n, squash)` revolves radius-height pairs around an axis.
- `loop(rx, ry, z, width, thick, color, ...)` draws an elliptical strap or partial arc.
- `join(parts, name)` combines specified meshes without marking them finished.
- `loose()` lists unfinished meshes.
- `finish(name)` combines loose meshes and marks the result finished.
- `empty(name, position)` creates a socket.
- `joint(name, pivot, parent)` finishes loose meshes at a rest-space pivot with optional parent.
- `skull(coat)` creates the standard skull for fusion with cheeks.
- `neck(coat)` creates the standard neck overlapping the skull.
- `eye(side)` adds a forward-looking eye with a catchlight.
- `mouth_surface(muzzle)` shapes the lower lip and returns a ray query.
- `smirk(face, side, y0, y1, z0, dip)` projects a smile onto the muzzle.
- `finish_head()` creates the Head pivot and fixed sockets and returns Head.
- `jaw(head, end, width, color)` builds the chin, mouth lining and tongue and finishes Jaw.
- `ear(points, side, coat, inner, n)` sweeps a lined ear using a width direction vector.
- `finish_ear(head, side, pivot, coat)` rounds the root and parents the ear to Head.
- `elbow(side)` locates the elbow for a custom sleeve.
- `arm(side, coat, lit, shaggy)` adds a forearm, gripping fingers and paw marker.
- `arms(coat, lit, shaggy, radius)` builds both complete articulated arms.
- `pedal(side, frame)` returns the crank target for side -1 or +1.
- `key(obj, frame)` records location, rotation and scale in the current action.
- `legs(coat, lit, shaggy)` makes and animates both legs.
- `single(file, build, changes)` delegates export, metadata and thumbnail rendering to kit.

### Preview commands

Run from the repository root with B set as above. Preview commands resolve the highest numeric revision for each ID. The pose columns show rest, head up with jaw open, head down with yaw, and opposite yaw with raised arm. Ears and tail turn both ways in the middle columns.

```sh
K=assets/source/riders/kit.py
"$B" -b --factory-startup -P assets/source/dog-terrier/v4/build.py
"$B" -b --factory-startup -P "$K" -- thumb dog-terrier head-visor-cap neck-bell-collar
"$B" -b --factory-startup -P "$K" -- fit /tmp/fit.png dog-terrier,bike-coral-bmx,head-visor-cap,neck-red-bandana dog-greyhound,bike-paper-fixie,head-neon-goggles,neck-bell-collar
"$B" -b --factory-startup -P "$K" -- pose /tmp/pose.png dog-terrier dog-greyhound
```
