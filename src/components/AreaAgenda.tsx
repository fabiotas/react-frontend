import { FormEvent, useEffect, useState } from 'react';
import {
  agendaErrorMessage, agendaService, CalendarPeriod, Occupancy, OccupancyReason, occupancyReasons,
} from '../services/agendaService';

function displayDate(value: string) {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function AvailabilityForm({ areaId }: { areaId: string }) {
  const [firstDay, setFirstDay] = useState('');
  const [lastDay, setLastDay] = useState('');
  const [result, setResult] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    setResult('');
    try {
      const available = await agendaService.availability(areaId, { firstDay, lastDay: lastDay || firstDay });
      setResult(available ? 'Disponível no período.' : 'Ocupada no período.');
    } catch (error) {
      setResult(agendaErrorMessage(error, 'Não foi possível consultar a disponibilidade.'));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t border-neutral-100 pt-4">
      <h3 className="font-semibold text-neutral-800">Consultar disponibilidade</h3>
      <PeriodFields firstDay={firstDay} lastDay={lastDay} onFirstDay={setFirstDay} onLastDay={setLastDay} disabled={isBusy} />
      <button type="submit" disabled={isBusy} className="rounded-lg bg-primary-700 px-4 py-2 text-white disabled:opacity-50">
        {isBusy ? 'Consultando…' : 'Consultar'}
      </button>
      <p role="status" className="text-sm text-neutral-700">{result}</p>
    </form>
  );
}

function PeriodFields({ firstDay, lastDay, onFirstDay, onLastDay, disabled }: CalendarPeriod & {
  onFirstDay: (date: string) => void;
  onLastDay: (date: string) => void;
  disabled: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="flex flex-wrap gap-3 text-sm">
      <label className="grid gap-1">
        Data inicial
        <input required type="date" value={firstDay} onChange={event => onFirstDay(event.target.value)} className="rounded border p-2" />
      </label>
      <label className="grid gap-1">
        Último dia (opcional)
        <input type="date" min={firstDay} value={lastDay} onChange={event => onLastDay(event.target.value)} className="rounded border p-2" />
      </label>
    </fieldset>
  );
}

export default function OwnerAgenda({ areaId, areaName, onClose }: {
  areaId: string;
  areaName: string;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<Occupancy[]>([]);
  const [timeZone, setTimeZone] = useState('');
  const [firstDay, setFirstDay] = useState('');
  const [lastDay, setLastDay] = useState('');
  const [reason, setReason] = useState<OccupancyReason>('rental');
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState('');
  const [loaded, setLoaded] = useState(false);

  async function reload() {
    const data = await agendaService.list(areaId);
    setEntries(data.entries);
    setTimeZone(data.timeZone);
    setLoaded(true);
  }

  useEffect(() => {
    void reload().catch(error => setResult(agendaErrorMessage(error, 'Não foi possível carregar a agenda.')));
  }, [areaId]);

  async function mutate(action: () => Promise<void>, success: string) {
    setIsBusy(true);
    setResult('');
    try {
      await action();
      setResult(success);
      try {
        await reload();
      } catch {
        setLoaded(false);
        setResult(success + ' Reabra a agenda para atualizar a lista.');
      }
    } catch (error) {
      setResult(agendaErrorMessage(error, 'Não foi possível confirmar a alteração. Consulte a agenda antes de tentar novamente.'));
    } finally {
      setIsBusy(false);
    }
  }

  function occupy(event: FormEvent) {
    event.preventDefault();
    const end = lastDay || firstDay;
    const period = firstDay === end ? displayDate(firstDay) : `${displayDate(firstDay)} a ${displayDate(end)}`;
    if (!window.confirm(`Ocupar ${areaName} em ${period}, dias inteiros, por ${occupancyReasons[reason].toLowerCase()}?`)) return;
    void mutate(() => agendaService.occupy(areaId, { firstDay, lastDay: end }, reason), 'Período ocupado.');
  }

  function release(entry: Occupancy) {
    const period = `${displayDate(entry.firstDay)} a ${displayDate(entry.lastDay)}`;
    if (!window.confirm(`Liberar a ocupação de ${areaName} de ${period}?`)) return;
    void mutate(() => agendaService.release(areaId, entry._id), 'Ocupação liberada.');
  }

  return (
    <section className="glass rounded-xl p-5 space-y-4" aria-label="Agenda da área">
      <div className="flex justify-between gap-3">
        <h2 className="text-lg font-semibold">Agenda de {areaName}</h2>
        <button type="button" onClick={onClose} className="text-primary-700 underline">Fechar</button>
      </div>
      {timeZone && <p className="text-sm text-neutral-600">Fuso da área: {timeZone}.</p>}
      <form onSubmit={occupy} className="flex flex-wrap items-end gap-3">
        <PeriodFields firstDay={firstDay} lastDay={lastDay} onFirstDay={setFirstDay} onLastDay={setLastDay} disabled={isBusy || !loaded} />
        <label className="grid gap-1 text-sm">
          Motivo
          <select value={reason} onChange={event => setReason(event.target.value as OccupancyReason)} disabled={isBusy || !loaded} className="rounded border p-2">
            {Object.entries(occupancyReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="submit" disabled={isBusy || !loaded} className="rounded-lg bg-primary-700 px-4 py-2 text-white disabled:opacity-50">
          Ocupar período
        </button>
      </form>
      <p role="status" className="text-sm text-neutral-700">{result}</p>
      {loaded && entries.length === 0 && <p className="text-sm text-neutral-600">Nenhuma ocupação ativa cadastrada.</p>}
      {loaded && entries.length > 0 && (
        <ul className="divide-y divide-neutral-200">
          {entries.map(entry => (
            <li key={entry._id} className="flex justify-between gap-3 py-2">
              <span>{displayDate(entry.firstDay)} a {displayDate(entry.lastDay)} · {occupancyReasons[entry.reason]}</span>
              <button type="button" disabled={isBusy} onClick={() => release(entry)} className="text-primary-700 underline disabled:opacity-50">
                Liberar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
