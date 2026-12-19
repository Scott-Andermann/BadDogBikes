import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
import dogs


def build(k):
    dogs.build(k, 'husky')


if __name__ == '__main__':
    kit.single(__file__, build, changes=['articulated riding pose', 'curled plume and mismatched eyes'])
