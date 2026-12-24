import { FormEvent, useEffect, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import api from '../services/api';
import { areaService } from '../services/areaService';
import { agendaErrorMessage } from '../services/agendaService';
import { bookingService, type CalendarRental } from '../services/bookingService';
import { Area, Booking } from '../types';

interface Visit {
  _id: string;
  area: string;
  areaName: string;
  timeZone: string;
  date: string;
  startTime: string;
  endTime: string;
  start: string;
  name?: string;
  phone?: string;
  notes?: string;
  updatedAt: string;
  cancelledAt?: string;
}

interface Draft {
  area: string;
  date: string;
  startTime: string;
  endTime: string;
  name: string;
  phone: string;
  notes: string;
}

const formatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekdayLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const field = 'w-full rounded-xl border border-neutral-300 bg-white px-3 py-2';
const button = 'rounded-xl border border-neutral-300 px-3 py-2 hover:bg-neutral-100 disabled:opacity-50';
const phoneWarning = 'Sem o telefone cadastrado, você pode ter dificuldade para localizar o contato depois. Confirma que quer salvar assim?';

function localDay() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

function displayDay(day: string) {
  return day.split('-').reverse().join('/');
}

function calendarMonth(prefix: string, offset = 0) {
  const [year, month] = prefix.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1));
}

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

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

function blank(area: string, date: string): Draft {
  return { area, date, startTime: '', endTime: '', name: '', phone: '', notes: '' };
}

export default function Visits() {
  const [selected, setSelected] = useState(localDay);
  const [month, setMonth] = useState(() => localDay().slice(0, 7));
  const [area, setArea] = useState('');
  const [areas, setAreas] = useState<Area[]>([]);
  const [areasLoaded, setAreasLoaded] = useState(false);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rentals, setRentals] = useState<CalendarRental[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<Visit | null>(null);
  const first = calendarMonth(month);
  const last = calendarMonth(month, 1);
  last.setUTCDate(0);
  const from = dayKey(first);
  const to = dayKey(last);

  useEffect(() => {
    let active = true;
    void areaService.getMyAreas().then(response => {
      if (active) { setAreas(response.data); setAreasLoaded(true); }
    }).catch(() => { if (active) setError('Não foi possível carregar suas áreas.'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setVisits([]);
    void api.get<{ data: Visit[] }>('/visits', { params: { from, to, areaId: area || undefined } })
      .then(response => { if (active) setVisits(response.data.data); })
      .catch(problem => {
        if (active) setError(agendaErrorMessage(problem, 'Não foi possível carregar o calendário.'));
      }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to, area, refresh]);

  useEffect(() => {
    let active = true;
    void bookingService.getBookingsForMyAreas().then(response => {
      if (active) setBookings(response.data);
    }).catch(() => { if (active) setBookings([]); });
    void bookingService.getCalendarRentalsForMyAreas().then(response => {
      if (active) setRentals(response.data);
    }).catch(() => { if (active) setRentals([]); });
    return () => { active = false; };
  }, [month]);

  function navigateMonth(offset: number) {
    const next = dayKey(calendarMonth(month, offset));
    setSelected(next);
    setMonth(next.slice(0, 7));
  }

  function edit(visit: Visit) {
    setEditing(visit);
    setDraft({
      area: visit.area, date: visit.date, startTime: visit.startTime, endTime: visit.endTime,
      name: visit.name ?? '', phone: visit.phone ?? '', notes: visit.notes ?? '',
    });
    setError('');
    setNotice('');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    const property = areas.find(item => item._id === draft.area);
    const details = [
      (editing ? 'Reagendar visita' : 'Agendar visita') + ' em ' + (property?.name ?? ''),
      displayDay(draft.date) + ', ' + draft.startTime + (draft.endTime ? '–' + draft.endTime : ' (30 minutos)'),
      draft.name, draft.phone, draft.notes,
      !draft.phone.trim() ? phoneWarning : 'Confirma os dados da visita?',
    ].filter(Boolean).join('\n');
    if (!window.confirm(details)) return;
    setBusy(true);
    setError('');
    try {
      const payload = { ...draft, endTime: draft.endTime || undefined, acknowledgeMissingPhone: !draft.phone.trim(), version: editing?.updatedAt };
      if (editing) await api.patch('/visits/' + draft.area + '/' + editing._id + '/reschedule', payload);
      else await api.post('/visits/' + draft.area, payload);
      setSelected(draft.date);
      setMonth(draft.date.slice(0, 7));
      setArea(current => current && current !== draft.area ? draft.area : current);
      setDraft(null);
      setEditing(null);
      setRefresh(value => value + 1);
      setNotice(editing ? 'Visita reagendada.' : 'Visita agendada.');
    } catch (problem) {
      setError(agendaErrorMessage(problem, 'Não foi possível salvar a visita.'));
    } finally {
      setBusy(false);
    }
  }

  async function cancel(visit: Visit) {
    if (busy || !window.confirm('Cancelar visita em ' + visit.areaName + ' em ' + displayDay(visit.date) + ' às ' + visit.startTime + '?')) return;
    setBusy(true);
    setError('');
    try {
      await api.patch('/visits/' + visit.area + '/' + visit._id + '/cancel', { version: visit.updatedAt });
      setRefresh(value => value + 1);
      setNotice('Visita cancelada.');
    } catch (problem) {
      setError(agendaErrorMessage(problem, 'Não foi possível cancelar a visita.'));
    } finally {
      setBusy(false);
    }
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

  const visitsOnDay = visits.filter(visit => visit.date === selected);
  const activeByDay = new Map<string, number>();
  for (const visit of visits) if (!visit.cancelledAt) activeByDay.set(visit.date, (activeByDay.get(visit.date) ?? 0) + 1);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-3xl font-bold"><Calendar className="text-primary-600" /> Visitas</h1>
        <button type="button" disabled={!areas.length || busy} onClick={() => {
          setEditing(null); setDraft(blank(area || areas[0]?._id || '', selected)); setError(''); setNotice('');
        }} className="flex items-center gap-2 rounded-xl bg-primary-700 px-4 py-2 font-medium text-white disabled:opacity-50">
          <Plus size={18} /> Nova visita
        </button>
      </header>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-primary-50 p-3 text-primary-800">{notice}</p>}
      {areasLoaded && !areas.length && <p>Cadastre uma área para agendar visitas.</p>}

      {draft && (
        <form onSubmit={save} className="glass space-y-4 rounded-2xl p-5">
          <h2 className="text-xl font-semibold">{editing ? 'Reagendar visita' : 'Nova visita'}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Área
              <select required className={field} value={draft.area} disabled={Boolean(editing)}
                onChange={event => setDraft({ ...draft, area: event.target.value })}>
                {areas.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
              </select>
            </label>
            <label>Data<input type="date" required className={field} value={draft.date}
              onChange={event => setDraft({ ...draft, date: event.target.value })} /></label>
            <label>Início<input type="time" required className={field} value={draft.startTime}
              onChange={event => setDraft({ ...draft, startTime: event.target.value })} /></label>
            <label>Término (opcional, padrão de 30 minutos)<input type="time" className={field} value={draft.endTime}
              onChange={event => setDraft({ ...draft, endTime: event.target.value })} /></label>
            {!editing && <>
              <label>Nome ou apelido (opcional)<input maxLength={100} className={field} value={draft.name}
                onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
              <label>WhatsApp do visitante (opcional)<input type="tel" maxLength={30} className={field} value={draft.phone}
                onChange={event => setDraft({ ...draft, phone: event.target.value })} /></label>
              <label className="sm:col-span-2">Observação (opcional)<textarea maxLength={500} className={field} value={draft.notes}
                onChange={event => setDraft({ ...draft, notes: event.target.value })} /></label>
            </>}
          </div>
          {!draft.phone.trim() && <p className="text-sm text-neutral-600">Cadastre o WhatsApp para localizar o contato depois.</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-xl bg-primary-700 px-4 py-2 text-white disabled:opacity-50">Salvar visita</button>
            <button type="button" disabled={busy} className={button} onClick={() => { setDraft(null); setEditing(null); }}>Fechar</button>
          </div>
        </form>
      )}

      <section className="glass space-y-4 rounded-2xl p-4 sm:p-5" aria-label="Calendário de visitas">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" className={button} onClick={() => navigateMonth(-1)} aria-label="Mês anterior"><ChevronLeft size={18} /></button>
            <h2 className="w-36 text-center font-semibold capitalize sm:w-48">{formatter.format(first)}</h2>
            <button type="button" className={button} onClick={() => navigateMonth(1)} aria-label="Próximo mês"><ChevronRight size={18} /></button>
          </div>
          <label className="text-sm">Área
            <select className={field} value={area} onChange={event => { setArea(event.target.value); setError(''); }}>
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
      </section>

      <section aria-label="Visitas do dia" className="glass space-y-3 rounded-2xl p-5">
        <h2 className="text-xl font-semibold">Visitas de {displayDay(selected)}</h2>
        {loading ? <p role="status">Carregando visitas…</p> : !visitsOnDay.length && !error && <p>Nenhuma visita neste dia.</p>}
        {visitsOnDay.map(visit => (
          <article key={visit._id} className="space-y-2 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{visit.startTime}–{visit.endTime} · {visit.areaName}</h3>
              <span className="text-sm text-neutral-600">{visit.cancelledAt ? 'Cancelada' : new Date(visit.start) <= new Date() ? 'Realizada ou em andamento' : 'Agendada'}</span>
            </div>
            {visit.name && <p>{visit.name}</p>}
            {visit.notes && <p className="whitespace-pre-wrap text-sm text-neutral-700">{visit.notes}</p>}
            <div className="flex flex-wrap gap-2">
              {visit.phone && <a className={button} target="_blank" rel="noreferrer" href={'https://wa.me/' + visit.phone.replace(/\D/g, '')}>WhatsApp · {visit.phone}</a>}
              {!visit.cancelledAt && new Date(visit.start) > new Date() && <>
                <button type="button" disabled={busy} className={button} onClick={() => edit(visit)}>Reagendar</button>
                <button type="button" disabled={busy} className={button + ' text-red-700'} onClick={() => void cancel(visit)}>Cancelar visita</button>
              </>}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
