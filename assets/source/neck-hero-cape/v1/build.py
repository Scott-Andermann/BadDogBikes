from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
import necks


def build(k):
    necks.cape()


if __name__ == '__main__':
    kit.single(__file__, build, changes=['scalloped torn hem and round clasp'])
