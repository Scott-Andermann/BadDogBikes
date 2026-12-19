import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
from bikes_a import bike


def build(k):
    bike('tour', '72B8FF', 'FFA35E')


if __name__ == '__main__':
    kit.single(__file__, build, changes=["panniers and bedroll","fenders and headlamp"])
