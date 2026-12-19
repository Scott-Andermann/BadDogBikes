import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
from bikes_a import bike


def build(k):
    bike('furnace', 'FFA45E', 'FF4823')


if __name__ == '__main__':
    kit.single(__file__, build, changes=["hot deep rims","finned seat tube"])
