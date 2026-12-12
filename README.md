# @mapconductor/vue-pmtiles

[PMTiles](https://github.com/protomaps/PMTiles) raster layers for the MapConductor Vue SDK. The
archive handling is `@mapconductor/js-pmtiles` (and the reader, `PMTilesArchive`, is in
`@mapconductor/js-sdk-core`); this package adds `<PMTilesRasterLayer>`.

```vue
<script setup lang="ts">
import { PMTilesRasterLayer } from '@mapconductor/vue-pmtiles';
</script>

<template>
  <MapLibreMapView :state="state">
    <PMTilesRasterLayer url="https://example.com/imagery.pmtiles" :opacity="0.8" />
  </MapLibreMapView>
</template>
```

Same props as react-pmtiles' `PMTilesRasterLayer` (`url`, `headers`, `tileSize`, `opacity`,
`visible`, `zIndex`, `attribution`, `onError` — writable as `@error`). Works on every provider:
tiles reach the map through the local tile server, so `/tile-sw.js` has to be served. The archive
server must answer `Range` requests cross-origin.

Vector archives are drawn with `VectorTileLayer` from `@mapconductor/vue-vectortile`, whose style
names the archive with a `pmtiles://` URL.
