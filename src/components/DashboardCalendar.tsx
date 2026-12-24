import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import type { CalendarRental } from '../services/bookingService';
import type { Area, Booking } from '../types';
import { calendarMonth, dayKey, displayDay, localDay } from '../utils/agendaDates';

const formatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekdayLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const field = 'w-full rounded-xl border border-neutral-300 bg-white px-3 py-2';
const button = 'rounded-xl border border-neutral-300 px-3 py-2 hover:bg-neutral-100 disabled:opacity-50';

function bookingDays(booking: Booking, timeZone = 'America/Sao_Paulo'): [string, string, boolean] {
  const { checkIn, checkOut } = booking;
  if ([checkIn, checkOut].every(value => value.endsWith('T00:00:00.000Z'))) {
    return [checkIn.slice(0, 10), checkOut.slice(0, 10), false];
  }
  const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const end = new Date(checkOut);
  return [dateFormat.format(new Date(checkIn)), dateFormat.format(end), timeFormat.format(end) !== '00:00:00'];
}

interface Props {
  areas: Area[];
  bookings: Booking[];
  rentals: CalendarRental[];
}

export default function DashboardCalendar({ areas, bookings, rentals }: Props) {
  const [selected, setSelected] = useState(localDay);
  const [month, setMonth] = useState(() => localDay().slice(0, 7));
  const [area, setArea] = useState('');
  const [visits, setVisits] = useState<{ date: string; cancelledAt?: string }[]>([]);
  const [visitsError, setVisitsError] = useState(false);
  const first = calendarMonth(month);
  const last = calendarMonth(month, 1);
  last.setUTCDate(0);
  const from = dayKey(first);
  const to = dayKey(last);

  useEffect(() => {
    let active = true;
    setVisits([]);
    setVisitsError(false);
    void api.get<{ data: typeof visits }>('/visits', { params: { from, to, areaId: area || undefined } })
      .then(response => { if (active) setVisits(response.data.data); })
      .catch(() => { if (active) setVisitsError(true); });
    return () => { active = false; };
  }, [area, from, to]);

  function navigateMonth(offset: number) {
    const next = dayKey(calendarMonth(month, offset));
    setSelected(next);
    setMonth(next.slice(0, 7));
  }

  const reservationRanges: [string, string, boolean][] = [];
  for (const rental of rentals) {
    const matchingAreas = rental.areaId ? [] : areas.filter(item => item.name === rental.areaName);
    if (!area || rental.areaId === area || (matchingAreas.length === 1 && matchingAreas[0]._id === area)) {
      reservationRanges.push([rental.firstDay, rental.lastDay, true]);
    }
  }
  for (const booking of bookings) {
    const id = typeof booking.area === 'string' ? booking.area : booking.area?._id;
    if ((!area || id === area) && ['pending', 'confirmed', 'completed'].includes(booking.status)) {
      reservationRanges.push(bookingDays(booking, areas.find(item => item._id === id)?.timeZone));
    }
  }

  const activeByDay = new Map<string, number>();
  for (const visit of visits) {
    if (!visit.cancelledAt) activeByDay.set(visit.date, (activeByDay.get(visit.date) ?? 0) + 1);
  }

  return (
    <section className="glass space-y-4 rounded-2xl p-4 sm:p-5" aria-label="Calendário da agenda">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" className={button} onClick={() => navigateMonth(-1)} aria-label="Mês anterior"><ChevronLeft size={18} /></button>
          <h2 className="w-36 text-center font-semibold capitalize sm:w-48">{formatter.format(first)}</h2>
          <button type="button" className={button} onClick={() => navigateMonth(1)} aria-label="Próximo mês"><ChevronRight size={18} /></button>
        </div>
        <label className="text-sm">Área
          <select className={field} value={area} onChange={event => setArea(event.target.value)}>
            <option value="">Todas as minhas áreas</option>
            {areas.map(item => <option value={item._id} key={item._id}>{item.name}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-neutral-700">
        <span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded border border-amber-400 bg-amber-100" /> Com reserva</span>
        <span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded border border-sky-300 bg-sky-50" /> Com visita</span>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekdayLabels.map(label => <div key={label} className="py-1 text-xs font-medium text-neutral-600">{label}</div>)}
        {Array.from({ length: first.getUTCDay() }, (_, index) => <span key={'empty-' + index} />)}
        {Array.from({ length: last.getUTCDate() }, (_, index) => {
          const day = month + '-' + String(index + 1).padStart(2, '0');
          const count = activeByDay.get(day);
          const reserved = reservationRanges.some(([start, end, inclusive]) => start <= day && (inclusive ? end >= day : end > day));
          const colors = reserved ? 'border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200'
            : count ? 'border-sky-300 bg-sky-50 text-sky-950 hover:bg-sky-100' : 'border-neutral-200 hover:bg-primary-50';
          return <button key={day} type="button" aria-pressed={day === selected}
            className={'min-h-10 rounded-lg border p-1 text-sm ' + colors +
              (day === selected ? ' ring-2 ring-primary-700 ring-inset font-semibold' : '')}
            onClick={() => setSelected(day)} aria-label={displayDay(day) + (reserved ? ', com reserva' : '') +
              (count ? ', ' + count + (count === 1 ? ' visita' : ' visitas') : '')}>
            {index + 1}
            {count ? <span className="block text-xs font-medium">{count}</span> : null}
          </button>;
        })}
      </div>
      {visitsError && <p role="status" className="text-sm text-red-700">Não foi possível carregar as visitas.</p>}
      <Link className="inline-flex font-medium text-primary-700 hover:underline" to={'/visitas?' + new URLSearchParams({ date: selected, ...(area ? { area } : {}) })}>
        Ver visitas de {displayDay(selected)}
      </Link>
    </section>
  );
}
