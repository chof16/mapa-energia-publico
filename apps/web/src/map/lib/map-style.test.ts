import type { Map as MapLibreMap } from 'maplibre-gl';
import { describe, expect, it, vi } from 'vitest';
import { fitTerritory, mainlandBounds } from './map-style';

vi.mock('maplibre-gl', () => ({ addProtocol: vi.fn() }));

function paddingFor({ viewport, map, panel }: {
  viewport: [number, number];
  map: [number, number];
  panel?: { className: string; left: number; width: number };
}) {
  vi.stubGlobal('innerWidth', viewport[0]);
  vi.stubGlobal('innerHeight', viewport[1]);
  const wrap = document.createElement('div');
  const container = wrap.appendChild(document.createElement('div'));
  Object.defineProperties(container, { clientWidth: { value: map[0] }, clientHeight: { value: map[1] } });
  if (panel) {
    const element = wrap.appendChild(document.createElement('aside'));
    element.className = panel.className;
    Object.defineProperties(element, { offsetLeft: { value: panel.left }, offsetWidth: { value: panel.width } });
  }
  const fitBounds = vi.fn();
  fitTerritory({ getContainer: () => container, fitBounds } as unknown as MapLibreMap, mainlandBounds);
  return fitBounds.mock.calls[0][1].padding;
}

describe('map fit around the overlays', () => {
  it('keeps the selection clear of the side panel on a tablet', () => {
    expect(paddingFor({ viewport: [768, 1024], map: [768, 734], panel: { className: 'province-evidence', left: 16, width: 400 } }))
      .toMatchObject({ left: 432, right: 76 });
  });

  it('does not reserve side room for the province prompt', () => {
    expect(paddingFor({ viewport: [768, 1024], map: [768, 734], panel: { className: 'province-evidence province-prompt', left: 16, width: 320 } }))
      .toMatchObject({ left: 28, bottom: 40 });
  });

  it('keeps the selection clear of the bottom panel on a phone in both orientations', () => {
    const panel = { className: 'province-evidence', left: 0, width: 390 };
    expect(paddingFor({ viewport: [390, 844], map: [390, 550], panel })).toMatchObject({ bottom: 180, left: 28 });
    expect(paddingFor({ viewport: [844, 390], map: [844, 183], panel })).toMatchObject({ top: 16, bottom: 72, left: 28 });
  });

  it('uses the whole short map when no panel covers it', () => {
    expect(paddingFor({ viewport: [844, 390], map: [844, 169] })).toMatchObject({ top: 16, bottom: 16 });
  });
});
