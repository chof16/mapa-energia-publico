import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { appRoutes } from '../../../app.router';
import { mockProvinceResponse, network, renderRoute } from '../../../test/exploration-route-fixture';
import { MapBoundary } from '../../../test/maplibre-boundary';

vi.mock('maplibre-gl', async () => {
  const { MapBoundary } = await import('../../../test/maplibre-boundary');
  return { Map: MapBoundary, NavigationControl: class {}, AttributionControl: class {}, addProtocol: vi.fn() };
});

function viewport(width: number, height: number) {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
  act(() => window.dispatchEvent(new Event('resize')));
}

describe('compact map workspace', () => {
  it.each([
    { entry: '/?sector=gas&province=28', label: 'Presencia provincial de gas', company: 'Red sintética A SA' },
    { entry: '/?province=28', label: 'Evidencia de distribuidoras en Madrid', company: 'Distribuidora de prueba' },
  ])('keeps the $label panel out of the map until requested', async ({ entry, label, company }) => {
    viewport(390, 844);
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    if (!entry.includes('sector=gas')) mockProvinceResponse();
    const router = createMemoryRouter(appRoutes, { initialEntries: [entry] });
    renderRoute(router);
    const panel = await screen.findByRole('complementary', { name: label });
    const result = await within(panel).findByText(company);
    expect(result).not.toBeVisible();
    const details = within(panel).getByRole('button', { name: /Distribuidoras Madrid · 28 Ver detalles/ });
    expect(details).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /^Filtros/ })).toHaveAttribute('aria-expanded', 'false');
    expect(MapBoundary.instances.find((map) => map.options.interactive !== false)?.options.cooperativeGestures).toBe(false);

    fireEvent.click(details);
    expect(result).toBeVisible();
    fireEvent.keyDown(details, { key: 'Escape' });
    expect(result).not.toBeVisible();
    expect(details).toHaveFocus();

    const legend = screen.getByRole('button', { name: 'Leyenda' });
    expect(legend).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(legend);
    const legendContent = document.getElementById(legend.getAttribute('aria-controls')!)!;
    expect(legendContent).toBeVisible();
    fireEvent.keyDown(legend, { key: 'Escape' });
    expect(legendContent).not.toBeVisible();
    expect(legend).toHaveFocus();

    const filters = screen.getByRole('button', { name: /^Filtros/ });
    fireEvent.click(filters);
    expect(filters).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(filters, { key: 'Escape' });
    expect(filters).toHaveAttribute('aria-expanded', 'false');
    expect(filters).toHaveFocus();

    fireEvent.click(filters);
    const community = screen.getByRole('combobox', { name: 'Comunidad autónoma' });
    act(() => community.focus());
    fireEvent.keyDown(community, { key: 'Escape' });
    expect(community).toHaveAttribute('aria-expanded', 'false');
    expect(filters).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(community, { key: 'Escape' });
    expect(filters).toHaveAttribute('aria-expanded', 'false');
    expect(filters).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver mapa' }));
    expect(screen.getByRole('button', { name: /^Filtros/ })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Explorar Canarias en el mapa principal' }));
    expect(new URLSearchParams(router.state.location.search).get('view')).toBe('canary_islands');
    expect(MapBoundary.instances).toHaveLength(2);
  });

  it.each(['/?sector=gas&province=28', '/?province=28'])('closes open panels when a phone rotates on %s', async (entry) => {
    viewport(390, 844);
    if (!entry.includes('sector=gas')) mockProvinceResponse();
    renderRoute(createMemoryRouter(appRoutes, { initialEntries: [entry] }));
    await screen.findByRole('button', { name: /Distribuidoras Madrid · 28 Ver detalles/ });
    const toggles = () => [
      screen.getByRole('button', { name: /filtros/i }),
      screen.getByRole('button', { name: /leyenda/i }),
      screen.getByRole('button', { name: /Distribuidoras Madrid · 28/ }),
    ];

    for (const [width, height] of [[844, 390], [390, 844]]) {
      toggles().forEach((toggle) => fireEvent.click(toggle));
      toggles().forEach((toggle) => expect(toggle).toHaveAttribute('aria-expanded', 'true'));
      viewport(width, height);
      toggles().forEach((toggle) => expect(toggle).toHaveAttribute('aria-expanded', 'false'));
    }
    expect(MapBoundary.instances).toHaveLength(2);
  });

  it('shows the gas load error and its retry where the filters button points', async () => {
    viewport(390, 844);
    const respond = network.getMockImplementation()!;
    network.mockImplementation(async (config) => {
      if (config.url?.endsWith('/v1/gas/distribution/provinces')) throw new Error('offline');
      return respond(config);
    });
    renderRoute(createMemoryRouter(appRoutes, { initialEntries: ['/?sector=gas&province=28'] }));
    const filters = await screen.findByRole('button', { name: /^Filtros.*Revisar carga de datos/ });
    const fields = document.getElementById(filters.getAttribute('aria-controls')!)!;
    fireEvent.click(filters);
    expect(within(fields).getByRole('alert')).toHaveTextContent('No se pudo cargar la evidencia de gas.');
    const panel = screen.getByRole('complementary', { name: 'Presencia provincial de gas' });
    fireEvent.click(within(panel).getByRole('button', { name: /Distribuidoras.*Ver detalles/ }));
    expect(within(panel).getByRole('alert')).toHaveTextContent('No se pudo cargar la evidencia de gas.');
    expect(within(panel).getByRole('button', { name: 'Reintentar detalle de gas' })).toBeVisible();

    network.mockImplementation(respond);
    fireEvent.click(within(fields).getByRole('button', { name: 'Reintentar mapa de gas' }));

    expect(await within(panel).findByText('Red sintética A SA')).toBeVisible();
    expect(within(fields).queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([[390, 844], [768, 1024]])('closes the filters when focus leaves the toolbar at %ix%i', async (width, height) => {
    viewport(width, height);
    renderRoute(createMemoryRouter(appRoutes, { initialEntries: ['/?sector=gas'] }));
    const filters = screen.getByRole('button', { name: /^Filtros/ });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Comunidad autónoma' })).toBeEnabled());
    act(() => filters.focus());
    fireEvent.click(filters);

    act(() => screen.getByRole('button', { name: 'Ver mapa' }).focus());
    expect(filters).toHaveAttribute('aria-expanded', 'true');

    const home = screen.getByRole('button', { name: 'Ver Península, Baleares, Ceuta y Melilla' });
    act(() => home.focus());
    expect(filters).toHaveAttribute('aria-expanded', 'false');
    expect(home).toHaveFocus();
  });

  it.each([
    { width: 390, height: 844, entry: '/?sector=gas&province=28', company: 'Red sintética A SA' },
    { width: 844, height: 390, entry: '/?province=28', company: 'Distribuidora de prueba' },
    { width: 768, height: 500, entry: '/?sector=gas&province=28', company: 'Red sintética A SA' },
    { width: 720, height: 450, entry: '/?province=28', company: 'Distribuidora de prueba' },
  ])('closes the province details when focus leaves them at $width x $height', async ({ width, height, entry, company }) => {
    viewport(width, height);
    if (!entry.includes('sector=gas')) mockProvinceResponse();
    renderRoute(createMemoryRouter(appRoutes, { initialEntries: [entry] }));
    const details = await screen.findByRole('button', { name: /Distribuidoras Madrid · 28 Ver detalles/ });
    await screen.findByText(company);
    act(() => details.focus());
    fireEvent.click(details);

    const panel = details.closest('aside')!;
    act(() => within(panel).getAllByRole('link')[0].focus());
    expect(details).toHaveAttribute('aria-expanded', 'true');

    const canarias = screen.getByRole('button', { name: 'Explorar Canarias en el mapa principal' });
    act(() => canarias.focus());
    expect(details).toHaveAttribute('aria-expanded', 'false');
    expect(canarias).toHaveFocus();
  });

  it('keeps the filters of a wide screen open when focus leaves the toolbar', async () => {
    viewport(1440, 900);
    renderRoute(createMemoryRouter(appRoutes, { initialEntries: ['/?sector=gas'] }));
    const community = screen.getByRole('combobox', { name: 'Comunidad autónoma' });
    await waitFor(() => expect(community).toBeEnabled());
    act(() => community.focus());
    act(() => screen.getByRole('button', { name: 'Ver Península, Baleares, Ceuta y Melilla' }).focus());
    expect(screen.getByRole('button', { name: /filtros/i })).toHaveAttribute('aria-expanded', 'true');
  });

  it('collapses overlays on rotation and selection changes without recreating the maps', async () => {
    viewport(1440, 900);
    const router = createMemoryRouter(appRoutes, { initialEntries: ['/?sector=gas&province=28'] });
    renderRoute(router);
    expect(await screen.findByText('Red sintética A SA')).toBeVisible();
    viewport(390, 844);
    expect(screen.getByText('Red sintética A SA')).not.toBeVisible();
    expect(screen.getByRole('button', { name: /^Filtros/ })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: /Distribuidoras Madrid · 28 Ver detalles/ }));
    expect(screen.getByText('Red sintética A SA')).toBeVisible();
    await act(() => router.navigate('/?sector=gas&province=46'));
    await waitFor(() => expect(screen.getByRole('button', { name: /Distribuidoras.*Ver detalles/ })).toHaveAttribute('aria-expanded', 'false'));
    viewport(1440, 900);
    expect(screen.queryByRole('button', { name: /Distribuidoras.*Ver detalles/ })).not.toBeInTheDocument();
    expect(MapBoundary.instances).toHaveLength(2);
  });
});
