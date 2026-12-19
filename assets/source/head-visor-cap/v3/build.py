from pathlib import Path
import runpy

folder = Path(__file__).resolve().parent
runpy.run_path(str(folder.parents[1] / 'riders/v3/models.py'))['single'](folder.parent.name)
