window.scrMaps = (function () {
    const instances = {};

    function createTileLayers() {
        const osmStandard = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap contributors"
        });

        const osmHot = L.tileLayer("https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap contributors, Humanitarian OSM Team"
        });

        return { osmStandard, osmHot };
    }

    function initZonificacionMap(containerId, dotNetRef, lat, lon, zoom) {
        disposeMap(containerId);

        const { osmStandard, osmHot } = createTileLayers();
        const map = L.map(containerId, {
            center: [lat || -17.7833, lon || -63.1821],
            zoom: zoom || 6,
            layers: [osmStandard],
            preferCanvas: true
        });

        const pinsPane = map.createPane("pinsPane");
        pinsPane.style.zIndex = 650;
        const pinsRenderer = L.canvas({ pane: "pinsPane" });

        L.control.layers({
            "OpenStreetMap": osmStandard,
            "OSM Humanitarian": osmHot
        }).addTo(map);

        const clusterGroup = L.markerClusterGroup({
            chunkedLoading: true,
            chunkInterval: 100,
            chunkDelay: 15,
            maxClusterRadius: 55,
            disableClusteringAtZoom: 18,
            spiderfyOnMaxZoom: true
        });
        map.addLayer(clusterGroup);

        const zonasLayer = L.featureGroup().addTo(map);
        const rutaLayer = L.featureGroup().addTo(map);

        map.pm.addControls({
            position: "topleft",
            drawMarker: false,
            drawCircleMarker: false,
            drawPolyline: false,
            drawRectangle: false,
            drawCircle: false,
            drawText: false,
            cutPolygon: false,
            rotateMode: false,
            dragMode: false,
            drawPolygon: true,
            editMode: true,
            removalMode: true
        });

        map.on("pm:create", (e) => {
            const layer = e.layer;
            zonasLayer.addLayer(layer);
            const geoJson = JSON.stringify(layer.toGeoJSON());
            dotNetRef.invokeMethodAsync("OnPolygonCreatedAsync", geoJson);
        });

        map.on("pm:remove", (e) => {
            const zonaId = e.layer && e.layer.options ? e.layer.options.zonaId : null;
            if (zonaId) {
                dotNetRef.invokeMethodAsync("OnPolygonRemovedAsync", zonaId);
            }
        });

        instances[containerId] = {
            map,
            dotNetRef,
            clusterGroup,
            zonasLayer,
            rutaLayer,
            pinsRenderer,
            draftLayer: null
        };
    }

    function renderOrdenesCluster(containerId, pins) {
        const ctx = instances[containerId];
        if (!ctx) return;

        ctx.clusterGroup.clearLayers();
        if (!pins || pins.length === 0) return;

        const layers = new Array(pins.length);
        let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;

        for (let i = 0; i < pins.length; i++) {
            const p = pins[i];
            const color = resolvePinColor(p);
            const marker = L.circleMarker([p.lat, p.lon], {
                pane: "pinsPane",
                renderer: ctx.pinsRenderer,
                radius: 6,
                color: "#ffffff",
                weight: 1,
                fillColor: color,
                fillOpacity: 0.9
            });

            marker.bindPopup(() => buildOrdenPopupHtml(p));

            layers[i] = marker;
            if (p.lat < minLat) minLat = p.lat;
            if (p.lat > maxLat) maxLat = p.lat;
            if (p.lon < minLon) minLon = p.lon;
            if (p.lon > maxLon) maxLon = p.lon;
        }

        ctx.clusterGroup.addLayers(layers);

        if (pins.length > 0 && minLat <= maxLat && minLon <= maxLon) {
            ctx.map.fitBounds([[minLat, minLon], [maxLat, maxLon]], { padding: [30, 30], maxZoom: 15 });
        }
    }

    function renderZonas(containerId, zonas) {
        const ctx = instances[containerId];
        if (!ctx) return;

        ctx.zonasLayer.clearLayers();
        if (!zonas || zonas.length === 0) return;

        for (const z of zonas) {
            if (!z.geoJson || z.geoJson === "{}") continue;
            try {
                const parsed = JSON.parse(z.geoJson);
                const geoLayer = L.geoJSON(parsed, {
                    style: {
                        color: z.personaAsignadaId ? "#198754" : "#fd7e14",
                        weight: 2,
                        fillOpacity: 0.18
                    }
                });

                geoLayer.eachLayer((poly) => {
                    poly.options.zonaId = z.zonaId;
                    poly.bindTooltip(`${z.nombre} (${z.cantidadOrdenesAsignadas} órd.)`, { sticky: true });

                    poly.on("click", () => {
                        ctx.dotNetRef.invokeMethodAsync("OnZoneSelectedAsync", z.zonaId);
                    });

                    poly.on("pm:edit", () => {
                        const updatedGeoJson = JSON.stringify(poly.toGeoJSON());
                        ctx.dotNetRef.invokeMethodAsync("OnPolygonEditedAsync", z.zonaId, updatedGeoJson);
                    });

                    ctx.zonasLayer.addLayer(poly);
                });
            } catch (err) {
                console.warn("GeoJSON inválido en zona", z.zonaId, err);
            }
        }
    }

    function drawItineroRoute(containerId, coords) {
        const ctx = instances[containerId];
        if (!ctx) return;

        ctx.rutaLayer.clearLayers();
        if (!coords || coords.length < 2) return;

        const polyline = L.polyline(coords, {
            color: "#6610f2",
            weight: 4,
            opacity: 0.85
        }).addTo(ctx.rutaLayer);

        ctx.map.fitBounds(polyline.getBounds(), { padding: [30, 30] });
    }

    function initTrackingMap(containerId, lat, lon, zoom) {
        disposeMap(containerId);

        const { osmStandard, osmHot } = createTileLayers();
        const map = L.map(containerId, {
            center: [lat || -17.7833, lon || -63.1821],
            zoom: zoom || 6,
            layers: [osmStandard]
        });

        const pinsPane = map.createPane("pinsPane");
        pinsPane.style.zIndex = 650;
        const pinsRenderer = L.canvas({ pane: "pinsPane" });

        L.control.layers({
            "OpenStreetMap": osmStandard,
            "OSM Humanitarian": osmHot
        }).addTo(map);

        instances[containerId] = {
            map,
            markersByPersona: {},
            ordenesLayer: L.featureGroup().addTo(map),
            rutaCortadorLayer: L.featureGroup().addTo(map),
            rutaReconectadorLayer: L.featureGroup().addTo(map),
            centroLayer: L.featureGroup().addTo(map)
        };
    }

    function focusCentroGps(containerId, lat, lon, etiqueta) {
        const ctx = instances[containerId];
        if (!ctx || !ctx.centroLayer) return;

        ctx.centroLayer.clearLayers();
        const label = etiqueta || "Ubicación GPS Actual";

        L.circleMarker([lat, lon], {
            radius: 10,
            color: "#212529",
            weight: 2.5,
            fillColor: "#ffc107",
            fillOpacity: 0.95
        })
        .bindTooltip(label, { permanent: true, direction: "bottom", offset: [0, 8] })
        .bindPopup(`<strong>${label}</strong><br/>Lat: ${lat.toFixed(6)}<br/>Lon: ${lon.toFixed(6)}`)
        .addTo(ctx.centroLayer);

        ctx.map.setView([lat, lon], 16, { animate: true });
    }

    function createTechnicianDivIcon(roles, nombreCompleto) {
        const lowerRoles = (roles || []).map(r => String(r).toLowerCase());
        let pulseClass = "scr-pulse-green";
        let labelClass = "scr-tech-label-green";
        let rolEtiqueta = "Híbrido";
        let svgBody = "";

        const esReconectador = lowerRoles.some(r => r.includes("reconectador")) && !lowerRoles.some(r => r.includes("cortador"));
        const esCortador = lowerRoles.some(r => r.includes("cortador")) && !lowerRoles.some(r => r.includes("reconectador"));

        if (esCortador) {
            pulseClass = "scr-pulse-red";
            labelClass = "scr-tech-label-red";
            rolEtiqueta = "Cortador";
            // Muñequito Cortador Rojo (54x54) con casco, alicate de corte y badge de rayo tachado
            svgBody = `
                <circle cx="27" cy="27" r="24" fill="#fff5f5" stroke="#dc3545" stroke-width="2.5"/>
                <path d="M27 7 C20 7 16 11 16 16 L38 16 C38 11 34 7 27 7 Z" fill="#dc3545" stroke="#58151c" stroke-width="1.6"/>
                <rect x="13" y="15" width="28" height="3.5" rx="1.7" fill="#ffc107" stroke="#58151c" stroke-width="1.2"/>
                <circle cx="27" cy="23" r="6" fill="#ffe0bd" stroke="#212529" stroke-width="1.5"/>
                <path d="M13 46 C13 34 18 30 27 30 C36 30 41 34 41 46 Z" fill="#dc3545" stroke="#ffffff" stroke-width="2"/>
                <!-- Alicate / Tenaza de corte -->
                <path d="M9 31 L16 37 M16 31 L9 37" stroke="#343a40" stroke-width="2.6" stroke-linecap="round"/>
                <circle cx="12.5" cy="34" r="2" fill="#ffc107" stroke="#212529" stroke-width="1"/>
                <!-- Badge desconexión (rayo tachado) -->
                <circle cx="43" cy="14" r="8.5" fill="#b02a37" stroke="#ffffff" stroke-width="1.8"/>
                <path d="M44 8 L40 14 L43.5 14 L41.5 19 L46.5 13 L43 13 Z" fill="#ffc107"/>
                <line x1="38" y1="9" x2="48" y2="19" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>`;
        } else if (esReconectador) {
            pulseClass = "scr-pulse-blue";
            labelClass = "scr-tech-label-blue";
            rolEtiqueta = "Reconectador";
            // Muñequito Reconectador Azul (54x54) con casco blanco/azul, conector y badge de energía/check
            svgBody = `
                <circle cx="27" cy="27" r="24" fill="#eef5ff" stroke="#0d6efd" stroke-width="2.5"/>
                <path d="M27 7 C20 7 16 11 16 16 L38 16 C38 11 34 7 27 7 Z" fill="#0d6efd" stroke="#052c65" stroke-width="1.6"/>
                <rect x="13" y="15" width="28" height="3.5" rx="1.7" fill="#0dcaf0" stroke="#052c65" stroke-width="1.2"/>
                <circle cx="27" cy="23" r="6" fill="#ffe0bd" stroke="#212529" stroke-width="1.5"/>
                <path d="M13 46 C13 34 18 30 27 30 C36 30 41 34 41 46 Z" fill="#0d6efd" stroke="#ffffff" stroke-width="2"/>
                <!-- Conector / llave de restablecimiento -->
                <path d="M10 38 L17 31" stroke="#052c65" stroke-width="3" stroke-linecap="round"/>
                <circle cx="17" cy="31" r="2.8" fill="#0dcaf0" stroke="#052c65" stroke-width="1.2"/>
                <!-- Badge energía activa / check -->
                <circle cx="43" cy="14" r="8.5" fill="#198754" stroke="#ffffff" stroke-width="1.8"/>
                <path d="M39 14 L42 17 L47.5 10.5" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
        } else {
            // Híbrido Verde (54x54)
            svgBody = `
                <circle cx="27" cy="27" r="24" fill="#eefbf3" stroke="#198754" stroke-width="2.5"/>
                <path d="M27 7 C20 7 16 11 16 16 L38 16 C38 11 34 7 27 7 Z" fill="#198754" stroke="#0f5132" stroke-width="1.6"/>
                <rect x="13" y="15" width="28" height="3.5" rx="1.7" fill="#ffc107" stroke="#0f5132" stroke-width="1.2"/>
                <circle cx="27" cy="23" r="6" fill="#ffe0bd" stroke="#212529" stroke-width="1.5"/>
                <path d="M13 46 C13 34 18 30 27 30 C36 30 41 34 41 46 Z" fill="#198754" stroke="#ffffff" stroke-width="2"/>
                <path d="M27 33 L24 38 L27 38 L25.5 43 L30.5 37 L27.5 37 Z" fill="#ffc107"/>`;
        }

        const safeName = String(nombreCompleto || "Operario").replace(/[<>&"]/g, "");
        const svgHtml = `
            <div class="scr-tech-wrapper">
                <div class="scr-tech-avatar">
                    <div class="scr-pulse-ring ${pulseClass}"></div>
                    <svg class="scr-tech-svg" width="54" height="54" viewBox="0 0 54 54" xmlns="http://www.w3.org/2000/svg">
                        ${svgBody}
                    </svg>
                </div>
                <div class="scr-tech-label ${labelClass}">${safeName} (${rolEtiqueta})</div>
            </div>`;

        return L.divIcon({
            className: "scr-tech-div-icon",
            html: svgHtml,
            iconSize: [54, 72],
            iconAnchor: [27, 46]
        });
    }

    function renderSimulacionEntorno(containerId, payload) {
        const ctx = instances[containerId];
        if (!ctx) return;

        ctx.ordenesLayer.clearLayers();
        ctx.rutaCortadorLayer.clearLayers();
        ctx.rutaReconectadorLayer.clearLayers();

        if (!payload) return;

        const bounds = [];

        if (payload.centroLat && payload.centroLon && ctx.centroLayer) {
            ctx.centroLayer.clearLayers();
            L.circleMarker([payload.centroLat, payload.centroLon], {
                radius: 8,
                color: "#212529",
                weight: 2,
                fillColor: "#ffc107",
                fillOpacity: 0.95
            })
            .bindTooltip("GPS Base", { permanent: true, direction: "bottom", offset: [0, 6], interactive: false })
            .bindPopup(`<strong>GPS Base Simulación</strong><br/>(${payload.centroLat.toFixed(6)}, ${payload.centroLon.toFixed(6)})`)
            .addTo(ctx.centroLayer);
            bounds.push([payload.centroLat, payload.centroLon]);
        }

        if (payload.rutaCortador && payload.rutaCortador.length >= 2) {
            L.polyline(payload.rutaCortador, {
                color: "#dc3545",
                weight: 4,
                dashArray: "8, 6",
                opacity: 0.88,
                interactive: false
            }).addTo(ctx.rutaCortadorLayer);
        }

        if (payload.rutaReconectador && payload.rutaReconectador.length >= 2) {
            L.polyline(payload.rutaReconectador, {
                color: "#0d6efd",
                weight: 4.5,
                opacity: 0.92,
                interactive: false
            }).addTo(ctx.rutaReconectadorLayer);
        }

        const cortes = payload.cortes || [];
        const reconexiones = payload.reconexiones || [];
        const sociosReconectados = new Set(reconexiones.map(r => r.codigoSocio));

        // Evitar ocultar visualmente el punto convertido: si un corte ya pasó a Reconexión #11, prevalece el pin azul destacado
        const visibleCortes = cortes.filter(c => !(c.estado === 4 && sociosReconectados.has(c.codigoSocio)));
        const allPins = [...visibleCortes, ...reconexiones];

        for (const p of allPins) {
            const esConvertida11 = p.tipoOrden === 2 && ((p.ordenRutaSecuencia || 0) >= 11 || String(p.clienteNombre || "").includes("Pago QR Validado"));
            const color = resolvePinColor(p);
            const seqTxt = esConvertida11
                ? `#${p.ordenRutaSecuencia || 11} (Pago OK)`
                : (p.ordenRutaSecuencia ? `#${p.ordenRutaSecuencia}` : `#${p.numeroOrdenWs}`);
            const lat = p.latitud ?? p.lat;
            const lon = p.longitud ?? p.lon;

            const marker = L.circleMarker([lat, lon], {
                pane: "pinsPane",
                radius: esConvertida11 ? 11 : 9,
                color: esConvertida11 ? "#ffc107" : "#ffffff",
                weight: esConvertida11 ? 3.5 : 2,
                fillColor: color,
                fillOpacity: 0.96
            })
            .bindTooltip(`${seqTxt}`, { permanent: true, direction: "top", offset: [0, -8], interactive: false })
            .bindPopup(buildOrdenPopupHtml(p))
            .addTo(ctx.ordenesLayer);

            marker.on("click", function () {
                this.openPopup();
            });

            bounds.push([lat, lon]);
        }

        if (bounds.length > 0 && !payload.mantenerVista) {
            ctx.map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
        }
    }

    function getBrowserLocation() {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject("Geolocalización no disponible en el navegador.");
                return;
            }
            navigator.geolocation.getCurrentPosition(
                (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
                (err) => reject(err.message || "Error obteniendo GPS."),
                { enableHighAccuracy: true, timeout: 8000 }
            );
        });
    }

    function upsertDemoOrdenes(containerId, pins) {
        const ctx = instances[containerId];
        if (!ctx || !ctx.ordenesLayer) return;

        ctx.ordenesLayer.clearLayers();
        if (!pins || pins.length === 0) return;

        for (const p of pins) {
            const color = resolvePinColor(p);
            const tipoTxt = p.tipoOrden === 2 ? "RECONEXIÓN" : "CORTE";
            L.circleMarker([p.lat, p.lon], {
                radius: 7,
                color: "#ffffff",
                weight: 1.5,
                fillColor: color,
                fillOpacity: 0.92
            })
            .bindPopup(
                `<strong>${tipoTxt} #${p.numeroOrdenWs}</strong><br/>` +
                `Socio: ${p.codigoSocio}<br/>` +
                `Estado: ${resolveEstadoNombre(p.estado)}`
            )
            .addTo(ctx.ordenesLayer);
        }
    }

    function upsertTrackingOperarios(containerId, operarios) {
        const ctx = instances[containerId];
        if (!ctx || !operarios) return;

        const bounds = [];
        for (const op of operarios) {
            const key = String(op.personaId);
            const htmlPopup =
                `<strong>${op.nombreCompleto}</strong><br/>` +
                `Roles: ${(op.roles || []).join(", ")}<br/>` +
                `Último reporte: ${new Date(op.ultimoReporteUtc).toLocaleString()}<br/>` +
                `Batería: ${op.bateriaPorcentaje ?? "N/D"}%`;

            if (ctx.markersByPersona[key]) {
                ctx.markersByPersona[key]
                    .setLatLng([op.latitud, op.longitud])
                    .setIcon(createTechnicianDivIcon(op.roles, op.nombreCompleto))
                    .setPopupContent(htmlPopup);
            } else {
                const m = L.marker([op.latitud, op.longitud], {
                    icon: createTechnicianDivIcon(op.roles, op.nombreCompleto),
                    zIndexOffset: 1000
                }).bindPopup(htmlPopup).addTo(ctx.map);
                ctx.markersByPersona[key] = m;
            }
            bounds.push([op.latitud, op.longitud]);
        }

        const tieneEntornoPins = ctx.ordenesLayer && ctx.ordenesLayer.getLayers().length > 0;
        if (!tieneEntornoPins && bounds.length > 0 && Object.keys(ctx.markersByPersona).length === operarios.length) {
            ctx.map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
        }
    }

    function downloadCsv(fileName, csvContent) {
        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function disposeMap(containerId) {
        const ctx = instances[containerId];
        if (ctx && ctx.map) {
            ctx.map.remove();
            delete instances[containerId];
        }
    }

    function buildOrdenPopupHtml(p) {
        const tipoTxt = p.tipoOrden === 2 ? "RECONEXIÓN" : "CORTE";
        const seqTxt = p.ordenRutaSecuencia ? ` (Parada #${p.ordenRutaSecuencia})` : "";
        const nombre = p.clienteNombre || "Sin nombre registrado";
        const medidor = p.medidor || "-";
        const direccion = p.direccion || "-";
        const estadoTxt = resolveEstadoNombre(p.estado);
        return `<div style="min-width:190px;font-size:12px;">` +
            `<strong style="color:${resolvePinColor(p)};">${tipoTxt}${seqTxt}</strong><br/>` +
            `<strong>Orden WS:</strong> #${p.numeroOrdenWs}<br/>` +
            `<strong>Nombre Socio:</strong> ${nombre}<br/>` +
            `<strong>Código Socio:</strong> ${p.codigoSocio}<br/>` +
            `<strong>Medidor:</strong> ${medidor}<br/>` +
            `<strong>Dirección:</strong> ${direccion}<br/>` +
            `<strong>Estado:</strong> ${estadoTxt}` +
            `</div>`;
    }

    function resolvePinColor(pin) {
        if (pin.estado === 4) return "#198754"; // Ejecutada
        if (pin.estado === 5) return "#6c757d"; // CanceladoPorPago
        return pin.tipoOrden === 2 ? "#0d6efd" : "#dc3545"; // Azul Reconexión / Rojo Corte
    }

    function resolveEstadoNombre(estado) {
        switch (estado) {
            case 1: return "Pendiente";
            case 2: return "Asignada";
            case 3: return "EnRuta";
            case 4: return "Ejecutada";
            case 5: return "CanceladoPorPago";
            case 6: return "Observada";
            default: return String(estado);
        }
    }

    return {
        initZonificacionMap,
        renderOrdenesCluster,
        renderZonas,
        drawItineroRoute,
        initTrackingMap,
        upsertTrackingOperarios,
        upsertDemoOrdenes,
        renderSimulacionEntorno,
        focusCentroGps,
        getBrowserLocation,
        downloadCsv,
        disposeMap
    };
})();
