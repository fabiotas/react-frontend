import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { bookingService, type CalendarRental } from '../services/bookingService';
import { areaService } from '../services/areaService';
import { agendaService } from '../services/agendaService';
import { Booking, Area } from '../types';
import ShareableImage from '../components/ShareableImage';
import DashboardCalendar from '../components/DashboardCalendar';
import { 
  Users, 
  Shield, 
  Activity, 
  TrendingUp,
  ArrowRight,
  Home,
  Calendar,
  DollarSign,
  CalendarCheck,
  CalendarX,
  BarChart3,
  Loader2,
  CheckCircle,
  Clock,
  XCircle,
  Share2,
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface MonthlyStats {
  month: string;
  revenue: number;
  estimatedRevenue: number;
  bookings: number;
}

const DAY_MS = 86_400_000;

function estimateRentalsForPeriod(rentals: CalendarRental[], areas: Area[], start: number, end: number) {
  return rentals.reduce((total, rental) => {
    const matchingAreas = areas.filter(area => rental.areaId ? area._id === rental.areaId : area.name === rental.areaName);
    const [area] = matchingAreas;
    if (matchingAreas.length !== 1 || !Number.isFinite(area.pricePerDay) || area.pricePerDay < 0) return total;
    const firstDay = Date.parse(rental.firstDay);
    const lastDay = Date.parse(rental.lastDay);
    if (!Number.isFinite(firstDay) || !Number.isFinite(lastDay)) return total;
    const days = Math.max(0, (Math.min(lastDay + DAY_MS, end) - Math.max(firstDay, start)) / DAY_MS);
    return total + Math.round(area.pricePerDay * 100) * days;
  }, 0) / 100;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [myAreas, setMyAreas] = useState<Area[]>([]);
  const [myBookings, setMyBookings] = useState<Booking[]>([]);
  const [ownerBookings, setOwnerBookings] = useState<Booking[]>([]);
  const [calendarRentals, setCalendarRentals] = useState<CalendarRental[]>([]);
  const [shareModal, setShareModal] = useState<{ area: Area; startDate: Date; endDate: Date } | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [areasRes, myBookingsRes, ownerBookingsRes, rentalsRes] = await Promise.all([
        areaService.getMyAreas(),
        bookingService.getMyBookings(),
        bookingService.getBookingsForMyAreas(),
        bookingService.getCalendarRentalsForMyAreas().catch(() => null),
      ]);
      setMyAreas(areasRes.data);
      setMyBookings(myBookingsRes.data);
      setOwnerBookings(ownerBookingsRes.data);
      setCalendarRentals(rentalsRes?.data ?? []);
    } catch (error: any) {
      const isNetworkError = 
        !error.response || 
        error.code === 'ERR_NETWORK' || 
        error.code === 'ERR_EMPTY_RESPONSE' ||
        error.code === 'ECONNABORTED' ||
        error.message === 'Network Error';
      
      // Não logar erros de rede ou 500 (backend não disponível ou problema no servidor)
      // Apenas manter arrays vazios silenciosamente
      if (!isNetworkError && error.response?.status !== 500) {
        console.error('Erro ao carregar dados:', error);
      }
      setMyAreas([]);
      setMyBookings([]);
      setOwnerBookings([]);
      setCalendarRentals([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Calcular estatísticas
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Filtrar reservas confirmadas/completadas do proprietário
  const confirmedOwnerBookings = ownerBookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'completed'
  );

  const estimatedYearlyRevenue = estimateRentalsForPeriod(calendarRentals, myAreas,
    Date.UTC(currentYear, 0, 1), Date.UTC(currentYear + 1, 0, 1));
  const yearlyRevenue = estimatedYearlyRevenue + confirmedOwnerBookings
    .filter((b) => new Date(b.checkIn).getFullYear() === currentYear)
    .reduce((sum, b) => sum + b.totalPrice, 0);

  const pendingOwnerBookings = ownerBookings.filter(booking => booking.status === 'pending');
  const pendingMonthlyRevenue = pendingOwnerBookings
    .filter(booking => {
      const checkIn = new Date(booking.checkIn);
      return checkIn.getFullYear() === currentYear && checkIn.getMonth() === currentMonth;
    })
    .reduce((sum, booking) => sum + booking.totalPrice, 0);
  const pendingYearlyRevenue = pendingOwnerBookings
    .filter(booking => new Date(booking.checkIn).getFullYear() === currentYear)
    .reduce((sum, booking) => sum + booking.totalPrice, 0);

  // Total de reservas recebidas (como proprietário)
  const totalOwnerBookings = ownerBookings.length + calendarRentals.length;
  const pendingBookings = ownerBookings.filter((b) => b.status === 'pending').length;
  const confirmedBookingsCount = ownerBookings.filter((b) => b.status === 'confirmed').length + calendarRentals.length;
  const recentReservations = [
    ...ownerBookings.map(booking => ({ booking, rental: null, date: booking.createdAt })),
    ...calendarRentals.map(rental => ({ booking: null, rental, date: rental.createdAt ?? rental.firstDay })),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 5);

  // Calcular os próximos 4 finais de semana
  const getNextWeekends = () => {
    const weekends: { start: Date; end: Date }[] = [];
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    
    // Encontrar a próxima sexta-feira
    let current = new Date(today);
    const currentDayOfWeek = current.getDay();
    
    // Se hoje é sexta-feira ou depois, começar da próxima sexta
    // Se não, encontrar a próxima sexta-feira
    if (currentDayOfWeek < 5) {
      // Se ainda não chegou na sexta desta semana
      const daysUntilFriday = 5 - currentDayOfWeek;
      current.setDate(current.getDate() + daysUntilFriday);
    } else if (currentDayOfWeek > 5) {
      // Se já passou a sexta desta semana, ir para a próxima
      const daysUntilNextFriday = 5 + (7 - currentDayOfWeek);
      current.setDate(current.getDate() + daysUntilNextFriday);
    } else {
      // Se é sexta-feira hoje, verificar se já passou meio-dia
      // Por segurança, vamos considerar a próxima sexta se já for tarde
      const currentHour = now.getHours();
      if (currentHour >= 12) {
        // Se já passou meio-dia na sexta, considerar a próxima
        current.setDate(current.getDate() + 7);
      }
    }
    
    // Coletar os próximos 4 finais de semana
    while (weekends.length < 4) {
      const friday = new Date(current);
      const sunday = new Date(current);
      sunday.setDate(sunday.getDate() + 2);
      
      // Só adiciona se a sexta ainda não passou (ou é hoje)
      if (friday >= today) {
        weekends.push({ start: friday, end: sunday });
      }
      
      // Ir para a próxima sexta-feira
      current.setDate(current.getDate() + 7);
    }
    
    return weekends;
  };

  const [weekends] = useState(getNextWeekends);
  const [weekendAvailability, setWeekendAvailability] = useState<Record<string, boolean | null>>({});

  useEffect(() => {
    let cancelled = false;
    const dateKey = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(value => String(value).padStart(2, '0')).join('-');
    const queries = weekends.flatMap((weekend, index) => myAreas.filter(area => area.active).map(async area => {
      const key = index + '/' + area._id;
      try {
        const available = await agendaService.availability(area._id, {
          firstDay: dateKey(weekend.start), lastDay: dateKey(weekend.end),
        }, true);
        return [key, available] as const;
      } catch {
        return [key, null] as const;
      }
    }));
    void Promise.all(queries).then(results => {
      if (!cancelled) setWeekendAvailability(Object.fromEntries(results));
    });
    return () => { cancelled = true; };
  }, [myAreas, weekends]);

  // Dados mensais dos últimos 6 meses
  const getMonthlyStats = (): MonthlyStats[] => {
    const stats: MonthlyStats[] = [];
    
    for (let i = 5; i >= 0; i--) {
      const date = new Date(currentYear, currentMonth - i, 1);
      const month = date.toLocaleDateString('pt-BR', { month: 'short' });
      
      const monthBookings = confirmedOwnerBookings.filter((b) => {
        const bookingDate = new Date(b.checkIn);
        return bookingDate.getMonth() === date.getMonth() && 
               bookingDate.getFullYear() === date.getFullYear();
      });
      
      const monthKey = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0')].join('-');
      const monthRentals = calendarRentals.filter(rental => rental.firstDay.startsWith(monthKey));
      const estimatedRevenue = estimateRentalsForPeriod(calendarRentals, myAreas,
        Date.UTC(date.getFullYear(), date.getMonth(), 1), Date.UTC(date.getFullYear(), date.getMonth() + 1, 1));
      stats.push({
        month: month.charAt(0).toUpperCase() + month.slice(1),
        revenue: monthBookings.reduce((sum, b) => sum + b.totalPrice, estimatedRevenue),
        estimatedRevenue,
        bookings: monthBookings.length + monthRentals.length,
      });
    }
    
    return stats;
  };

  const monthlyStats = getMonthlyStats();
  const currentMonthStats = monthlyStats[monthlyStats.length - 1];
  const maxRevenue = Math.max(...monthlyStats.map((s) => s.revenue), 1);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
  };

  const getMonthName = () => {
    return now.toLocaleDateString('pt-BR', { month: 'long' });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-10 h-10 text-primary-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="animate-slide-up">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-neutral-800 mb-2">
              Olá, {user?.name?.split(' ')[0]}! 👋
            </h1>
            <p className="text-neutral-500 text-lg">
              Confira o desempenho das suas locações
            </p>
          </div>
          {user?.role === 'admin' && (
            <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-purple-600 shadow-lg shadow-purple-200">
              <Shield className="w-5 h-5 text-white" />
              <span className="text-white font-semibold text-sm">Administrador</span>
            </div>
          )}
        </div>
        {user?.role === 'admin' && (
          <div className="md:hidden mt-3 flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-purple-600 shadow-lg shadow-purple-200">
            <Shield className="w-4 h-4 text-white" />
            <span className="text-white font-semibold text-xs">Administrador</span>
          </div>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass rounded-2xl p-6 animate-slide-up delay-100">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-neutral-500 text-sm font-medium mb-1">Receita do Mês</p>
              <p className="text-primary-700 text-2xl font-bold">{formatCurrency(currentMonthStats.revenue)}</p>
              <p className="text-neutral-400 text-xs mt-1 capitalize">{getMonthName()}</p>
              {currentMonthStats.estimatedRevenue > 0 && <p className="text-neutral-600 text-xs mt-1">Inclui {formatCurrency(currentMonthStats.estimatedRevenue)} estimados</p>}
            </div>
            <div className="p-3 rounded-xl bg-primary-100">
              <DollarSign className="w-6 h-6 text-primary-600" />
            </div>
          </div>
        </div>

        <div className="glass rounded-2xl p-6 animate-slide-up delay-200">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-neutral-500 text-sm font-medium mb-1">Receita do Ano</p>
              <p className="text-primary-700 text-2xl font-bold">{formatCurrency(yearlyRevenue)}</p>
              <p className="text-neutral-400 text-xs mt-1">{currentYear}</p>
              {estimatedYearlyRevenue > 0 && <p className="text-neutral-600 text-xs mt-1">Inclui {formatCurrency(estimatedYearlyRevenue)} estimados</p>}
            </div>
            <div className="p-3 rounded-xl bg-primary-100">
              <TrendingUp className="w-6 h-6 text-primary-600" />
            </div>
          </div>
        </div>

        <div className="glass rounded-2xl p-6 animate-slide-up delay-300">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-neutral-500 text-sm font-medium mb-1">Reservas Pendentes</p>
              <p className="text-yellow-600 text-2xl font-bold">{pendingBookings}</p>
              <p className="text-neutral-400 text-xs mt-1">Aguardando confirmação</p>
            </div>
            <div className="p-3 rounded-xl bg-yellow-100">
              <Clock className="w-6 h-6 text-yellow-600" />
            </div>
          </div>
        </div>

        <div className="glass rounded-2xl p-6 animate-slide-up delay-400">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-neutral-500 text-sm font-medium mb-1">Total de Reservas</p>
              <p className="text-neutral-800 text-2xl font-bold">{totalOwnerBookings}</p>
              <p className="text-neutral-400 text-xs mt-1">{confirmedBookingsCount} confirmadas</p>
            </div>
            <div className="p-3 rounded-xl bg-primary-100">
              <CalendarCheck className="w-6 h-6 text-primary-600" />
            </div>
          </div>
        </div>
      </div>

      <section aria-labelledby="revenue-provision-title" className="glass rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4">
          <div>
            <h2 id="revenue-provision-title" className="font-display text-lg font-bold text-neutral-800">
              Provisão de receita
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              Valor das reservas que aguardam confirmação.
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-6 sm:gap-10">
            <div>
              <dt className="text-sm font-medium capitalize text-neutral-600">{getMonthName()}</dt>
              <dd className="mt-1 text-xl font-bold tabular-nums text-primary-700">{formatCurrency(pendingMonthlyRevenue)}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-neutral-600">Ano de {currentYear}</dt>
              <dd className="mt-1 text-xl font-bold tabular-nums text-primary-700">{formatCurrency(pendingYearlyRevenue)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <DashboardCalendar areas={myAreas} bookings={ownerBookings} rentals={calendarRentals} />

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Revenue Chart */}
        <div className="glass rounded-2xl p-6 animate-slide-up delay-500">
          <h2 className="font-display text-lg font-bold text-neutral-800 mb-6 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary-600" />
            Receita dos Últimos 6 Meses
          </h2>
          {monthlyStats.some(stat => stat.estimatedRevenue > 0) && (
            <p className="mb-4 text-sm text-neutral-600">Inclui locações estimadas pela diária cadastrada.</p>
          )}
          
          <div className="space-y-4">
            {monthlyStats.map((stat, index) => (
              <div key={stat.month} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-neutral-600 font-medium">{stat.month}</span>
                  <span className="text-neutral-800 font-semibold">{formatCurrency(stat.revenue)}</span>
                </div>
                <div className="h-3 bg-neutral-100 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-primary-500 to-primary-600 rounded-full transition-all duration-500"
                    style={{ 
                      width: `${(stat.revenue / maxRevenue) * 100}%`,
                      animationDelay: `${index * 100}ms`
                    }}
                  />
                </div>
                <p className="text-xs text-neutral-400">{stat.bookings} reserva(s)</p>
              </div>
            ))}
          </div>
        </div>

        {/* Weekends Availability */}
        <div className="glass rounded-2xl p-6 animate-slide-up delay-500">
          <h2 className="font-display text-lg font-bold text-neutral-800 mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-primary-600" />
            Próximos Finais de Semana
          </h2>
          
          {myAreas.length === 0 ? (
            <div className="text-center py-8">
              <Home className="w-12 h-12 text-neutral-300 mx-auto mb-3" />
              <p className="text-neutral-500">Você ainda não possui áreas cadastradas</p>
              <Link
                to="/areas"
                className="inline-flex items-center gap-2 mt-4 text-primary-600 hover:text-primary-700 font-medium"
              >
                Cadastrar área
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : weekends.length === 0 ? (
            <div className="text-center py-8">
              <CalendarX className="w-12 h-12 text-neutral-300 mx-auto mb-3" />
              <p className="text-neutral-500">Não há finais de semana disponíveis</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-4 text-sm mb-4">
                <span className="flex items-center gap-2 text-primary-600">
                  <CheckCircle className="w-4 h-4" />
                  Disponível
                </span>
                <span className="flex items-center gap-2 text-red-500">
                  <XCircle className="w-4 h-4" />
                  Reservado
                </span>
              </div>

              {weekends.map((weekend, idx) => {
                const availability = myAreas.filter(area => area.active).map(area => ({
                  area, available: weekendAvailability[idx + '/' + area._id],
                }));
                const isUnknown = availability.some(item => item.available == null);
                const hasAvailable = availability.some((a) => a.available);
                
                return (
                  <div 
                    key={idx}
                    className={`p-4 rounded-xl border transition-all ${
                      hasAvailable 
                        ? 'bg-primary-50 border-primary-200' 
                        : 'bg-neutral-50 border-neutral-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-semibold text-neutral-800">
                        {formatDate(weekend.start)} - {formatDate(weekend.end)}
                      </span>
                      <span className={`text-xs font-medium px-2 py-1 rounded-full ${
                        hasAvailable 
                          ? 'bg-primary-100 text-primary-700' 
                          : isUnknown ? 'bg-neutral-100 text-neutral-600' : 'bg-red-100 text-red-700'
                      }`}>
                        {hasAvailable ? `${availability.filter(a => a.available).length} disponível` : isUnknown ? 'Consulta pendente ou indisponível' : 'Ocupado'}
                      </span>
                    </div>
                    
                    <div className="flex flex-wrap gap-2">
                      {availability.map((item) => (
                        <div
                          key={item.area._id}
                          className={`text-xs px-2 py-1 rounded-lg flex items-center gap-1 ${
                            item.available
                              ? 'bg-white text-primary-700 border border-primary-200'
                              : item.available === false ? 'bg-neutral-100 text-neutral-500 line-through' : 'bg-neutral-100 text-neutral-500'
                          }`}
                        >
                          {item.available ? (
                            <CheckCircle className="w-3 h-3" />
                          ) : item.available === false ? (
                            <XCircle className="w-3 h-3" />
                          ) : null}
                          <span>{item.area.name}</span>
                          {item.available && (
                            <button
                              onClick={() => {
                                setShareModal({ area: item.area, startDate: weekend.start, endDate: weekend.end });
                              }}
                              className="ml-2 p-1 rounded hover:bg-primary-100 transition-colors"
                              title="Compartilhar disponibilidade"
                            >
                              <Share2 className="w-3 h-3 text-primary-600" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Bookings & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Bookings */}
        <div className="lg:col-span-2 glass rounded-2xl p-6 animate-slide-up delay-500">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-display text-lg font-bold text-neutral-800 flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary-600" />
              Reservas Recentes
            </h2>
            <Link 
              to="/bookings"
              className="text-primary-600 hover:text-primary-700 text-sm font-medium flex items-center gap-1"
            >
              Ver todas
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {recentReservations.length === 0 ? (
            <div className="text-center py-8">
              <Calendar className="w-12 h-12 text-neutral-300 mx-auto mb-3" />
              <p className="text-neutral-500">Nenhuma reserva recebida ainda</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentReservations.map(({ booking, rental }) => {
                if (rental) {
                  const formatDay = (day: string) => day.split('-').reverse().join('/');
                  const period = rental.firstDay === rental.lastDay
                    ? formatDay(rental.firstDay)
                    : formatDay(rental.firstDay) + ' a ' + formatDay(rental.lastDay);
                  return (
                    <div key={'rental-' + rental._id} className="flex items-center justify-between p-4 rounded-xl bg-white border border-neutral-200">
                      <div>
                        <p className="font-semibold text-neutral-800">{rental.areaName}</p>
                        <p className="text-neutral-500 text-sm">{period} · Locação da agenda</p>
                      </div>
                      <span className="text-xs font-medium text-primary-700">Confirmada</span>
                    </div>
                  );
                }
                if (!booking) return null;
                const area = booking.area as Area;
                const statusConfig: Record<string, { bg: string; text: string; icon: JSX.Element }> = {
                  pending: { bg: 'bg-yellow-100', text: 'text-yellow-700', icon: <Clock className="w-3 h-3" /> },
                  confirmed: { bg: 'bg-primary-100', text: 'text-primary-700', icon: <CheckCircle className="w-3 h-3" /> },
                  cancelled: { bg: 'bg-red-100', text: 'text-red-700', icon: <XCircle className="w-3 h-3" /> },
                  completed: { bg: 'bg-blue-100', text: 'text-blue-700', icon: <CheckCircle className="w-3 h-3" /> },
                };
                const status = statusConfig[booking.status] || statusConfig.pending;
                
                return (
                  <div 
                    key={booking._id}
                    className="flex items-center justify-between p-4 rounded-xl bg-white border border-neutral-200 hover:border-primary-200 hover:shadow-md transition-all"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg bg-primary-100 flex items-center justify-center">
                        <Home className="w-5 h-5 text-primary-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-neutral-800">{area?.name || 'Área'}</p>
                        <p className="text-neutral-500 text-sm">
                          {new Date(booking.checkIn).toLocaleDateString('pt-BR')} - {new Date(booking.checkOut).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-primary-700">{formatCurrency(booking.totalPrice)}</p>
                      <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${status.bg} ${status.text}`}>
                        {status.icon}
                        {booking.status === 'pending' && 'Pendente'}
                        {booking.status === 'confirmed' && 'Confirmada'}
                        {booking.status === 'cancelled' && 'Cancelada'}
                        {booking.status === 'completed' && 'Concluída'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="glass rounded-2xl p-6 animate-slide-up delay-500">
          <h2 className="font-display text-lg font-bold text-neutral-800 mb-4">
            Ações Rápidas
          </h2>
          <div className="space-y-3">
            <Link
              to="/areas"
              className="group flex items-center justify-between p-4 rounded-xl bg-white border border-neutral-200 hover:border-primary-300 hover:shadow-md transition-all duration-200"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-sm">
                  <Home className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-neutral-800 font-semibold text-sm">Minhas Áreas</p>
                  <p className="text-neutral-400 text-xs">{myAreas.length} cadastrada(s)</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-primary-600 group-hover:translate-x-1 transition-all" />
            </Link>

            <Link
              to="/bookings"
              className="group flex items-center justify-between p-4 rounded-xl bg-white border border-neutral-200 hover:border-primary-300 hover:shadow-md transition-all duration-200"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-600 to-primary-800 flex items-center justify-center shadow-sm">
                  <Calendar className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-neutral-800 font-semibold text-sm">Reservas</p>
                  <p className="text-neutral-400 text-xs">{myBookings.length} como hóspede</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-primary-600 group-hover:translate-x-1 transition-all" />
            </Link>

            {user?.role === 'admin' && (
              <Link
                to="/admin/users"
                className="group flex items-center justify-between p-4 rounded-xl bg-white border border-neutral-200 hover:border-primary-300 hover:shadow-md transition-all duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-700 to-primary-900 flex items-center justify-center shadow-sm">
                    <Users className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-neutral-800 font-semibold text-sm">Moderação</p>
                    <p className="text-neutral-400 text-xs">Aprovar usuários</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-primary-600 group-hover:translate-x-1 transition-all" />
              </Link>
            )}

            {/* User Info */}
            <div className={`mt-6 p-4 rounded-xl border ${
              user?.role === 'admin'
                ? 'bg-gradient-to-br from-purple-50 to-purple-100/50 border-purple-200'
                : 'bg-primary-50 border-primary-100'
            }`}>
              <div className="flex items-center gap-3 mb-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  user?.role === 'admin'
                    ? 'bg-gradient-to-br from-purple-500 to-purple-700 ring-2 ring-purple-200'
                    : 'bg-gradient-to-br from-primary-500 to-primary-700'
                }`}>
                  <span className="text-white font-bold text-sm">
                    {user?.name?.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-neutral-800 text-sm">{user?.name}</p>
                    {user?.role === 'admin' && (
                      <Shield className="w-4 h-4 text-purple-600" />
                    )}
                  </div>
                  <p className="text-neutral-500 text-xs">{user?.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${
                  user?.role === 'admin' 
                    ? 'bg-purple-200 text-purple-800 shadow-sm' 
                    : 'bg-primary-100 text-primary-700'
                }`}>
                  <Shield className={`w-3.5 h-3.5 ${user?.role === 'admin' ? 'text-purple-700' : ''}`} />
                  {user?.role === 'admin' ? 'Administrador' : 'Usuário'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Share Modal */}
      {shareModal && (
        <ShareableImage
          area={shareModal.area}
          startDate={shareModal.startDate}
          endDate={shareModal.endDate}
          isOpen={!!shareModal}
          onClose={() => setShareModal(null)}
        />
      )}
    </div>
  );
}
