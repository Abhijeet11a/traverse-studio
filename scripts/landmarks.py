"""Rebuild the offline catalog from the English Wikivoyage articles dump and Natural Earth countries."""
import bz2
import gzip
import html
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import shapefile
from shapely import STRtree, Point, get_parts
from shapely.geometry import shape

countries, polygons = [], []
for feature in shapefile.Reader(sys.argv[2]).iterShapeRecords():
    for polygon in get_parts(shape(feature.shape.__geo_interface__)):
        polygons.append(polygon)
        countries.append(feature.record["ADMIN"])
tree = STRtree(polygons)
listing = re.compile(r"\{\{\s*(see|do|listing)\s*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}", re.I)
fields = re.compile(r"(?:^|\|)\s*(\w+)\s*=\s*([^|]*)")
kinds = {
    "Museum": r"museum|gallery|galleria|musée|museo",
    "Heritage": r"castle|fort\b|palace|temple|shrine|abbey|cathedral|mosque|church|monastery|tomb|heritage|archaeolog|memorial|ruins",
    "Nature": r"garden|park\b|forest|falls\b|lake\b|beach|mountain|nature|reserve|canyon|island|botanic|sanctuary",
    "Viewpoint": r"lookout|viewpoint|observatory|skydeck|panorama|tower|bridge",
}
clean = lambda s: ' '.join(html.unescape(s).strip(" '").split())
entries = {}
with bz2.open(sys.argv[1]) as stream:
    for _,page in ET.iterparse(stream, events=['end']):
        if not page.tag.endswith('}page'):
            continue
        title = page.findtext('{*}title')
        text = page.findtext('{*}revision/{*}text') or ''
        namespace = page.findtext('{*}ns')
        page.clear()
        if namespace != '0':
            continue
        for match in listing.finditer(re.sub(r'<!--.*?-->', '', text, flags=re.S)):
            row = {k.lower():clean(v) for k,v in fields.findall(match[2])}
            kind = row.get('type',match[1]).lower()
            name = row.get('name','')
            if not (2 <= len(name) <= 100) or re.search(r'[\[\]{}<>]|https?://',name):
                continue
            try:
                lat = round(float(row['lat']),5)
                lng = round(float(row.get('long',row.get('lon',''))),5)
            except (KeyError,ValueError):
                continue
            if not (-90 <= lat <= 90 and -180 <= lng <= 180) or lat==lng==0:
                continue
            category = next((k for k,v in kinds.items() if re.search(v,name,re.I)), 'Landmark')
            if kind not in ('see','do') or (kind=='do' and category=='Landmark'):
                continue
            wikidata = row.get('wikidata','')
            key = wikidata if re.fullmatch(r'Q\d+',wikidata) else (name.casefold(),round(lat,3),round(lng,3))
            score = 4*bool(row.get('wikipedia'))+3*bool(wikidata)+2*bool(row.get('image'))+int(bool(row.get('url')))+int(kind=='see')
            if key in entries and entries[key][0]>=score:
                continue
            hits = tree.query(Point(lng,lat),predicate='intersects')
            country = countries[hits[0]] if len(hits) else countries[tree.nearest(Point(lng,lat))]
            entries[key]=(score,lat,lng,name,category,country,title)
out = Path('web/public/data/landmarks.bin')
lines = ['\t'.join(map(str,item)) for item in sorted(entries.values(),reverse=True)]
out.write_bytes(gzip.compress('\n'.join(lines).encode(),compresslevel=7,mtime=0))
print(len(lines), 'attractions',len(set(x[5] for x in entries.values())), 'countries and territories')

