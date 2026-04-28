import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Truck, MapPin, Zap, AlertTriangle, Clock, Fuel, Wrench,
  Users, ChevronRight, Activity, TrendingUp, Navigation,
  Play, Pause, SkipBack, SkipForward, Download, Plus, X,
} from 'lucide-react';
import { vehiclesApi, usersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { onVehicleUpdate } from '@/lib/socket';

// Speed color thresholds
const getSpeedColor = (s: number) => s < 60 ? '#4ADE80' : s < 80 ? '#FCD34D' : '#EF4444';
const getSpeedLabel = (s: number) => s < 60 ? 'SAFE' : s < 80 ? 'MODERATE' : 'OVER';

// ── Tabs ─────────────────────────────────────────────────────
type Tab = 'live' | 'trips' | 'scorecard' | 'fuel' | 'maintenance' | 'reports';

// ── Mini stat card ───────────────────────────────────────────
function StatCard({ label, value, sub, icon: Icon, color }: any) {
  return (
    <div className="glass-owner" style={{ padding: '0.875rem 1.1rem', borderColor: `${color}25` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: '0.68rem', opacity: 0.45, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.2rem' }}>{label}</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'Outfit', color }}>{value}</div>
          {sub && <div style={{ fontSize: '0.7rem', opacity: 0.4, marginTop: '0.15rem' }}>{sub}</div>}
        </div>
        <Icon size={22} color={color} style={{ opacity: 0.6 }} />
      </div>
    </div>
  );
}

// ── Live map (Leaflet lazy-loaded) ───────────────────────────
function LiveMap({ vehicles, selected, onSelect }: { vehicles: any[]; selected: any; onSelect: (v: any) => void }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<any>(null);
  const markers = useRef<Record<string, any>>({});

  useEffect(() => {
    if (leafletMap.current || !mapRef.current) return;
    import('leaflet').then((L) => {
      // Fix Leaflet default icon path for bundlers
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({ iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png', iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png', shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png' });
      leafletMap.current = L.map(mapRef.current!, {
        center: [17.385, 78.4867],
        zoom: 11,
        zoomControl: true,
        attributionControl: false,
      });
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 19 }).addTo(leafletMap.current);
    });
    return () => { leafletMap.current?.remove(); leafletMap.current = null; };
  }, []);

  // Update markers on vehicle changes
  useEffect(() => {
    if (!leafletMap.current) return;
    import('leaflet').then((L) => {
      vehicles.forEach((v) => {
        if (!v.lastLat || !v.lastLng) return;
        const color = getSpeedColor(v.lastSpeed || 0);
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:34px;height:34px;border-radius:50%;background:${color}22;border:2px solid ${color};display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px ${color}55;font-size:16px;">🚛</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        if (markers.current[v.id]) {
          markers.current[v.id].setLatLng([v.lastLat, v.lastLng]).setIcon(icon);
        } else {
          markers.current[v.id] = L.marker([v.lastLat, v.lastLng], { icon })
            .on('click', () => onSelect(v))
            .bindTooltip(`<b>${v.plateNumber}</b><br/>${v.lastSpeed || 0} km/h`, { permanent: false })
            .addTo(leafletMap.current);
        }
      });
    });
  }, [vehicles, onSelect]);

  return (
    <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
      {/* Leaflet stylesheet */}
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" />
      <div ref={mapRef} style={{ height: 440 }} />
      {/* Speed legend */}
      <div style={{ position: 'absolute', bottom: 12, right: 12, background: 'rgba(0,0,0,0.75)', borderRadius: 8, padding: '0.5rem 0.75rem', fontSize: '0.7rem', display: 'flex', flexDirection: 'column', gap: '0.3rem', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.1)' }}>
        {[['< 60 km/h', '#4ADE80'], ['60–80 km/h', '#FCD34D'], ['> 80 km/h', '#EF4444']].map(([label, color]) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', color: '#fff' }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: color }} />{label}
          </div>
        ))}
      </div>
      {/* Update rate chip */}
      <div style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(0,0,0,0.7)', borderRadius: 99, padding: '0.25rem 0.625rem', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.35rem', backdropFilter: 'blur(10px)' }}>
        <span className="presence-dot online" style={{ width: 6, height: 6 }} /> Live · 10s updates
      </div>
    </div>
  );
}

// ── Trip History playback ────────────────────────────────────
function TripHistory({ vehicles }: { vehicles: any[] }) {
  const [vehicleId, setVehicleId] = useState('');
  const [dateFrom, setDateFrom] = useState(new Date().toISOString().split('T')[0]);
  const [playbackIdx, setPlaybackIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const intervalRef = useRef<any>(null);

  const { data: trips } = useQuery({
    queryKey: ['trips', vehicleId, dateFrom],
    queryFn: () => vehiclesApi.trips(vehicleId, { date: dateFrom }).then((r) => r.data),
    enabled: !!vehicleId,
  });

  const tripList = trips || [];

  const play = () => { setPlaying(true); intervalRef.current = setInterval(() => setPlaybackIdx((i) => { if (i >= tripList.length - 1) { setPlaying(false); clearInterval(intervalRef.current); return i; } return i + 1; }), 300); };
  const pause = () => { setPlaying(false); clearInterval(intervalRef.current); };

  useEffect(() => () => clearInterval(intervalRef.current), []);

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        <select className="input" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} style={{ flex: 1, minWidth: 200 }}>
          <option value="">Select vehicle</option>
          {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plateNumber} – {v.make} {v.model}</option>)}
        </select>
        <input className="input" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} style={{ width: 160 }} />
      </div>

      {tripList.length > 0 ? (
        <div>
          {/* Playback controls */}
          <div className="glass-owner" style={{ padding: '0.875rem 1.25rem', marginBottom: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setPlaybackIdx(0)}><SkipBack size={14} /></button>
            <button className="btn btn-primary-owner btn-sm" onClick={playing ? pause : play} style={{ minWidth: 80, justifyContent: 'center' }}>
              {playing ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Play</>}
            </button>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setPlaybackIdx(tripList.length - 1)}><SkipForward size={14} /></button>
            <input type="range" min={0} max={tripList.length - 1} value={playbackIdx}
              onChange={(e) => setPlaybackIdx(parseInt(e.target.value))}
              style={{ flex: 1, accentColor: '#5C6BC0' }} />
            <span style={{ fontSize: '0.78rem', opacity: 0.5, whiteSpace: 'nowrap' }}>
              {playbackIdx + 1} / {tripList.length} pts
            </span>
          </div>

          {/* Trip table */}
          <div className="table-container">
            <table>
              <thead>
                <tr><th>Start</th><th>End</th><th>Distance</th><th>Duration</th><th>Avg Speed</th><th>Max Speed</th><th>Idle Time</th><th>Stops</th></tr>
              </thead>
              <tbody>
                {tripList.map((t: any, i: number) => (
                  <tr key={t.id} style={{ background: i === playbackIdx ? 'rgba(92,107,192,0.1)' : undefined }}>
                    <td style={{ fontSize: '0.82rem' }}>{t.startTime ? new Date(t.startTime).toLocaleTimeString() : '—'}</td>
                    <td style={{ fontSize: '0.82rem' }}>{t.endTime ? new Date(t.endTime).toLocaleTimeString() : 'In progress'}</td>
                    <td style={{ fontWeight: 600 }}>{t.distanceKm ? `${t.distanceKm.toFixed(1)} km` : '—'}</td>
                    <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{t.durationMinutes ? `${t.durationMinutes} min` : '—'}</td>
                    <td style={{ color: getSpeedColor(t.avgSpeed || 0) }}>{t.avgSpeed ? `${t.avgSpeed} km/h` : '—'}</td>
                    <td style={{ color: getSpeedColor(t.maxSpeed || 0), fontWeight: 600 }}>{t.maxSpeed ? `${t.maxSpeed} km/h` : '—'}</td>
                    <td style={{ opacity: 0.6, fontSize: '0.8rem' }}>{t.idleMinutes ? `${t.idleMinutes} min` : '—'}</td>
                    <td style={{ opacity: 0.6 }}>{t.stopCount ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: '3rem', opacity: 0.3 }}>
          <Navigation size={40} style={{ margin: '0 auto 1rem', display: 'block' }} />
          <p>Select a vehicle and date to view trip history</p>
        </div>
      )}
    </div>
  );
}

// ── Driver Scorecard ─────────────────────────────────────────
function DriverScorecard({ vehicles }: { vehicles: any[] }) {
  const { data: scorecards } = useQuery({
    queryKey: ['scorecards'],
    queryFn: () => vehiclesApi.scorecards().then((r) => r.data),
  });

  return (
    <div>
      <p style={{ opacity: 0.5, fontSize: '0.85rem', marginBottom: '1rem' }}>
        Driver score = 100 − penalties (braking −2, overspeeding −5, harsh acceleration −1.5, collision −20) · Linked to HR profile
      </p>
      <div className="table-container">
        <table>
          <thead>
            <tr><th>Driver</th><th>Vehicle</th><th style={{ textAlign: 'right' }}>Score</th><th>Braking</th><th>Overspeed</th><th>Acceleration</th><th>Collisions</th><th>Grade</th></tr>
          </thead>
          <tbody>
            {!scorecards?.length
              ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No scorecard data yet</td></tr>
              : scorecards.map((s: any) => {
                  const score = s.score ?? 100;
                  const grade = score >= 90 ? { label: 'A+', color: '#4ADE80' } : score >= 75 ? { label: 'B', color: '#FCD34D' } : score >= 50 ? { label: 'C', color: '#F97316' } : { label: 'D', color: '#EF4444' };
                  return (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 600 }}>{s.driver?.firstName} {s.driver?.lastName}</td>
                      <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{s.vehicle?.plateNumber}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'flex-end' }}>
                          <div style={{ width: 60, height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${score}%`, background: grade.color, borderRadius: 99, transition: 'width 0.4s' }} />
                          </div>
                          <span style={{ fontFamily: 'Outfit', fontWeight: 800, color: grade.color }}>{score}</span>
                        </div>
                      </td>
                      <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{s.harshBrakingCount ?? 0}</td>
                      <td style={{ color: '#FCA5A5', fontSize: '0.82rem' }}>{s.overspeedCount ?? 0}</td>
                      <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{s.harshAccelCount ?? 0}</td>
                      <td style={{ color: '#EF4444', fontWeight: 600 }}>{s.collisionCount ?? 0}</td>
                      <td><span style={{ fontSize: '0.75rem', fontWeight: 800, padding: '0.2rem 0.5rem', borderRadius: 6, background: `${grade.color}18`, color: grade.color, border: `1px solid ${grade.color}35` }}>{grade.label}</span></td>
                    </tr>
                  );
                })
            }
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Fuel Log ─────────────────────────────────────────────────
function FuelLog({ vehicles }: { vehicles: any[] }) {
  const [vehicleId, setVehicleId] = useState('');
  const { data: logs } = useQuery({
    queryKey: ['fuel-logs', vehicleId],
    queryFn: () => vehiclesApi.fuelLogs(vehicleId).then((r) => r.data),
    enabled: !!vehicleId,
  });

  return (
    <div>
      <div style={{ marginBottom: '1rem' }}>
        <select className="input" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} style={{ maxWidth: 300 }}>
          <option value="">Select vehicle</option>
          {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plateNumber}</option>)}
        </select>
      </div>
      <div className="table-container">
        <table>
          <thead>
            <tr><th>Date</th><th>Odometer</th><th>Liters</th><th>Cost/L</th><th>Total Cost</th><th>Mileage</th><th>Source</th><th>Notes</th></tr>
          </thead>
          <tbody>
            {!logs?.length
              ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>
                  {vehicleId ? 'No fuel records yet' : 'Select a vehicle'}
                </td></tr>
              : logs.map((l: any) => (
                  <tr key={l.id}>
                    <td style={{ fontSize: '0.82rem', opacity: 0.7 }}>{new Date(l.date).toLocaleDateString('en-IN')}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}>{l.odometer?.toLocaleString('en-IN')} km</td>
                    <td style={{ fontWeight: 600 }}>{l.liters}L</td>
                    <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>₹{l.pricePerLiter}</td>
                    <td style={{ fontWeight: 600, color: '#FCA5A5' }}>₹{(l.liters * l.pricePerLiter).toFixed(0)}</td>
                    <td style={{ color: getSpeedColor(l.mileage || 0), fontWeight: 600 }}>{l.mileage ? `${l.mileage.toFixed(1)} km/L` : '—'}</td>
                    <td><span className="badge badge-blue" style={{ fontSize: '0.62rem' }}>{l.source || 'MANUAL'}</span></td>
                    <td style={{ opacity: 0.45, fontSize: '0.78rem' }}>{l.notes || '—'}</td>
                  </tr>
                ))
            }
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Maintenance ──────────────────────────────────────────────
function Maintenance({ vehicles }: { vehicles: any[] }) {
  const { data: records } = useQuery({
    queryKey: ['maintenance'],
    queryFn: () => vehiclesApi.maintenance().then((r) => r.data),
  });

  const isDue = (r: any) => r.nextDueKm && r.vehicle?.lastOdometer >= r.nextDueKm;

  return (
    <div>
      <p style={{ opacity: 0.5, fontSize: '0.85rem', marginBottom: '1rem' }}>
        Service scheduler · OBD fault codes · Repair cost log
      </p>
      <div className="table-container">
        <table>
          <thead>
            <tr><th>Vehicle</th><th>Service Type</th><th>Last Done</th><th>Odometer</th><th>Next Due (km)</th><th>Next Due (date)</th><th>Repair Cost</th><th>Status</th></tr>
          </thead>
          <tbody>
            {!records?.length
              ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No maintenance records</td></tr>
              : records.map((r: any) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.vehicle?.plateNumber}</td>
                    <td>{r.serviceType}</td>
                    <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{r.lastServiceDate ? new Date(r.lastServiceDate).toLocaleDateString('en-IN') : '—'}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{r.lastServiceKm?.toLocaleString('en-IN')} km</td>
                    <td style={{ color: isDue(r) ? '#FCA5A5' : '#4ADE80', fontWeight: 600, fontFamily: 'monospace' }}>{r.nextDueKm?.toLocaleString('en-IN')} km</td>
                    <td style={{ fontSize: '0.82rem', color: r.nextDueDate && new Date(r.nextDueDate) < new Date() ? '#FCA5A5' : 'inherit' }}>
                      {r.nextDueDate ? new Date(r.nextDueDate).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td style={{ fontWeight: 600 }}>₹{r.repairCost?.toLocaleString('en-IN') || 0}</td>
                    <td>
                      <span className={`badge ${isDue(r) ? 'badge-red' : 'badge-green'}`}>
                        {isDue(r) ? 'DUE ⚠' : 'OK'}
                      </span>
                    </td>
                  </tr>
                ))
            }
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── MAIN ─────────────────────────────────────────────────────
export default function FleetPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('live');
  const [selectedVehicle, setSelectedVehicle] = useState<any>(null);
  const [liveVehicles, setLiveVehicles] = useState<any[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => vehiclesApi.list().then((r) => r.data),
    refetchInterval: 30000,
  });

  // Seed live vehicles from initial fetch
  useEffect(() => { if (data?.data) setLiveVehicles(data.data); }, [data]);

  // Socket.io live updates
  useEffect(() => {
    const unsub = onVehicleUpdate((upd: any) => {
      setLiveVehicles((prev) => prev.map((v) => v.id === upd.vehicleId
        ? { ...v, lastLat: upd.lat, lastLng: upd.lng, lastSpeed: upd.speed, lastHeading: upd.heading, updatedAt: new Date().toISOString() }
        : v
      ));
    });
    return () => {};
  }, []);

  const vehicles = liveVehicles;
  const activeVehicles = vehicles.filter((v) => (v.lastSpeed || 0) > 0).length;
  const overspeedVehicles = vehicles.filter((v) => (v.lastSpeed || 0) > 80);
  const totalDistance = vehicles.reduce((s, v) => s + (v.todayKm || 0), 0);

  const TABS: { key: Tab; label: string; icon: any }[] = [
    { key: 'live', label: 'Live Map', icon: MapPin },
    { key: 'trips', label: 'Trip History', icon: Navigation },
    { key: 'scorecard', label: 'Driver Scorecard', icon: Activity },
    { key: 'fuel', label: 'Fuel Log', icon: Fuel },
    { key: 'maintenance', label: 'Maintenance', icon: Wrench },
  ];

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>🚛 FleetTrack GPS</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Live tracking · Geofencing · Trip history · Driver scorecard
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', opacity: 0.5, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <span className="presence-dot online" style={{ width: 7, height: 7 }} /> Socket.io Live
            </span>
            <button className="btn btn-primary-owner btn-sm"><Plus size={14} /> Add Vehicle</button>
          </div>
        </div>
      </div>

      <div className="page-body">
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <StatCard label="Total Vehicles" value={vehicles.length} icon={Truck} color="#9FA8DA" />
          <StatCard label="Active Now" value={activeVehicles} icon={Zap} color="#4ADE80" sub="speed > 0 km/h" />
          <StatCard label="Overspeeding" value={overspeedVehicles.length} icon={AlertTriangle} color="#EF4444" sub="> 80 km/h" />
          <StatCard label="Today Distance" value={`${totalDistance.toFixed(0)} km`} icon={TrendingUp} color="#60A5FA" />
        </div>

        {/* Sub-tabs */}
        <div style={{ display: 'flex', gap: '0.375rem', marginBottom: '1.25rem', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: '0.75rem', flexWrap: 'wrap' }}>
          {TABS.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setTab(key)}
              className={tab === key ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}>
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        {/* ── LIVE TAB ───── */}
        {tab === 'live' && (
          <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '1rem' }}>

            {/* Vehicle list */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', overflowY: 'auto', maxHeight: 500 }}>
              {isLoading
                ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 80, borderRadius: 10 }} />)
                : vehicles.map((v) => {
                    const speed = v.lastSpeed || 0;
                    const color = getSpeedColor(speed);
                    const isSelected = selectedVehicle?.id === v.id;
                    return (
                      <motion.div key={v.id} whileHover={{ x: 2 }}
                        onClick={() => setSelectedVehicle(isSelected ? null : v)}
                        className="glass-owner"
                        style={{ padding: '0.75rem', cursor: 'pointer', borderColor: isSelected ? 'rgba(92,107,192,0.5)' : undefined, background: isSelected ? 'rgba(92,107,192,0.1)' : undefined }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.375rem' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{v.plateNumber}</div>
                          <span style={{ fontSize: '0.65rem', padding: '0.15rem 0.45rem', borderRadius: 99, background: `${color}15`, color, border: `1px solid ${color}30`, fontWeight: 700 }}>
                            {speed > 0 ? `${speed} km/h` : 'PARKED'}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', opacity: 0.5 }}>{v.make} {v.model} · {v.type}</div>
                        <div style={{ marginTop: '0.375rem', display: 'flex', gap: '0.75rem', fontSize: '0.72rem', opacity: 0.45 }}>
                          {v.driverName && <span><Users size={10} style={{ verticalAlign: 'middle', marginRight: 3 }} />{v.driverName}</span>}
                          {v.todayKm > 0 && <span>📍 {v.todayKm?.toFixed(1)} km today</span>}
                        </div>
                        {/* Speed bar */}
                        <div style={{ marginTop: '0.5rem', height: 3, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}>
                          <motion.div style={{ height: '100%', background: color, borderRadius: 99 }}
                            animate={{ width: `${Math.min(speed / 120 * 100, 100)}%` }} transition={{ type: 'spring', stiffness: 120 }} />
                        </div>
                      </motion.div>
                    );
                  })
              }
            </div>

            {/* Map */}
            <div>
              <LiveMap vehicles={vehicles} selected={selectedVehicle} onSelect={setSelectedVehicle} />

              {/* Selected vehicle info overlay */}
              <AnimatePresence>
                {selectedVehicle && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className="glass-owner" style={{ marginTop: '0.875rem', padding: '1rem', display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.75rem' }}>
                    {[
                      { label: 'Speed', value: `${selectedVehicle.lastSpeed || 0} km/h`, color: getSpeedColor(selectedVehicle.lastSpeed || 0) },
                      { label: 'Status', value: getSpeedLabel(selectedVehicle.lastSpeed || 0), color: getSpeedColor(selectedVehicle.lastSpeed || 0) },
                      { label: 'Heading', value: selectedVehicle.lastHeading ? `${selectedVehicle.lastHeading}°` : '—', color: '#9FA8DA' },
                      { label: 'Last Update', value: selectedVehicle.updatedAt ? new Date(selectedVehicle.updatedAt).toLocaleTimeString() : '—', color: '#9FA8DA' },
                      { label: 'Today KM', value: `${selectedVehicle.todayKm?.toFixed(1) || 0} km`, color: '#60A5FA' },
                    ].map(({ label, value, color }) => (
                      <div key={label} style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.68rem', opacity: 0.45, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.2rem' }}>{label}</div>
                        <div style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.95rem', color }}>{value}</div>
                      </div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        {tab === 'trips' && <TripHistory vehicles={vehicles} />}
        {tab === 'scorecard' && <DriverScorecard vehicles={vehicles} />}
        {tab === 'fuel' && <FuelLog vehicles={vehicles} />}
        {tab === 'maintenance' && <Maintenance vehicles={vehicles} />}
      </div>
    </div>
  );
}
