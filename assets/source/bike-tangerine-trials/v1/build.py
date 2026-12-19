import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
from bikes_a import bike


def build(k):
    bike('trials', 'FFA45E', 'FF5C24')


if __name__ == '__main__':
    kit.single(__file__, build, changes=["citrus rims","block tread","low bent frame"])
