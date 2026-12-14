# Mokpo neighborhood — sources and attribution

## Playable source additions (2026-10-23)

The approved planning study now has an isolated playable comparison. Source-derived
runtime records ship in `public/data/mokpo-study.json`, with the verified source
crop in `verified-sources.json`. The original plan remains a separate snapshot.

- **Buildings:** © Overture Maps Foundation, release 2026-10-21.0, retrieved
  2026-10-23 with the official Overture reader. Buildings theme:
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  The 239 source records cite Qian Shi et al., *A First High-quality Vector Data
  of Buildings in East Asian Countries Based on a Comprehensive Large-scale
  Mapping Framework*, [DOI 10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931),
  available under CC BY 4.0. See [Overture attribution](https://docs.overturemaps.org/attribution/).
  One multipart building produces two polygon parts. Footprint ids and provider
  metadata are preserved. Facades, heights, door levels and stopping aprons are
  not supplied by this source and are authored or estimated.
- **Elevation:** Copernicus DEM GLO-30 Public, accessed 2026-10-23 from
  [the AWS open-data distribution](https://registry.opendata.aws/copernicus-dem/).
  Tile: [N34/E126 GeoTIFF](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N34_00_E126_00_DEM/Copernicus_DSM_COG_10_N34_00_E126_00_DEM.tif).
  © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018.
  [GLO-30 license](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf).
  The playable scene contains modified Copernicus WorldDEM-30 information.
  It is a digital surface model, not a street-height survey. Source point-centred
  georeferencing and raw crop samples are retained separately from game grading.
- **Elevation comparison:** [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/),
  accessed 2026-10-23, tile
  `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/13943/6501.png`.
  Regional consistency check only; its pixels are not used as game terrain.
  [Terrain data sources and attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- SHA-256 digests, selected bounding box, release and timestamps are recorded in
  `verified-sources.json`. Runtime code requires no live geodata service.

## Original OSM planning source

Roads, paths, mapped building footprints, coastline, school grounds and factory
site geometry derive from **© OpenStreetMap contributors**.

- Source: [OSM public map API](https://api.openstreetmap.org/api/0.6/map?bbox=126.37,34.779,126.381,34.79)
- Cached retrieval: 2026-10-12; bounds: west 126.370, south 34.779, east 126.381,
  north 34.790. The extract includes complete intersecting ways outside these bounds.
- [OSM copyright and attribution](https://www.openstreetmap.org/copyright)
- Source-derived database files `source-extract.json` and the source-derived
  records in `plan.json` are available under
  [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- The original cache SHA-256 and source snapshot SHA-256 are recorded in `plan.json`.
  The checked-in snapshot preserves original node/way ids and selected source
  tags, without contributor account metadata. Rebuilds do not need network access.

The PNG/SVG maps are produced works containing OSM-derived geometry. Their
visible attribution remains part of each map. The original plan makes no changes
to OpenStreetMap. The separately authorized playable slice uses adapted source
geometry as described in `MOKPO-PLAYABLE.md`.

## Evidence limits

The original OSM-only planning snapshot is not a surveyed reconstruction. No DEM, contours, individual factory
buildings, verified road widths, door levels or travel times are included.
Plan distances are two-dimensional centreline lengths in a local metric
projection. Both displayed routes follow existing shared-node OSM chains.

There are 114 tagged building ways in the wider source context and none in the
600 m crop. This describes mapping coverage, not actual absence of buildings.
Dashed art study rectangles and delivery anchors are original proposals; they
are not real shops, verified vacant plots or collision-cleared building sites.
The rejected shortcut crosses mapped school grounds and is not proposed for
implementation. Source path classes are retained; paths/steps are not truck roads.

## Photo and architectural references

Reference pages checked 2026-10-23. Link to the source photographs for review;
no external photograph, mural, sign artwork, texture or mesh is copied into the
plan or game.

- [Korea Tourism Organization: one-day trip to Mokpo](https://english.visitkorea.or.kr/svc/contents/contentsView.do?vcontsId=223884).
  Photo shortlist: Yeonhee's Supermarket for small frontage and aged signage;
  old-fashioned alleys for the relationship between walls, doors and rooflines;
  ocean-view photographs for hillside layering. Photographs credit travel
  writer Son Chang-hyun. Use these for proportion and composition references,
  with original fictional businesses and original wall art.
- [Korea Tourism Organization: Borimadang and Sihwa Village](https://english.visitkorea.or.kr/svc/contents/contentsView.do?vcontsId=34238).
  Reference the compact roofs and harbor-facing neighborhood character.
  This plan does not claim to locate the actual viewpoint or copy the murals.
- [Mokpo city: former Chosun Refractories factory](https://www.mokpo.go.kr/tour/attraction/cultural_assets/list?idx=7497&mode=view).
  The city record lists five buildings and three chimneys. Use the industrial
  roof/chimney silhouette as a local orientation reference. The mapped site
  outline does not establish individual structure positions or dimensions.

The reference photographs are not assumed to carry a game-asset reuse license.

The 2026-10-23 Mokpo neighborhood art pass uses original procedural geometry,
generated surface maps and original fictional Hangul signage. The KTO gallery's
images `3585921`, `3585925`, `3585932` and `3585936` were viewed for storefront,
roof, material and street-detail proportions. None is included in the runtime
or extracted into a texture. Building body heights and footprint coordinates
remain as previously compiled; new roofs, openings, planted pockets, retaining
faces and furniture are authored approximations, not verified address features.
