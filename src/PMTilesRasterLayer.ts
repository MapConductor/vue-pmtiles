import { computed, defineComponent, h, shallowRef, watch, watchEffect, type PropType } from 'vue';
import {
    LocalTileServer,
    TileScheme,
    TileServerRegistry,
    createRasterLayerState,
    type RasterLayerState,
} from '@mapconductor/js-sdk-core';
import { RasterLayer, type SdkComponent } from '@mapconductor/js-sdk-vue';
import { OpenedPMTilesArchive } from '@mapconductor/js-pmtiles';

export interface PMTilesRasterLayerProps {
    /** Where the archive is: an `http(s)://` URL, or a path on this site. */
    url: string;
    /** Sent with every request for the archive, for auth tokens. */
    headers?: Record<string, string>;
    /** The tiles' width in pixels; left out, it is read from a tile. */
    tileSize?: number;
    opacity?: number;
    visible?: boolean;
    zIndex?: number;
    /** The credit to show; left out, the archive's own `attribution` metadata. */
    attribution?: string;
    /** Told when the archive cannot be opened. */
    onError?: (error: unknown) => void;
}

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Shows a raster PMTiles archive (PNG, JPEG, WebP or AVIF tiles) as a raster
 * layer.
 *
 * Works on every map: the archive is read here and its tiles are handed to
 * the map through the local tile server, like any other raster layer. Only
 * the ranges a visible tile needs are read, so a remote archive can be any
 * size; the server has to support HTTP `Range` (and expose `ETag` to CORS).
 *
 * ```vue
 * <PMTilesRasterLayer url="https://example.com/terrain.pmtiles" />
 * ```
 *
 * A vector archive (MVT tiles) has nothing to show here; give it to
 * `VectorTileLayer` as a `pmtiles://` source instead.
 *
 * The Vue form of react-pmtiles' `PMTilesRasterLayer`, same props.
 */
export const PMTilesRasterLayer = defineComponent({
    name: 'PMTilesRasterLayer',
    inheritAttrs: false,
    props: {
        url: { type: String, required: true },
        headers: Object as PropType<Record<string, string>>,
        tileSize: Number,
        opacity: { type: Number, default: 1 },
        visible: { type: Boolean, default: undefined },
        zIndex: { type: Number, default: 0 },
        attribution: String,
        onError: Function as PropType<(error: unknown) => void>,
    },
    setup(props) {
        const tileServer = TileServerRegistry.get();
        // Content, not identity: headers written inline are a new object every
        // render, and reopening the archive on each would refetch it.
        const headersKey = computed(() => JSON.stringify(props.headers ?? {}));

        const opened = shallowRef<OpenedPMTilesArchive | null>(null);

        watch(
            () => [props.url, headersKey.value, props.tileSize, props.attribution] as const,
            ([url, headers, tileSize, attribution], _old, onCleanup) => {
                let cancelled = false;
                let registered: string | null = null;
                opened.value = null;
                (async () => {
                    const next = await OpenedPMTilesArchive.open(
                        url,
                        JSON.parse(headers) as Record<string, string>,
                        tileSize,
                        attribution,
                    );
                    if (cancelled) return;
                    // `/__tiles/` URLs only resolve while the tile service worker
                    // controls the page, so the layer waits for it.
                    if (LocalTileServer.isServiceWorkerSupported()) {
                        tileServer.startServiceWorker('/tile-sw.js');
                        await tileServer.waitForController();
                        if (cancelled) return;
                    }
                    tileServer.register(next.routeId, next.provider);
                    registered = next.routeId;
                    opened.value = next;
                })().catch((error: unknown) => {
                    if (!cancelled) props.onError?.(error);
                });
                onCleanup(() => {
                    cancelled = true;
                    if (registered) tileServer.unregister(registered);
                });
            },
            { immediate: true },
        );

        const visible = () => props.visible ?? true;

        // The appearance is read when the layer state is made (a watch callback
        // does not subscribe), so it never appears at the wrong opacity, then
        // pushed onto it by the effect below.
        const state = shallowRef<RasterLayerState | null>(null);
        watch(
            opened,
            (current) => {
                if (!current) {
                    state.value = null;
                    return;
                }
                const { header } = current.provider;
                state.value = createRasterLayerState({
                    id: current.routeId,
                    source: {
                        type: 'UrlTemplate',
                        template: tileServer.urlTemplate({ routeId: current.routeId, tileSize: current.tileSize }),
                        tileSize: current.tileSize,
                        minZoom: header.minZoom,
                        maxZoom: header.maxZoom,
                        attributionRules: current.attribution ? [{ attribution: current.attribution }] : [],
                        scheme: TileScheme.XYZ,
                    },
                    opacity: clamp(props.opacity),
                    visible: visible(),
                    zIndex: props.zIndex,
                });
            },
            { immediate: true },
        );

        watchEffect(() => {
            const current = state.value;
            if (!current) return;
            current.opacity = clamp(props.opacity);
            current.visible = visible();
            current.zIndex = props.zIndex;
        });

        return () => (state.value ? h(RasterLayer, { state: state.value }) : null);
    },
}) as unknown as SdkComponent<PMTilesRasterLayerProps>;

