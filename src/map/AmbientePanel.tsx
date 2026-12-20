import type { RefObject } from 'react';
import { Cloud, CloudDrizzle, CloudRain, Moon, Sun, Sunrise, Sunset, Wind } from 'lucide-react';
import { TIME_OF_DAY_OPTIONS, WEATHER_OPTIONS } from './weather.ts';
import type { TimeOfDay, Weather } from './weather.ts';

const TIME_META: Record<TimeOfDay, { label: string; Icon: typeof Sun }> = {
  amanecer: { label: 'Amanecer', Icon: Sunrise },
  dia: { label: 'Día', Icon: Sun },
  anochecer: { label: 'Anochecer', Icon: Sunset },
  noche: { label: 'Noche', Icon: Moon },
};

const WEATHER_META: Record<Weather, { label: string; Icon: typeof Sun }> = {
  despejado: { label: 'Despejado', Icon: Sun },
  nublado: { label: 'Nublado', Icon: Cloud },
  garua: { label: 'Garúa', Icon: CloudDrizzle },
  lluvia: { label: 'Lluvia', Icon: CloudRain },
  ventarron: { label: 'Ventarrón', Icon: Wind },
};

export interface AmbientePanelProps {
  panelRef: RefObject<HTMLDivElement | null>;
  timeOfDay: TimeOfDay;
  weather: Weather;
  onTimeOfDay: (value: TimeOfDay) => void;
  onWeather: (value: Weather) => void;
}

export default function AmbientePanel({ panelRef, timeOfDay, weather, onTimeOfDay, onWeather }: AmbientePanelProps) {
  return (
    <div
      ref={panelRef}
      id="ambiente-panel"
      className="ambiente-panel panel"
      role="dialog"
      aria-label="Ambiente"
    >
      <div className="ambiente-row">
        <span className="ambiente-row-label">Hora</span>
        <div className="ambiente-options" role="group" aria-label="Hora">
          {TIME_OF_DAY_OPTIONS.map((option) => {
            const { label, Icon } = TIME_META[option];
            return (
              <button key={option} className="tool-button" type="button" aria-pressed={timeOfDay === option} onClick={() => onTimeOfDay(option)}>
                <Icon size={15} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="ambiente-row">
        <span className="ambiente-row-label">Clima</span>
        <div className="ambiente-options" role="group" aria-label="Clima">
          {WEATHER_OPTIONS.map((option) => {
            const { label, Icon } = WEATHER_META[option];
            return (
              <button key={option} className="tool-button" type="button" aria-pressed={weather === option} onClick={() => onWeather(option)}>
                <Icon size={15} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
