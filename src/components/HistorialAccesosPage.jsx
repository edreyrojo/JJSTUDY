import React, { useState } from 'react';
import { useAuditoriaGlobal } from '../hooks/useAuditoriaAccesos';
import { HistorialAccesosLista } from './AuditoriaAccesosLista';

const HistorialAccesosPage = () => {
  const [limite, setLimite] = useState(100);
  const { logs, cargando, error } = useAuditoriaGlobal(limite);
  const puedeCargarMas = !error && logs.length >= limite && limite < 500;

  return (
    <HistorialAccesosLista
      logs={logs}
      cargando={cargando}
      error={error}
      limite={limite}
      puedeCargarMas={puedeCargarMas}
      onCargarMas={() => setLimite((prev) => Math.min(prev + 100, 500))}
    />
  );
};

export default HistorialAccesosPage;
