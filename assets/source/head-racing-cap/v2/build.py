import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
import prize_heads as heads


def build(k):
    heads.racing_cap()


if __name__ == '__main__':
    kit.single(__file__, build, changes=['Flipped coral peak and cream racing stripe'])
