import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight, Bike, Box, CircleHelp, Compass, Footprints, House, Layers, Link2, LocateFixed, MapPin, Maximize, Minus, Moon, Play, Plus,
  RotateCcw, RotateCw, Search, Sun, Tag, X,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import { campus, coverage, directory, urbanFeatures } from './data/campus.ts';
import { entrance, posgradoGate } from './data/landmarks.ts';
import { fieldBuildings, fieldGroves } from './data/levantamiento.ts';
import { collapseGroups, placeUrl, searchPlaces, similarPlaces } from './domain/campus.ts';
import type { Place, Point } from './domain/campus.ts';
import { MapSurface } from './map/MapSurface.tsx';
import { MiniMap } from './map/MiniMap.tsx';
import { campusCamera, fitCamera, homeCamera, panCamera, rotateCamera, toWorld, zoomAt } from './map/projection.ts';
import type { Camera, Viewport } from './map/projection.ts';
import { accuracyRing, positionError, readPosition } from './map/position.ts';
import type { UserPosition } from './map/position.ts';
import { campusRoute, notableGap } from './map/route.ts';
import type { TravelMode } from './map/route.ts';
import { createScene } from './map/scene.ts';
import type { MapMode } from './map/scene.ts';
import { themeForTimeOfDay, toggleTimeOfDay } from './map/weather.ts';
import type { TimeOfDay, Weather } from './map/weather.ts';

const AmbientePanel = lazy(() => import('./map/AmbientePanel.tsx'));

const scene = createScene([...campus, ...fieldBuildings, ...fieldGroves], coverage, urbanFeatures);
const motionPreference = '(prefers-reduced-motion: reduce)';

function placeFromLocation(): Place | undefined {
  const id = new URLSearchParams(window.location.search).get('lugar');
  return directory.find((place) => place.id === id);
}

function hasUnknownPlace(): boolean {
  return !!new URLSearchParams(window.location.search).get('lugar') && !placeFromLocation();
}

function placesById(ids: readonly string[] = []): Place[] {
  return ids.flatMap((id) => directory.find((place) => place.id === id) ?? []);
}

function groupOf(place: Place): Place | undefined {
  return directory.find(({ members }) => members && members.length > 1 && members.includes(place.id));
}

// Puertas con acceso al campus desde las que se calcula un recorrido.
const gates = {
  juanXxiii: { label: 'Entrada principal', from: 'desde la entrada principal', position: entrance },
  posgrado: { label: 'Puerta de Posgrado', from: 'desde la Puerta de Posgrado', position: posgradoGate.position },
} as const;
type Gate = keyof typeof gates;

const buildingCount = (count: number) => `${count} ${count === 1 ? 'edificio' : 'edificios'}`;

function framePoints(camera: Camera, points: readonly Point[]): Camera {
  // La vista ocupa toda la ventana; en pantallas angostas la ficha cubre la mitad de abajo.
  const screenView = { width: window.innerWidth, height: window.innerHeight };
  return screenView.width <= 760 ? fitCamera(camera, points, screenView, 0.18, 0.5) : fitCamera(camera, points, screenView);
}

function focusPlace(camera: Camera, place?: Place): Camera {
  if (place?.members) return framePoints(camera, placesById(place.members).flatMap(({ position }) => position ? [toWorld(position)] : []));
  return place?.position ? { ...camera, center: toWorld(place.position), zoom: Math.max(camera.zoom, 1.65) } : camera;
}

function IconButton({ label, className = '', type = 'button', ...props }: ComponentProps<'button'> & { label: string }) {
  return <button {...props} type={type} className={`icon-button ${className}`} title={label} aria-label={label} />;
}

export function App() {
  const [selected, setSelected] = useState(placeFromLocation);
  const [unknownPlace, setUnknownPlace] = useState(hasUnknownPlace);
  const [camera, setCamera] = useState(() => focusPlace(homeCamera, placeFromLocation()));
  const [view, setView] = useState<Viewport>({ width: 0, height: 0 });
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('dia');
  const [weather, setWeather] = useState<Weather>('despejado');
  const [ambienteOpen, setAmbienteOpen] = useState(false);
  const [mode, setMode] = useState<MapMode>('map');
  const [labels, setLabels] = useState(false);
  const [animation, setAnimation] = useState(() => !matchMedia(motionPreference).matches);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>();
  const [gate, setGate] = useState<Gate>('juanXxiii');
  const [explorerMode, setExplorerMode] = useState<TravelMode>();
  // La ubicación vive solo en memoria: el visor no la pone en la URL, no la guarda y no la envía.
  const [here, setHere] = useState<UserPosition>();
  const [hereMessage, setHereMessage] = useState('');
  const hereRequest = useRef(0);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const ambienteToggle = useRef<HTMLButtonElement>(null);
  const ambientePanel = useRef<HTMLDivElement>(null);
  const detailClose = useRef<HTMLButtonElement>(null);
  const selectedFrom = useRef<HTMLElement | null>(null);
  const help = useRef<HTMLDialogElement>(null);
  const helpToggle = useRef<HTMLButtonElement>(null);
  const theme = themeForTimeOfDay(timeOfDay);
  const exactMatches = collapseGroups(searchPlaces(directory, query));
  const suggestions = exactMatches.length ? [] : collapseGroups(similarPlaces(directory, query));
  const matches = exactMatches.length ? exactMatches : suggestions;
  const members = placesById(selected?.members);
  const group = selected && groupOf(selected);
  const destination = selected?.id === 'entrada-juan-xxiii' || selected?.outsideCampus ? undefined : selected?.position;
  const route = useMemo(() => destination && travelMode
    ? campusRoute(scene, toWorld(gates[gate].position), toWorld(destination), travelMode)
    : undefined, [destination, gate, travelMode]);

  function setPlace(place?: Place, from?: HTMLElement) {
    selectedFrom.current = from ?? selectedFrom.current;
    setSelected(place);
    setUnknownPlace(false);
    setCopyStatus('');
    if (place) {
      setSearchOpen(false);
      setAmbienteOpen(false);
      setCamera((current) => focusPlace(current, place));
    }
    const url = placeUrl(window.location.href, place?.id);
    if (url.href !== window.location.href) window.history.pushState(null, '', url);
  }

  function closeDetail() {
    setPlace();
    if (selectedFrom.current?.isConnected) selectedFrom.current.focus();
    else searchToggle.current?.focus();
  }

  // El enlace no lleva a ninguna ficha: se quita de la URL sin agregar un paso al historial.
  function dismissUnknownPlace() {
    setUnknownPlace(false);
    window.history.replaceState(null, '', placeUrl(window.location.href));
  }

  // Una lectura por toque. El navegador pide permiso aquí y no al abrir la página.
  function locate() {
    if (unknownPlace) dismissUnknownPlace();
    if (selected) setPlace();
    setSearchOpen(false);
    setAmbienteOpen(false);
    setHere(undefined);
    const request = ++hereRequest.current;
    if (!('geolocation' in navigator)) {
      setHereMessage('Este navegador no permite obtener tu ubicación.');
      return;
    }
    setHereMessage('Buscando tu ubicación…');
    navigator.geolocation.getCurrentPosition((reading) => {
      if (request !== hereRequest.current) return;
      const { position, message } = readPosition(reading, scene.campus?.ring ?? []);
      setHere(position);
      setHereMessage(message);
      if (position) setCamera((current) => framePoints(current, accuracyRing(position)));
    }, ({ code }) => {
      if (request === hereRequest.current) setHereMessage(positionError(code));
    }, { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 });
  }

  function forgetPosition() {
    hereRequest.current++;
    setHere(undefined);
    setHereMessage('');
  }

  function openSearch() {
    if (unknownPlace) dismissUnknownPlace();
    setAmbienteOpen(false);
    setSearchOpen(true);
  }

  function closeSearch() {
    setSearchOpen(false);
    searchToggle.current?.focus();
  }

  function openAmbiente() {
    setSearchOpen(false);
    setAmbienteOpen(true);
  }

  function closeAmbiente() {
    setAmbienteOpen(false);
    ambienteToggle.current?.focus();
  }

  function openHelp() {
    setAmbienteOpen(false);
    help.current?.showModal();
  }

  function changeZoom(factor: number) {
    if (view.width && view.height) {
      setCamera((current) => zoomAt(current, factor, [view.width / 2, view.height / 2], view));
    }
  }

  function resetView(target = homeCamera) {
    if (selected) setPlace();
    setCamera(target);
  }

  function toggleTheme() {
    setTimeOfDay((current) => toggleTimeOfDay(current));
  }

  useEffect(() => {
    if (searchOpen) searchField.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!ambienteOpen) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (ambientePanel.current?.contains(target) || ambienteToggle.current?.contains(target)) return;
      setAmbienteOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [ambienteOpen]);

  useEffect(() => {
    if (selected) detailClose.current?.focus();
  }, [selected]);

  useEffect(() => {
    const preference = matchMedia(motionPreference);
    const update = () => setAnimation(!preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    function restorePlace() {
      const place = placeFromLocation();
      setSelected(place);
      setUnknownPlace(hasUnknownPlace());
      setCopyStatus('');
      if (place) {
        setSearchOpen(false);
        setCamera((current) => focusPlace(current, place));
      }
    }
    window.addEventListener('popstate', restorePlace);
    return () => window.removeEventListener('popstate', restorePlace);
  }, []);

  useEffect(() => {
    const arrows: Record<string, Point> = { ArrowUp: [0, 55], ArrowDown: [0, -55], ArrowLeft: [55, 0], ArrowRight: [-55, 0] };
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || help.current?.open) return;
      if (event.key === 'Escape') {
        if (ambienteOpen) closeAmbiente();
        else if (searchOpen) closeSearch();
        else if (selected) closeDetail();
        else if (unknownPlace) dismissUnknownPlace();
        else if (hereMessage) forgetPosition();
        else if (explorerMode) setExplorerMode(undefined);
        return;
      }
      if ((event.target as HTMLElement).closest('input, textarea, [contenteditable]')) return;
      const key = event.key.toLowerCase();
      if (arrows[event.key]) {
        if (explorerMode) return;
        if (view.width && view.height) setCamera((current) => panCamera(current, arrows[event.key], view));
      } else {
        switch (key) {
          case '/': openSearch(); break;
          case 'q': setCamera((current) => rotateCamera(current, -1)); break;
          case 'e': setCamera((current) => rotateCamera(current, 1)); break;
          case 'h': case '0': resetView(); break;
          case '+': case '=': changeZoom(1.23); break;
          case '-': changeZoom(1 / 1.23); break;
          case 'n': toggleTheme(); break;
          case 'l': setLabels((current) => !current); break;
          case 'a': setAnimation((current) => !current); break;
          case '?': openHelp(); break;
          default: return;
        }
      }
      event.preventDefault();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });

  async function copyPlaceLink(place: Place) {
    try {
      await navigator.clipboard.writeText(placeUrl(window.location.href, place.id).href);
      setCopyStatus('Enlace copiado.');
    } catch {
      setCopyStatus('Puedes copiar el enlace desde la barra de direcciones.');
    }
  }

  return (
    <main className="viewer" data-theme={theme} data-time={timeOfDay} data-weather={weather} data-mode={mode}>
      <MapSurface
        view={view}
        camera={camera}
        onCamera={setCamera}
        onResize={setView}
        scene={scene}
        theme={theme}
        timeOfDay={timeOfDay}
        weather={weather}
        mode={mode}
        labels={labels}
        animation={animation}
        route={route?.points}
        here={here}
        explorerMode={explorerMode}
        places={directory}
        selected={selected?.id}
        onSelect={(place) => setPlace(place, document.activeElement as HTMLElement)}
      />

      <header className="identity">
        <h1>UNPRG<span> Mini</span></h1>
        <p className="identity-location"><span aria-hidden="true" /> Ciudad Universitaria · Lambayeque</p>
      </header>

      <div className="tools">
        <button
          ref={searchToggle}
          className="tool-button search-toggle"
          type="button"
          aria-label="Buscar un lugar"
          aria-expanded={searchOpen}
          aria-controls="place-search"
          onClick={() => searchOpen ? closeSearch() : openSearch()}
        >
          <Search size={17} aria-hidden="true" /> <span>Buscar</span><kbd>/</kbd>
        </button>
        <IconButton label="Estoy aquí" aria-pressed={!!here} onClick={locate}><LocateFixed size={18} aria-hidden="true" /></IconButton>
        <button className="icon-button" type="button" ref={helpToggle} title="Cómo moverse" aria-label="Cómo moverse" onClick={openHelp}>
          <CircleHelp size={18} aria-hidden="true" />
        </button>
      </div>

      <div id="place-search" hidden={!searchOpen} className="search-panel panel">
        {searchOpen && (
          <>
            <div className="panel-title">
              <label htmlFor="place-query">Buscar un lugar</label>
              <IconButton label="Cerrar búsqueda" onClick={closeSearch}><X size={17} aria-hidden="true" /></IconButton>
            </div>
            <form onSubmit={(event) => {
              event.preventDefault();
              if (matches.length === 1) setPlace(matches[0], searchToggle.current ?? undefined);
            }}>
              <input ref={searchField} id="place-query" type="search" value={query} placeholder="Nombre o sigla" onChange={(event) => setQuery(event.target.value)} />
            </form>
            {suggestions.length > 0 && <p role="status">No hay resultados exactos. Quizá buscas:</p>}
            {matches.length ? (
              <ul className="search-results">
                {matches.map((place) => (
                  <li key={place.id}>
                    <button type="button" onClick={() => setPlace(place, searchToggle.current ?? undefined)}>
                      <MapPin size={16} aria-hidden="true" />
                      <span>{place.name}{place.members && place.members.length > 1 && <small> {buildingCount(place.members.length)}</small>}</span>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p role="status">No hay resultados. Prueba con «Pabellón 1».</p>}
            <p className="panel-note">Las fichas indican si su ubicación está confirmada o pendiente.</p>
          </>
        )}
      </div>

      <nav className="map-controls" aria-label="Controles del mapa">
        <div className="button-stack">
          <IconButton label="Acercar" onClick={() => changeZoom(1.23)} disabled={camera.zoom >= 5}><Plus size={20} aria-hidden="true" /></IconButton>
          <IconButton label="Alejar" onClick={() => changeZoom(1 / 1.23)} disabled={camera.zoom <= 0.7}><Minus size={20} aria-hidden="true" /></IconButton>
        </div>
        <div className="button-stack">
          <IconButton label="Girar a la izquierda" onClick={() => setCamera((current) => rotateCamera(current, -1))}><RotateCcw size={16} aria-hidden="true" /></IconButton>
          <IconButton label="Girar a la derecha" onClick={() => setCamera((current) => rotateCamera(current, 1))}><RotateCw size={16} aria-hidden="true" /></IconButton>
        </div>
        <div className="button-stack">
          <IconButton label="Restablecer orientación" onClick={() => setCamera((current) => ({ ...current, turn: 0 }))}>
            <Compass size={19} aria-hidden="true" style={{ transform: `rotate(${camera.turn * 45}deg)` }} />
          </IconButton>
          <IconButton label="Vista inicial" onClick={() => resetView()}><House size={17} aria-hidden="true" /></IconButton>
          <IconButton label="Ver campus completo" onClick={() => resetView(campusCamera)}><Maximize size={17} aria-hidden="true" /></IconButton>
        </div>
        <output className="angle" aria-label="Ángulo de giro">{camera.turn * 45}°</output>
      </nav>

      <nav className="map-modes" aria-label="Capas del mapa">
        <button className="tool-button" type="button" aria-label="Animación" aria-pressed={animation} disabled={mode === 'layers'} onClick={() => setAnimation((current) => !current)}>
          <Play size={15} aria-hidden="true" /> <span>Animación</span>
        </button>
        <button className="tool-button" type="button" aria-label="Maqueta" aria-pressed={mode === 'model'} onClick={() => setMode((current) => current === 'model' ? 'map' : 'model')}>
          <Box size={15} aria-hidden="true" /> <span>Maqueta</span>
        </button>
        <button className="tool-button" type="button" aria-label="Radiografía" aria-pressed={mode === 'layers'} onClick={() => setMode((current) => current === 'layers' ? 'map' : 'layers')}>
          <Layers size={15} aria-hidden="true" /> <span>Radiografía</span>
        </button>
        <button className="tool-button" type="button" aria-label="Etiquetas" aria-pressed={labels} onClick={() => setLabels((current) => !current)}>
          <Tag size={16} aria-hidden="true" /> <span>Etiquetas</span>
        </button>
        <button
          ref={ambienteToggle}
          className="tool-button ambiente-toggle"
          type="button"
          onClick={() => ambienteOpen ? closeAmbiente() : openAmbiente()}
          aria-label="Ambiente"
          aria-expanded={ambienteOpen}
          aria-controls="ambiente-panel"
        >
          {theme === 'day' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          {weather !== 'despejado' && <i className="ambiente-dot" aria-hidden="true" />}
          <span>Ambiente</span>
        </button>
        {mode === 'layers' && <p className="layer-key"><i /> Caminos resaltados <i /> Edificios con fachadas de referencia</p>}
      </nav>

      {ambienteOpen && (
        <Suspense fallback={null}>
          <AmbientePanel
            panelRef={ambientePanel}
            timeOfDay={timeOfDay}
            weather={weather}
            onTimeOfDay={setTimeOfDay}
            onWeather={setWeather}
          />
        </Suspense>
      )}

      <nav className="explore-tools" aria-label="Explorar la maqueta">
        <button className="tool-button" type="button" aria-pressed={explorerMode === 'walking'} onClick={() => setExplorerMode((current) => current === 'walking' ? undefined : 'walking')}>
          <Footprints size={17} aria-hidden="true" /> Caminar
        </button>
        <button className="tool-button" type="button" aria-pressed={explorerMode === 'cycling'} onClick={() => setExplorerMode((current) => current === 'cycling' ? undefined : 'cycling')}>
          <Bike size={17} aria-hidden="true" /> Bicicleta
        </button>
        {explorerMode && <p id="explore-hint" className="explore-hint" role="status">Toca el mapa para colocarte. Usa las flechas o los botones para moverte.</p>}
      </nav>

      <MiniMap scene={scene} camera={camera} view={view} route={route?.points} focus={(center) => setCamera((current) => ({ ...current, center }))} />

      {unknownPlace && (
        <aside aria-labelledby="unknown-place-title" className="place-panel panel" role="alert">
          <div className="panel-title">
            <h2 id="unknown-place-title">No encontramos ese lugar</h2>
            <IconButton label="Cerrar aviso" onClick={dismissUnknownPlace}><X size={17} aria-hidden="true" /></IconButton>
          </div>
          <p>El enlace apunta a una ficha que no existe o que cambió de nombre. Puedes buscar el lugar por su nombre o sigla.</p>
          <div className="place-actions">
            <button className="tool-button" type="button" onClick={openSearch}><Search size={15} aria-hidden="true" /> Buscar lugar</button>
          </div>
        </aside>
      )}

      {hereMessage && !selected && !unknownPlace && (
        <aside aria-labelledby="here-title" className="place-panel panel">
          <div className="panel-title">
            <h2 id="here-title">Estoy aquí</h2>
            <IconButton label="Quitar mi ubicación" onClick={forgetPosition}><X size={17} aria-hidden="true" /></IconButton>
          </div>
          <p role="status">{hereMessage}</p>
          <p className="panel-note">El mapa no envía ni guarda tu ubicación.</p>
          <div className="place-actions">
            <button className="tool-button" type="button" onClick={locate}><LocateFixed size={15} aria-hidden="true" /> Actualizar</button>
          </div>
        </aside>
      )}

      {selected && (
        <aside aria-labelledby="place-title" className="place-panel panel">
          <div className="panel-title">
            <span className="place-category"><MapPin size={15} aria-hidden="true" /> {selected.category}</span>
            <button className="icon-button" type="button" ref={detailClose} title="Cerrar ficha" aria-label="Cerrar ficha" onClick={closeDetail}>
              <X size={17} aria-hidden="true" />
            </button>
          </div>
          <h2 id="place-title">{selected.name}</h2>
          {selected.code && selected.near && (
            <p className="panel-note">Edificio {selected.code} · a unos {selected.near.meters} m de {selected.near.name}</p>
          )}
          <p>{selected.description}</p>
          {members.length > 0 && (
            <section aria-label="Edificios">
              <h3>{buildingCount(members.length)} en el mapa</h3>
              <ol className="member-list">
                {members.map((place, index) => (
                  <li key={place.id}>
                    <button type="button" onClick={() => setPlace(place)}>
                      <b>{index + 1}</b>
                      <span>{place.near ? `A unos ${place.near.meters} m de ${place.near.name}` : place.name}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {group && (
            <button className="tool-button" type="button" onClick={() => setPlace(group)}>Ver sus {buildingCount(group.members!.length)}</button>
          )}
          {selected.accessibility && <p className="panel-note"><strong>Acceso observado:</strong> {selected.accessibility}</p>}
          <p className="panel-note">{selected.source.label}</p>
          <div className="place-actions">
            <button className="tool-button" type="button" onClick={() => void copyPlaceLink(selected)}>
              <Link2 size={15} aria-hidden="true" /> Copiar enlace
            </button>
            {selected.source.url && <a href={selected.source.url} target="_blank" rel="noreferrer">Ver referencia <ArrowUpRight size={14} aria-hidden="true" /></a>}
          </div>
          <p className="copy-status" role="status">{copyStatus}</p>
          {destination && (
            <section className="place-route" aria-label="Cómo llegar">
              <h3>Cómo llegar</h3>
              <div className="place-actions" role="group" aria-label="Puerta de salida">
                {(Object.keys(gates) as Gate[]).map((id) => (
                  <button type="button" className="tool-button" key={id} aria-pressed={gate === id} onClick={() => setGate(id)}>{gates[id].label}</button>
                ))}
              </div>
              <div className="place-actions">
                <button type="button" className="tool-button" aria-pressed={travelMode === 'walking'} onClick={() => setTravelMode((current) => current === 'walking' ? undefined : 'walking')}>
                  <Footprints size={15} aria-hidden="true" /> A pie
                </button>
                <button type="button" className="tool-button" aria-pressed={travelMode === 'cycling'} onClick={() => setTravelMode((current) => current === 'cycling' ? undefined : 'cycling')}>
                  <Bike size={15} aria-hidden="true" /> En bicicleta
                </button>
              </div>
              <p className="panel-note" role="status">
                {route ? `Recorrido orientativo: ${Math.round(route.length)} m ${gates[gate].from} hasta el camino más cercano.${
                  route.gap >= notableGap ? ` Desde ahí faltan unos ${Math.round(route.gap / 10) * 10} m en línea recta, sin un camino dibujado.` : ''}`
                  : travelMode === 'cycling' ? `No hay un recorrido en bicicleta confirmado ${gates[gate].from}.`
                  : travelMode === 'walking' ? `No hay un recorrido a pie conectado ${gates[gate].from}.`
                  : 'Elige desde qué puerta y cómo quieres llegar.'}
              </p>
            </section>
          )}
        </aside>
      )}

      <footer className="credits">
        <span>Demo no oficial</span><span aria-hidden="true">·</span>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
        <span aria-hidden="true">·</span>
        <a href="https://github.com/jackhfernandez/unprgmini" target="_blank" rel="noreferrer">Proyecto</a>
      </footer>

      <dialog ref={help} className="help panel" aria-labelledby="help-title" onClose={() => helpToggle.current?.focus()}>
        <div className="panel-title">
          <h2 id="help-title">Cómo moverse</h2>
          <form method="dialog"><IconButton type="submit" label="Cerrar ayuda" autoFocus><X size={17} aria-hidden="true" /></IconButton></form>
        </div>
        <dl>
          <dt>Mover el mapa</dt><dd>Arrastra o usa las flechas.</dd>
          <dt>Explorar la maqueta</dt><dd>Elige Caminar o Bicicleta y toca el mapa para colocar al personaje (<kbd>Intro</kbd> lo coloca en el centro). Muévete con las flechas o los botones de dirección; la cámara te acompaña.</dd>
          <dt>Acercar y alejar</dt><dd>Rueda, pellizco o <kbd>+</kbd> <kbd>−</kbd>.</dd>
          <dt>Girar la vista</dt><dd>Botones de giro o <kbd>Q</kbd> <kbd>E</kbd>.</dd>
          <dt>Día y noche</dt><dd><kbd>N</kbd> para alternar día y noche, o usa Ambiente.</dd>
          <dt>Estoy aquí</dt><dd>Marca dónde estás, con su margen de error. Pide permiso al tocarlo; el mapa no envía ni guarda tu ubicación.</dd>
          <dt>Buscar y volver</dt><dd><kbd>/</kbd> para buscar, <kbd>H</kbd> para volver.</dd>
        </dl>
        <p>Los edificios sin ficha son volúmenes orientativos tomados de OpenStreetMap.</p>
        <p>Los puntos azules marcan rampas o rebajes fotografiados. La ubicación es aproximada y no indica que todo el recorrido sea accesible.</p>
      </dialog>
    </main>
  );
}
