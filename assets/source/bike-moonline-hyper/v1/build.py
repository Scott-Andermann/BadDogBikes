import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
from bikes_b import build_bike


def build(k):
    build_bike('moon', 'AC8AFF')


if __name__ == '__main__':
    kit.single(__file__, build, changes=["Hubless neon wheels","Crescent chassis"])
