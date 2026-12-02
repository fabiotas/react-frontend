import { isAxiosError } from 'axios';
import api from './api';

export const occupancyReasons = {
  rental: 'Locação',
  maintenance: 'Manutenção',
  personal: 'Uso particular',
};

export type OccupancyReason = keyof typeof occupancyReasons;
export type CalendarPeriod = { firstDay: string; lastDay: string };
export type Occupancy = CalendarPeriod & { _id: string; reason: OccupancyReason };

export const agendaService = {
  async availability(areaId: string, period: CalendarPeriod, owner = false): Promise<boolean> {
    const endpoint = owner ? 'owner-availability' : 'availability';
    const response = await api.get<{ data: { available: boolean } }>(`/areas/${areaId}/${endpoint}`, {
      params: period,
    });
    return response.data.data.available;
  },

  async list(areaId: string): Promise<{ entries: Occupancy[]; timeZone: string }> {
    const response = await api.get<{ data: { entries: Occupancy[]; timeZone: string } }>(
      `/areas/${areaId}/occupancies`
    );
    return response.data.data;
  },

  async occupy(areaId: string, period: CalendarPeriod, reason: OccupancyReason) {
    await api.post(`/areas/${areaId}/occupancies`, { ...period, reason });
  },

  async release(areaId: string, occupancyId: string) {
    await api.patch(`/areas/${areaId}/occupancies/${occupancyId}/release`);
  },
};

export function agendaErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }
  return fallback;
}
