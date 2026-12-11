import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { areaService } from '../services/areaService';
import { agendaService } from '../services/agendaService';
import { Area } from '../types';
import {
  MapPin,
  Users,
  Home as HomeIcon,
  Search,
  Loader2,
  LogIn,
  UserPlus,
  Leaf,
} from 'lucide-react';
import { getAreaPreviewImage } from '../utils/areaImage';
import { areaDistanceKm } from '../utils/areaDistance';

const searchRadii = [5, 10, 20, 50];

export default function Home() {
  const [areas, setAreas] = useState<Area[]>([]);
  const [availability, setAvailability] = useState<{ key: string; free: Set<string>; failed: boolean }>();
  const [isLoading, setIsLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const [nearby, setNearby] = useState<{ area: Area; distance: number }[]>();
  const [radius, setRadius] = useState(searchRadii[0]);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const { isAuthenticated, user } = useAuth();

  useEffect(() => {
    loadAreas();
  }, []);

  const loadAreas = async () => {
    try {
      const response = await areaService.getAllAreas();
      setAreas(response.data);
    } catch (error) {
      console.error('Erro ao carregar áreas:', error);
      setCatalogError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const catalog = useMemo(
    () => nearby ? nearby.filter(result => result.distance <= radius).map(result => result.area) : areas,
    [nearby, radius, areas]
  );
  const useNearbyAreas = () => {
    setLocationMessage('');
    if (!navigator.geolocation) {
      setLocationMessage('A localização está indisponível neste navegador. Você pode buscar por cidade ou bairro.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const locatedAreas = await areaService.getLocatedAreas();
        setAvailability(undefined);
        setNearby(locatedAreas.flatMap(area => area.coordinates
          ? [{ area, distance: areaDistanceKm(coords, area.coordinates) }]
          : []).sort((a, b) => a.distance - b.distance));
      } catch {
        setLocationMessage('Não foi possível buscar áreas próximas. Você pode buscar por cidade ou bairro.');
      } finally {
        setLocating(false);
      }
    }, () => {
      setLocating(false);
      setLocationMessage('Localização indisponível ou permissão recusada. A busca continua normalmente.');
    }, { timeout: 10000 });
  };
  const clearNearby = () => {
    if (nearby) {
      setAvailability(undefined);
      setNearby(undefined);
      setRadius(searchRadii[0]);
    }
    setLocationMessage('');
  };

  const periodKey = checkIn ? checkIn + '/' + (checkOut || checkIn) : '';
  const currentAvailability = availability?.key === periodKey ? availability : undefined;

  useEffect(() => {
    if (!checkIn || catalog.length === 0) return;
    let cancelled = false;
    const period = { firstDay: checkIn, lastDay: checkOut || checkIn };
    void Promise.allSettled(catalog.map(area => agendaService.availability(area._id, period))).then(results => {
      if (cancelled) return;
      const free = new Set<string>();
      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value) free.add(catalog[index]._id);
      });
      setAvailability({ key: periodKey, free, failed: results.some(result => result.status === 'rejected') });
    });
    return () => { cancelled = true; };
  }, [catalog, checkIn, checkOut, periodKey]);

  const filteredAreas = catalog.filter((area) => {
    // Filtro de busca
    const matchesSearch = 
      area.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      area.address.toLowerCase().includes(searchTerm.toLowerCase()) ||
      area.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (area.bairro && area.bairro.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (area.nomeCidade && area.nomeCidade.toLowerCase().includes(searchTerm.toLowerCase()));
    
    if (!matchesSearch) return false;
    
    return !periodKey || (currentAvailability?.free.has(area._id) ?? false);
  });

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  };

  // Função para obter o preço de um dia específico considerando preços especiais
  const getPriceForDate = (date: Date, area: Area): { price: number; reason?: string } => {
    const basePrice = area.pricePerDay;
    
    // Verificar se a área tem specialPrices carregados
    if (!area.specialPrices || area.specialPrices.length === 0) {
      return { price: basePrice };
    }
    
    const specialPrices = area.specialPrices.filter(sp => sp.active);
    
    // Se não houver preços especiais ativos, retornar preço base
    if (specialPrices.length === 0) {
      return { price: basePrice };
    }
    
    const dayOfWeek = date.getDay(); // 0 = Dom, 6 = Sáb
    // Usar formato YYYY-MM-DD para comparação (evitar problemas de fuso horário)
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const fullDate = `${year}-${month}-${day}`;
    
    // Prioridade: 1. Período especial (não-pacote), 2. Dia da semana
    
    // Verificar período especial (date_range) - apenas se não for pacote
    const dateRangePrice = specialPrices.find(sp => {
      if (sp.type !== 'date_range' || !sp.startDate || !sp.endDate) return false;
      if (sp.isPackage) return false; // Pacotes são tratados separadamente
      return fullDate >= sp.startDate && fullDate <= sp.endDate;
    });
    if (dateRangePrice) {
      return { price: dateRangePrice.price, reason: dateRangePrice.name };
    }
    
    // Verificar dia da semana
    const dayOfWeekPrice = specialPrices.find(
      sp => sp.type === 'day_of_week' && sp.daysOfWeek?.includes(dayOfWeek)
    );
    if (dayOfWeekPrice) {
      return { price: dayOfWeekPrice.price, reason: dayOfWeekPrice.name };
    }
    
    return { price: basePrice };
  };

  // Calcular preço total para o período (incluindo check-in e check-out)
  const calculatePriceForPeriod = (area: Area, startDate: string, endDate: string): { total: number; perDay: number; hasSpecialPrice: boolean; isPackage: boolean; packageName?: string } => {
    if (!startDate || !endDate) {
      return { total: 0, perDay: 0, hasSpecialPrice: false, isPackage: false };
    }

    // Criar datas no fuso horário local para evitar problemas de UTC
    const start = new Date(startDate + 'T00:00:00');
    const end = new Date(endDate + 'T00:00:00');
    // Incluir tanto o dia de check-in quanto o dia de check-out
    const days = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    
    if (days <= 0) {
      return { total: 0, perDay: 0, hasSpecialPrice: false, isPackage: false };
    }

    // Verificar se é período de pacote
    const packagePeriods = area.specialPrices?.filter(
      sp => sp.active && sp.type === 'date_range' && sp.isPackage
    ) || [];

    for (const packagePeriod of packagePeriods) {
      if (!packagePeriod.startDate || !packagePeriod.endDate) continue;
      
      if (startDate === packagePeriod.startDate && endDate === packagePeriod.endDate) {
        return {
          total: packagePeriod.price,
          perDay: packagePeriod.price / days,
          hasSpecialPrice: true,
          isPackage: true,
          packageName: packagePeriod.name,
        };
      }
    }

    // Calcular por diária (incluindo check-in e check-out)
    let total = 0;
    let hasSpecialPrice = false;
    const currentDate = new Date(start);
    
    // Incluir o dia de check-out também (<= ao invés de <)
    while (currentDate <= end) {
      const { price, reason } = getPriceForDate(new Date(currentDate), area);
      total += price;
      // Se pelo menos um dia tiver preço especial, marcar como hasSpecialPrice
      if (reason) hasSpecialPrice = true;
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return {
      total,
      perDay: total / days,
      hasSpecialPrice,
      isPackage: false,
    };
  };

  const dates = new URLSearchParams();
  if (checkIn) dates.set('data', checkIn);
  if (checkIn && checkOut && checkOut !== checkIn) dates.set('ate', checkOut);
  const dateQuery = dates.size ? '?' + dates : '';
  const formatDate = (day: string) => day.split('-').reverse().join('/');
  const dateLabel = checkIn
    ? formatDate(checkIn) + (checkOut && checkOut !== checkIn ? ' a ' + formatDate(checkOut) : '')
    : '';
  const isChecking = Boolean(periodKey && !currentAvailability && catalog.length);
  const resetFilters = () => {
    setCheckIn('');
    setCheckOut('');
    setSearchTerm('');
    clearNearby();
    setAvailability(undefined);
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 glass border-b border-primary-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 h-16">
            {/* Logo */}
            <Link to="/" className="flex shrink-0 items-center gap-2 sm:gap-3">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-lg shadow-primary-200">
                <Leaf className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
              </div>
              <span className="font-display font-bold text-lg sm:text-xl text-neutral-800">AreaHub</span>
            </Link>

            {/* Navigation */}
            <nav aria-label="Navegação principal" className="flex items-center gap-1 sm:gap-4">
              {isAuthenticated ? (
                <>
                  <span className="text-neutral-500 text-sm hidden sm:block">
                    Olá, <span className="text-neutral-800 font-medium">{user?.name}</span>
                  </span>
                  <Link
                    to="/areas"
                    aria-label="Minhas Áreas"
                    className="px-2 py-2 sm:px-4 rounded-xl text-neutral-600 hover:text-primary-700 hover:bg-primary-50 transition-all duration-200 text-sm font-medium"
                  >
                    <span className="sm:hidden">Áreas</span>
                    <span className="hidden sm:inline">Minhas Áreas</span>
                  </Link>
                  <Link
                    to="/bookings"
                    aria-label="Minhas Reservas"
                    className="px-2 py-2 sm:px-4 rounded-xl bg-gradient-to-r from-primary-600 to-primary-700 text-white font-semibold hover:from-primary-700 hover:to-primary-800 transition-all duration-200 text-sm shadow-md shadow-primary-200"
                  >
                    <span className="sm:hidden">Reservas</span>
                    <span className="hidden sm:inline">Minhas Reservas</span>
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="flex items-center gap-2 px-2 py-2 sm:px-4 rounded-xl text-neutral-600 hover:text-primary-700 hover:bg-primary-50 transition-all duration-200 text-sm font-medium"
                  >
                    <LogIn className="hidden w-4 h-4 sm:block" />
                    Entrar
                  </Link>
                  <Link
                    to="/register"
                    className="flex items-center gap-2 px-2 py-2 sm:px-4 rounded-xl bg-gradient-to-r from-primary-600 to-primary-700 text-white font-semibold hover:from-primary-700 hover:to-primary-800 transition-all duration-200 text-sm shadow-md shadow-primary-200"
                  >
                    <UserPlus className="hidden w-4 h-4 sm:block" />
                    Cadastrar
                  </Link>
                </>
              )}
            </nav>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-16">
        <div className="relative overflow-hidden">
          {/* Background Gradient */}
          <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-white to-primary-100/50" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary-100/40 via-transparent to-transparent" />
          
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-5 sm:pt-12 sm:pb-10">
            <div className="text-center max-w-3xl mx-auto animate-fade-in">
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-neutral-800 mb-2">
                Áreas de lazer para alugar
              </h1>
              <p className="text-sm sm:text-lg text-neutral-600 mb-4 sm:mb-6">
                Confira as datas e combine diretamente com o proprietário.
              </p>

              {/* Search Bar */}
              <div className="relative max-w-4xl mx-auto animate-slide-up delay-100">
                <div className="glass rounded-2xl p-4 shadow-xl shadow-primary-100">
                  <div className="space-y-4">
                    {/* Search Input */}
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        aria-label="Cidade, bairro ou nome da área"
                        placeholder="Cidade, bairro ou nome da área"
                        className="w-full pl-12 pr-4 py-3 rounded-xl bg-white border border-neutral-200 text-neutral-800 placeholder-neutral-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 transition-all duration-200"
                      />
                    </div>
                    
                    {/* Date Filters */}
                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                      <div className="min-w-0 text-left">
                        <label htmlFor="search-start" className="block text-xs font-medium text-neutral-600 mb-1.5">
                          Data inicial (opcional)
                        </label>
                        <input
                          type="date"
                          id="search-start"
                          value={checkIn}
                          onChange={(e) => {
                            setCheckIn(e.target.value);
                            if (!e.target.value || (checkOut && e.target.value > checkOut)) {
                              setCheckOut('');
                            }
                          }}
                          min={new Date().toISOString().split('T')[0]}
                          className="block w-full min-w-0 px-2 sm:px-3 py-2.5 rounded-xl text-sm disabled:bg-neutral-50 disabled:text-neutral-500 bg-white border border-neutral-200 text-neutral-800 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 transition-all duration-200"
                        />
                      </div>
                      <div className="min-w-0 text-left">
                        <label htmlFor="search-end" className="block text-xs font-medium text-neutral-600 mb-1.5">
                          Último dia (opcional)
                        </label>
                        <input
                          type="date"
                          id="search-end"
                          disabled={!checkIn}
                          value={checkOut}
                          onChange={(e) => setCheckOut(e.target.value)}
                          min={checkIn || new Date().toISOString().split('T')[0]}
                          className="block w-full min-w-0 px-2 sm:px-3 py-2.5 rounded-xl text-sm disabled:bg-neutral-50 disabled:text-neutral-500 bg-white border border-neutral-200 text-neutral-800 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 transition-all duration-200"
                        />
                      </div>
                    </div>
                    
                    <div className="flex flex-wrap items-center justify-between gap-2 text-left text-xs text-neutral-700">
                      {nearby ? (
                        <>
                          <label className="flex items-center gap-2">
                            Raio da busca
                            <select
                              value={radius}
                              onChange={event => {
                                setAvailability(undefined);
                                setRadius(Number(event.target.value));
                              }}
                              className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm"
                            >
                              {searchRadii.map(option => <option key={option} value={option}>{option} km</option>)}
                            </select>
                          </label>
                          <button type="button" onClick={clearNearby} className="font-semibold text-primary-800">Remover localização</button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={useNearbyAreas} disabled={locating} className="inline-flex items-center gap-1 font-semibold text-primary-800 disabled:opacity-60">
                            <MapPin className="w-4 h-4" aria-hidden="true" />
                            {locating ? 'Procurando áreas próximas…' : 'Ver áreas perto de mim'}
                          </button>
                          <span>Localização opcional · raio inicial de 5 km</span>
                        </>
                      )}
                    </div>
                    {locationMessage && <p role="status" className="text-left text-xs text-neutral-700">{locationMessage}</p>}

                    {/* Clear Filters Button */}
                    {(checkIn || checkOut || searchTerm) && (
                      <button
                        onClick={resetFilters}
                        className="text-sm text-primary-600 hover:text-primary-700 font-medium"
                      >
                        Limpar filtros
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Areas Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        {/* Section Header */}
        <div className="flex items-center justify-between mb-4 sm:mb-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-800">
              {dateLabel ? 'Agenda para ' + dateLabel : nearby ? 'Áreas em até ' + radius + ' km' : 'Explore as áreas'}
            </h2>
            {!isLoading && !isChecking && (!catalogError || nearby) && (
              <p role="status" className="text-sm text-neutral-600 mt-1">
                {currentAvailability?.failed && <span>Algumas áreas não puderam ser consultadas. </span>}
                {(!currentAvailability?.failed || filteredAreas.length > 0) && (
                  <>{filteredAreas.length} {filteredAreas.length === 1 ? 'área' : 'áreas'}
                    {dateLabel ? ' com agenda livre' : filteredAreas.length === 1 ? ' encontrada' : ' encontradas'}
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        {/* Areas Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-10 h-10 text-primary-600 animate-spin" />
          </div>
        ) : catalogError && !nearby ? (
          <p role="alert" className="py-8 text-center text-neutral-600">Não foi possível carregar as áreas. Tente novamente mais tarde.</p>
        ) : isChecking ? (
          <p role="status" className="py-8 text-center text-neutral-600">Consultando disponibilidade…</p>
        ) : currentAvailability?.failed && filteredAreas.length === 0 ? (
          <p role="status" className="py-8 text-center text-neutral-600">Não foi possível confirmar a disponibilidade.</p>
        ) : filteredAreas.length === 0 ? (
          <div className="glass rounded-2xl text-center py-20 animate-fade-in">
            <HomeIcon className="w-16 h-16 text-neutral-300 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-neutral-700 mb-2">Nenhuma área encontrada</h3>
            <p className="text-neutral-500">
              {dateLabel ? 'Tente outras datas ou explore todas as áreas.' : searchTerm ? 'Tente buscar por outra cidade, bairro ou nome.' : nearby ? 'Nenhuma área com localização cadastrada foi encontrada em até ' + radius + ' km.' : 'Ainda não há áreas publicadas.'}
            </p>
            {(dateLabel || searchTerm || nearby) && (
              <div className="mt-4 flex justify-center flex-wrap gap-4 px-3 text-sm font-semibold text-primary-800">
                {dateLabel && (
                  <button type="button" onClick={() => document.getElementById('search-start')?.focus()}>
                    Alterar datas
                  </button>
                )}
                <button type="button" onClick={resetFilters}>Ver todas as áreas</button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredAreas.map((area, index) => (
              <div
                key={area._id}
                className="group glass rounded-2xl overflow-hidden hover:border-primary-300 hover:shadow-xl hover:shadow-primary-100 transition-all duration-300 animate-slide-up"
                style={{ animationDelay: `${(index % 8) * 50 + 200}ms` }}
              >
                {/* Image */}
                <Link to={`/areas/${area._id}${dateQuery}`} className="block relative aspect-[16/10] bg-gradient-to-br from-primary-100 to-primary-200 overflow-hidden">
                  {(() => {
                    const displayImage = getAreaPreviewImage(area);
                    return displayImage ? (
                      <img
                        src={displayImage}
                        alt={area.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.style.display = 'none';
                        }}
                        loading={index === 0 ? 'eager' : 'lazy'}
                      />
                    ) : null;
                  })()}
                  <div className={`absolute inset-0 flex items-center justify-center ${getAreaPreviewImage(area) ? 'bg-black/5' : ''}`}>
                    {!getAreaPreviewImage(area) && (
                      <HomeIcon className="w-16 h-16 text-primary-300 group-hover:scale-110 transition-transform duration-300" />
                    )}
                  </div>
                </Link>
                  
                  {/* Price Badge - Só mostra se tiver datas selecionadas */}
                  {checkIn && (() => {
                    const priceInfo = calculatePriceForPeriod(area, checkIn, checkOut || checkIn);
                    
                    if (!Number.isFinite(priceInfo.total) || priceInfo.total <= 0) return null;
                    return (
                      <div className="absolute top-3 right-3">
                        <div className={`px-3 py-1.5 rounded-lg bg-white/90 backdrop-blur-sm border shadow-sm ${
                          priceInfo.hasSpecialPrice ? 'border-primary-300' : 'border-primary-100'
                        }`}>
                          <div className="flex flex-col items-end">
                            <span className="text-primary-700 font-bold">
                              {formatCurrency(priceInfo.total)}
                            </span>
                            <span className="text-neutral-500 text-xs">
                              {priceInfo.isPackage ? 'Total do pacote' : 'Total do período'}
                            </span>
                            {priceInfo.hasSpecialPrice && !priceInfo.isPackage && (
                              <span className="text-xs text-primary-600 font-medium mt-0.5">
                                Preço especial
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {/* Content */}
                <div className="p-5 space-y-4">
                  <Link to={`/areas/${area._id}${dateQuery}`} className="block">
                    <h3 className="font-display font-bold text-lg text-neutral-800 group-hover:text-primary-700 transition-colors line-clamp-1">
                      {area.name}
                    </h3>
                    <p className="text-neutral-500 text-sm flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-primary-600" />
                      <span className="line-clamp-1">{[area.bairro, area.nomeCidade].filter(Boolean).join(' · ') || area.address}</span>
                    </p>
                  </Link>

                  <p className="text-neutral-600 text-sm line-clamp-2">
                    {area.description}
                  </p>

                  {/* Amenities */}
                  {area.amenities.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {area.amenities.slice(0, 3).map((amenity, idx) => (
                        <span key={idx} className="px-2 py-1 rounded-lg bg-primary-50 text-primary-800 text-xs">
                          {amenity}
                        </span>
                      ))}
                      {area.amenities.length > 3 && (
                        <span className="text-neutral-400 text-xs">
                          +{area.amenities.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-3 border-t border-neutral-100 gap-2">
                    <div className="flex items-center gap-1 text-neutral-500 text-sm">
                      <Users className="w-4 h-4 text-primary-600" />
                      <span>Até {area.maxGuests} pessoas</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/areas/${area._id}${dateQuery}`}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-primary-700 text-sm font-medium hover:bg-primary-50 transition-colors"
                      >
                        Ver detalhes
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CTA Section */}
      {!isAuthenticated && (
        <section className="border-t border-neutral-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
            <div className="glass-green rounded-3xl p-8 sm:p-12 text-center relative overflow-hidden shadow-xl shadow-primary-100">
              {/* Background Effect */}
              <div className="absolute inset-0 bg-gradient-to-r from-primary-100/50 via-primary-50/30 to-primary-100/50" />
              
              <div className="relative">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-800 mb-4">
                  Tem um espaço para alugar?
                </h2>
                <p className="text-neutral-600 mb-8 max-w-xl mx-auto">
                  Cadastre-se gratuitamente e comece a ganhar dinheiro alugando seu espaço. 
                  É rápido, fácil e seguro.
                </p>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-primary-600 to-primary-700 text-white font-semibold hover:from-primary-700 hover:to-primary-800 transition-all duration-200 shadow-lg shadow-primary-200"
                >
                  <UserPlus className="w-5 h-5" />
                  Criar conta gratuita
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t border-neutral-200 bg-white/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-2">
              <Leaf className="w-5 h-5 text-primary-600" />
              <span className="font-display font-bold text-neutral-800">AreaHub</span>
            </Link>
            <nav aria-label="Links legais" className="flex gap-4 text-sm text-primary-800">
              <Link to="/termos">Termos de Uso</Link>
              <Link to="/privacidade">Política de Privacidade</Link>
            </nav>
            <p className="text-neutral-500 text-sm">
              © {new Date().getFullYear()} AreaHub. Todos os direitos reservados.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
