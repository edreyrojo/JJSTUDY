export const LIMITE_CURSOS_AUDITORIA = 500;
export const LIMITE_DESTINOS_AUDITORIA = 500;

export const ACCIONES_AUDITORIA = [
  'liberar',
  'quitar',
  'global',
  'quitar-global',
  'importar',
  'asignar-ruta',
  'quitar-ruta',
  'pausar-ruta',
  'reactivar-ruta'
];

export const ORIGENES_AUDITORIA = [
  'cursos',
  'detalle',
  'estructuras',
  'usuarios',
  'importar',
  'rutas'
];

const recortar = (valor, maximo = 160) => String(valor ?? '').slice(0, maximo);

/**
 * Construye el documento de auditoría sin depender de Firebase.
 * Se prueba aparte y luego se envuelve con serverTimestamp/auth.
 */
export const construirPayloadAuditoria = ({
  accion,
  origen,
  cursos = [],
  destinos = [],
  extra = {},
  creadoEn = null,
  actor = {}
}) => {
  const cursosUnicos = [];
  const idsVistos = new Set();

  cursos.forEach((curso) => {
    const id = String(curso?.id ?? curso ?? '').trim();
    if (!id || idsVistos.has(id)) return;
    idsVistos.add(id);
    cursosUnicos.push({
      id,
      titulo: recortar(curso?.titulo || id)
    });
  });

  const destinosUnicos = [];
  const destinosVistos = new Set();

  destinos.forEach((destino) => {
    const tipo = ['academia', 'sede', 'usuario'].includes(destino?.tipo)
      ? destino.tipo
      : 'academia';
    const id = String(destino?.id ?? '').trim();
    if (!id) return;
    const clave = `${tipo}:${id}`;
    if (destinosVistos.has(clave)) return;
    destinosVistos.add(clave);
    destinosUnicos.push({
      tipo,
      id,
      nombre: recortar(destino?.nombre || id)
    });
  });

  const cursosLimitados = cursosUnicos.slice(0, LIMITE_CURSOS_AUDITORIA);
  const destinosLimitados = destinosUnicos.slice(0, LIMITE_DESTINOS_AUDITORIA);

  return {
    creadoEn,
    actorUid: recortar(actor.uid, 128),
    actorEmail: recortar(actor.email, 200),
    actorNombre: recortar(actor.nombre || actor.displayName || '', 120),
    accion,
    origen,
    cursoIds: cursosLimitados.map((curso) => curso.id),
    cursos: cursosLimitados,
    destinos: destinosLimitados,
    resumen: {
      cursos: cursosLimitados.length,
      destinos: destinosLimitados.length
    },
    ...extra
  };
};
