import { useRef } from 'react';
import { focusMovedOutside } from '../../components/custom/focusMovedOutside';
import { Icon } from '../../components/custom/Icon';
import { RetryButton } from '../../components/custom/RetryButton';
import { useResettableState } from '../../components/custom/useResettableState';
import { useMapLayout } from '../hooks/useMapLayout';
import { ElectricityControls } from '../../electricity/components/ElectricityControls';
import { formatShortQuarter } from '../../electricity/lib/electricity-format';
import type { MapExplorer } from '../interfaces/map-explorer';
import { PeriodTimeline } from './PeriodTimeline';
import { TerritoryFilters } from './TerritoryFilters';
import { MapCompanySearch } from './MapCompanySearch';
import { formatNetworkPeriod } from '../../gas/lib/distribution-format';

function filterSummary({ sector, electricity, current, gasProvinceSummary }: MapExplorer) {
  const place = current?.title || 'España';
  if (sector === 'gas') {
    if (gasProvinceSummary.isError) return 'Revisar carga de datos';
    const period = gasProvinceSummary.data?.source.period;
    return period ? `${place} · ${formatNetworkPeriod(period)}` : place;
  }
  if (electricity.quarters.isError || electricity.marketers.isError) return 'Revisar carga de datos';
  return [place, formatShortQuarter(electricity.period), electricity.marketer].filter(Boolean).join(' · ');
}

export function MapToolbar({ explorer }: { explorer: MapExplorer }) {
  const { sector, electricity } = explorer;
  const layout = useMapLayout(1099);
  const compact = layout !== 'wide';
  const [filtersOpen, setFiltersOpen] = useResettableState(!compact, layout);
  const [playing, setPlaying] = useResettableState(false, layout);
  const filterToggle = useRef<HTMLButtonElement>(null);
  const showsShares = sector === 'electricidad' && electricity.layer === 'market';
  const gasSummary = explorer.gasProvinceSummary;
  const gasLoadFailed = sector === 'gas'
    && (gasSummary.isError || (gasSummary.isFetching && gasSummary.errorUpdatedAt > 0 && !gasSummary.data));
  const territory = (
    <TerritoryFilters key="territory" explorer={explorer}
      context={sector === 'gas' ? 'Evidencia provincial histórica; no acredita cobertura municipal ni la red actual.' : undefined} />
  );
  const company = sector === 'electricidad' && (
    <ElectricityControls key="company" electricity={electricity} onPeriodChange={() => setPlaying(false)}
      companySearch={<MapCompanySearch explorer={explorer} />} />
  );
  return (
    <div className={`map-toolbar${filtersOpen ? '' : ' map-filters-collapsed'}`} data-sector={sector}
      data-view={showsShares ? 'shares' : 'zones'}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented && compact && filtersOpen) {
          event.preventDefault();
          setFiltersOpen(false);
          filterToggle.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (compact && filtersOpen && focusMovedOutside(event)) setFiltersOpen(false);
      }}>
      <div className="toolbar-title">
        <h1>
          {showsShares
            ? 'Cuota de una comercializadora'
            : sector === 'gas' ? 'Explorar zonas de gas' : 'Explorar zonas eléctricas'}
        </h1>
        {showsShares && <p>Porcentaje de suministros por comunidad autónoma</p>}
      </div>
      {sector === 'electricidad' && <div className="map-layer-switch" role="group" aria-label="Vista del mapa">
        <button
          type="button"
          aria-pressed={electricity.layer === 'distribution'}
          onClick={() => {
            setPlaying(false);
            electricity.change({ layer: 'distribution' });
          }}
        >
          <span className="switch-detail">Explorar</span>{' '}zonas
        </button>
        <button
          type="button"
          aria-pressed={electricity.layer === 'market'}
          onClick={() => electricity.change({ layer: 'market' })}
        >
          Cuota{' '}<span className="switch-detail">comercializadora</span>
        </button>
      </div>}
      <button
        type="button"
        ref={filterToggle}
        className="map-filters-toggle"
        aria-expanded={filtersOpen}
        aria-controls="map-filter-fields"
        onClick={() => {
          setPlaying(false);
          setFiltersOpen(!filtersOpen);
        }}
      >
        <Icon name={filtersOpen ? 'close' : 'filters'} />
        <span>
          <strong>{filtersOpen ? 'Cerrar filtros' : 'Filtros'}</strong>{' '}
          <span>{filterSummary(explorer)}</span>
        </span>
      </button>
      <div id="map-filter-fields" className="map-filter-fields">
        {compact && filtersOpen && gasLoadFailed &&<p role="alert" className="toolbar-load-error">
          No se pudo cargar la evidencia de gas.{' '}
          <RetryButton loading={gasSummary.isFetching} onClick={() => void gasSummary.refetch()}>Reintentar mapa de gas</RetryButton>
        </p>}
        {showsShares ? [company, territory] : [territory, company]}
        <button
          type="button"
          className="map-filters-done"
          onClick={() => {
            setFiltersOpen(false);
            filterToggle.current?.focus();
          }}
        >
          Ver mapa
        </button>
      </div>
      {showsShares && (
        <PeriodTimeline playing={playing} setPlaying={setPlaying}
          periods={[...(electricity.quarters.data || [])].reverse().map((item) => item.period)}
          period={electricity.period} published={electricity.published}
          available={electricity.enabled && electricity.codeValid && electricity.published}
          ready={electricity.communities.isSuccess && electricity.marketers.isSuccess && (!electricity.community || electricity.areaMarketers.isSuccess)}
          loadError={electricity.communities.isError || electricity.marketers.isError || (!!electricity.community && electricity.areaMarketers.isError)}
          contextKey={`${electricity.marketer}:${electricity.community}`}
          preloadPeriod={electricity.preloadPeriod}
          changePeriod={(period, replace) => electricity.change({ period }, { replace })} />
      )}
    </div>
  );
}
