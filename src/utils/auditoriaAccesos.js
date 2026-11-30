import { collection, doc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { construirPayloadAuditoria } from './auditoriaPayload';

export const COLECCION_AUDITORIA = 'auditoriaAccesos';

/**
 * Añade una entrada de auditoría al mismo writeBatch que cambia el acceso.
 * Así el log y el cambio son atómicos: o se guardan los dos, o ninguno.
 */
export const agregarAuditoriaAlBatch = (batch, payload) => {
  const actor = auth.currentUser;
  const ref = doc(collection(db, COLECCION_AUDITORIA));
  batch.set(ref, construirPayloadAuditoria({
    ...payload,
    creadoEn: serverTimestamp(),
    actor: {
      uid: actor?.uid || '',
      email: actor?.email || '',
      nombre: actor?.displayName || ''
    }
  }));
  return ref;
};
