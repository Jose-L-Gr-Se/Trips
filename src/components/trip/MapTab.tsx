import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ExternalLink, MapPin, Navigation } from 'lucide-react';
import type { Activity, Booking, Place, Trip } from '../../types';
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsSearchUrl } from '../../lib/utils';
import { EmptyState } from '../ui';

interface MapTabProps {
  trip: Trip;
  activities: Activity[];
  places: Place[];
  bookings: Booking[];
}

type MapPointType = 'alojamiento' | 'restaurante' | 'monumento' | 'actividad';

interface MapLocationItem {
  id: string;
  name: string;
  address: string;
  type: MapPointType;
  subtitle: string;
  lat: number | null;
  lng: number | null;
}

const TYPE_META: Record<MapPointType, { label: string; color: string }> = {
  alojamiento: { label: 'Alojamiento', color: '#1F211F' },
  restaurante: { label: 'Restaurantes y cafés', color: '#556B50' },
  monumento: { label: 'Monumentos y turismo', color: '#8C6A43' },
  actividad: { label: 'Actividades', color: '#6E716B' },
};

export const MapTab: React.FC<MapTabProps> = ({ trip, activities, places, bookings }) => {
  const [filter, setFilter] = useState<'todos' | MapPointType>('todos');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.CircleMarker>>(new Map());

  const locations = useMemo<MapLocationItem[]>(() => {
    const items: MapLocationItem[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: MapLocationItem) => {
      const key = `${item.name.toLowerCase()}::${item.address.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push(item);
    };

    if (trip.accommodation_name || trip.accommodation_address) {
      pushUnique({
        id: `accomm-${trip.id}`,
        name: trip.accommodation_name || 'Alojamiento principal',
        address: trip.accommodation_address || trip.destination,
        type: 'alojamiento',
        subtitle: 'Alojamiento del viaje',
        lat: trip.accommodation_lat,
        lng: trip.accommodation_lng,
      });
    }

    for (const p of places) {
      const type: MapPointType =
        p.category === 'restaurante' || p.category === 'cafeteria'
          ? 'restaurante'
          : p.category === 'monumento' || p.category === 'museo' || p.category === 'mirador'
          ? 'monumento'
          : 'actividad';
      pushUnique({
        id: `place-${p.id}`,
        name: p.name,
        address: p.address || trip.destination,
        type,
        subtitle: p.cuisine_type || p.opening_hours || 'Lugar guardado',
        lat: p.lat,
        lng: p.lng,
      });
    }

    for (const a of activities) {
      if (!a.address && a.lat === null) continue;
      const type: MapPointType =
        a.category === 'alojamiento'
          ? 'alojamiento'
          : a.category === 'restaurantes'
          ? 'restaurante'
          : a.category === 'turismo'
          ? 'monumento'
          : 'actividad';
      pushUnique({
        id: `act-${a.id}`,
        name: a.title,
        address: a.address || trip.destination,
        type,
        subtitle: `${a.date} · ${a.start_time}`,
        lat: a.lat,
        lng: a.lng,
      });
    }

    for (const b of bookings) {
      if (!b.address || b.status === 'cancelada') continue;
      const type: MapPointType =
        b.category === 'hotel'
          ? 'alojamiento'
          : b.category === 'restaurante'
          ? 'restaurante'
          : b.category === 'entrada'
          ? 'monumento'
          : 'actividad';
      pushUnique({
        id: `book-${b.id}`,
        name: b.name,
        address: b.address,
        type,
        subtitle: `Reserva · ${b.date}`,
        lat: null,
        lng: null,
      });
    }

    return items;
  }, [trip, activities, places, bookings]);

  const filtered = useMemo(
    () => (filter === 'todos' ? locations : locations.filter((l) => l.type === filter)),
    [locations, filter]
  );

  const mappable = useMemo(
    () => filtered.filter((l) => typeof l.lat === 'number' && typeof l.lng === 'number'),
    [filtered]
  );

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mappable.length === 0) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        scrollWheelZoom: false,
      });
      L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        maxZoom: 18,
      }).addTo(mapInstanceRef.current);
    }

    const map = mapInstanceRef.current;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current.clear();

    const bounds: [number, number][] = [];
    for (const item of mappable) {
      const lat = item.lat as number;
      const lng = item.lng as number;
      bounds.push([lat, lng]);
      const meta = TYPE_META[item.type];
      const marker = L.circleMarker([lat, lng], {
        radius: 8,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: meta.color,
        fillOpacity: 0.95,
      }).addTo(map);

      // Build popup safely using DOM nodes (never unescaped innerHTML)
      const popupNode = document.createElement('div');
      const kicker = document.createElement('div');
      kicker.className = 'text-[11px] font-medium text-[#556B50]';
      kicker.textContent = meta.label;
      const titleEl = document.createElement('div');
      titleEl.className = 'text-sm font-semibold text-[#1F211F] mt-0.5';
      titleEl.textContent = item.name;
      const addrEl = document.createElement('div');
      addrEl.className = 'text-xs text-[#6E716B] mt-0.5';
      addrEl.textContent = item.address;
      const linkEl = document.createElement('a');
      linkEl.href = buildGoogleMapsDirectionsUrl(`${item.name}, ${item.address}`);
      linkEl.target = '_blank';
      linkEl.rel = 'noopener noreferrer';
      linkEl.className = 'inline-block text-xs font-medium text-[#556B50] underline mt-2';
      linkEl.textContent = 'Cómo llegar en Google Maps';
      popupNode.append(kicker, titleEl, addrEl, linkEl);

      marker.bindPopup(popupNode);
      marker.on('click', () => setSelectedId(item.id));
      markersRef.current.set(item.id, marker);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }

    setTimeout(() => map.invalidateSize(), 150);
  }, [mappable]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  const focusMarker = (item: MapLocationItem) => {
    setSelectedId(item.id);
    const marker = markersRef.current.get(item.id);
    if (marker && mapInstanceRef.current && item.lat !== null && item.lng !== null) {
      mapInstanceRef.current.flyTo([item.lat, item.lng], 15, { duration: 0.4 });
      marker.openPopup();
    }
  };

  if (locations.length === 0) {
    return (
      <EmptyState
        icon={<MapPin className="w-5 h-5" />}
        title="Todavía no hay ubicaciones en este viaje"
        description="Añade la dirección de vuestro alojamiento, lugares guardados o actividades con dirección para localizarlos y navegar hasta ellos desde aquí."
        actionLabel={`Abrir ${trip.destination} en Google Maps`}
        onAction={() => {
          window.location.href = buildGoogleMapsSearchUrl(trip.destination);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter bar + Google Maps destination shortcut */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-xl overflow-x-auto no-scrollbar max-w-full">
          <button
            type="button"
            onClick={() => setFilter('todos')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              filter === 'todos'
                ? 'bg-white text-[#1F211F] shadow-xs'
                : 'text-[#6E716B] hover:text-[#1F211F]'
            }`}
          >
            Todos ({locations.length})
          </button>
          {(Object.keys(TYPE_META) as MapPointType[]).map((type) => {
            const count = locations.filter((l) => l.type === type).length;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setFilter(type)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  filter === type
                    ? 'bg-white text-[#1F211F] shadow-xs'
                    : 'text-[#6E716B] hover:text-[#1F211F]'
                }`}
              >
                {TYPE_META[type].label} ({count})
              </button>
            );
          })}
        </div>

        <a
          href={buildGoogleMapsSearchUrl(trip.destination)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] bg-white hover:bg-[#F3F0EA] text-[#1F211F] border border-[#DDD8CE] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Explorar {trip.destination} en Google Maps</span>
        </a>
      </div>

      {/* Interactive map + location directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden flex flex-col min-h-[340px] lg:min-h-[460px]">
          {mappable.length > 0 ? (
            <>
              <div ref={mapContainerRef} className="w-full flex-1 min-h-[320px]" />
              <div className="px-4 py-2.5 border-t border-[#EEEAE2] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E716B]">
                <span>
                  {mappable.length} de {filtered.length} lugares geolocalizados en el mapa
                </span>
                <span>Navegación directa con Google Maps disponible en cada lugar</span>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <MapPin className="w-7 h-7 text-[#556B50] mb-3" />
              <p className="text-sm font-semibold text-[#1F211F]">
                Mapa listo mediante enlaces directos a Google Maps
              </p>
              <p className="text-xs text-[#6E716B] max-w-sm mt-1.5 leading-relaxed">
                Estos lugares aún no tienen coordenadas guardadas, pero puedes localizarlos y abrir indicaciones paso a paso directamente en Google Maps desde la lista.
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E6E2DA] rounded-2xl divide-y divide-[#EEEAE2] max-h-[480px] overflow-y-auto">
          {filtered.map((item) => {
            const meta = TYPE_META[item.type];
            const isSelected = selectedId === item.id;
            return (
              <div
                key={item.id}
                className={`p-4 transition-colors ${isSelected ? 'bg-[#F5F7F4]' : 'hover:bg-[#FAF8F5]'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => focusMarker(item)}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="text-xs font-medium text-[#556B50]">{meta.label}</p>
                    <h3 className="text-sm font-semibold text-[#1F211F] mt-0.5 truncate">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#6E716B] mt-1 line-clamp-2">{item.address}</p>
                  </button>
                </div>

                <div className="flex items-center gap-4 mt-3 pt-2.5 border-t border-[#F3F0EA]">
                  <a
                    href={buildGoogleMapsSearchUrl(`${item.name}, ${item.address}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F211F] hover:text-[#556B50] transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Localizar</span>
                  </a>
                  <a
                    href={buildGoogleMapsDirectionsUrl(`${item.name}, ${item.address}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#556B50] hover:text-[#445740] transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Cómo llegar</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
