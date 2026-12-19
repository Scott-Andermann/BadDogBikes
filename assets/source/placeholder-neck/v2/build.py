from pathlib import Path
import runpy

folder = Path(__file__).resolve().parent
models = runpy.run_path(str(folder.parents[1] / 'riders/v2/models.py'))
models['single'](folder.parent.name)
