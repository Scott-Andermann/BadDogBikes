import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kit

looks = json.loads((kit.SOURCE.parents[1] / 'src/race/bosses.json').read_text())
for look in looks.values():
    kit.m.clear()
    dog = look['dog']
    for obj in kit.make('dog-' + dog):
        obj.hide_render = obj.name.split('.')[0] not in ('Head', 'Jaw', 'Ear L', 'Ear R')
    for obj in kit.make('head-' + look['head']):
        if obj.parent is None:
            obj.location += kit.V(kit.HEAD)
    kit._studio(kit.RUNTIME / 'boss-portraits/v1' / (dog + '.png'),
                (0, .19, 1.70), 1.03 if dog == "whippet" else .91, (192, 192), True, (2, 6, .7))
