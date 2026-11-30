import { useEffect, useState } from 'react';
import {
  collection,
  limit as limitar,
  onSnapshot,
  orderBy,
  query,
  where
} from 'firebase/firestore';
import { db } from '../firebase';

const COLECCION = 'auditoriaAccesos';

const mensajeError = (error) => {
  if (error?.code === 'permission-denied') {
    return 'El historial no está disponible. Verifica que las reglas de auditoría estén desplegadas y que tu sesión sea de administrador.';
  }
  return error?.message || 'No se pudo cargar el historial de accesos.';
};

const ordenarPorFecha = (logs) => [...logs].sort((a, b) => {
  const fechaA = a.creadoEn?.toMillis?.() || 0;
  const fechaB = b.creadoEn?.toMillis?.() || 0;
  return fechaB - fechaA;
});

const mapear = (snapshot) => ordenarPorFecha(snapshot.docs.map((documento) => ({
  id: documento.id,
  ...documento.data()
})));

/**
 * Últimas operaciones de acceso. Se ordenan en Firestore y se limitan para no
 * leer la colección completa.
 */
export const useAuditoriaGlobal = (limite = 100) => {
  const [logs, setLogs] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const consulta = query(
      collection(db, COLECCION),
      orderBy('creadoEn', 'desc'),
      limitar(limite)
    );
    const unsub = onSnapshot(
      consulta,
      (snapshot) => {
        setLogs(mapear(snapshot));
        setCargando(false);
        setError('');
      },
      (fallo) => {
        setLogs([]);
        setCargando(false);
        setError(mensajeError(fallo));
      }
    );
    return () => unsub();
  }, [limite]);

  return { logs, cargando, error };
};

/**
 * Historial de un curso. `activo` evita la suscripción hasta que se abre la
 * pestaña de historial. Sin orderBy para no exigir un índice compuesto.
 */
export const useAuditoriaCurso = (cursoId, limite = 20, activo = true) => {
  const [logs, setLogs] = useState([]);
  const [recibido, setRecibido] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activo || !cursoId) return undefined;
    const consulta = query(
      collection(db, COLECCION),
      where('cursoIds', 'array-contains', String(cursoId)),
      orderBy('creadoEn', 'desc'),
      limitar(limite)
    );
    const unsub = onSnapshot(
      consulta,
      (snapshot) => {
        setLogs(mapear(snapshot));
        setRecibido(true);
        setError('');
      },
      (fallo) => {
        setLogs([]);
        setRecibido(true);
        setError(mensajeError(fallo));
      }
    );
    return () => unsub();
  }, [cursoId, limite, activo]);

  return {
    logs,
    cargando: activo && !recibido && !error,
    error
  };
};
