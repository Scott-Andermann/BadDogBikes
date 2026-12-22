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
    'drive-in': {
        'sky': {
            # The band at the horizon is the haze Unity fogs the ground into (RaceTheme); below it is desert floor.
            'bands': ((-34, '7C322E'), (-7, '93403A'), (-3.5, 'AE5045'), (-1.6, 'C8624C'), (2.2, 'E57A4E'),
                      (4, 'EB7A52'), (6, 'EC725A'), (8, 'E56961'), (10, 'D55C6C'), (12.5, 'BE4C76'),
                      (15, 'A84279'), (18, '933A7C'), (22, '7C337A'), (26, '6A2E76'), (30, '572870'),
                      (36, '452264'), (44, '351C55'), (56, '2A1748'), (90, '221440')),
            'disc': (6, 6.5, 8.5, 'F2C07A'),
            'stripes': ((5.0, .75, 'E06A5C'), (2.9, .55, 'DC6258'), (7.0, .4, 'E57262')),  # elevation, height, color
            'stars': ('B9A6D6', 'D8C8EE', '8F7BB8'),
            'starsFrom': 34,
            # Far mesas: color, how many, lowest and highest top in degrees. Listed far to near.
            'ridges': (('9A3F6C', 11, 1.8, 4.6), ('6E2A57', 9, .8, 3.2)),
        },
        'ground': ('86403A', '8E4539', '964A3A', '813C3A', '9C5039'),
        'cliffs': ('A2483F', '7A3042', '69283E'),  # the edge of the ground: its lip, then the face in two tones
        'edge': 'E9B384', 'bank': '5E2C36', 'lane': 'C79A72', 'joint': '463F68',
        'pillar': '6A3552', 'start': '62E6F2', 'finish': 'F477DC',
        'beside': 'boulders', 'farther': 'desert',
    },
}

# A scenery settings file's `theme`: the look it takes, and what stands `farther` out, the one thing a theme can change in it.
THEMES = {
    'woods': ('blue-hour', {}),
    'race-night': ('blue-hour', {'farther': 'buildings'}),
    'drive-in': ('drive-in', {}),
}
DEFAULT = 'blue-hour'  # the look of a Route with no settings file
