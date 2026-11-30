import React, { useMemo, useState } from 'react';
import { db } from '../firebase';
import { doc, writeBatch } from 'firebase/firestore';
import Swal from 'sweetalert2';
import VaultIcon from './VaultIcon';
import { CURSOS } from '../data/vaultIndex';
import { useDialogA11y } from '../hooks/useDialogA11y';
import CursoDetalleModal from './CursoDetalleModal';
import HistorialAccesosPage from './HistorialAccesosPage';
import { agregarAuditoriaAlBatch } from '../utils/auditoriaAccesos';
import { descargarCsv } from '../utils/csv';

const PAGE_SIZE = 30;
const hoyIso = () => new Date().toISOString();
const nombreAcademia = (aca) => aca?.nombreAcademia || aca?.nombre || 'Academia';
const nombreSede = (sede) => sede?.nombreSede || sede?.nombre || 'Sede';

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

const CursosAdminPage = ({ academias = [], sedes = [], usuarios = [], vaultVersion = 0 }) => {
  const cursos = useMemo(() => {
    // vaultVersion invalida el snapshot cuando llegan cursos importados.
    void vaultVersion;
    return [...CURSOS];
  }, [vaultVersion]);

  const [busqueda, setBusqueda] = useState('');
  const [vista, setVista] = useState('catalogo');
  const [origen, setOrigen] = useState('todos');
  const [accesoFiltro, setAccesoFiltro] = useState('todos');
  const [autorFiltro, setAutorFiltro] = useState('todos');
  const [ejeFiltro, setEjeFiltro] = useState('todos');
  const [pagina, setPagina] = useState(0);
  const [seleccion, setSeleccion] = useState(() => new Set());
  const [detalleId, setDetalleId] = useState(null);
  const [modal, setModal] = useState(null);
  const [destinos, setDestinos] = useState(() => new Set());
  const modalRef = useDialogA11y(Boolean(modal), () => {
    setModal(null);
    setDestinos(new Set());
  });

  const autores = useMemo(() => {
    const set = new Set();
    cursos.forEach((curso) => set.add(curso.autor || 'Sin autor'));
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [cursos]);

  const ejesDisponibles = useMemo(() => {
    const set = new Set();
    cursos.forEach((curso) => {
      (Array.isArray(curso.ejes) ? curso.ejes : []).forEach((eje) => {
        if (eje) set.add(eje);
      });
    });
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [cursos]);

  const academiasPorId = useMemo(
    () => new Map(academias.map((academia) => [academia.id, academia])),
    [academias]
  );
  const sedesPorId = useMemo(
    () => new Map(sedes.map((sede) => [sede.id, sede])),
    [sedes]
  );

  const filas = useMemo(() => cursos.map((curso) => {
    const acaIds = academias
      .filter((academia) => Array.isArray(academia.cursos_liberados)
        && academia.cursos_liberados.includes(curso.id))
      .map((academia) => academia.id);
    const sedeIds = sedes
      .filter((sede) => Array.isArray(sede.cursos_liberados)
        && sede.cursos_liberados.includes(curso.id))
      .map((sede) => sede.id);
    const alumnos = usuarios
      .filter((usuario) => Array.isArray(usuario.cursos_liberados)
        && usuario.cursos_liberados.includes(curso.id))
      .length;
    const global = curso.acceso === 'todos';
    return { curso, acaIds, sedeIds, alumnos, global };
  }), [cursos, academias, sedes, usuarios]);

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return filas.filter(({ curso, acaIds, sedeIds, alumnos, global }) => {
      if (origen === 'importados' && !curso.dinamico) return false;
      if (origen === 'estaticos' && curso.dinamico) return false;
      if (autorFiltro !== 'todos' && (curso.autor || 'Sin autor') !== autorFiltro) return false;
      if (ejeFiltro !== 'todos'
        && !(Array.isArray(curso.ejes) && curso.ejes.includes(ejeFiltro))) return false;
      if (accesoFiltro === 'global' && !global) return false;
      if (accesoFiltro === 'academia' && acaIds.length === 0) return false;
      if (accesoFiltro === 'sede' && sedeIds.length === 0) return false;
      if (accesoFiltro === 'alumnos' && alumnos === 0) return false;
      if (accesoFiltro === 'sin-liberar'
        && (global || acaIds.length > 0 || sedeIds.length > 0 || alumnos > 0)) return false;
      if (!texto) return true;
      const campos = [
        curso.titulo,
        curso.autor,
        ...(Array.isArray(curso.ejes) ? curso.ejes : []),
        ...(Array.isArray(curso.tagsOriginales) ? curso.tagsOriginales : [])
      ].filter(Boolean).join(' ');
      return campos.toLowerCase().includes(texto);
    });
  }, [filas, busqueda, origen, accesoFiltro, autorFiltro, ejeFiltro]);

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / PAGE_SIZE));
  const paginaActual = Math.min(pagina, totalPaginas - 1);
  const visibles = filtradas.slice(paginaActual * PAGE_SIZE, (paginaActual + 1) * PAGE_SIZE);

  const cambiarBusqueda = (valor) => {
    setBusqueda(valor);
    setPagina(0);
  };
  const cambiarOrigen = (valor) => {
    setOrigen(valor);
    setPagina(0);
  };
  const cambiarAccesoFiltro = (valor) => {
    setAccesoFiltro(valor);
    setPagina(0);
  };
  const cambiarAutor = (valor) => {
    setAutorFiltro(valor);
    setPagina(0);
  };
  const cambiarEje = (valor) => {
    setEjeFiltro(valor);
    setPagina(0);
  };

  const exportarCsv = () => {
    if (filtradas.length === 0) {
      notificar('No hay cursos que exportar con estos filtros.', 'warning');
      return;
    }
    descargarCsv({
      nombre: `cursos-accesos-${new Date().toISOString().slice(0, 10)}.csv`,
      cabecera: [
        'ID', 'Título', 'Autor', 'Origen', 'Videos', 'Acceso',
        'Academias', 'Sedes', 'Alumnos', 'Estado'
      ],
      filas: filtradas.map(({ curso, acaIds, sedeIds, alumnos, global }) => [
        curso.id,
        curso.titulo,
        curso.autor || '',
        curso.dinamico ? 'Importado' : 'Estático',
        curso.total || 0,
        global ? 'Todos' : 'Academia/Sede/Alumno',
        acaIds.map((id) => nombreAcademia(academiasPorId.get(id))).join(' | '),
        sedeIds.map((id) => nombreSede(sedesPorId.get(id))).join(' | '),
        alumnos,
        global ? 'Global' : (acaIds.length > 0 || sedeIds.length > 0 || alumnos > 0 ? 'Liberado' : 'Sin liberar')
      ])
    });
    notificar(`Exportados ${filtradas.length} curso(s)`);
  };

  const stats = useMemo(() => {
    let videos = 0;
    let importados = 0;
    let globales = 0;
    let conAcademia = 0;
    let conSede = 0;
    let conAlumnos = 0;
    let sinLiberar = 0;
    filas.forEach(({ curso, acaIds, sedeIds, alumnos, global }) => {
      videos += Number(curso.total || 0);
      if (curso.dinamico) importados += 1;
      if (global) globales += 1;
      if (acaIds.length > 0) conAcademia += 1;
      if (sedeIds.length > 0) conSede += 1;
      if (alumnos > 0) conAlumnos += 1;
      if (!global && acaIds.length === 0 && sedeIds.length === 0 && alumnos === 0) sinLiberar += 1;
    });
    return { videos, importados, globales, conAcademia, conSede, conAlumnos, sinLiberar };
  }, [filas]);

  const globalesPorId = useMemo(
    () => new Set(filas.filter((fila) => fila.global).map((fila) => fila.curso.id)),
    [filas]
  );

  const idsSeleccionados = [...seleccion];
  const filasSeleccionadas = filas.filter((fila) => seleccion.has(fila.curso.id));
  const globalesSeleccionados = modal
    ? modal.ids.filter((id) => globalesPorId.has(id)).length
    : 0;
  const cursoDetalle = detalleId
    ? cursos.find((curso) => String(curso.id) === String(detalleId)) || null
    : null;
  const soloImportados = filasSeleccionadas.length > 0
    && filasSeleccionadas.every((fila) => fila.curso.dinamico);

  const toggleSeleccion = (cursoId) => {
    setSeleccion((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(cursoId)) siguiente.delete(cursoId);
      else siguiente.add(cursoId);
      return siguiente;
    });
  };

  const seleccionarFiltrados = () => {
    setSeleccion(new Set(filtradas.map((fila) => fila.curso.id)));
  };

  const limpiarSeleccion = () => setSeleccion(new Set());

  const destinosIniciales = (ids, modo) => {
    const inicial = new Set();
    if (modo !== 'quitar' || ids.length === 0) return inicial;
    const lista = [
      ...academias.map((academia) => ({ tipo: 'academia', doc: academia })),
      ...sedes.map((sede) => ({ tipo: 'sede', doc: sede }))
    ];
    lista.forEach(({ tipo, doc: destino }) => {
      const liberados = Array.isArray(destino.cursos_liberados) ? destino.cursos_liberados : [];
      if (ids.every((id) => liberados.includes(id))) inicial.add(`${tipo}:${destino.id}`);
    });
    return inicial;
  };

  const abrirAcceso = (ids, modo) => {
    if (!ids || ids.length === 0) return;
    setDestinos(destinosIniciales(ids, modo));
    setModal({ modo, ids });
  };

  const cerrarModal = () => {
    setModal(null);
    setDestinos(new Set());
  };

  const cambiarModo = (modo) => {
    if (!modal) return;
    setDestinos(destinosIniciales(modal.ids, modo));
    setModal({ ...modal, modo });
  };

  const toggleDestino = (clave) => {
    setDestinos((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(clave)) siguiente.delete(clave);
      else siguiente.add(clave);
      return siguiente;
    });
  };

  const aplicarAcceso = async () => {
    if (!modal || modal.ids.length === 0 || destinos.size === 0) return;
    const lista = [];
    destinos.forEach((clave) => {
      const [tipo, id] = clave.split(':');
      const destino = tipo === 'academia' ? academiasPorId.get(id) : sedesPorId.get(id);
      if (destino) lista.push({ tipo, id, destino });
    });
    if (lista.length === 0) return;
    const batch = writeBatch(db);
    lista.forEach(({ tipo, id, destino }) => {
      const actuales = new Set(Array.isArray(destino.cursos_liberados) ? destino.cursos_liberados : []);
      modal.ids.forEach((cursoId) => {
        if (modal.modo === 'liberar') actuales.add(cursoId);
        else actuales.delete(cursoId);
      });
      batch.update(doc(db, tipo === 'academia' ? 'academias' : 'sedes', id), {
        cursos_liberados: [...actuales],
        ultimaActualizacion: hoyIso()
      });
    });
    agregarAuditoriaAlBatch(batch, {
      accion: modal.modo,
      origen: 'cursos',
      cursos: cursos.filter((curso) => modal.ids.includes(curso.id)),
      destinos: lista.map(({ tipo, id, destino }) => ({
        tipo,
        id,
        nombre: tipo === 'academia' ? nombreAcademia(destino) : nombreSede(destino)
      }))
    });
    try {
      await batch.commit();
      notificar(`${modal.modo === 'liberar' ? 'Liberados' : 'Quitados'} ${modal.ids.length} curso(s) en ${lista.length} destino(s)`);
      cerrarModal();
      limpiarSeleccion();
    } catch (error) {
      notificar(`No se pudo actualizar el acceso: ${error.message}`, 'error');
    }
  };

  const cambiarGlobal = async (activar) => {
    if (filasSeleccionadas.length === 0) return;
    if (!soloImportados) {
      notificar('Solo los cursos importados pueden marcarse como globales. Los estáticos se liberan por academia, sede o alumno.', 'warning');
      return;
    }
    const res = await Swal.fire({
      title: activar ? '¿Visible para todos?' : '¿Quitar acceso global?',
      text: activar
        ? `${filasSeleccionadas.length} curso(s) quedarán visibles para todos los usuarios validados.`
        : `${filasSeleccionadas.length} curso(s) dejarán de ser globales y volverán a depender de academia/sede/alumno.`,
      icon: 'warning',
      showCancelButton: true,
      background: '#0a0a0a',
      color: '#fff',
      confirmButtonColor: '#d4af37',
      cancelButtonColor: '#333',
      confirmButtonText: 'Sí, continuar',
      cancelButtonText: 'Cancelar'
    });
    if (!res.isConfirmed) return;
    const batch = writeBatch(db);
    filasSeleccionadas.forEach(({ curso }) => {
      batch.update(doc(db, 'cursosVault', curso.id), {
        acceso: activar ? 'todos' : 'academia',
        actualizadoEn: hoyIso()
      });
    });
    agregarAuditoriaAlBatch(batch, {
      accion: activar ? 'global' : 'quitar-global',
      origen: 'cursos',
      cursos: filasSeleccionadas.map((fila) => fila.curso),
      destinos: []
    });
    try {
      await batch.commit();
      notificar(activar ? 'Cursos marcados como globales' : 'Acceso global retirado');
      limpiarSeleccion();
    } catch (error) {
      notificar(`No se pudo actualizar: ${error.message}`, 'error');
    }
  };

  return (
    <div style={c.wrap}>
      <div style={c.head}>
        <div>
          <h2 style={c.title}><VaultIcon name="layers" size={20} /> CURSOS</h2>
          <p style={c.subtitle}>
            {vista === 'historial'
              ? 'Registro de cambios de acceso: quién, qué y cuándo.'
              : `Catálogo completo: ${cursos.length} cursos · ${stats.videos} videos · ${stats.importados} importados.`}
          </p>
        </div>
      </div>

      <div style={c.viewTabs}>
        <button
          type="button"
          onClick={() => setVista('catalogo')}
          style={vista === 'catalogo' ? c.viewTabActive : c.viewTab}
        >
          <VaultIcon name="layers" size={12} /> CATÁLOGO
        </button>
        <button
          type="button"
          onClick={() => setVista('historial')}
          style={vista === 'historial' ? c.viewTabActive : c.viewTab}
        >
          <VaultIcon name="activity" size={12} /> HISTORIAL
        </button>
      </div>

      {vista === 'historial' ? (
        <HistorialAccesosPage />
      ) : (
        <>
      <div style={c.stats}>
        <div style={c.stat}><strong>{cursos.length}</strong><span>cursos</span></div>
        <div style={c.stat}><strong>{stats.importados}</strong><span>importados</span></div>
        <div style={c.stat}><strong>{stats.globales}</strong><span>globales</span></div>
        <div style={c.stat}><strong>{stats.sinLiberar}</strong><span>sin liberar</span></div>
        <div style={c.stat}><strong>{stats.conAcademia}</strong><span>con academia</span></div>
        <div style={c.stat}><strong>{stats.conSede}</strong><span>con sede</span></div>
        <div style={c.stat}><strong>{stats.conAlumnos}</strong><span>con alumnos</span></div>
      </div>

      <div style={c.toolbar}>
        <div style={c.search}>
          <VaultIcon name="search" size={13} color="#777" />
          <input
            value={busqueda}
            onChange={(event) => cambiarBusqueda(event.target.value)}
            placeholder="Buscar por título, autor, eje o etiqueta..."
            aria-label="Buscar cursos"
            style={c.searchInput}
          />
        </div>
        <select value={origen} onChange={(event) => cambiarOrigen(event.target.value)} style={c.select} aria-label="Origen">
          <option value="todos">Todos los orígenes</option>
          <option value="importados">Solo importados</option>
          <option value="estaticos">Solo estáticos</option>
        </select>
        <select value={accesoFiltro} onChange={(event) => cambiarAccesoFiltro(event.target.value)} style={c.select} aria-label="Acceso">
          <option value="todos">Todos los accesos</option>
          <option value="global">Visibles para todos</option>
          <option value="academia">Liberados por academia</option>
          <option value="sede">Liberados por sede</option>
          <option value="alumnos">Liberados por alumno</option>
          <option value="sin-liberar">Sin liberar</option>
        </select>
        <select value={autorFiltro} onChange={(event) => cambiarAutor(event.target.value)} style={c.select} aria-label="Autor">
          <option value="todos">Todos los autores</option>
          {autores.map((autor) => (
            <option key={autor} value={autor}>{autor}</option>
          ))}
        </select>
        <select value={ejeFiltro} onChange={(event) => cambiarEje(event.target.value)} style={c.select} aria-label="Eje">
          <option value="todos">Todos los ejes</option>
          {ejesDisponibles.map((eje) => (
            <option key={eje} value={eje}>{eje}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={exportarCsv}
          style={c.btnGhost}
          title="Exportar los cursos filtrados a CSV"
        >
          <VaultIcon name="download" size={12} /> CSV
        </button>
      </div>

      <div style={c.selectionBar}>
        <span style={c.selectionText}>
          {filtradas.length} resultado(s) · {seleccion.size} seleccionado(s)
        </span>
        <div style={c.selectionActions}>
          <button type="button" onClick={seleccionarFiltrados} style={c.btnGhost}>SELECCIONAR FILTRADOS</button>
          <button type="button" onClick={limpiarSeleccion} style={c.btnGhost}>LIMPIAR</button>
        </div>
      </div>

      {idsSeleccionados.length > 0 && (
        <div style={c.actionBar}>
          <strong style={c.actionCount}>{idsSeleccionados.length} seleccionado(s)</strong>
          <button type="button" onClick={() => abrirAcceso(idsSeleccionados, 'liberar')} style={c.btnGold}>
            <VaultIcon name="access" size={12} /> LIBERAR
          </button>
          <button type="button" onClick={() => abrirAcceso(idsSeleccionados, 'quitar')} style={c.btnGhost}>
            QUITAR
          </button>
          {soloImportados && (
            <>
              <button type="button" onClick={() => cambiarGlobal(true)} style={c.btnGhost}>HACER GLOBAL</button>
              <button type="button" onClick={() => cambiarGlobal(false)} style={c.btnGhost}>QUITAR GLOBAL</button>
            </>
          )}
        </div>
      )}

      <div style={c.list}>
        {visibles.map(({ curso, acaIds, sedeIds, alumnos, global }) => {
          const seleccionado = seleccion.has(curso.id);
          const sinAcceso = !global && acaIds.length === 0 && sedeIds.length === 0 && alumnos === 0;
          return (
            <div key={curso.id} style={seleccionado ? c.rowActive : c.row}>
              <input
                type="checkbox"
                checked={seleccionado}
                onChange={() => toggleSeleccion(curso.id)}
                aria-label={`Seleccionar ${curso.titulo}`}
                style={c.check}
              />
              <div style={c.rowMain}>
                <div style={c.titleRow}>
                  <button
                    type="button"
                    onClick={() => setDetalleId(curso.id)}
                    style={c.titleBtn}
                    title="Ver detalle de accesos"
                  >
                    {curso.titulo}
                  </button>
                  <span style={curso.dinamico ? c.kindImportado : c.kindEstatico}>
                    {curso.dinamico ? 'IMPORTADO' : 'ESTÁTICO'}
                  </span>
                </div>
                <div style={c.meta}>
                  {curso.autor || 'Sin autor'} · {curso.total || 0} videos
                  {Array.isArray(curso.ejes) && curso.ejes.length > 0
                    ? ` · ${curso.ejes.slice(0, 3).join(' · ')}`
                    : ''}
                </div>
                <div style={c.badges}>
                  {global && <span style={c.badgeGlobal}>TODOS</span>}
                  {acaIds.length > 0 && <span style={c.badge}>ACADEMIA {acaIds.length}</span>}
                  {sedeIds.length > 0 && <span style={c.badge}>SEDE {sedeIds.length}</span>}
                  {alumnos > 0 && <span style={c.badge}>ALUMNOS {alumnos}</span>}
                  {sinAcceso && <span style={c.badgeWarn}>SIN LIBERAR</span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetalleId(curso.id)}
                style={c.accessBtn}
                title="Ver detalle de accesos"
              >
                <VaultIcon name="eye" size={13} /> DETALLE
              </button>
            </div>
          );
        })}
        {visibles.length === 0 && <div style={c.empty}>No hay cursos con estos filtros.</div>}
      </div>

      <div style={c.pager}>
        <button
          type="button"
          onClick={() => setPagina(Math.max(0, paginaActual - 1))}
          disabled={paginaActual === 0}
          style={paginaActual === 0 ? c.btnDisabled : c.btnGhost}
        >
          ANTERIOR
        </button>
        <span style={c.pagerText}>Página {paginaActual + 1} de {totalPaginas}</span>
        <button
          type="button"
          onClick={() => setPagina(Math.min(totalPaginas - 1, paginaActual + 1))}
          disabled={paginaActual >= totalPaginas - 1}
          style={paginaActual >= totalPaginas - 1 ? c.btnDisabled : c.btnGhost}
        >
          SIGUIENTE
        </button>
      </div>

      {modal && (
        <div style={c.overlay} onClick={cerrarModal}>
          <div
            ref={modalRef}
            style={c.modal}
            role="dialog"
            aria-modal="true"
            aria-label={modal.modo === 'liberar' ? 'Liberar acceso' : 'Quitar acceso'}
            onClick={(event) => event.stopPropagation()}
          >
            <div style={c.modalHead}>
              <h3 style={c.modalTitle}>
                {modal.modo === 'liberar' ? 'LIBERAR ACCESO' : 'QUITAR ACCESO'}
              </h3>
              <button type="button" onClick={cerrarModal} style={c.closeBtn} aria-label="Cerrar">×</button>
            </div>
            <p style={c.modalSub}>
              {modal.ids.length} curso(s) seleccionado(s). Elige una o varias academias y/o sedes.
            </p>
            {modal.modo === 'quitar' && globalesSeleccionados > 0 && (
              <p style={c.warnNote}>
                {globalesSeleccionados} curso(s) son visibles para TODOS. Quitarlos de una
                academia o sede no les retira el acceso global; usa «QUITAR GLOBAL».
              </p>
            )}
            <div style={c.modeTabs}>
              <button
                type="button"
                onClick={() => cambiarModo('liberar')}
                style={modal.modo === 'liberar' ? c.modeActive : c.modeInactive}
              >
                LIBERAR
              </button>
              <button
                type="button"
                onClick={() => cambiarModo('quitar')}
                style={modal.modo === 'quitar' ? c.modeActive : c.modeInactive}
              >
                QUITAR
              </button>
            </div>
            <div style={c.destList}>
              <div style={c.destGroup}>ACADEMIAS</div>
              {academias.length === 0 && <div style={c.emptySmall}>No hay academias creadas.</div>}
              {academias.map((academia) => {
                const clave = `academia:${academia.id}`;
                const liberados = Array.isArray(academia.cursos_liberados) ? academia.cursos_liberados : [];
                const ya = modal.ids.filter((id) => liberados.includes(id) || globalesPorId.has(id)).length;
                return (
                  <label key={clave} style={c.destRow}>
                    <input
                      type="checkbox"
                      checked={destinos.has(clave)}
                      onChange={() => toggleDestino(clave)}
                    />
                    <span style={c.destText}>
                      <strong>{nombreAcademia(academia)}</strong>
                      <small>{ya} de {modal.ids.length} ya liberado(s)</small>
                    </span>
                  </label>
                );
              })}
              <div style={c.destGroup}>SEDES</div>
              {sedes.length === 0 && <div style={c.emptySmall}>No hay sedes creadas.</div>}
              {sedes.map((sede) => {
                const clave = `sede:${sede.id}`;
                const liberados = Array.isArray(sede.cursos_liberados) ? sede.cursos_liberados : [];
                const ya = modal.ids.filter((id) => liberados.includes(id) || globalesPorId.has(id)).length;
                const academia = academiasPorId.get(sede.academiaId || sede.teamId);
                return (
                  <label key={clave} style={c.destRow}>
                    <input
                      type="checkbox"
                      checked={destinos.has(clave)}
                      onChange={() => toggleDestino(clave)}
                    />
                    <span style={c.destText}>
                      <strong>{nombreSede(sede)}</strong>
                      <small>{academia ? nombreAcademia(academia) : 'Sede'} · {ya} de {modal.ids.length} ya liberado(s)</small>
                    </span>
                  </label>
                );
              })}
            </div>
            <div style={c.modalActions}>
              <button type="button" onClick={cerrarModal} style={c.btnGhost}>CANCELAR</button>
              <button
                type="button"
                onClick={aplicarAcceso}
                disabled={destinos.size === 0}
                style={destinos.size === 0 ? c.btnDisabled : c.btnGold}
              >
                {modal.modo === 'liberar' ? 'LIBERAR' : 'QUITAR'} ({destinos.size})
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {cursoDetalle && (
        <CursoDetalleModal
          curso={cursoDetalle}
          academias={academias}
          sedes={sedes}
          usuarios={usuarios}
          onClose={() => setDetalleId(null)}
          onCursoActualizado={(texto) => notificar(texto)}
        />
      )}
    </div>
  );
};

const c = {
  wrap: { display: 'flex', flexDirection: 'column', gap: '12px', color: '#fff' },
  head: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' },
  title: { margin: 0, color: '#d4af37', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' },
  subtitle: { margin: '4px 0 0', color: '#888', fontSize: '0.72rem' },
  viewTabs: { display: 'flex', gap: '6px', borderBottom: '1px solid #202020', paddingBottom: '7px' },
  viewTab: { display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#0d0d0d', border: '1px solid #262626', color: '#888', borderRadius: '999px', padding: '6px 10px', fontSize: '0.62rem', fontWeight: 800, cursor: 'pointer' },
  viewTabActive: { display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#d4af37', border: '1px solid #d4af37', color: '#000', borderRadius: '999px', padding: '6px 10px', fontSize: '0.62rem', fontWeight: 800, cursor: 'pointer' },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: '8px' },
  stat: { background: '#0a0a0a', border: '1px solid #222', borderRadius: '8px', padding: '9px', display: 'flex', flexDirection: 'column', gap: '2px' },
  toolbar: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' },
  search: { display: 'flex', alignItems: 'center', gap: '8px', background: '#050505', border: '1px solid #232323', borderRadius: '8px', padding: '0 10px', height: '38px', flex: '1 1 260px' },
  searchInput: { flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '0.78rem' },
  select: { background: '#111', border: '1px solid #333', color: '#ddd', borderRadius: '7px', padding: '9px', fontSize: '0.72rem', outline: 'none' },
  selectionBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
  selectionText: { color: '#777', fontSize: '0.68rem' },
  selectionActions: { display: 'flex', gap: '6px', flexWrap: 'wrap' },
  actionBar: { display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap', background: 'rgba(212,175,55,0.08)', border: '1px solid rgba(212,175,55,0.3)', borderRadius: '8px', padding: '8px 10px' },
  actionCount: { color: '#d4af37', fontSize: '0.72rem', marginRight: '4px' },
  list: { display: 'flex', flexDirection: 'column', gap: '7px' },
  row: { display: 'flex', alignItems: 'flex-start', gap: '9px', background: '#0a0a0a', border: '1px solid #202020', borderRadius: '8px', padding: '10px' },
  rowActive: { display: 'flex', alignItems: 'flex-start', gap: '9px', background: 'rgba(212,175,55,0.06)', border: '1px solid rgba(212,175,55,0.45)', borderRadius: '8px', padding: '10px' },
  check: { marginTop: '3px', accentColor: '#d4af37', flexShrink: 0 },
  rowMain: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' },
  titleRow: { display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' },
  titleBtn: { background: 'transparent', border: 'none', padding: 0, color: '#fff', fontSize: '0.85rem', fontWeight: 700, lineHeight: 1.25, textAlign: 'left', cursor: 'pointer', overflowWrap: 'anywhere' },
  kindImportado: { color: '#5fe8ff', border: '1px solid rgba(95,232,255,0.35)', borderRadius: '4px', padding: '1px 5px', fontSize: '0.52rem', fontWeight: 800 },
  kindEstatico: { color: '#8a8a8a', border: '1px solid #333', borderRadius: '4px', padding: '1px 5px', fontSize: '0.52rem', fontWeight: 800 },
  meta: { color: '#777', fontSize: '0.66rem', lineHeight: 1.35 },
  badges: { display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '2px' },
  badge: { color: '#d4af37', background: 'rgba(212,175,55,0.08)', border: '1px solid rgba(212,175,55,0.3)', borderRadius: '999px', padding: '2px 7px', fontSize: '0.55rem', fontWeight: 800 },
  badgeGlobal: { color: '#7dffb0', background: 'rgba(125,255,176,0.07)', border: '1px solid rgba(125,255,176,0.35)', borderRadius: '999px', padding: '2px 7px', fontSize: '0.55rem', fontWeight: 800 },
  badgeWarn: { color: '#ffab66', background: 'rgba(255,171,102,0.07)', border: '1px solid rgba(255,171,102,0.35)', borderRadius: '999px', padding: '2px 7px', fontSize: '0.55rem', fontWeight: 800 },
  accessBtn: { display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#1a1a1a', color: '#d4af37', border: '1px solid rgba(212,175,55,0.45)', borderRadius: '6px', padding: '7px 9px', fontSize: '0.58rem', fontWeight: 800, cursor: 'pointer', flexShrink: 0 },
  pager: { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '4px 0 8px' },
  pagerText: { color: '#777', fontSize: '0.66rem' },
  empty: { color: '#666', fontSize: '0.72rem', fontStyle: 'italic', padding: '24px', textAlign: 'center', border: '1px dashed #242424', borderRadius: '8px' },
  emptySmall: { color: '#666', fontSize: '0.66rem', padding: '4px 0' },
  btnGold: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', background: '#d4af37', color: '#000', border: 'none', borderRadius: '6px', padding: '8px 10px', fontSize: '0.62rem', fontWeight: 800, cursor: 'pointer' },
  btnGhost: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', background: 'transparent', border: '1px solid #333', color: '#ccc', borderRadius: '6px', padding: '7px 9px', fontSize: '0.6rem', fontWeight: 800, cursor: 'pointer' },
  btnDisabled: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', background: '#151515', border: '1px solid #2a2a2a', color: '#555', borderRadius: '6px', padding: '7px 9px', fontSize: '0.6rem', fontWeight: 800, cursor: 'not-allowed' },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.78)', zIndex: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' },
  modal: { width: '100%', maxWidth: '520px', maxHeight: '88vh', overflowY: 'auto', background: '#0b0b0b', border: '1px solid #2a2a2a', borderRadius: '12px', padding: '16px', boxSizing: 'border-box' },
  modalHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' },
  modalTitle: { margin: 0, color: '#d4af37', fontSize: '0.95rem', letterSpacing: '0.5px' },
  closeBtn: { background: 'transparent', border: 'none', color: '#aaa', fontSize: '1.4rem', cursor: 'pointer', lineHeight: 1 },
  modalSub: { color: '#888', fontSize: '0.68rem', lineHeight: 1.5, margin: '6px 0 10px' },
  warnNote: { color: '#ffab66', background: 'rgba(255,171,102,0.07)', border: '1px solid rgba(255,171,102,0.35)', borderRadius: '7px', padding: '7px 9px', fontSize: '0.62rem', lineHeight: 1.45, margin: '0 0 10px' },
  modeTabs: { display: 'flex', gap: '6px', marginBottom: '10px' },
  modeActive: { background: '#d4af37', border: '1px solid #d4af37', color: '#000', borderRadius: '6px', padding: '6px 10px', fontSize: '0.62rem', fontWeight: 800, cursor: 'pointer' },
  modeInactive: { background: '#111', border: '1px solid #333', color: '#888', borderRadius: '6px', padding: '6px 10px', fontSize: '0.62rem', fontWeight: 800, cursor: 'pointer' },
  destList: { display: 'flex', flexDirection: 'column', gap: '5px', maxHeight: '42vh', overflowY: 'auto', paddingRight: '4px' },
  destGroup: { color: '#666', fontSize: '0.58rem', fontWeight: 800, letterSpacing: '0.6px', marginTop: '8px' },
  destRow: { display: 'flex', alignItems: 'flex-start', gap: '8px', background: '#101010', border: '1px solid #202020', borderRadius: '7px', padding: '8px', cursor: 'pointer' },
  destText: { display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 },
  modalActions: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }
};

export default CursosAdminPage;
