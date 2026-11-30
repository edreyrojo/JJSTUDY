import { leccionesDeRuta, resolverLeccion } from './rutasAprendizaje';

export const idProgresoRuta = (usuarioUid, rutaId) => `${usuarioUid}_${rutaId}`;

export const claveLeccion = (leccion = {}) => String(leccion.id || leccion.ref || '');

/**
 * Lecciones que realmente se pueden reproducir. Las lecciones rotas no cuentan
 * para el porcentaje.
 */
export const leccionesResolubles = (ruta, videosPorId) => leccionesDeRuta(ruta)
    .map((leccion) => ({ ...leccion, playable: resolverLeccion(leccion, videosPorId) }))
    .filter((leccion) => leccion.playable && claveLeccion(leccion));

const resumen = (lecciones, clavesCompletadas) => {
    const total = lecciones.length;
    const completadas = lecciones.filter((leccion) => clavesCompletadas.has(claveLeccion(leccion))).length;
    return {
        total,
        completadas,
        porcentaje: total ? Math.round((completadas / total) * 100) : 0,
        completa: total > 0 && completadas === total
    };
};

/**
 * Progreso guardado en `progresoRutas`.
 */
export const progresoDesdeDoc = (ruta, doc, videosPorId) => {
    const lecciones = leccionesResolubles(ruta, videosPorId);
    const claves = new Set(Object.keys(doc?.lecciones || {}));
    const datos = resumen(lecciones, claves);
    return {
        ...datos,
        completadasSet: claves,
        lecciones,
        ultimaLeccionId: doc?.ultimaLeccionId || '',
        completadaEn: doc?.completadaEn || null,
        actualizadaEn: doc?.actualizadaEn || null,
        origen: doc?.origen || ''
    };
};

/**
 * Compatibilidad con el sistema anterior: `usuarios.vistos` era un array
 * global. Solo se usa mientras el alumno no tiene documento de progreso.
 */
export const progresoLegacy = (ruta, vistos = [], videosPorId) => {
    const vistosSet = new Set((vistos || []).map(String));
    const lecciones = leccionesResolubles(ruta, videosPorId);
    const claves = new Set();
    lecciones.forEach((leccion) => {
        if (vistosSet.has(String(leccion.playable.id))) claves.add(claveLeccion(leccion));
    });
    const datos = resumen(lecciones, claves);
    return {
        ...datos,
        completadasSet: claves,
        lecciones,
        ultimaLeccionId: '',
        completadaEn: null,
        actualizadaEn: null,
        origen: 'legacy'
    };
};

export const progresoEfectivo = (ruta, doc, vistos, videosPorId) => (
    doc ? progresoDesdeDoc(ruta, doc, videosPorId) : progresoLegacy(ruta, vistos, videosPorId)
);

/**
 * Documento inicial. Migra lo que el alumno ya había visto en el Vault.
 */
export const crearProgresoInicial = ({
    usuario,
    ruta,
    vistos = [],
    videosPorId,
    ahora
}) => {
    const legacy = progresoLegacy(ruta, vistos, videosPorId);
    const lecciones = {};
    legacy.completadasSet.forEach((clave) => {
        lecciones[clave] = { completadaEn: null, origen: 'migracion' };
    });
    return {
        usuarioUid: usuario?.uid || '',
        usuarioNombre: usuario?.nombre || usuario?.email || '',
        usuarioEmail: usuario?.email || '',
        academiaId: usuario?.academiaId || '',
        teamId: usuario?.teamId || usuario?.academiaId || '',
        sedeId: usuario?.sedeId || '',
        rutaId: ruta?.id || '',
        rutaNombre: ruta?.nombre || 'Ruta',
        iniciadaEn: ahora,
        actualizadaEn: ahora,
        completadaEn: legacy.completa && legacy.total > 0 ? ahora : null,
        ultimaLeccionId: '',
        lecciones,
        totalLecciones: legacy.total,
        completadas: legacy.completadas,
        porcentaje: legacy.porcentaje,
        origen: legacy.completadas > 0 ? 'migracion' : 'ruta'
    };
};

/**
 * Añade o quita una lección completada y recalcula contadores.
 */
export const aplicarCompletada = ({
    ruta,
    doc,
    leccionId,
    completar = true,
    videosPorId,
    ahora
}) => {
    const lecciones = { ...(doc?.lecciones || {}) };
    if (completar) {
        if (!lecciones[leccionId]) {
            lecciones[leccionId] = { completadaEn: ahora, origen: 'manual' };
        }
    } else {
        delete lecciones[leccionId];
    }

    const resolubles = leccionesResolubles(ruta, videosPorId);
    const claves = new Set(Object.keys(lecciones));
    const datos = resumen(resolubles, claves);

    return {
        lecciones,
        totalLecciones: datos.total,
        completadas: datos.completadas,
        porcentaje: datos.porcentaje,
        completadaEn: datos.completa ? (doc?.completadaEn || ahora) : null,
        actualizadaEn: ahora,
        ultimaLeccionId: leccionId || doc?.ultimaLeccionId || '',
        origen: doc?.origen === 'migracion' ? 'migracion' : 'ruta'
    };
};

/**
 * Primera lección pendiente; si ya terminó, la última para repasar.
 */
export const siguienteLeccion = (ruta, completadasSet, videosPorId) => {
    const lecciones = leccionesResolubles(ruta, videosPorId);
    if (lecciones.length === 0) return null;
    const pendiente = lecciones.find((leccion) => !completadasSet.has(claveLeccion(leccion)));
    return pendiente || lecciones[lecciones.length - 1];
};
