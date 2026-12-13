"""Build urban district extracts with Python 3 and Shapely 2.

Only public sources are used. Match populated centres by both name and
containment, then store just the local portion of each administrative area.
"""
from collections import defaultdict
import json
from pathlib import Path
import sys
import unicodedata
from urllib.request import urlopen

from shapely.geometry import Point, box, shape

URL = "https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/IND/ADM2/geoBoundaries-IND-ADM2_simplified.geojson"
# Common district spellings and urban centres whose district has another name.
ALIASES = {
    "Haora": [("Howrah", 19)],
    "Gautam Buddha Nagar": [("Noida", 17), ("Greater Noida", 12)],
    "North Twenty Four Parganas": [("New Town", 4.5)],
    "Ghaziabad": [("Ghaziabad", 19)],
}


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s).lower() if c.isalnum())


def centres(country):
    found = defaultdict(list)
    lines = Path("web/public/data/cities1000.tsv").read_text(encoding="utf8").splitlines()
    for rank, line in enumerate(lines[:10000]):
        name, alias, code, y, x = line.split("\t")
        if code != country:
            continue
        for key in {fold(n) for n in (name, alias) if n}:
            found[key].append((name, Point(float(x), float(y)), rank))
    if country == "IN":
        found["newtown"].append(("New Town", Point(88.4748, 22.5894), 10000))
    return found


def rings(polygon):
    return [[[round(x, 5), round(y, 5)] for x, y in r.coords]
            for r in [polygon.exterior, *polygon.interiors]]


def extract(source, country, aliases):
    cities = centres(country)
    for f in json.loads(source)["features"]:
        district = f["properties"]["shapeName"]
        for name, radius in aliases.get(district, [(district, None)]):
            for label, point, rank in cities[fold(name)]:
                boundary = shape(f["geometry"]).buffer(0)
                if not boundary.contains(point):
                    continue
                # Small centres absorb less of the surrounding area.
                km = radius or (16 if rank < 1000 else 10 if rank < 3500 else 6)
                x, y = point.x, point.y
                extent = km / 80
                clip = boundary.intersection(box(x-extent, y-extent, x+extent, y+extent))
                parts = clip.geoms if clip.geom_type == "MultiPolygon" else [clip]
                polygons = [rings(part) for part in parts if part.area > 0]
                yield dict(name=name if radius else label, lng=x, lat=y, km=km, polygons=polygons)


source = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urlopen(URL).read()
data = list(extract(source, "IN", ALIASES))
assert {"Noida", "Ghaziabad", "Kolkata", "New Town", "Howrah"} <= {c["name"] for c in data}
Path("web/src/data/districts.json").write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf8")
print(len(data), "urban centres")
