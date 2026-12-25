import { useId, useRef, type ReactNode } from 'react';
import { focusMovedOutside } from '../../components/custom/focusMovedOutside';
import { Icon } from '../../components/custom/Icon';
import { useResettableState } from '../../components/custom/useResettableState';
import type { Territory } from '../../map/interfaces/territory';
import { useMapLayout } from '../../map/hooks/useMapLayout';
import '../styles.css';

export function ProvinceEvidencePanel({ province, label, sector, scope, prompt, children }: {
  province?: Territory; label: string; sector: string; scope: string; prompt: ReactNode; children: ReactNode;
}) {
  const layout = useMapLayout();
  const compact = layout !== 'wide';
  const [expanded, setExpanded] = useResettableState(false, `${province?.code}-${layout}`);
  const toggle = useRef<HTMLButtonElement>(null);
  const contentId = useId();
  return <aside className={`province-evidence${province ? '' : ' province-prompt'}`} aria-label={label}
    tabIndex={compact ? undefined : 0} data-expanded={expanded} onKeyDown={(event) => {
      if (compact && expanded && event.key === 'Escape') {
        event.preventDefault(); setExpanded(false); toggle.current?.focus();
      }
    }} onBlur={(event) => {
      if (compact && expanded && focusMovedOutside(event)) setExpanded(false);
    }}>
    {compact && <button ref={toggle} type="button" className="province-evidence-toggle"
      aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded(!expanded)}>
      <span><strong>Distribuidoras</strong>{' '}<span>{province ? `${province.title} · ${province.code}` : 'Cómo leer el mapa'}</span></span>{' '}
      <span>{expanded ? 'Cerrar' : 'Ver detalles'}<Icon name={expanded ? 'chevronDown' : 'chevronUp'} /></span>
    </button>}
    <div id={contentId} className="province-evidence-content" hidden={compact && !expanded}>
      {province ? <>
        <h2 className={compact ? 'visually-hidden' : undefined}>{province.title} · {province.code}</h2>
        <p className="province-evidence-scope">Distribuidoras de {sector}. {scope}</p>
        {children}
      </> : <><strong>Elige una provincia</strong><span>{prompt}</span></>}
    </div>
  </aside>;
}
