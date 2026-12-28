"""Split one shot, or all four, for .github/workflows/film.yml: film-plan.py <shot>

<shot> is harbour, crossing, map, tram or film, or <shot>@<a>-<b> for a few of its frames. Prints `parts=<JSON list of view:a-b>`, `range=<a>-<b>` and `name=<shot>` for $GITHUB_OUTPUT."""
import json
import re
import sys

# first frame, last frame, frames per job. At 1920x960 on a free runner a frame takes about 80 s (harbour), 2 minutes
# (crossing) or 3 (tram, 8 samples; it has 24 now), and a job 2 to 3 minutes to start.
SHOTS = {'harbour': (0, 187, 14), 'crossing': (188, 404, 16), 'map': (405, 584, 13), 'tram': (585, 599, 2)}


def plan(shot):
    m = re.fullmatch(r'(harbour|crossing|map|tram|film)(?:@(\d+)-(\d+))?', shot)
    if not m:
        sys.exit(f'{shot}: not harbour, crossing, map, tram or film, with or without @a-b')
    name, a, b = m.groups()
    first, last = (0, 599) if name == 'film' else SHOTS[name][:2]
    if a:
        first, last = max(first, int(a)), min(last, int(b))
    if first > last:
        sys.exit(f'{shot}: no such frames in this shot')
    parts = []
    for view, (s, e, size) in SHOTS.items():
        for f in range(max(s, first), min(e, last) + 1, size):
            parts.append(f'{view}:{f}-{min(f + size - 1, e, last)}')
    return parts, f'{first}-{last}', name


if __name__ == '__main__':
    parts, span, name = plan(sys.argv[1])
    print(f'parts={json.dumps(parts)}\nrange={span}\nname={name}')
