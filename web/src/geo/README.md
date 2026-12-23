# Map data

`admin1/XX.json`: the first-level regions (states, provinces, Länder…) of each country, one TopoJSON file per ISO
3166-1 alpha-2 code, for region maps (CWBA-794). Each file is loaded only when a map of that country is drawn; none is
in the main bundle, and nothing is fetched from outside the plugin.

Source: [Natural Earth](https://www.naturalearthdata.com/) `ne_10m_admin_1_states_provinces`, version 5.1.1. Natural
Earth is in the **public domain**. Natural Earth's own 1:50m admin-1 file covers only a few countries, so the 1:10m
file is simplified to about 1:50m detail (6 km interval), which keeps all ~240 files under 600 KB gzipped together
(about 496 KB).

Rebuilt with [mapshaper](https://github.com/mbloch/mapshaper) 0.6:

```sh
mapshaper -i ne_10m_admin_1_states_provinces.shp encoding=utf8 \
  -filter-fields name,name_en,iso_3166_2,iso_a2 -each 'name = name_en || name; delete name_en' \
  -filter 'iso_a2 && iso_a2 !== "-1" && iso_a2 !== "-99"' \
  -simplify interval=6km keep-shapes -split iso_a2 \
  -o admin1/ format=topojson quantization=10000 precision=0.001 singles
```

`src/lib/geo.test.ts` checks the size cap.
