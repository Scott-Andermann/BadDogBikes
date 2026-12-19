import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
from bikes_b import build_bike


def build(k):
    build_bike('stall', 'FFA45E')


if __name__ == '__main__':
    kit.single(__file__, build, changes=["Striped canopy and lanterns","Crates and steaming pot"])
