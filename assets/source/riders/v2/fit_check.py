from pathlib import Path
import runpy
m=runpy.run_path(str(Path(__file__).with_name('models.py')))
m['clear']()
V=m['V']
for row in range(2):
    for col in range(3):
        alt=(row+col)%2
        offset=V((3.4,-5,0)).normalized()*(col-1)*2.25+V((0,0,2.31*(.5-row)))
        for i,p in [(row,(0,0,0)),(2+col,(0,0,0)),(5+alt,m['head']),(7+alt,m['neck'])]:
            for o in m['build'](i):
                o.animation_data_clear()
                o.location+=offset+V(p)
m['render'](Path(__file__).with_name('fit-check.png'),(0,0,1),6.84,True)
m['clear']()
for i,p in [(0,(0,0,0)),(2,(0,0,0)),(5,m['head']),(7,m['neck'])]:
    for o in m['build'](i):
        o.animation_data_clear()
        o.location+=V(p)
m['render'](Path(__file__).with_name('closeup.png'),(0,0,1),2.24)
