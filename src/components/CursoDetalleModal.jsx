import React, { useMemo, useState } from 'react';
import { db } from '../firebase';
import { arrayRemove, arrayUnion, doc, writeBatch } from 'firebase/firestore';
import Swal from 'sweetalert2';
import VaultIcon from './VaultIcon';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { useAuditoriaCurso } from '../hooks/useAuditoriaAccesos';
import { agregarAuditoriaAlBatch } from '../utils/auditoriaAccesos';
import { HistorialCursoLista } from './AuditoriaAccesosLista';

const hoyIso = () => new Date().toISOString();
const limpiar = (valor) => String(valor || '').trim();
const nombreAcademia = (aca) => aca?.nombreAcademia || aca?.nombre || 'Academia';
const nombreSede = (sede) => sede?.nombreSede || sede?.nombre || 'Sede';
const nombreUsuario = (usuario) => usuario?.nombre || usuario?.email || 'Alumno';
const teamDeAcademia = (aca) => {
  const candidato = limpiar(aca?.teamId);
  if (candidato && !candidato.includes('/') && !candidato.startsWith('http')) return candidato;
  return aca?.id || '';
};

const notificar = (texto, icono = 'success') => Swal.fire({
  text: texto,
  icon: icono,
  background: '#0a0a0a',
  color: '#fff',
  confirmButtonColor: '#d4af37',
  iconColor: icono === 'success' ? '#4CAF50' : '#ff6b6b',
  timer: icono === 'success' ? 1800 : undefined,
  timerProgressBar: icono === 'success',
  showConfirmButton: icono !== 'success'
});

const LIMITE_ALUMNOS = 200;
const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

const CursoDetalleModal = ({
  curso,
  academias = [],
  sedes = [],
  usuarios = [],
  onClose,
  onCursoActualizado
}) => {
  const [tab, setTab] = useState('academias');
  const [busqueda, setBusqueda] = useState('');
  const [soloConAcceso, setSoloConAcceso] = useState(false);
  const [guardando, setGuardando] = useState('');
  const [globalBusy, setGlobalBusy] = useState(false);
  const modalRef = useDialogA11y(true, onClose);

  const global = curso.acceso === 'todos';
  const auditoria = useAuditoriaCurso(curso.id, 20, tab === 'historial');

  const sedesPorId = useMemo(
    () => new Map(sedes.map((sede) => [String(sede.id), sede])),
    [sedes]
  );
  const academiaPorClave = useMemo(() => {
    const mapa = new Map();
    academias.forEach((academia) => {
      mapa.set(String(academia.id), academia);
      const team = teamDeAcademia(academia);
      if (team) mapa.set(String(team), academia);
    });
    return mapa;
  }, [academias]);

  const liberados = useMemo(() => {
    const id = String(curso.id);
    const enLista = (doc) => Array.isArray(doc?.cursos_liberados)
      && doc.cursos_liberados.map(String).includes(id);
    return {
      academias: new Set(academias.filter(enLista).map((academia) => String(academia.id))),
      sedes: new Set(sedes.filter(enLista).map((sede) => String(sede.id))),
      alumnos: new Set(usuarios.filter(enLista).map((usuario) => String(usuario.id)))
    };
  }, [curso.id, academias, sedes, usuarios]);

  const alumnos = useMemo(() => usuarios.map((usuario) => {
    const academia = academiaPorClave.get(limpiar(usuario.teamId))
      || academiaPorClave.get(limpiar(usuario.academiaId))
      || null;
    const sede = sedesPorId.get(limpiar(usuario.sedeId)) || null;
    const directo = liberados.alumnos.has(String(usuario.id));
    const porAcademia = Boolean(academia && liberados.academias.has(String(academia.id)));
    const porSede = Boolean(sede && liberados.sedes.has(String(sede.id)));
    return {
      usuario,
      academia,
      sede,
      directo,
      porAcademia,
      porSede,
      conAcceso: global || directo || porAcademia || porSede
    };
  }).sort((a, b) => {
    if (a.conAcceso !== b.conAcceso) return a.conAcceso ? -1 : 1;
    return collator.compare(nombreUsuario(a.usuario), nombreUsuario(b.usuario));
  }), [usuarios, academiaPorClave, sedesPorId, liberados, global]);

  const alumnosPorAcademia = useMemo(() => {
    const conteo = new Map();
    alumnos.forEach(({ academia }) => {
      if (!academia) return;
      const clave = String(academia.id);
      conteo.set(clave, (conteo.get(clave) || 0) + 1);
    });
    return conteo;
  }, [alumnos]);

  const alumnosPorSede = useMemo(() => {
    const conteo = new Map();
    alumnos.forEach(({ sede }) => {
      if (!sede) return;
      const clave = String(sede.id);
      conteo.set(clave, (conteo.get(clave) || 0) + 1);
    });
    return conteo;
  }, [alumnos]);

  const texto = busqueda.trim().toLowerCase();
  const coincide = (...campos) => !texto
    || campos.filter(Boolean).join(' ').toLowerCase().includes(texto);

  const academiasVisibles = academias
    .filter((academia) => coincide(nombreAcademia(academia), academia.ciudad, academia.id))
    .sort((a, b) => collator.compare(nombreAcademia(a), nombreAcademia(b)));

  const sedesVisibles = sedes
    .filter((sede) => {
      const academia = academiaPorClave.get(limpiar(sede.academiaId))
        || academiaPorClave.get(limpiar(sede.teamId));
      return coincide(nombreSede(sede), sede.ciudad, academia ? nombreAcademia(academia) : '');
    })
    .sort((a, b) => collator.compare(nombreSede(a), nombreSede(b)));

  const alumnosVisibles = alumnos.filter((fila) => {
    if (soloConAcceso && !fila.conAcceso) return false;
    return coincide(
      nombreUsuario(fila.usuario),
      fila.usuario.email,
      fila.academia ? nombreAcademia(fila.academia) : '',
      fila.sede ? nombreSede(fila.sede) : ''
    );
  });

  const alternar = async (tipo, id, etiqueta) => {
    const clave = `${tipo}:${id}`;
    if (guardando) return;
    const tiene = liberados[tipo].has(String(id));
    setGuardando(clave);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, tipo, id), {
        cursos_liberados: tiene ? arrayRemove(curso.id) : arrayUnion(curso.id),
        ultimaActualizacion: hoyIso()
      });
      agregarAuditoriaAlBatch(batch, {
        accion: tiene ? 'quitar' : 'liberar',
        origen: 'detalle',
        cursos: [{ id: curso.id, titulo: curso.titulo }],
        destinos: [{
          tipo: tipo === 'academias' ? 'academia' : tipo === 'sedes' ? 'sede' : 'usuario',
          id,
          nombre: etiqueta
        }]
      });
      await batch.commit();
      onCursoActualizado?.(tiene
        ? `Acceso retirado a ${etiqueta}`
        : `Acceso liberado a ${etiqueta}`);
    } catch (error) {
      notificar(`No se pudo actualizar el acceso: ${error.message}`, 'error');
    } finally {
      setGuardando('');
    }
  };

  const quitarGlobal = async () => {
    if (!curso.dinamico) {
      notificar('Este curso es global desde el catálogo estático. No se puede cambiar desde aquí.', 'warning');
      return;
    }
    const res = await Swal.fire({
      title: '¿Quitar acceso global?',
      text: 'El curso dejará de ser visible para todos y dependerá de academia, sede o alumno.',
      icon: 'warning',
      showCancelButton: true,
      background: '#0a0a0a',
      color: '#fff',
      confirmButtonColor: '#d4af37',
      cancelButtonColor: '#333',
      confirmButtonText: 'Sí, quitar',
      cancelButtonText: 'Cancelar'
    });
    if (!res.isConfirmed) return;
    setGlobalBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'cursosVault', curso.id), {
        acceso: 'academia',
        actualizadoEn: hoyIso()
      });
      agregarAuditoriaAlBatch(batch, {
        accion: 'quitar-global',
        origen: 'detalle',
        cursos: [{ id: curso.id, titulo: curso.titulo }],
        destinos: []
      });
      await batch.commit();
      onCursoActualizado?.('Acceso global retirado');
    } catch (error) {
      notificar(`No se pudo actualizar: ${error.message}`, 'error');
    } finally {
      setGlobalBusy(false);
    }
  };

  const estado = global
    ? 'Visible para todos'
    : liberados.academias.size + liberados.sedes.size + liberados.alumnos.size > 0
      ? 'Liberado'
      : 'Sin liberar';

  const conAccesoTotal = alumnos.filter((fila) => fila.conAcceso).length;
  const tabs = [
    ['academias', `ACADEMIAS ${liberados.academias.size}/${academias.length}`],
    ['sedes', `SEDES ${liberados.sedes.size}/${sedes.length}`],
    ['alumnos', `ALUMNOS ${conAccesoTotal}`],
    ['historial', 'HISTORIAL']
  ];

  const botonAcceso = (tipo, id, liberado, etiqueta) => {
    const clave = `${tipo}:${id}`;
    const ocupado = guardando === clave;
    if (global) {
      return (
        <span style={d.ignorado} title="El acceso global ya incluye a este destino">
          {liberado ? 'EN LISTA' : 'GLOBAL'}
        </span>
      );
    }
    return (
      <button
        type="button"
        disabled={Boolean(guardando)}
        onClick={() => alternar(tipo, id, etiqueta)}
        style={liberado ? d.btnQuitar : d.btnDar}
        aria-label={`${liberado ? 'Quitar acceso a' : 'Liberar acceso a'} ${etiqueta}`}
      >
        {ocupado ? '...' : liberado ? 'QUITAR' : 'LIBERAR'}
      </button>
    );
  };

  const listaVacia = (mensaje) => <div style={d.empty}>{mensaje}</div>;

  return (
    <div style={d.overlay} onClick={onClose}>
      <div
        ref={modalRef}
        style={d.modal}
        role="dialog"
        aria-modal="true"
        aria-label={`Detalle de ${curso.titulo}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div style={d.head}>
          <div style={d.headMain}>
            <div style={d.kindRow}>
              <span style={curso.dinamico ? d.kindImportado : d.kindEstatico}>
                {curso.dinamico ? 'IMPORTADO' : 'ESTÁTICO'}
              </span>
              <span style={global ? d.kindGlobal : d.kindEstado}>{estado}</span>
            </div>
            <h3 style={d.title}>{curso.titulo}</h3>
            <p style={d.meta}>
              {curso.autor || 'Sin autor'} · {curso.total || 0} videos
              {Array.isArray(curso.ejes) && curso.ejes.length > 0
                ? ` · ${curso.ejes.join(' · ')}`
                : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} style={d.closeBtn} aria-label="Cerrar detalle">×</button>
        </div>

        <div style={d.stats}>
          <div style={d.stat}><strong>{liberados.academias.size}<small>/{academias.length}</small></strong><span>academias</span></div>
          <div style={d.stat}><strong>{liberados.sedes.size}<small>/{sedes.length}</small></strong><span>sedes</span></div>
          <div style={d.stat}><strong>{liberados.alumnos.size}</strong><span>alumnos directos</span></div>
          <div style={d.stat}><strong>{alumnos.filter((fila) => fila.conAcceso && !fila.directo).length}</strong><span>{global ? 'con acceso' : 'por herencia'}</span></div>
        </div>

        {global ? (
          <div style={d.bannerGlobal}>
            <div>
              <strong>Visible para todos los usuarios validados.</strong>
              <p style={d.bannerText}>
                El acceso por academia, sede o alumno no cambia nada mientras el curso sea global.
              </p>
            </div>
            {curso.dinamico && (
              <button
                type="button"
                onClick={quitarGlobal}
                disabled={globalBusy}
                style={globalBusy ? d.btnDisabled : d.btnGhost}
              >
                {globalBusy ? 'QUITANDO...' : 'QUITAR GLOBAL'}
              </button>
            )}
          </div>
        ) : (
          <div style={d.banner}>
            Se libera por academia, sede o alumno. Los accesos heredados se marcan abajo.
          </div>
        )}

        {tab !== 'historial' && (
          <div style={d.toolbar}>
            <div style={d.search}>
              <VaultIcon name="search" size={13} color="#777" />
              <input
                value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)}
                placeholder={tab === 'alumnos' ? 'Buscar alumno, academia o sede...' : 'Buscar...'}
                aria-label="Buscar destinos"
                style={d.searchInput}
              />
            </div>
            {tab === 'alumnos' && (
              <label style={d.checkLabel}>
                <input
                  type="checkbox"
                  checked={soloConAcceso}
                  onChange={(event) => setSoloConAcceso(event.target.checked)}
                />
                Solo con acceso
              </label>
            )}
          </div>
        )}

        <div style={d.tabs}>
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setBusqueda('');
              }}
              style={tab === id ? d.tabActive : d.tab}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={d.list}>
          {tab === 'historial' && (
            <HistorialCursoLista
              logs={auditoria.logs}
              cargando={auditoria.cargando}
              error={auditoria.error}
            />
          )}

          {tab === 'academias' && (
            academiasVisibles.length === 0
              ? listaVacia('No hay academias con esta búsqueda.')
              : academiasVisibles.map((academia) => {
                const liberado = liberados.academias.has(String(academia.id));
                const totalAlumnos = alumnosPorAcademia.get(String(academia.id)) || 0;
                return (
                  <div key={academia.id} style={liberado ? d.rowActive : d.row}>
                    <VaultIcon name="building" size={15} color={liberado ? '#d4af37' : '#666'} />
                    <div style={d.rowMain}>
                      <strong style={d.rowTitle}>{nombreAcademia(academia)}</strong>
                      <small style={d.rowMeta}>
                        {totalAlumnos} alumno(s){academia.ciudad ? ` · ${academia.ciudad}` : ''}
                        {liberado ? ' · LIBERADA' : ''}
                      </small>
                    </div>
                    {botonAcceso('academias', academia.id, liberado, nombreAcademia(academia))}
                  </div>
                );
              })
          )}

          {tab === 'sedes' && (
            sedesVisibles.length === 0
              ? listaVacia('No hay sedes con esta búsqueda.')
              : sedesVisibles.map((sede) => {
                const liberado = liberados.sedes.has(String(sede.id));
                const academia = academiaPorClave.get(limpiar(sede.academiaId))
                  || academiaPorClave.get(limpiar(sede.teamId));
                const totalAlumnos = alumnosPorSede.get(String(sede.id)) || 0;
                return (
                  <div key={sede.id} style={liberado ? d.rowActive : d.row}>
                    <VaultIcon name="dojo" size={15} color={liberado ? '#d4af37' : '#666'} />
                    <div style={d.rowMain}>
                      <strong style={d.rowTitle}>{nombreSede(sede)}</strong>
                      <small style={d.rowMeta}>
                        {academia ? nombreAcademia(academia) : 'Sede'} · {totalAlumnos} alumno(s)
                        {liberado ? ' · LIBERADA' : ''}
                      </small>
                    </div>
                    {botonAcceso('sedes', sede.id, liberado, nombreSede(sede))}
                  </div>
                );
              })
          )}

          {tab === 'alumnos' && (
            alumnosVisibles.length === 0
              ? listaVacia('No hay alumnos con esta búsqueda.')
              : (
                <>
                  <div style={d.listNote}>
                    {alumnosVisibles.length} de {usuarios.length} alumno(s)
                    {alumnosVisibles.length > LIMITE_ALUMNOS
                      ? ` · mostrando ${LIMITE_ALUMNOS}, usa la búsqueda para afinar`
                      : ''}
                  </div>
                  {alumnosVisibles.slice(0, LIMITE_ALUMNOS).map((fila) => (
                    <div key={fila.usuario.id} style={fila.directo ? d.rowActive : d.row}>
                      <VaultIcon name="user" size={15} color={fila.directo ? '#d4af37' : '#666'} />
                      <div style={d.rowMain}>
                        <strong style={d.rowTitle}>{nombreUsuario(fila.usuario)}</strong>
                        <small style={d.rowMeta}>
                          {fila.usuario.email || 'Sin correo'}
                          {fila.academia ? ` · ${nombreAcademia(fila.academia)}` : ''}
                          {fila.sede ? ` · ${nombreSede(fila.sede)}` : ''}
                        </small>
                        <div style={d.badges}>
                          {fila.directo && <span style={d.badgeDirecto}>DIRECTO</span>}
                          {fila.porAcademia && <span style={d.badgeHerencia}>ACADEMIA</span>}
                          {fila.porSede && <span style={d.badgeHerencia}>SEDE</span>}
                          {!fila.conAcceso && <span style={d.badgeSin}>SIN ACCESO</span>}
                        </div>
                      </div>
                      {botonAcceso('usuarios', fila.usuario.id, fila.directo, nombreUsuario(fila.usuario))}
                    </div>
                  ))}
                </>
              )
          )}
        </div>

        <div style={d.footer}>
          <span style={d.footerText}>
            Los cambios se guardan al instante. No incluye accesos por rutas de aprendizaje.
          </span>
          <button type="button" onClick={onClose} style={d.btnGhost}>CERRAR</button>
        </div>
      </div>
    </div>
  );
};

const d = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' },
  modal: { width: '100%', maxWidth: '720px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflowY: 'auto', background: '#0b0b0b', border: '1px solid #2a2a2a', borderRadius: '12px', padding: '16px', boxSizing: 'border-box' },
  head: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexShrink: 0 },
  headMain: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' },
  kindRow: { display: 'flex', gap: '6px', flexWrap: 'wrap' },
  kindImportado: { color: '#5fe8ff', border: '1px solid rgba(95,232,255,0.35)', borderRadius: '4px', padding: '1px 5px', fontSize: '0.52rem', fontWeight: 800 },
  kindEstatico: { color: '#8a8a8a', border: '1px solid #333', borderRadius: '4px', padding: '1px 5px', fontSize: '0.52rem', fontWeight: 800 },
  kindGlobal: { color: '#7dffb0', border: '1px solid rgba(125,255,176,0.35)', borderRadius: '4px', padding: '1px 5px', fontSize: '0.52rem', fontWeight: 800 },
  kindEstado: { color: '#ffab66', border: '1px solid rgba(255,171,102,0.35)', borderRadius: '4px', padding: '1px 5px', fontSize: '0.52rem', fontWeight: 800 },
  title: { margin: 0, color: '#fff', fontSize: '1rem', lineHeight: 1.25, overflowWrap: 'anywhere' },
  meta: { margin: 0, color: '#888', fontSize: '0.68rem', lineHeight: 1.4 },
  closeBtn: { background: 'transparent', border: 'none', color: '#aaa', fontSize: '1.4rem', cursor: 'pointer', lineHeight: 1, flexShrink: 0 },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: '7px', margin: '10px 0', flexShrink: 0 },
  stat: { background: '#0a0a0a', border: '1px solid #222', borderRadius: '8px', padding: '8px 9px', display: 'flex', flexDirection: 'column', gap: '1px' },
  banner: { color: '#888', border: '1px dashed #2a2a2a', borderRadius: '7px', padding: '7px 9px', fontSize: '0.63rem', lineHeight: 1.45, marginBottom: '9px', flexShrink: 0 },
  bannerGlobal: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', color: '#7dffb0', background: 'rgba(125,255,176,0.06)', border: '1px solid rgba(125,255,176,0.3)', borderRadius: '7px', padding: '8px 10px', fontSize: '0.66rem', marginBottom: '9px', flexShrink: 0 },
  bannerText: { margin: '2px 0 0', color: '#8fbfa4', fontSize: '0.6rem', lineHeight: 1.4 },
  toolbar: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px', flexShrink: 0 },
  search: { display: 'flex', alignItems: 'center', gap: '7px', flex: '1 1 220px', background: '#050505', border: '1px solid #232323', borderRadius: '7px', padding: '0 9px', height: '34px' },
  searchInput: { flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '0.72rem' },
  checkLabel: { display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#999', fontSize: '0.66rem', cursor: 'pointer' },
  tabs: { display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '2px', marginBottom: '8px', scrollbarWidth: 'none', flexShrink: 0 },
  tab: { background: '#111', border: '1px solid #2a2a2a', color: '#888', borderRadius: '6px', padding: '6px 9px', fontSize: '0.58rem', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' },
  tabActive: { background: '#d4af37', border: '1px solid #d4af37', color: '#000', borderRadius: '6px', padding: '6px 9px', fontSize: '0.58rem', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' },
  list: { display: 'flex', flexDirection: 'column', gap: '5px', overflowY: 'auto', overscrollBehavior: 'contain', flex: '1 1 auto', minHeight: '80px', maxHeight: '50vh', paddingRight: '3px' },
  listNote: { color: '#666', fontSize: '0.6rem', padding: '2px 2px 4px' },
  row: { display: 'flex', alignItems: 'center', gap: '8px', background: '#101010', border: '1px solid #202020', borderRadius: '7px', padding: '8px' },
  rowActive: { display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(212,175,55,0.06)', border: '1px solid rgba(212,175,55,0.4)', borderRadius: '7px', padding: '8px' },
  rowMain: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1px' },
  rowTitle: { color: '#fff', fontSize: '0.76rem', overflowWrap: 'anywhere' },
  rowMeta: { color: '#777', fontSize: '0.62rem', lineHeight: 1.35, overflowWrap: 'anywhere' },
  badges: { display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '2px' },
  badgeDirecto: { color: '#d4af37', border: '1px solid rgba(212,175,55,0.4)', borderRadius: '999px', padding: '1px 6px', fontSize: '0.5rem', fontWeight: 800 },
  badgeHerencia: { color: '#8fb7ff', border: '1px solid rgba(143,183,255,0.35)', borderRadius: '999px', padding: '1px 6px', fontSize: '0.5rem', fontWeight: 800 },
  badgeSin: { color: '#777', border: '1px solid #333', borderRadius: '999px', padding: '1px 6px', fontSize: '0.5rem', fontWeight: 800 },
  btnDar: { background: '#d4af37', color: '#000', border: 'none', borderRadius: '5px', padding: '6px 8px', fontSize: '0.55rem', fontWeight: 800, cursor: 'pointer', flexShrink: 0 },
  btnQuitar: { background: 'transparent', color: '#ff8f8f', border: '1px solid rgba(255,143,143,0.4)', borderRadius: '5px', padding: '5px 7px', fontSize: '0.55rem', fontWeight: 800, cursor: 'pointer', flexShrink: 0 },
  btnGhost: { background: 'transparent', border: '1px solid #333', color: '#ccc', borderRadius: '6px', padding: '6px 9px', fontSize: '0.58rem', fontWeight: 800, cursor: 'pointer', flexShrink: 0 },
  btnDisabled: { background: '#151515', border: '1px solid #2a2a2a', color: '#555', borderRadius: '6px', padding: '6px 9px', fontSize: '0.58rem', fontWeight: 800, cursor: 'not-allowed', flexShrink: 0 },
  ignorado: { color: '#555', border: '1px dashed #333', borderRadius: '5px', padding: '4px 6px', fontSize: '0.5rem', fontWeight: 800, flexShrink: 0, whiteSpace: 'nowrap' },
  empty: { color: '#666', fontSize: '0.7rem', fontStyle: 'italic', padding: '22px', textAlign: 'center', border: '1px dashed #242424', borderRadius: '7px' },
  footer: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #1f1f1f', flexShrink: 0 },
  footerText: { color: '#555', fontSize: '0.58rem' }
};

export default CursoDetalleModal;
