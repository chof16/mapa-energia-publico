import { Link } from 'react-router';

export function EnergyBrand({ to }: { to: string }) {
  return (
    <Link className="brand" to={to} aria-label="Energía Abierta, mapa de España">
      <span className="brand-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>Energía Abierta</span>
    </Link>
  );
}
