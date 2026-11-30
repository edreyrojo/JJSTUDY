import React, { useMemo, useState } from 'react';
import VaultIcon from './VaultIcon';
import { descargarCsv } from '../utils/csv';
import {
  ACCION_META,
  ACCION_FALLBACK,
  ORIGEN_LABEL,
  formatearFechaAuditoria
} from '../utils/auditoriaFormato';

const cursosDe = (log) => {
  if (Array.isArray(log?.cursos) && log.cursos.length > 0) return log.cursos;
  if (Array.isArray(log?.cursoIds)) {
    return log.cursoIds.map((id) => ({ id, titulo: id }));
  }
  return [];
};

const destinosDe = (log) => (Array.isArray(log?.destinos) ? log.destinos : []);

const nombreActor = (log) => (
  log?.actorNombre || log?.actorEmail || log?.actorUid || 'Admin'
);

const AccionBadge = ({ accion }) => {
  const meta = ACCION_META[accion] || ACCION_FALLBACK;
  return (
    <span
      style={{
        ...a.badge,
        color: meta.color,
        border: `1px solid ${meta.border}`,
        background: meta.fondo
      }}
    >
      {meta.label}
    </span>
  );
};

const EntradaHistorial = ({ log, abierto, onToggle }) => {
  const cursos = cursosDe(log);
  const destinos = destinosDe(log);
  const rutaNombre = log.rutaNombre || '';
  const totalCursos = Number(log.resumen?.cursos ?? cursos.length);
  const totalDestinos = Number(log.resumen?.destinos ?? destinos.length);

  const alternar = (event) => {
    if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
    if (event.type === 'keydown') event.preventDefault();
    onToggle();
  };

  return (
    <div style={abierto ? a.rowActive : a.row}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={abierto}
        onClick={alternar}
        onKeyDown={alternar}
        style={a.rowButton}
      >
        <div style={a.rowTop}>
          <span style={a.fecha}>{formatearFechaAuditoria(log.creadoEn)}</span>
          <AccionBadge accion={log.accion} />
          <span style={a.origen}>{ORIGEN_LABEL[log.origen] || log.origen || '—'}</span>
          <span style={a.spacer} />
          <VaultIcon name={abierto ? 'chevronUp' : 'chevronDown'} size={13} color="#777" />
        </div>

        <div style={a.actor}>
          {nombreActor(log)}
          {log.actorEmail && log.actorNombre ? <small style={a.actorEmail}> · {log.actorEmail}</small> : null}
        </div>

        <div style={a.resumen}>
          {rutaNombre ? (
            <span style={a.contador}>Ruta: {rutaNombre}</span>
          ) : (
            <span style={a.contador}>{totalCursos} curso(s)</span>
          )}
          {totalDestinos > 0 ? (
            <span style={a.destinos}>
              → {destinos.slice(0, 2).map((destino) => destino.nombre).join(', ')}
              {totalDestinos > 2 ? ` +${totalDestinos - 2}` : ''}
            </span>
          ) : (
            <span style={a.destinos}>sin destinos</span>
          )}
        </div>

        {cursos.length > 0 && (
          <div style={a.preview}>
            {cursos.slice(0, 2).map((curso) => curso.titulo).join(' · ')}
            {cursos.length > 2 ? ` +${cursos.length - 2}` : ''}
          </div>
        )}
      </div>

      {abierto && (
        <div style={a.detalle}>
          {rutaNombre && (
            <>
              <div style={a.detalleGrupo}>RUTA</div>
              <div style={a.chips}>
                <span style={a.chipDestino}>{rutaNombre}</span>
              </div>
            </>
          )}

          <div style={a.detalleGrupo}>CURSOS ({totalCursos})</div>
          {cursos.length === 0 ? (
            <div style={a.muted}>Sin cursos asociados.</div>
          ) : (
            <div style={a.chips}>
              {cursos.slice(0, 60).map((curso) => (
                <span key={curso.id} style={a.chip} title={curso.id}>{curso.titulo}</span>
              ))}
              {cursos.length > 60 && (
                <span style={a.chip}>+{cursos.length - 60} más…</span>
              )}
            </div>
          )}

          <div style={a.detalleGrupo}>DESTINOS ({totalDestinos})</div>
          {destinos.length === 0 ? (
            <div style={a.muted}>
              {log.accion === 'global' || log.accion === 'quitar-global'
                ? 'Cambio de acceso global, sin destinos concretos.'
                : 'Sin destinos registrados.'}
            </div>
          ) : (
            <div style={a.chips}>
              {destinos.map((destino) => (
                <span key={`${destino.tipo}:${destino.id}`} style={a.chipDestino}>
                  {destino.tipo}: {destino.nombre}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const HistorialAccesosLista = ({
  logs = [],
  cargando = false,
  error = '',
  limite = 100,
  puedeCargarMas = false,
  onCargarMas
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [accion, setAccion] = useState('todas');
  const [actor, setActor] = useState('todos');
  const [periodo, setPeriodo] = useState('todo');
  const [referencia, setReferencia] = useState(0);
  const [expandido, setExpandido] = useState(null);

  const actores = useMemo(() => {
    const mapa = new Map();
    logs.forEach((log) => {
      const clave = log.actorEmail || log.actorUid || '';
      if (!clave || mapa.has(clave)) return;
      mapa.set(clave, nombreActor(log));
    });
    return [...mapa.entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }, [logs]);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const ahora = referencia;
    const inicioHoy = ahora > 0 ? new Date(ahora) : null;
    if (inicioHoy) inicioHoy.setHours(0, 0, 0, 0);
    const dias = periodo === '7' ? 7 : periodo === '30' ? 30 : 0;

    return logs.filter((log) => {
      if (accion !== 'todas' && log.accion !== accion) return false;
      if (actor !== 'todos' && (log.actorEmail || log.actorUid || '') !== actor) return false;

      if (periodo !== 'todo') {
        const fecha = log.creadoEn?.toDate?.();
        if (!fecha || !ahora) return false;
        if (periodo === 'hoy') {
          if (fecha < inicioHoy) return false;
        } else if (ahora - fecha.getTime() > dias * 86400000) {
          return false;
        }
      }

      if (!texto) return true;
      const campos = [
        log.actorNombre,
        log.actorEmail,
        log.actorUid,
        log.rutaNombre,
        ACCION_META[log.accion]?.label,
        ORIGEN_LABEL[log.origen],
        ...cursosDe(log).map((curso) => `${curso.titulo} ${curso.id}`),
        ...destinosDe(log).map((destino) => `${destino.tipo} ${destino.nombre}`)
      ].filter(Boolean).join(' ').toLowerCase();
      return campos.includes(texto);
    });
  }, [logs, busqueda, accion, actor, periodo, referencia]);

  const totales = useMemo(() => filtrados.reduce((acumulado, log) => {
    acumulado.operaciones += 1;
    acumulado.cursos += Number(log.resumen?.cursos ?? cursosDe(log).length);
    acumulado.destinos += Number(log.resumen?.destinos ?? destinosDe(log).length);
    return acumulado;
  }, { operaciones: 0, cursos: 0, destinos: 0 }), [filtrados]);

  const exportar = () => {
    if (filtrados.length === 0) return;
    descargarCsv({
      nombre: `historial-accesos-${new Date().toISOString().slice(0, 10)}.csv`,
      cabecera: [
        'Fecha', 'Fecha ISO', 'Actor', 'Correo', 'Acción', 'Origen', 'Ruta',
        'Total cursos', 'Total destinos', 'Cursos', 'Destinos'
      ],
      filas: filtrados.map((log) => {
        const fecha = log.creadoEn?.toDate?.();
        return [
          formatearFechaAuditoria(log.creadoEn),
          fecha ? fecha.toISOString() : '',
          log.actorNombre || '',
          log.actorEmail || '',
          ACCION_META[log.accion]?.label || log.accion,
          ORIGEN_LABEL[log.origen] || log.origen,
          log.rutaNombre || '',
          Number(log.resumen?.cursos ?? cursosDe(log).length),
          Number(log.resumen?.destinos ?? destinosDe(log).length),
          cursosDe(log).map((curso) => curso.titulo).join(' | '),
          destinosDe(log).map((destino) => `${destino.tipo}: ${destino.nombre}`).join(' | ')
        ];
      })
    });
  };

  return (
    <div style={a.wrap}>
      <div style={a.head}>
        <div>
          <h2 style={a.title}><VaultIcon name="activity" size={18} /> HISTORIAL DE ACCESOS</h2>
          <p style={a.subtitle}>
            Quién cambió qué y cuándo. Se consultan las últimas {limite} operaciones.
          </p>
        </div>
        <button
          type="button"
          onClick={exportar}
          disabled={filtrados.length === 0}
          style={filtrados.length === 0 ? a.btnDisabled : a.btnGhost}
        >
          <VaultIcon name="download" size={12} /> CSV
        </button>
      </div>

      <div style={a.stats}>
        <div style={a.stat}><strong>{totales.operaciones}</strong><span>operaciones</span></div>
        <div style={a.stat}><strong>{totales.cursos}</strong><span>cursos afectados</span></div>
        <div style={a.stat}><strong>{totales.destinos}</strong><span>destinos</span></div>
      </div>

      <div style={a.toolbar}>
        <div style={a.search}>
          <VaultIcon name="search" size={13} color="#777" />
          <input
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar actor, curso o destino..."
            aria-label="Buscar historial de accesos"
            style={a.searchInput}
          />
        </div>
        <select value={accion} onChange={(event) => setAccion(event.target.value)} style={a.select} aria-label="Acción">
          <option value="todas">Todas las acciones</option>
          <option value="liberar">Liberar</option>
          <option value="quitar">Quitar</option>
          <option value="global">Hacer global</option>
          <option value="quitar-global">Quitar global</option>
          <option value="importar">Importar</option>
          <option value="asignar-ruta">Asignar ruta</option>
          <option value="quitar-ruta">Quitar ruta</option>
          <option value="pausar-ruta">Pausar ruta</option>
          <option value="reactivar-ruta">Reactivar ruta</option>
        </select>
        <select value={actor} onChange={(event) => setActor(event.target.value)} style={a.select} aria-label="Actor">
          <option value="todos">Todos los actores</option>
          {actores.map(([clave, nombre]) => (
            <option key={clave} value={clave}>{nombre}</option>
          ))}
        </select>
        <select value={periodo} onChange={(event) => {
          setPeriodo(event.target.value);
          setReferencia(Date.now());
        }} style={a.select} aria-label="Periodo">
          <option value="todo">Todo el periodo</option>
          <option value="hoy">Hoy</option>
          <option value="7">Últimos 7 días</option>
          <option value="30">Últimos 30 días</option>
        </select>
      </div>

      {error && <div style={a.error}>{error}</div>}
      {cargando && <div style={a.loading}>Cargando historial...</div>}
      {!cargando && !error && filtrados.length === 0 && (
        <div style={a.empty}>
          No hay operaciones registradas con estos filtros.
        </div>
      )}

      <div style={a.list}>
        {filtrados.map((log) => (
          <EntradaHistorial
            key={log.id}
            log={log}
            abierto={expandido === log.id}
            onToggle={() => setExpandido((prev) => (prev === log.id ? null : log.id))}
          />
        ))}
      </div>

      {puedeCargarMas && (
        <div style={a.pie}>
          <button type="button" onClick={onCargarMas} style={a.btnGhost}>
            CARGAR MÁS
          </button>
        </div>
      )}
    </div>
  );
};

export const HistorialCursoLista = ({ logs = [], cargando = false, error = '' }) => {
  if (cargando) return <div style={a.loading}>Cargando historial...</div>;
  if (error) return <div style={a.errorSmall}>{error}</div>;
  if (logs.length === 0) {
    return <div style={a.emptySmall}>Sin cambios de acceso registrados para este curso.</div>;
  }

  return (
    <>
      {logs.map((log) => (
        <div key={log.id} style={a.row}>
          <div style={a.rowStatic}>
            <div style={a.rowTop}>
              <span style={a.fecha}>{formatearFechaAuditoria(log.creadoEn)}</span>
              <AccionBadge accion={log.accion} />
              <span style={a.spacer} />
              <span style={a.origen}>{ORIGEN_LABEL[log.origen] || log.origen || '—'}</span>
            </div>
            <div style={a.actor}>{nombreActor(log)}</div>
            <div style={a.preview}>
              {destinosDe(log).length > 0
                ? destinosDe(log).map((destino) => destino.nombre).join(', ')
                : 'Cambio global'}
            </div>
          </div>
        </div>
      ))}
    </>
  );
};

const a = {
  wrap: { display: 'flex', flexDirection: 'column', gap: '10px', color: '#fff' },
  head: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' },
  title: { margin: 0, color: '#d4af37', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '7px' },
  subtitle: { margin: '4px 0 0', color: '#888', fontSize: '0.68rem' },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '7px' },
  stat: { background: '#0a0a0a', border: '1px solid #222', borderRadius: '8px', padding: '9px', display: 'flex', flexDirection: 'column', gap: '1px' },
  toolbar: { display: 'flex', gap: '7px', flexWrap: 'wrap', alignItems: 'center' },
  search: { display: 'flex', alignItems: 'center', gap: '7px', flex: '1 1 220px', background: '#050505', border: '1px solid #232323', borderRadius: '7px', padding: '0 9px', height: '34px' },
  searchInput: { flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '0.72rem' },
  select: { background: '#111', border: '1px solid #333', color: '#ddd', borderRadius: '6px', padding: '8px', fontSize: '0.67rem', outline: 'none' },
  list: { display: 'flex', flexDirection: 'column', gap: '6px' },
  row: { background: '#0a0a0a', border: '1px solid #202020', borderRadius: '8px', overflow: 'hidden' },
  rowActive: { background: 'rgba(212,175,55,0.04)', border: '1px solid rgba(212,175,55,0.4)', borderRadius: '8px', overflow: 'hidden' },
  rowButton: { display: 'block', width: '100%', background: 'transparent', border: 'none', padding: '10px', textAlign: 'left', color: 'inherit', cursor: 'pointer' },
  rowStatic: { padding: '10px' },
  rowTop: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' },
  fecha: { color: '#aaa', fontSize: '0.64rem', fontWeight: 700 },
  badge: { borderRadius: '4px', padding: '1px 6px', fontSize: '0.52rem', fontWeight: 800, letterSpacing: '0.3px' },
  origen: { color: '#666', fontSize: '0.52rem', fontWeight: 800, letterSpacing: '0.4px' },
  spacer: { flex: 1 },
  actor: { color: '#ddd', fontSize: '0.7rem', marginTop: '4px', fontWeight: 600 },
  actorEmail: { color: '#777', fontWeight: 400 },
  resumen: { display: 'flex', gap: '7px', flexWrap: 'wrap', marginTop: '4px', fontSize: '0.64rem' },
  contador: { color: '#d4af37', fontWeight: 800 },
  destinos: { color: '#999' },
  preview: { color: '#777', fontSize: '0.62rem', marginTop: '3px', lineHeight: 1.35, overflowWrap: 'anywhere' },
  detalle: { borderTop: '1px solid #1f1f1f', padding: '9px 10px 10px' },
  detalleGrupo: { color: '#666', fontSize: '0.55rem', fontWeight: 800, letterSpacing: '0.5px', margin: '5px 0 4px' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: '4px' },
  chip: { color: '#bbb', background: '#141414', border: '1px solid #262626', borderRadius: '4px', padding: '2px 6px', fontSize: '0.56rem', maxWidth: '100%', overflowWrap: 'anywhere' },
  chipDestino: { color: '#8fb7ff', background: 'rgba(143,183,255,0.06)', border: '1px solid rgba(143,183,255,0.28)', borderRadius: '4px', padding: '2px 6px', fontSize: '0.56rem', maxWidth: '100%', overflowWrap: 'anywhere' },
  muted: { color: '#666', fontSize: '0.6rem', fontStyle: 'italic' },
  empty: { color: '#666', fontSize: '0.72rem', fontStyle: 'italic', padding: '24px', textAlign: 'center', border: '1px dashed #242424', borderRadius: '8px' },
  emptySmall: { color: '#666', fontSize: '0.66rem', fontStyle: 'italic', padding: '16px', textAlign: 'center', border: '1px dashed #242424', borderRadius: '7px' },
  loading: { color: '#777', fontSize: '0.68rem', padding: '18px', textAlign: 'center' },
  error: { color: '#ffab66', background: 'rgba(255,171,102,0.06)', border: '1px solid rgba(255,171,102,0.3)', borderRadius: '7px', padding: '9px 10px', fontSize: '0.65rem', lineHeight: 1.45 },
  errorSmall: { color: '#ffab66', background: 'rgba(255,171,102,0.06)', border: '1px solid rgba(255,171,102,0.3)', borderRadius: '7px', padding: '8px', fontSize: '0.62rem', lineHeight: 1.4 },
  pie: { display: 'flex', justifyContent: 'center', padding: '4px 0' },
  btnGhost: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', background: 'transparent', border: '1px solid #333', color: '#ccc', borderRadius: '6px', padding: '7px 9px', fontSize: '0.6rem', fontWeight: 800, cursor: 'pointer' },
  btnDisabled: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', background: '#151515', border: '1px solid #2a2a2a', color: '#555', borderRadius: '6px', padding: '7px 9px', fontSize: '0.6rem', fontWeight: 800, cursor: 'not-allowed' }
};
