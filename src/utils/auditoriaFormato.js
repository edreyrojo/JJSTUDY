const fechaFmt = new Intl.DateTimeFormat('es-MX', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit'
});

export const ORIGEN_LABEL = {
  cursos: 'CURSOS',
  detalle: 'FICHA',
  estructuras: 'ESTRUCTURAS',
  usuarios: 'USUARIOS',
  importar: 'IMPORTAR',
  rutas: 'RUTAS'
};

export const ACCION_META = {
  liberar: { label: 'LIBERAR', color: '#7dffb0', border: 'rgba(125,255,176,0.35)', fondo: 'rgba(125,255,176,0.07)' },
  quitar: { label: 'QUITAR', color: '#ff8f8f', border: 'rgba(255,143,143,0.4)', fondo: 'rgba(255,143,143,0.07)' },
  global: { label: 'GLOBAL', color: '#8fb7ff', border: 'rgba(143,183,255,0.4)', fondo: 'rgba(143,183,255,0.07)' },
  'quitar-global': { label: 'QUITAR GLOBAL', color: '#ffab66', border: 'rgba(255,171,102,0.4)', fondo: 'rgba(255,171,102,0.07)' },
  importar: { label: 'IMPORTAR', color: '#5fe8ff', border: 'rgba(95,232,255,0.35)', fondo: 'rgba(95,232,255,0.07)' },
  'asignar-ruta': { label: 'ASIGNAR RUTA', color: '#d4af37', border: 'rgba(212,175,55,0.4)', fondo: 'rgba(212,175,55,0.07)' },
  'quitar-ruta': { label: 'QUITAR RUTA', color: '#ff8f8f', border: 'rgba(255,143,143,0.4)', fondo: 'rgba(255,143,143,0.07)' },
  'pausar-ruta': { label: 'PAUSAR RUTA', color: '#ffab66', border: 'rgba(255,171,102,0.4)', fondo: 'rgba(255,171,102,0.07)' },
  'reactivar-ruta': { label: 'REACTIVAR RUTA', color: '#7dffb0', border: 'rgba(125,255,176,0.35)', fondo: 'rgba(125,255,176,0.07)' }
};

export const ACCION_FALLBACK = {
  label: 'CAMBIO',
  color: '#ccc',
  border: '#3a3a3a',
  fondo: 'rgba(255,255,255,0.03)'
};

export const formatearFechaAuditoria = (marca) => {
  const fecha = marca?.toDate
    ? marca.toDate()
    : (marca instanceof Date ? marca : null);
  return fecha ? fechaFmt.format(fecha) : '—';
};
