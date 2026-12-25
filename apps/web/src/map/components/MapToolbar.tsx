import { useRef, useState } from 'react';
import { Icon } from '../../components/custom/Icon';
import { useCompactMap } from '../hooks/useCompactMap';
import { ElectricityControls } from '../../electricity/components/ElectricityControls';
import { formatShortQuarter } from '../../electricity/lib/electricity-format';
import type { MapExplorer } from '../interfaces/map-explorer';
import { PeriodTimeline } from './PeriodTimeline';
import { TerritoryFilters } from './TerritoryFilters';
import { MapCompanySearch } from './MapCompanySearch';
import { formatNetworkPeriod } from '../../gas/lib/distribution-format';

export function MapToolbar({ explorer }: { explorer: MapExplorer }) {
  const compact = useCompactMap(1099);
  return <ToolbarPanel key={compact ? 'compact' : 'wide'} compact={compact} explorer={explorer} />;
}

function filterSummary({ sector, electricity, current, gasProvinceSummary }: MapExplorer) {
  const place = current?.title || 'España';
  if (sector === 'gas') {
    const period = gasProvinceSummary.data?.source.period;
    return period ? `${place} · ${formatNetworkPeriod(period)}` : place;
  }
  if (electricity.quarters.isError || electricity.marketers.isError) return 'Revisar carga de datos';
  return [place, formatShortQuarter(electricity.period), electricity.marketer].filter(Boolean).join(' · ');
}

function ToolbarPanel({ explorer, compact }: { explorer: MapExplorer; compact: boolean }) {
  const { sector, electricity } = explorer;
  const [filtersOpen, setFiltersOpen] = useState(!compact);
  const [playing, setPlaying] = useState(false);
  const filterToggle = useRef<HTMLButtonElement>(null);
  const showsShares = sector === 'electricidad' && electricity.layer === 'market';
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
      data-view={showsShares ? 'shares' : 'zones'}>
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
          <span className="switch-detail">Explorar </span>zonas
        </button>
        <button
          type="button"
          aria-pressed={electricity.layer === 'market'}
          onClick={() => electricity.change({ layer: 'market' })}
        >
          Cuota<span className="switch-detail"> comercializadora</span>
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
          setFiltersOpen((open) => !open);
        }}
      >
        <Icon name={filtersOpen ? 'close' : 'filters'} />
        <span>
          <strong>{filtersOpen ? 'Cerrar filtros' : 'Filtros'}</strong>{' '}
          <span>{filterSummary(explorer)}</span>
        </span>
      </button>
      <div
        id="map-filter-fields"
        className="map-filter-fields"
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' &&
            !event.defaultPrevented &&
            filterToggle.current?.getClientRects().length
          ) {
            setFiltersOpen(false);
            filterToggle.current.focus();
          }
        }}
      >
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
