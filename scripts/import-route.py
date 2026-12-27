#!/usr/bin/env python3
"""Build and register a start-to-finish Route from a local GPX file."""
import argparse
from contextlib import contextmanager
import fcntl
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'assets/source'
RUNTIME = ROOT / 'assets/runtime'
KIT = SOURCE / 'route-kit'
REGISTRY = RUNTIME / 'routes.json'
SCENERY = ROOT / 'assets/scenery'
GENERATED = ROOT / 'src/race/routes.generated.ts'
REVISION = 'v1'
STEP_METERS = 10
MOST_TRAVEL_SCALE = 4

sys.dont_write_bytecode = True
sys.path.insert(0, str(KIT))
from looks import DEFAULT, SEA_SIDES, SEA_THEMES, THEMES
from route_geometry import MAX_KM, NARROWEST, WIDTH, RouteError, clean_line, read_gpx, slopes, trainer_problems
from speed_traps import find_traps, place_line


def write_json(path, value, *, pretty=True):
    path.write_text(json.dumps(value, indent=2 if pretty else None, ensure_ascii=False) + '\n', encoding='utf-8')


def route_id(name):
    ascii_name = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
    slug = re.sub(r'[^a-z0-9]+', '-', ascii_name.lower()).strip('-')
    if not slug:
        raise RouteError('Choose a route name that contains a letter or a digit.')
    if len(slug) > 90:
        raise RouteError('Choose a shorter route name.')
    return f'route-{slug}'


def write_catalog(stage, routes):
    write_json(stage / REGISTRY.name, routes)
    imports = ['// Written by scripts/import-route.py']
    bindings = []
    for index, route in enumerate(routes):
        binding = f'route{index}'
        for name, file in ((binding, 'layout'), (f'line{index}', 'racing-line')):
            path = json.dumps(f"../../assets/runtime/{route['folder']}/{file}.json")
            imports.append(f'import {name} from {path}')
        bindings.append(binding)
    lines = ', '.join(f"{json.dumps(route['id'])}: line{index}" for index, route in enumerate(routes))
    imports.append(f"\nexport const routeLayouts = [{', '.join(bindings)}]")
    imports.append(f'export const routeLines = {{ {lines} }}\n' if routes else 'export const routeLines = {}\n')
    (stage / GENERATED.name).write_text('\n'.join(imports), encoding='utf-8')


@contextmanager
def catalog_lock():
    fd = os.open(RUNTIME, os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def install(stage, items):
    """Move staged outputs into place and restore the old versions on failure."""
    backups = []
    installed = []
    try:
        for index, (new, destination) in enumerate(items):
            if destination.exists():
                backup = stage / f'backup-{index}'
                destination.rename(backup)
                backups.append((backup, destination))
            if new is not None:
                new.rename(destination)
                installed.append(destination)
    except (OSError, KeyboardInterrupt):
        for index, destination in enumerate(reversed(installed)):
            destination.rename(stage / f'rollback-{index}')
        for backup, destination in reversed(backups):
            backup.rename(destination)
        raise


def travel_scale(identifier):
    """Meters of road ridden past for each meter the rider rides, from the Route's scenery settings."""
    path = SCENERY / f'{identifier}.json'
    try:
        settings = json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:
        return 1
    scale = settings.get('travelScale', 1)
    if type(scale) not in (int, float) or not 1 <= scale <= MOST_TRAVEL_SCALE:
        raise RouteError(f'{path.relative_to(ROOT).as_posix()} has a "travelScale", which has to be a number from 1 to {MOST_TRAVEL_SCALE}.')
    return scale


def look_for(identifier):
    """The look the Route's scenery settings ask for, as keys of route.json. Settings that can't be used stop the import."""
    path = SCENERY / f'{identifier}.json'
    named = path.relative_to(ROOT).as_posix()
    try:
        settings = json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:
        return {'theme': DEFAULT}
    except (OSError, ValueError):
        raise RouteError(f'{named} could not be read as JSON.') from None
    theme = settings.get('theme') if isinstance(settings, dict) else None
    if not isinstance(theme, str) or theme not in THEMES:
        raise RouteError(f'{named} needs a "theme" that is one of: {", ".join(THEMES)}.')
    look, changes = THEMES[theme]
    if theme in SEA_THEMES:
        if settings.get('sea') not in SEA_SIDES:
            raise RouteError(f'{named} needs "sea": "left" or "right", the side of the road the water is on.')
        changes = {**changes, 'sea': settings['sea']}
    elif 'sea' in settings:
        raise RouteError(f'{named} has a "sea", which only these themes take: {", ".join(SEA_THEMES)}.')
    return {'theme': look, **changes}


def read_catalog():
    return json.loads(REGISTRY.read_text(encoding='utf-8')) if REGISTRY.exists() else []


def remove_route(identifier):
    if not re.fullmatch(r'route-[a-z0-9]+(?:-[a-z0-9]+)*', identifier):
        raise RouteError('Pass the route ID shown in assets/runtime/routes.json.')
    with catalog_lock(), TemporaryDirectory(prefix='.route-import-', dir=ROOT) as tmp:
        catalog = read_catalog()
        keep = [route for route in catalog if route['id'] != identifier]
        if len(keep) == len(catalog):
            raise RouteError(f'{identifier} is not in the route catalog.')
        stage = Path(tmp)
        write_catalog(stage, keep)
        install(stage, [(None, SOURCE / identifier), (None, RUNTIME / identifier), (None, SCENERY / f'{identifier}.json'),
                        (stage / REGISTRY.name, REGISTRY), (stage / GENERATED.name, GENERATED)])
    print(f'Removed {identifier}. Sync Unity to remove its copy.')


def stage_build(identifier, name, line, traps, width, look, scale, stage):
    source = stage / 'source' / REVISION
    runtime = stage / 'runtime' / REVISION
    source.mkdir(parents=True)
    runtime.mkdir(parents=True)
    write_json(source / 'route.json', {
        'id': identifier, 'name': name, **look, 'loop': line.loop, 'lengthMeters': line.length, 'widthMeters': width,
        'points': line.points, 'stations': line.stations, 'drawn': line.drawn, 'traps': traps,
    }, pretty=False)
    write_json(runtime / 'layout.json', {
        'id': identifier, 'name': name, 'loop': line.loop, 'lengthMeters': line.length, 'climbMeters': line.climb,
        'stepMeters': STEP_METERS, 'slopes': slopes(line, STEP_METERS),
        'traps': [{k: v for k, v in trap.items() if k != 'side'} for trap in traps],
        **({'travelScale': scale} if scale != 1 else {}),
    })
    write_json(runtime / 'racing-line.json', {
        'closed': line.loop, 'theme': look['theme'], 'lengthMeters': line.length, 'widthMeters': width,
        'points': line.points[:-1] if line.loop else line.points,  # Unity joins a closed path's ends itself
        'shortcuts': [],
    }, pretty=False)
    blender = os.environ.get('BLENDER') or shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender'
    try:
        output = subprocess.run(
            [blender, '--background', '--factory-startup', '--python-exit-code', '1',
             '--python', str(KIT / 'build_route.py'), '--', str(source), str(runtime)],
            check=False, capture_output=True, text=True, errors='replace',
        )
    except FileNotFoundError:
        raise RouteError('Blender could not be found. Set BLENDER to the path of its executable.') from None
    if output.returncode:
        detail = next((line.removeprefix('ROUTE BUILD: ') for line in output.stderr.splitlines()
                       if line.startswith('ROUTE BUILD: ')), 'Check that Blender can run in background mode.')
        raise RouteError(f'Blender could not build the route. {detail}')
    outputs = [source / name for name in ('meta.json', 'preview.png', 'profile.png')]
    outputs += [runtime / name for name in ('track.fbx', 'sky.fbx')]
    if not all(path.is_file() and path.stat().st_size for path in outputs):
        raise RouteError('Blender did not produce all of the route files.')


def import_route(args):
    name = args.name.strip()
    identifier = route_id(name)
    if not NARROWEST <= args.width <= WIDTH:
        raise RouteError(f'--width has to be between {NARROWEST:g} and {WIDTH:g} meters.')
    look = look_for(identifier)
    scale = travel_scale(identifier)
    line = clean_line(read_gpx(args.file), args.from_km, args.to_km, args.width)
    if line.length > MAX_KM * 1000:
        raise RouteError(f'The cleaned route exceeds the {MAX_KM} km limit. Trim it with --from-km and --to-km.')
    line = place_line(line, scale)
    traps = find_traps(line, scale)
    steepest = max(abs(slope) for slope in slopes(line, 2))
    grade = steepest / math.sqrt(max(1 - steepest ** 2, 1e-9))
    print(f'{name} · {line.length / 1000:.2f} km{" loop" if line.loop else ""} · {line.climb:.0f} m climb · {grade:.0%} steepest grade · {len(traps)} Speed Traps')
    for trap in traps:
        print(f"  {trap['cornerMeters'] / 1000:.2f} km · {trap['targetKmh']} km/h")
    for warning in line.warnings:
        print(f'Warning: {warning}')
    for problem in trainer_problems(line):
        print(f'Warning: too steep for a trainer: {problem}.')
    if args.check:
        return
    folder = f'{identifier}/{REVISION}'
    with catalog_lock(), TemporaryDirectory(prefix='.route-import-', dir=ROOT) as tmp:
        catalog = read_catalog()
        registered = any(route['id'] == identifier for route in catalog)
        if not args.replace and (registered or (SOURCE / identifier).exists() or (RUNTIME / identifier).exists()):
            raise RouteError(f'{identifier} already exists. Choose another name or pass --replace.')
        stage = Path(tmp)
        stage_build(identifier, name, line, traps, args.width, look, scale, stage)
        entry = {'id': identifier, 'name': name, 'folder': folder, 'theme': look['theme']}
        catalog = [entry if route['id'] == identifier else route for route in catalog]
        if not registered:
            catalog.append(entry)
        write_catalog(stage, catalog)
        install(stage, [(stage / 'source', SOURCE / identifier), (stage / 'runtime', RUNTIME / identifier),
                        (stage / REGISTRY.name, REGISTRY), (stage / GENERATED.name, GENERATED)])
    print(f'Built {identifier}. Sync Unity to add the track to the race scene.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', nargs='?', type=Path, help='GPX track or route with elevation')
    parser.add_argument('--name')
    parser.add_argument('--from-km', type=float)
    parser.add_argument('--to-km', type=float)
    parser.add_argument('--width', type=float, default=WIDTH, help='meters across the road (default %(default)g); about 1 per bike')
    parser.add_argument('--replace', action='store_true')
    parser.add_argument('--check', action='store_true', help='validate and report without building')
    parser.add_argument('--remove', metavar='ROUTE_ID', help='delete this route from the catalog and remove its built files')
    args = parser.parse_args()
    try:
        if args.remove is not None:
            if any((args.file, args.name is not None, args.from_km is not None, args.to_km is not None,
                    args.replace, args.check)):
                raise RouteError('Use --remove on its own with a route ID.')
            remove_route(args.remove)
        elif args.file is None or args.name is None:
            raise RouteError('Pass a GPX file and --name, or use --help for options.')
        else:
            import_route(args)
    except (RouteError, OSError, json.JSONDecodeError) as error:
        message = str(error) if isinstance(error, RouteError) else 'The route files could not be read or written.'
        print(message, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print('Route import stopped.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
