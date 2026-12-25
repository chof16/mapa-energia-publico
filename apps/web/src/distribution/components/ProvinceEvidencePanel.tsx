import { useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/custom/Icon';
import type { Territory } from '../../map/interfaces/territory';
import { useCompactMap } from '../../map/hooks/useCompactMap';
import '../styles.css';

interface ProvinceEvidencePanelProps {
  province?: Territory;
  label: string;
  sector: string;
  scope: string;
  prompt: ReactNode;
  children: ReactNode;
}

export function ProvinceEvidencePanel(props: ProvinceEvidencePanelProps) {
  const compact = useCompactMap();
  return <EvidencePanel key={`${props.province?.code}-${compact}`} compact={compact} {...props} />;
}

function EvidencePanel({ compact, province, label, sector, scope, prompt, children }: ProvinceEvidencePanelProps & { compact: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const contentId = useId();
  return <aside className={`province-evidence${province ? '' : ' province-prompt'}`} aria-label={label}
    tabIndex={compact ? undefined : 0} data-expanded={expanded} onKeyDown={(event) => {
      if (compact && expanded && event.key === 'Escape') {
        event.preventDefault(); setExpanded(false); toggle.current?.focus();
      }
    }}>
    {compact && <button ref={toggle} type="button" className="province-evidence-toggle"
      aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded(!expanded)}>
      <span><strong>Distribuidoras</strong>{' '}<span>{province ? `${province.title} · ${province.code}` : 'Cómo leer el mapa'}</span></span>{' '}
      <span>{expanded ? 'Cerrar' : 'Ver detalles'}<Icon name={expanded ? 'chevronDown' : 'chevronUp'} /></span>
    </button>}
    <div id={contentId} className="province-evidence-content" hidden={compact && !expanded}>
      {province ? <>
        <h2>{province.title} · {province.code}</h2>
        <p className="province-evidence-scope">Distribuidoras de {sector}. {scope}</p>
        {children}
      </> : <><strong>Elige una provincia</strong><span>{prompt}</span></>}
    </div>
  </aside>;
}
