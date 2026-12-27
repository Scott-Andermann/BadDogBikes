"""Draws the seven made-up tracks of docs/superpowers/specs/2026-12-22-tracks-and-environments-design.md as GPX files.
No real place or ride is in here.

    python3 assets/source/route-kit/make_concept_routes.py <new folder>
"""
import math
from pathlib import Path
import sys

LIGHTHOUSE_SCALE = 1.03766  # as long as the importer's 20 km limit allows


def along(points):
    """Distance from the first point to each point."""
    out = [0]
    for a, b in zip(points, points[1:]):
        out.append(out[-1] + math.dist(a, b))
    return out


def lift(points, heights):
    """Adds height to flat points. `heights` holds (share of the way round, meters)."""
    def at(share):
        for (a, low), (b, high) in zip(heights, heights[1:]):
            if share <= b:
                return low + (high - low) * ((share - a) / (b - a))
        return heights[-1][1]
    stations = along(points)
    return [(x, y, at(s / stations[-1])) for (x, y), s in zip(points, stations)]


def loop(corners, scale=1, steps=24):
    """A closed Catmull-Rom curve through `corners`."""
    corners = [(x * scale, y * scale) for x, y in corners]
    out = []
    for i in range(len(corners)):
        near = [corners[(i + k) % len(corners)] for k in (-1, 0, 1, 2)]
        for k in range(steps):
            t = k / steps
            out.append(tuple(.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3)
                             for p, q, r, s in zip(*near)))
    return out + out[:1]


class Pen:
    """Draws a road piece by piece. Turns are in degrees, counter-clockwise positive."""

    def __init__(self, start=(0, 0, 0), heading=0.0):
        self.points, self.heading = [start], heading

    def go(self, length, slope=0, turn=0):
        steps = max(1, math.ceil(length / 4))
        step, angle = length / steps, math.radians(turn) / steps
        for _ in range(steps):
            x, y, z = self.points[-1]
            way = self.heading + angle / 2
            self.points.append((x + math.cos(way) * step, y + math.sin(way) * step, z + slope * step))
            self.heading += angle

    def arc(self, radius, turn, slope=0):
        self.go(abs(math.radians(turn)) * radius, slope, turn)


def barricade():
    corners = [(0, 0), (330, -40), (640, 40), (840, -90), (1130, -60), (1260, 190), (1150, 430), (1190, 700), (960, 830), (700, 700),
               (560, 860), (300, 900), (70, 760), (120, 520), (-60, 330), (-130, 120)]
    return lift(loop(corners, 1.05), [
        (0, 6), (.12, 2), (.22, 8), (.27, 11), (.30, 31), (.345, 34), (.455, 71), (.475, 73), (.56, 50),
        (.63, 34), (.665, 34), (.705, 45), (.747, 48), (.777, 68), (.787, 69), (.83, 63), (.93, 18), (1, 6)])


def tailspin():
    corners = [(0, 0), (260, 10), (520, 30), (700, -60), (760, -250), (620, -330), (470, -240), (330, -300), (300, -470), (420, -640),
               (640, -700), (830, -800), (800, -960), (640, -960), (590, -1040), (480, -1035), (430, -930), (300, -860), (130, -900),
               (-40, -780), (-60, -560), (-190, -400), (-330, -250), (-260, -50)]
    return lift(loop(corners, .82), [
        (0, 8), (.14, 4), (.25, 10), (.35, 23), (.44, 45), (.515, 63), (.535, 63), (.58, 51), (.615, 40), (.66, 30), (.72, 22), (.80, 18), (.9, 10), (1, 8)])


def rattlesnake():
    pen = Pen(heading=math.radians(-15))
    pen.go(260)
    pen.arc(200, 40)
    pen.go(300)
    down = [(170, -50, 240), (32, 140, 330), (120, -75, 260), (30, -140, 380), (150, 80, 240), (28, 150, 320), (130, -70, 300),
            (34, -135, 340), (110, 70, 260), (30, 125, 300)]
    up = [(160, -85, 380), (90, 60, 300), (140, -70, 420), (75, 80, 260), (120, -75, 360), (90, 65, 340), (150, -60, 300)]
    rattle = [(48, 100 * side, 34) for side in (1, -1, 1, -1, 1, -1)]
    for radius, turn, straight in down + up + rattle:
        pen.arc(radius, turn)
        pen.go(straight)
    pen.go(220)
    return lift([(x, y) for x, y, _ in pen.points], [
        (0, 222), (.05, 226), (.15, 186), (.21, 170), (.33, 102), (.38, 92), (.50, 14), (.55, 4), (.60, 10), (.69, 72), (.74, 80),
        (.84, 150), (.88, 158), (.96, 212), (1, 220)])


def dog_bone():
    corners = [(0, 20), (330, 24), (400, 70), (425, 150), (500, 205), (570, 135), (560, 50), (520, 0), (560, -50), (570, -135),
               (500, -205), (425, -150), (400, -70), (330, -24), (0, -20), (-330, -24), (-400, -70), (-425, -150), (-500, -205),
               (-570, -135), (-560, -50), (-520, 0), (-560, 50), (-570, 135), (-500, 205), (-425, 150), (-400, 70), (-330, 24)]
    return lift(loop(corners, .95), [
        (0, 8), (.06, 7), (.115, 2), (.25, 1), (.385, 2), (.44, 7), (.5, 8), (.56, 7), (.615, 2), (.75, 1), (.885, 2), (.94, 7), (1, 8)])


def lighthouse_road():
    points = []
    for k in range(4201):
        t = k / 4200
        turn = 2 * math.pi * t
        y = 900 * math.sin(turn * 1.3 + .3) + 430 * math.sin(turn * 3.4) + 210 * math.sin(turn * 9 + 1) + 115 * math.sin(turn * 19.5 + .4)
        points.append((13500 * LIGHTHOUSE_SCALE * t, y * LIGHTHOUSE_SCALE))
    return lift(points, [
        (0, 6), (.035, 8), (.065, 42), (.09, 46), (.125, 10), (.17, 7), (.20, 36), (.225, 30), (.255, 66), (.28, 68), (.325, 12), (.37, 6),
        (.40, 40), (.43, 15), (.465, 60), (.49, 57), (.53, 9), (.57, 8), (.60, 48), (.62, 40), (.66, 88), (.685, 90), (.74, 14), (.79, 6),
        (.82, 34), (.845, 16), (.88, 54), (.90, 50), (.935, 12), (.95, 14), (.978, 56), (.99, 59), (.9975, 79), (1, 80)])


def caldera():
    points = []
    for k in range(1201):
        t = k / 1200
        a = 2.45 * 2 * math.pi * t - 2.2
        radius = 600 - 395 * t ** .92  # uneven spacing between laps
        radius *= 1 + .10 * math.sin(2 * a + .7) + .055 * math.sin(3 * a + 2.1)  # the mountain's own shape, shared by every lap
        radius += (26 * math.sin(5.3 * a + 1) + 15 * math.sin(8.7 * a + .3) + 9 * math.sin(13.1 * a)) * (1 - .45 * t)  # kinks that differ
        points.append((radius * math.cos(a) + 40 * t, radius * math.sin(a) * .88 - 55 * t))
    climb = lift(points, [
        (0, 0), (.08, 14), (.13, 14), (.24, 62), (.29, 58), (.41, 111), (.46, 116), (.483, 136), (.53, 140), (.62, 180), (.66, 184),
        (.70, 182), (.84, 242), (.875, 245), (.898, 265), (.94, 269), (1, 294)])
    (x0, y0, _), (x1, y1, _) = climb[-3], climb[-1]
    pen = Pen(climb[-1], math.atan2(y1 - y0, x1 - x0))  # over the rim and down into the crater
    pen.go(30, .02)
    pen.arc(26, 125, -.03)
    pen.go(60, -.10)
    pen.arc(22, -150, -.09)
    pen.go(75, -.11)
    pen.arc(22, 165, -.08)
    pen.go(80, -.05)
    return climb + pen.points[1:]


def overdrive():
    """Ridden at twice the speed (its scenery settings), so its straights are long: a braking hairpin, a 90° flick
    right, a 90° sweeper left and a long 180° back onto the main straight."""
    def draw(main, back, end):
        pen = Pen()
        pen.go(main * .55)  # the start line is a little past halfway along the main straight
        pen.arc(11, 180)
        pen.go(190)
        pen.arc(65, -90)
        pen.go(20)
        pen.arc(95, 90)
        pen.go(back)
        pen.arc(end, 180)
        pen.go(main * .45)
        return pen.points
    end = draw(0, 0, 0)[-1][1] / 2  # as wide as it takes to come back onto the main straight
    main = 578
    back = main + draw(0, 0, end)[-1][0]
    return [(x, y, 0) for x, y, _ in draw(main, back, end)]


TRACKS = {'Barricade': barricade, 'Tailspin': tailspin, 'Rattlesnake': rattlesnake, 'Dog Bone': dog_bone,
          'Lighthouse Road': lighthouse_road, 'Caldera': caldera,
          'Overdrive': overdrive}


def main():
    folder = Path(sys.argv[1])
    folder.mkdir()
    for name, draw in TRACKS.items():
        rows = '\n'.join(f'<trkpt lat="{y / 110574.28:.8f}" lon="{x / 111319.49:.8f}"><ele>{z + 20:.2f}</ele></trkpt>' for x, y, z in draw())
        (folder / f"route-{name.lower().replace(' ', '-')}.gpx").write_text(
            f'<gpx version="1.1" creator="Bad Dog Bikes"><trk><name>{name}</name><trkseg>\n{rows}\n</trkseg></trk></gpx>\n', encoding='utf-8')


if __name__ == '__main__':
    main()
