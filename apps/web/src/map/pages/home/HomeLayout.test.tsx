import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import indexHtml from '../../../../index.html?raw';
import { appRoutes } from '../../../app.router';
import { PROJECT_REPOSITORY } from '../../../lib/project-links';
import {
  choosePublished, mockProvinceResponse, network, provinceResponse, renderExplorer, renderRoute,
} from '../../../test/exploration-route-fixture';
import { gasNetworkSource } from '../../../test/fixtures/gas-distribution';
import { MapBoundary } from '../../../test/maplibre-boundary';

vi.mock('maplibre-gl', async () => {
  const { MapBoundary } = await import('../../../test/maplibre-boundary');
  return { Map: MapBoundary, NavigationControl: class {}, AttributionControl: class {}, addProtocol: vi.fn() };
});

function open(entry: string) {
  renderRoute(createMemoryRouter(appRoutes, { initialEntries: [entry] }));
}

function linkTargets(name: string) {
  return within(screen.getByRole('navigation', { name })).getAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')]);
}

function precedes(first: Element, second: Element) {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

const territoryGroup = () => screen.getByRole('group', { name: 'Seleccionar territorio' });
const companyField = () => screen.getByRole('combobox', { name: 'Comercializadora · código R2' });

describe('home header and page title', () => {
  it.each([
    { entry: '/', home: '/', query: '', otherSector: 'Gas', otherTarget: '/?sector=gas' },
    { entry: '/?sector=gas', home: '/?sector=gas', query: '?sector=gas', otherSector: 'Electricidad', otherTarget: '/' },
  ])('use one brand name and keep link destinations on $entry', async ({ entry, home, query, otherSector, otherTarget }) => {
    await renderExplorer(entry);
    const brand = screen.getByRole('link', { name: 'Energía Abierta, mapa de España' });
    expect(brand).toHaveTextContent('Energía Abierta');
    expect(brand).toHaveAttribute('href', home);

    const page = new DOMParser().parseFromString(indexHtml, 'text/html');
    expect(page.title.split(' | ').at(-1)).toBe('Energía Abierta');
    for (const selector of ['meta[name="application-name"]', 'meta[property="og:site_name"]']) {
      expect(page.querySelector(selector)?.getAttribute('content')).toBe('Energía Abierta');
    }

    expect(linkTargets('Navegación principal')).toEqual([
      ['Mapa', home], ['Evolución', `/evolution${query}`], ['Tarifa regulada', `/regulated-tariff${query}`],
    ]);
    expect(within(screen.getByRole('navigation', { name: 'Sector energético' }))
      .getByRole('link', { name: otherSector })).toHaveAttribute('href', otherTarget);
    expect(linkTargets('Información del proyecto')).toEqual([
      ['Cookies', '/cookies'], ['Términos y condiciones', '/terms'], ['GitHub', PROJECT_REPOSITORY],
    ]);
  });
});

describe('home map controls', () => {
  it('have Spanish accessible names', async () => {
    await renderExplorer('/');
    const map = MapBoundary.instances.find((instance) => instance.options.interactive !== false);
    expect(map?.options.locale).toEqual({
      'Map.Title': 'Mapa',
      'NavigationControl.ZoomIn': 'Acercar',
      'NavigationControl.ZoomOut': 'Alejar',
      'AttributionControl.ToggleAttribution': 'Mostrar la atribución',
      'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl y la rueda para acercar el mapa',
      'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ y la rueda para acercar el mapa',
      'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
    });
  });
});

describe('home toolbar', () => {
  it('is shared by both sectors and keeps company, period and view controls out of gas', async () => {
    const electricity = createMemoryRouter(appRoutes, { initialEntries: ['/?map_layer=market&marketer=R2-001'] });
    renderRoute(electricity);
    const toolbar = () => screen.getByRole('heading', { level: 1 }).closest('.map-toolbar')!;
    await waitFor(() => expect(companyField()).toBeEnabled());
    const shared = () => ({
      territory: within(toolbar() as HTMLElement).getByRole('group', { name: 'Seleccionar territorio' }),
      filters: within(toolbar() as HTMLElement).getByRole('button', { name: /filtros/i }),
    });
    shared();
    expect(screen.getByRole('group', { name: 'Vista del mapa' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Línea temporal del mapa' })).toBeInTheDocument();

    await act(() => electricity.navigate('/?sector=gas&map_layer=market&marketer=R2-001&period=2025T4'));
    shared();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Explorar zonas de gas');
    expect(screen.queryByRole('group', { name: 'Vista del mapa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Línea temporal del mapa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Comercializadora|publicado/ })).not.toBeInTheDocument();
    expect(within(toolbar() as HTMLElement).getAllByRole('combobox').map((field) => field.id))
      .toEqual(['selector-ccaa', 'selector-provincias', 'selector-municipios']);
  });

  it('orders fields by the active view and opens the share map for a chosen company', async () => {
    const { router } = await renderExplorer('/');
    await waitFor(() => expect(companyField()).toBeEnabled());
    expect(precedes(territoryGroup(), companyField())).toBe(true);

    const field = companyField();
    act(() => field.focus());
    choosePublished('Comercializadora · código R2', 'R2-002');

    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('marketer')).toBe('R2-002');
    expect(params.get('map_layer')).toBe('market');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cuota de una comercializadora');
    expect(screen.getByRole('button', { name: 'Cuota comercializadora' })).toHaveAttribute('aria-pressed', 'true');
    expect(precedes(companyField(), territoryGroup())).toBe(true);
    expect(companyField()).toBe(field);
    expect(field).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Explorar zonas' }));
    expect(precedes(territoryGroup(), companyField())).toBe(true);
  });

  it('closes company details when the company changes without replacing the search field', async () => {
    const { router } = await renderExplorer('/?period=2025T4&marketer=R2-001&map_layer=market');
    fireEvent.click(await screen.findByRole('button', { name: 'Cuotas y fuente' }));
    expect(screen.getByRole('region', { name: 'Datos de la comercializadora' })).toBeVisible();
    const field = companyField();
    act(() => field.focus());

    await act(() => router.navigate('/?period=2025T4&marketer=R2-002&map_layer=market'));

    expect(screen.queryByRole('region', { name: 'Datos de la comercializadora' })).not.toBeInTheDocument();
    expect(companyField()).toBe(field);
    expect(field).toHaveFocus();
  });
});

describe('home sources and coverage warnings', () => {
  it('keeps the electricity sources, dates and unknown coverage warnings', async () => {
    mockProvinceResponse();
    open('/?province=28');
    const panel = await screen.findByRole('complementary', { name: 'Evidencia de distribuidoras en Madrid' });
    const source = provinceResponse.items[0].evidence;
    expect(await within(panel).findByRole('link', { name: source.source_title })).toHaveAttribute('href', source.source_url);
    expect(panel).toHaveTextContent('Publicada: 29 de enero de 2026');
    expect(panel).toHaveTextContent('Comprobada: 3 de octubre de 2026');
    expect(panel).toHaveTextContent('Lista incompleta');
    expect(await screen.findByText('Sin evidencia (desconocido)')).toBeInTheDocument();
    expect(screen.getByText('04/10/2026')).toHaveAttribute('datetime', '2026-10-04');
    expect(screen.getByRole('link', { name: 'CNIG' })).toHaveAttribute('href', 'https://www.cnig.es/');
  });

  it('says electricity coverage is unknown when a province has no evidence', async () => {
    mockProvinceResponse({ ...provinceResponse, items: [] });
    open('/?province=28');
    expect(await screen.findByText(/Cobertura desconocida en esta provincia/)).toBeInTheDocument();
  });

  it('keeps the gas sources, 2019 dates and unknown coverage warnings', async () => {
    open('/?sector=gas&province=28');
    const panel = await screen.findByRole('complementary', { name: 'Presencia provincial de gas' });
    expect(await within(panel).findByRole('link', { name: 'Informe oficial de la CNMC' }))
      .toHaveAttribute('href', gasNetworkSource.source_url);
    expect(panel).toHaveTextContent('junio de 2019');
    expect(panel).toHaveTextContent(`Publicado el ${gasNetworkSource.published_on}`);
    expect(screen.getByText(/Datos históricos: junio de 2019/)).toBeInTheDocument();
    expect(screen.getByText('Sin evidencia (desconocido)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /filtros/i })).toHaveTextContent('junio de 2019');
    expect(screen.getByText(/no acredita cobertura municipal ni la red actual/)).toBeInTheDocument();
  });

  it('flags a failed gas request on the closed filters button', async () => {
    const original = network.getMockImplementation()!;
    network.mockImplementation(async (config) => {
      if (config.url?.endsWith('/v1/gas/distribution/provinces')) throw new Error('offline');
      return original(config);
    });
    open('/?sector=gas');
    await waitFor(() => expect(screen.getByRole('button', { name: /filtros/i })).toHaveTextContent('Revisar carga de datos'));
  });

  it('says gas coverage is unknown when a province has no evidence', async () => {
    open('/?sector=gas&province=35');
    expect(await screen.findByText(/Sin evidencia en esta fuente: cobertura desconocida/)).toBeInTheDocument();
  });
});
