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
    # Crit's street after dark: blue-hour's air and ground, with the concept art's moon, clouds and far city.
    'race-night': {
        'sky': {
            'bands': ((-34, '24223E'), (-1, '5364BA'), (6, '434DA6'), (19, '30377B'), (38, '1E2352'), (90, '151935')),
            'disc': (108, 15.5, 2.8, 'F5F0FA'),
            'crescent': '434DA6',  # the sky behind the moon, which bites it into a sickle
            'stars': ('ACB9DD', 'C5CCED', '879CC5'),
            'clouds': ('5A55B4', '46439A'),
            # Far to near: color, how many, lowest and highest top in degrees, share with a ring, window color.
            'towers': (('5260BA', 40, 5, 17, .3, None), ('3B479C', 46, 2.5, 10, .15, '8F86D8')),
        },
        'ground': ('221C36', '24223B', '25223A', '29233C', '26263F'),
        'edge': 'A072CB', 'bank': '21223D', 'lane': '706286', 'joint': '3F385E', 'grid': '35407E',
        'pillar': '585175', 'start': '62E6F2', 'finish': 'CA9FF3',
        'beside': 'nothing', 'farther': 'buildings',  # Unity's lantern railing stands where lamps would
    },
    'rainforest': {
        'sky': {
            'bands': ((-34, '459588'), (2, '68BFB1'), (12, '8EE6BE'), (32, 'B7EEA4'), (90, 'FFF3AC')),
            'headlands': (('51AE98', 24, 6, 15), ('388F7A', 32, 3, 9)),
        },
        'ground': ('104D40', '115342', '135744', '13513E', '115043'),
        'edge': '49E5F5', 'lit_edge': True, 'bank': '203848', 'lane': '486E82', 'joint': '463F68',
        'pillar': '374650', 'start': '62E6F2', 'finish': 'CA9FF3',
        'beside': 'nothing', 'farther': 'giants',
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
    'low-tide': {
        'sky': {
            # Unity draws these brighter. The band at the horizon is the haze the sea and land fade into (RaceTheme),
            # and the blue overhead is deep enough to set off white text.
            'bands': ((-34, 'D7BFB0'), (1.2, 'DFBE9F'), (3.6, 'DBCEB3'), (6, 'C1D2CF'), (8.5, '9BC4D0'), (11.5, '75AECD'),
                      (15.5, '5493C0'), (22, '3F7DB0'), (33, '30659A'), (52, '254F82'), (90, '1E436E')),
            'disc': (340, 5.5, 2.4, 'FFF0C4'),  # a small low sun, ahead over the water
            'halo': 'E2C9A6',
            'headlands': (('A6B9BC', 9, .9, 2.4), ('83A39C', 6, .5, 1.5)),  # far to near
            'clouds': ('DEDCDA', 'BDC0CC'),
        },
        'ground': ('4E9A58', '56A25C', '489254', '5CA85E'),
        'sea': {
            'water': ('2A8798', '2C8D9C', '278092'), 'ripple': '7CC4C4', 'foam': 'E2F0EA',
            'sand': ('E2C28E', 'DAB883'), 'rock': ('9A7E7A', 'B39684', '83686E', 'A68A7E'), 'slope': '6E8C52',
        },
        'edge': 'F4EEDC', 'bank': '54485A', 'lane': 'E8D69C', 'joint': '463F68',
        'pillar': 'E6E2D8', 'start': '35B8C8', 'finish': 'F0708E',
        'beside': 'tufts', 'farther': 'coast',
    },
    'hothouse': {
        'sky': {
            # Near-black green. The band at the horizon is the haze Unity fogs the jungle into (RaceTheme).
            'bands': ((-34, '06130F'), (-8, '0A201A'), (-3, '10302A'), (2.5, '12332D'), (5, '102D29'), (8, '0E2825'),
                      (12, '0C2221'), (17, '0A1C1D'), (24, '081619'), (34, '061114'), (50, '040D11'), (90, '03090D')),
            # A red glow behind the volcano: azimuth, elevation, half width, half height (degrees), color and strength.
            'glow': (-8, 8, 62, 30, '7A2420', .85),
            'stars': ('9FC9BC', 'DDF5EA', '6F9C92'),
            # The big cone on the horizon: azimuth, the height of its rim, lit and shaded rock, lava and its hot middle.
            'volcano': {'azimuth': -8, 'peak': 19, 'rock': ('37202C', '251522'), 'lava': ('F0602C', 'FFC24A'),
                        'smoke': ('5E2A2A', '45232A', '2E1E24')},
            'headlands': (('0C261F', 17, 1.2, 3.4), ('081C17', 14, .4, 2.2)),  # the jungle's canopy, far to near
        },
        'ground': ('1F5C40', '23664A', '1B5138', '286E4B'),
        # Higher up the ground darkens and turns to rock: from this share of the climb, these colors.
        'summit': ((.45, ('1C4C39', '204F3A', '184333', '245540')), (.72, ('2E4238', '34403A', '293A33', '3D4038')),
                   (.86, ('4A3B46', '54424A', '41353F', '5C4548'))),
        'blend': True,  # the laps of a spiral lie far apart in height: slope the ground from one to the next
        'cliffs': ('2C6A48', '183A2C', '132E24'),
        'edge': '4FF0B4', 'lit_edge': True, 'bank': '122A22', 'lane': '3F9A82', 'joint': '463F68',
        'pillar': '4C5E54', 'start': '62E6F2', 'finish': 'FF9A3C',
        'beside': 'lava_rocks', 'farther': 'jungle',
    },
}

# A scenery settings file's `theme`: the look it takes, and what stands `farther` out, the one thing a theme can change in it.
THEMES = {
    'woods': ('blue-hour', {}),
    'rainforest': ('rainforest', {}),
    'race-night': ('race-night', {}),
    'drive-in': ('drive-in', {}),
    'low-tide': ('low-tide', {}),
    'hothouse': ('hothouse', {}),
}
# Themes whose settings have to say which side of the road the `sea` is on, and the sides there are. No others may.
SEA_THEMES = ('low-tide',)
SEA_SIDES = ('left', 'right')
DEFAULT = 'blue-hour'  # the look of a Route with no settings file
