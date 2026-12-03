#!/usr/bin/env python3
"""Fetch the street corner from OpenStreetMap (Overpass API) into tools/osm/corner.osm.json.

    python3 tools/osm/fetch_overpass.py             # fetch, write tools/osm/corner.osm.json
    python3 tools/osm/fetch_overpass.py --offline   # never touch the network, just confirm the committed file
    python3 tools/osm/fetch_overpass.py --query-only

Reads lat / lon / radius_m from src/content/scene.config.json (spec/tasks/M1.md step 1). Queries buildings,
highways, footways, crossings, parking, trees and bus / light-rail stops within radius_m and writes the
Overpass JSON elements (with geometry) sorted by type and id, so a re-fetch diffs cleanly.
Commit the output: builds then run offline from the committed file. If the network is unavailable the script
keeps the committed file and exits 0 (so CI and the Blender pipeline are never blocked by Overpass).

Data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright). Business names found in the
data are never used by the art pipeline (neighbours get generic fictional shop signs).
Only OpenStreetMap is used here. Never use Google Maps, Google 3D Tiles or Street View as a source.
"""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / 'src' / 'content' / 'scene.config.json'
OUT = ROOT / 'tools' / 'osm' / 'corner.osm.json'
ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
USER_AGENT = 'mini-phoenix-corner-fetch/1.0'


def build_query(lat, lon, radius):
    a = f'(around:{radius},{lat},{lon})'
    return f"""[out:json][timeout:90];
(
  way["building"]{a};
  way["highway"]{a};
  way["amenity"="parking"]{a};
  way["railway"~"^(tram|light_rail)$"]{a};
  node["highway"~"^(crossing|bus_stop|traffic_signals|street_lamp)$"]{a};
  node["natural"="tree"]{a};
  node["railway"~"^(tram_stop|halt|station)$"]{a};
  node["public_transport"~"^(platform|stop_position)$"]{a};
);
out geom;
"""


def fetch(query):
    data = urllib.parse.urlencode({'data': query}).encode()
    last = None
    for url in ENDPOINTS:
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': USER_AGENT})
            with urllib.request.urlopen(req, timeout=120) as resp:
                return json.loads(resp.read().decode('utf-8'))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as e:  # noqa: PERF203
            last = e
            print(f'[fetch_overpass] {url} failed: {e}', file=sys.stderr)
    raise RuntimeError(f'all Overpass endpoints failed: {last}')


def main(argv):
    cfg = json.loads(CONFIG.read_text())
    lat, lon, radius = cfg['lat'], cfg['lon'], int(cfg['radius_m'])
    query = build_query(lat, lon, radius)
    if '--query-only' in argv:
        print(query)
        return 0
    if '--offline' in argv:
        if OUT.exists():
            print(f'[fetch_overpass] offline: using committed {OUT.relative_to(ROOT)}')
            return 0
        print('[fetch_overpass] offline and no committed corner.osm.json: the Blender build will use corner.layout.json', file=sys.stderr)
        return 0
    try:
        raw = fetch(query)
    except RuntimeError as e:
        if OUT.exists():
            print(f'[fetch_overpass] {e}\n[fetch_overpass] keeping committed {OUT.relative_to(ROOT)}')
            return 0
        print(f'[fetch_overpass] {e}\n[fetch_overpass] no committed file either; the Blender build will use corner.layout.json', file=sys.stderr)
        return 1
    elements = sorted(raw.get('elements', []), key=lambda e: (e.get('type', ''), e.get('id', 0)))
    doc = {
        'source': 'OpenStreetMap via Overpass API',
        'attribution': '© OpenStreetMap contributors (ODbL), https://www.openstreetmap.org/copyright',
        'center': {'lat': lat, 'lon': lon, 'radius_m': radius, 'name': cfg.get('name', '')},
        'elements': elements,
    }
    OUT.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + '\n')
    print(f'[fetch_overpass] wrote {OUT.relative_to(ROOT)}: {len(elements)} elements')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
