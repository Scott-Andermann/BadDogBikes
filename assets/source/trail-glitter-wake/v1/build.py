import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
import trails


def build(k):
    trails.build(k, 'glitter-wake')


if __name__ == '__main__':
    kit.single(__file__, build, changes=['glitter-wake rear-wheel wake'])
