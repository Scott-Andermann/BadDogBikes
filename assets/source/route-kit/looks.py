"""The looks a Route's model can take, and which one each scenery theme asks for. No Blender needed."""

LOOKS = {
    'blue-hour': {
        'sky': {
            'bands': ((-34, '24223E'), (-1, '5364BA'), (6, '434DA6'), (19, '30377B'), (38, '1E2352'), (90, '151935')),
            'disc': (108, 19, 3.6, 'D7D9EC'),  # azimuth, elevation and radius in degrees, color
            'stars': ('ACB9DD', 'C5CCED', '879CC5'),
        },
        'ground': ('221C36', '24223B', '25223A', '29233C', '26263F'),
        # The asphalt is dark in every look, so it isn't here.
        'edge': 'A072CB', 'bank': '21223D', 'lane': '706286', 'joint': '3F385E',
        'pillar': '585175', 'start': '62E6F2', 'finish': 'CA9FF3',  # the gates
        'beside': 'lamps', 'farther': 'pines',  # each names the RouteWorld method that builds it
    },
}

# A scenery settings file's `theme`: the look it takes, and anything it changes in it.
THEMES = {
    'woods': ('blue-hour', {}),
    'race-night': ('blue-hour', {'farther': 'buildings'}),
}
DEFAULT = 'blue-hour'  # the look of a Route with no settings file
