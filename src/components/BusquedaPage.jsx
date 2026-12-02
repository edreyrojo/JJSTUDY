import React, { useState, useEffect, useMemo, useRef } from 'react';
import { buscarTecnicas, FACETAS, ESTADISTICAS, esVideoGratis } from '../data/vaultIndex';
import { tieneAccesoVideo, pedirAcceso, tieneAccesoVideoDinamico } from '../utils/accesoVault';
import { mensajeContenidoBloqueado } from '../i18n/translate';
import { normalizarVideoDinamico } from '../utils/rutasAprendizaje';
import { normalizar } from '../data/taxonomia';
import VaultIcon from './VaultIcon';

const FILTROS_VACIOS = { posicion: null, tipo: null, modalidad: null, autor: null, etiqueta: null };
const STORAGE_BUSQUEDA = 'lafortuna_busqueda_v2_';

const leerEstadoBusqueda = (uid) => {
    try {
        const raw = sessionStorage.getItem(`${STORAGE_BUSQUEDA}${uid || 'anon'}`);
        if (!raw) return null;
        const data = JSON.parse(raw);
        return {
            termino: typeof data.termino === 'string' ? data.termino : '',
            filtros: { ...FILTROS_VACIOS, ...(data.filtros || {}) },
            limiteGrupos: Number(data.limiteGrupos) > 0 ? Number(data.limiteGrupos) : 12,
            autoresExpandidos: Array.isArray(data.autoresExpandidos) ? data.autoresExpandidos : [],
            scrollTop: Number(data.scrollTop) > 0 ? Number(data.scrollTop) : 0
        };
    } catch {
        return null;
    }
};

const guardarEstadoBusqueda = (uid, estado) => {
    try {
        sessionStorage.setItem(`${STORAGE_BUSQUEDA}${uid || 'anon'}`, JSON.stringify(estado));
    } catch {
        /* almacenamiento no disponible */
    }
};

const Chip = ({ activo, onClick, children, count, tono = 'gold' }) => (
    <button
        type="button"
        onClick={onClick}
        style={{
            padding: '5px 10px',
            borderRadius: '999px',
            border: `1px solid ${activo ? (tono === 'green' ? '#4CAF50' : '#d4af37') : '#2a2a2a'}`,
            backgroundColor: activo ? (tono === 'green' ? '#4CAF50' : '#d4af37') : '#0d0d0d',
            color: activo ? '#000' : '#bbb',
            fontSize: '0.7rem',
            fontWeight: activo ? 'bold' : 'normal',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
        }}
    >
        {children}
        {typeof count === 'number' && (
            <span style={{ opacity: 0.65, fontSize: '0.62rem' }}>{count}</span>
        )}
    </button>
);

const SeccionFiltro = ({ titulo, children, abierta = true }) => (
    <div style={{ marginBottom: '16px' }}>
        <div style={{ color: '#d4af37', fontSize: '0.65rem', letterSpacing: '1.5px', marginBottom: '8px', textTransform: 'uppercase' }}>
            {titulo}
        </div>
        {abierta && <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>{children}</div>}
    </div>
);

const BusquedaPage = ({ onBack, onSelectVideo, styles, usuario, vistos = [], videosIndexados = [], accesoRutas }) => {
    const estadoInicial = useMemo(() => leerEstadoBusqueda(usuario?.uid), [usuario?.uid]);
    const [termino, setTermino] = useState(estadoInicial?.termino || '');
    const [filtros, setFiltros] = useState(estadoInicial?.filtros || FILTROS_VACIOS);
    const [limiteGrupos, setLimiteGrupos] = useState(estadoInicial?.limiteGrupos || 12);
    const [autoresExpandidos, setAutoresExpandidos] = useState(
        () => new Set(estadoInicial?.autoresExpandidos || [])
    );
    const [esMovil, setEsMovil] = useState(window.innerWidth < 900);
    const [filtrosAbiertos, setFiltrosAbiertos] = useState(window.innerWidth >= 900);
    const [verTodasEtiquetas, setVerTodasEtiquetas] = useState(false);
    const resultadosRef = useRef(null);
    const scrollTimerRef = useRef(null);
    const montadoRef = useRef(false);
    const estadoRef = useRef(null);

    useEffect(() => {
        estadoRef.current = { termino, filtros, limiteGrupos, autoresExpandidos };
    }, [termino, filtros, limiteGrupos, autoresExpandidos]);

    useEffect(() => {
        const onResize = () => {
            const movil = window.innerWidth < 900;
            setEsMovil(movil);
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    // Restaura la posición del listado al volver desde un video.
    useEffect(() => {
        const el = resultadosRef.current;
        if (!el || !estadoInicial?.scrollTop) return undefined;
        const frame = requestAnimationFrame(() => {
            el.scrollTop = estadoInicial.scrollTop;
        });
        return () => cancelAnimationFrame(frame);
    }, [estadoInicial]);

    // Guarda término, filtros y autores expandidos. El scroll se guarda aparte
    // para no sobrescribirlo con 0 en el primer render.
    useEffect(() => {
        if (!montadoRef.current) {
            montadoRef.current = true;
            return;
        }
        guardarEstadoBusqueda(usuario?.uid, {
            termino,
            filtros,
            limiteGrupos,
            autoresExpandidos: [...autoresExpandidos],
            scrollTop: resultadosRef.current?.scrollTop || 0
        });
    }, [usuario?.uid, termino, filtros, limiteGrupos, autoresExpandidos]);

    useEffect(() => () => {
        if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    }, []);

    const persistirEstado = () => {
        guardarEstadoBusqueda(usuario?.uid, {
            termino,
            filtros,
            limiteGrupos,
            autoresExpandidos: [...autoresExpandidos],
            scrollTop: resultadosRef.current?.scrollTop || 0
        });
    };

    const handleResultadosScroll = (event) => {
        const scrollTop = event.currentTarget.scrollTop;
        if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = setTimeout(() => {
            const actual = estadoRef.current;
            if (!actual) return;
            guardarEstadoBusqueda(usuario?.uid, {
                termino: actual.termino,
                filtros: actual.filtros,
                limiteGrupos: actual.limiteGrupos,
                autoresExpandidos: [...actual.autoresExpandidos],
                scrollTop
            });
        }, 150);
    };

    const resultados = useMemo(() => buscarTecnicas(termino, filtros), [termino, filtros]);

    // Agrupa por autor para que un instructor no tape a los demás. Cada grupo
    // muestra dos videos y se puede expandir para ver todos sus resultados.
    const grupos = useMemo(() => {
        const mapa = new Map();
        resultados.forEach((tecnica) => {
            const autor = tecnica.autor || 'Sin autor';
            if (!mapa.has(autor)) mapa.set(autor, []);
            mapa.get(autor).push(tecnica);
        });
        return [...mapa.entries()].map(([autor, items]) => ({ autor, items }));
    }, [resultados]);

    const gruposVisibles = useMemo(
        () => grupos.slice(0, limiteGrupos),
        [grupos, limiteGrupos]
    );

    const dinamicos = useMemo(() => {
        const tokens = normalizar(termino).split(' ').filter(Boolean);
        return videosIndexados
            .map((video) => normalizarVideoDinamico(video))
            .filter((video) => video.id && tieneAccesoVideoDinamico(usuario, video, accesoRutas))
            .filter((video) => {
                if (filtros.posicion && video.posicion !== filtros.posicion) return false;
                if (filtros.tipo && video.tipo !== filtros.tipo) return false;
                if (filtros.modalidad && video.modalidad !== filtros.modalidad) return false;
                if (filtros.autor && video.autor !== filtros.autor) return false;
                if (filtros.etiqueta && !video.etiquetas.includes(filtros.etiqueta)) return false;
                if (tokens.length === 0) return true;
                return tokens.every((token) => video.busca.includes(token));
            })
            .slice(0, 30);
    }, [videosIndexados, usuario, accesoRutas, termino, filtros]);

    const totalResultados = resultados.length + dinamicos.length;

    const activos = Object.entries(filtros).filter(([, v]) => v);

    const resetListado = () => {
        setLimiteGrupos(12);
        setAutoresExpandidos(new Set());
        if (resultadosRef.current) resultadosRef.current.scrollTop = 0;
    };

    const alternarFiltro = (campo, valor) => {
        setFiltros(prev => ({ ...prev, [campo]: prev[campo] === valor ? null : valor }));
        resetListado();
    };

    const limpiarTodo = () => {
        setFiltros(FILTROS_VACIOS);
        setTermino('');
        resetListado();
    };

    const cambiarTermino = (valor) => {
        setTermino(valor);
        resetListado();
    };

    const toggleAutor = (autor) => {
        setAutoresExpandidos((prev) => {
            const siguiente = new Set(prev);
            if (siguiente.has(autor)) siguiente.delete(autor);
            else siguiente.add(autor);
            return siguiente;
        });
    };

    const expandirTodos = () => setAutoresExpandidos(new Set(gruposVisibles.map((grupo) => grupo.autor)));
    const contraerTodos = () => setAutoresExpandidos(new Set());

    const abrirTecnica = (t) => {
        persistirEstado();
        if (tieneAccesoVideo(usuario, t, accesoRutas)) {
            onSelectVideo({ titulo: t.nombre, id: t.id });
            return;
        }
        if (window.confirm(mensajeContenidoBloqueado(t))) {
            pedirAcceso(usuario, t.cursoTitulo);
        }
    };

    const etiquetasVisibles = verTodasEtiquetas ? FACETAS.ETIQUETAS : FACETAS.ETIQUETAS.slice(0, 22);
    const hayGruposGrandes = gruposVisibles.some((grupo) => grupo.items.length > 2);
    const estaExpandido = (grupo) => autoresExpandidos.has(grupo.autor)
        || Boolean(filtros.autor && grupo.autor === filtros.autor);
    const todosExpandidos = gruposVisibles.length > 0
        && gruposVisibles.every((grupo) => grupo.items.length <= 2 || estaExpandido(grupo));

    const renderTecnica = (t) => {
        const visto = vistos.includes(t.id);
        const bloqueado = !tieneAccesoVideo(usuario, t, accesoRutas);
        return (
            <button
                key={t.id}
                type="button"
                onClick={() => abrirTecnica(t)}
                style={{
                    textAlign: 'left',
                    width: '100%',
                    padding: '12px 14px',
                    backgroundColor: '#0a0a0a',
                    border: `1px solid ${visto ? '#2e5c2e' : '#1f1f1f'}`,
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    flexShrink: 0,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                    <span style={{ color: visto ? '#4CAF50' : '#d4af37', fontWeight: 'bold', fontSize: esMovil ? '0.88rem' : '0.95rem', lineHeight: 1.3, display: 'flex', alignItems: 'center', gap: '5px' }}>
                        {visto && <VaultIcon name="check" size={12} color="#4CAF50" />}
                        {bloqueado && <VaultIcon name="lock" size={12} color="#d4af37" />}
                        <span>{t.nombre}</span>
                    </span>
                    <span style={{ color: '#555', fontSize: '0.62rem', whiteSpace: 'nowrap', paddingTop: '3px' }}>
                        {t.modalidad}
                    </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px', fontSize: '0.68rem', color: '#777' }}>
                    <span style={{ color: '#d4af37', fontWeight: 600 }}>{t.autor}</span>
                    <span style={{ opacity: 0.4 }}>•</span>
                    <span style={{ color: '#bbb' }}>{t.cursoTitulo}</span>
                    <span style={{ opacity: 0.4 }}>•</span>
                    <span>{t.volumenNombre}</span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {esVideoGratis(t) && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.62rem', color: '#000', backgroundColor: '#d4af37', borderRadius: '3px', padding: '2px 6px', fontWeight: 'bold' }}>
                            <VaultIcon name="gift" size={11} color="#000" /> GRATIS
                        </span>
                    )}
                    <span style={{ fontSize: '0.62rem', color: '#0a0a0a', backgroundColor: '#d4af37', borderRadius: '3px', padding: '2px 6px', fontWeight: 'bold' }}>{t.posicion}</span>
                    <span style={{ fontSize: '0.62rem', color: '#d4af37', border: '1px solid #3a3320', borderRadius: '3px', padding: '2px 6px' }}>{t.tipo}</span>
                    {t.etiquetas.slice(0, 4).map(e => (
                        <span key={e} style={{ fontSize: '0.6rem', color: '#8a8a8a', border: '1px solid #262626', borderRadius: '3px', padding: '2px 6px' }}>{e}</span>
                    ))}
                    {t.etiquetas.length > 4 && <span style={{ fontSize: '0.6rem', color: '#555' }}>+{t.etiquetas.length - 4}</span>}
                </div>
            </button>
        );
    };

    return (
        <div style={{
            paddingTop: esMovil ? 'calc(env(safe-area-inset-top, 0px) + 12px)' : '24px',
            paddingBottom: esMovil ? 'calc(env(safe-area-inset-bottom, 0px) + 12px)' : '24px',
            paddingLeft: esMovil ? 'calc(env(safe-area-inset-left, 0px) + 12px)' : '24px',
            paddingRight: esMovil ? 'calc(env(safe-area-inset-right, 0px) + 12px)' : '24px',
            backgroundColor: '#000', color: '#fff', height: 'var(--app-vh)', boxSizing: 'border-box',
            display: 'flex', flexDirection: 'column', width: '100%', overflow: 'hidden',
        }}>
            {/* HEADER */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px', flexShrink: 0 }}>
                <button onClick={() => { persistirEstado(); onBack(); }} style={{ ...(styles?.btnOutline || {}), width: 'auto', padding: '9px 14px', fontSize: '0.8rem', borderColor: '#d4af37', color: '#d4af37', borderRadius: '8px', cursor: 'pointer', backgroundColor: '#111' }}>
                    ← {esMovil ? '' : 'VOLVER'}
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h2 style={{ color: '#d4af37', margin: 0, fontSize: esMovil ? '1rem' : '1.3rem', letterSpacing: '1px', textTransform: 'uppercase' }}>
                        Búsqueda Vault
                    </h2>
                    <div style={{ color: '#666', fontSize: '0.65rem', marginTop: '2px' }}>
                        {ESTADISTICAS.videos} videos · {ESTADISTICAS.cursos} cursos · {ESTADISTICAS.posiciones} posiciones · {ESTADISTICAS.etiquetas} etiquetas
                    </div>
                </div>
                {esMovil && (
                    <button onClick={() => setFiltrosAbiertos(v => !v)} style={{ ...(styles?.btnOutline || {}), width: 'auto', padding: '9px 12px', fontSize: '0.72rem', borderColor: filtrosAbiertos ? '#d4af37' : '#333', color: filtrosAbiertos ? '#d4af37' : '#aaa', borderRadius: '8px', backgroundColor: '#111' }}>
                        {filtrosAbiertos ? 'OCULTAR FILTROS' : `FILTROS${activos.length ? ` (${activos.length})` : ''}`}
                    </button>
                )}
            </div>

            {/* BUSCADOR */}
            <div style={{ position: 'relative', width: '100%', marginBottom: '10px', flexShrink: 0 }}>
                <span style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#d4af37', display: 'flex', alignItems: 'center' }}><VaultIcon name="search" size={15} /></span>
                <input
                    type="text"
                    placeholder="Busca técnica, posición, autor, etiqueta... (ej: darce, media guardia, Gordon)"
                    aria-label="Buscar técnicas"
                    value={termino}
                    onChange={(e) => cambiarTermino(e.target.value)}
                    style={{ width: '100%', padding: '13px 42px 13px 40px', backgroundColor: '#111', border: '1px solid #d4af37', color: '#fff', borderRadius: '8px', fontSize: '0.9rem', boxSizing: 'border-box', outline: 'none' }}
                />
                {termino && (
                    <button onClick={() => cambiarTermino('')} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#888', cursor: 'pointer', padding: '6px', display: 'flex', alignItems: 'center' }}><VaultIcon name="close" size={14} color="#888" /></button>
                )}
            </div>

            {/* FILTROS ACTIVOS */}
            {activos.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '10px', flexShrink: 0 }}>
                    <span style={{ color: '#666', fontSize: '0.65rem' }}>FILTROS:</span>
                    {activos.map(([campo, valor]) => (
                        <Chip key={campo} activo onClick={() => alternarFiltro(campo, valor)}>
                            {valor} <VaultIcon name="close" size={10} color="#000" />
                        </Chip>
                    ))}
                    <button onClick={limpiarTodo} style={{ background: 'none', border: 'none', color: '#ff6666', fontSize: '0.68rem', cursor: 'pointer', textDecoration: 'underline' }}>
                        Limpiar todo
                    </button>
                </div>
            )}

            <div style={{ display: 'flex', gap: '16px', flex: 1, minHeight: 0, flexDirection: esMovil ? 'column' : 'row' }}>
                {/* PANEL DE FILTROS */}
                {(filtrosAbiertos || !esMovil) && (
                    <aside style={{
                        width: esMovil ? '100%' : '270px',
                        flexShrink: 0,
                        overflowY: 'auto',
                        border: '1px solid #1c1c1c',
                        borderRadius: '10px',
                        padding: '14px',
                        backgroundColor: '#070707',
                        maxHeight: esMovil ? '38vh' : '100%',
                        boxSizing: 'border-box',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                            <span style={{ color: '#fff', fontSize: '0.8rem', fontWeight: 'bold', letterSpacing: '1px' }}>FILTROS</span>
                            {activos.length > 0 && <button onClick={limpiarTodo} style={{ background: 'none', border: 'none', color: '#ff6666', fontSize: '0.65rem', cursor: 'pointer' }}>LIMPIAR</button>}
                        </div>

                        <SeccionFiltro titulo="Posición">
                            {FACETAS.POSICION.map(f => (
                                <Chip key={f.valor} activo={filtros.posicion === f.valor} count={f.videos} onClick={() => alternarFiltro('posicion', f.valor)}>
                                    {f.valor}
                                </Chip>
                            ))}
                        </SeccionFiltro>

                        <SeccionFiltro titulo="Tipo">
                            {FACETAS.TIPO.map(f => (
                                <Chip key={f.valor} activo={filtros.tipo === f.valor} count={f.videos} onClick={() => alternarFiltro('tipo', f.valor)}>
                                    {f.valor}
                                </Chip>
                            ))}
                        </SeccionFiltro>

                        <SeccionFiltro titulo="Modalidad">
                            {FACETAS.MODALIDAD.map(f => (
                                <Chip key={f.valor} activo={filtros.modalidad === f.valor} count={f.videos} onClick={() => alternarFiltro('modalidad', f.valor)} tono="green">
                                    {f.valor}
                                </Chip>
                            ))}
                        </SeccionFiltro>

                        <SeccionFiltro titulo="Autor">
                            {FACETAS.AUTORES.map(f => (
                                <Chip key={f.valor} activo={filtros.autor === f.valor} count={f.videos} onClick={() => alternarFiltro('autor', f.valor)}>
                                    {f.valor}
                                </Chip>
                            ))}
                        </SeccionFiltro>

                        <SeccionFiltro titulo="Etiquetas">
                            {etiquetasVisibles.map(f => (
                                <Chip key={f.valor} activo={filtros.etiqueta === f.valor} count={f.videos} onClick={() => alternarFiltro('etiqueta', f.valor)}>
                                    {f.valor}
                                </Chip>
                            ))}
                            {FACETAS.ETIQUETAS.length > 22 && (
                                <button onClick={() => setVerTodasEtiquetas(v => !v)} style={{ background: 'none', border: 'none', color: '#d4af37', fontSize: '0.68rem', cursor: 'pointer', textDecoration: 'underline' }}>
                                    {verTodasEtiquetas ? 'Ver menos' : `Ver todas (${FACETAS.ETIQUETAS.length})`}
                                </button>
                            )}
                        </SeccionFiltro>
                    </aside>
                )}

                {/* RESULTADOS */}
                <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexShrink: 0, gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ color: '#888', fontSize: '0.72rem' }}>
                            {totalResultados} {totalResultados === 1 ? 'resultado' : 'resultados'}
                            {dinamicos.length > 0 ? ` · ${dinamicos.length} de tus rutas` : ''}
                            {grupos.length > 0 ? ` · ${grupos.length} autores` : ''}
                            {grupos.length > gruposVisibles.length ? ` · mostrando ${gruposVisibles.length}` : ''}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {hayGruposGrandes && (
                                <button
                                    type="button"
                                    onClick={todosExpandidos ? contraerTodos : expandirTodos}
                                    style={{ background: 'none', border: 'none', color: '#d4af37', fontSize: '0.62rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                                >
                                    {todosExpandidos ? 'CONTRAER AUTORES' : 'EXPANDIR AUTORES'}
                                </button>
                            )}
                            {termino && <span style={{ color: '#555', fontSize: '0.68rem' }}>“{termino}”</span>}
                        </div>
                    </div>

                    <div ref={resultadosRef} onScroll={handleResultadosScroll} style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '4px', paddingBottom: '16px' }}>
                        {totalResultados === 0 && (
                            <div style={{ textAlign: 'center', marginTop: '50px', color: '#666' }}>
                                <div style={{ marginBottom: '8px', display: 'flex', justifyContent: 'center' }}><VaultIcon name="bookOpen" size={40} color="#d4af37" /></div>
                                <p style={{ color: '#999', margin: '0 0 6px' }}>No se encontraron técnicas</p>
                                <p style={{ fontSize: '0.8rem', color: '#555' }}>Prueba con otra palabra o quita algún filtro.</p>
                            </div>
                        )}

                        {dinamicos.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#d4af37', fontSize: '0.62rem', fontWeight: 800, letterSpacing: '0.8px', marginTop: '2px' }}>
                                <VaultIcon name="route" size={12} /> VIDEOS DE TUS RUTAS · {dinamicos.length}
                            </div>
                        )}

                        {dinamicos.map((video) => {
                            const visto = vistos.includes(video.id);
                            const esYoutube = video.fuente === 'youtube';
                            return (
                                <button
                                    key={`dinamico-${video.id}`}
                                    type="button"
                                    onClick={() => {
                                        persistirEstado();
                                        onSelectVideo({
                                            titulo: video.nombre,
                                            id: video.id,
                                            fuente: video.fuente,
                                            driveId: video.driveId,
                                            youtubeId: video.youtubeId
                                        });
                                    }}
                                    style={{
                                        textAlign: 'left', width: '100%', padding: '12px 14px',
                                        backgroundColor: '#0a0a0a', border: `1px solid ${visto ? '#2e5c2e' : 'rgba(212,175,55,0.28)'}`,
                                        borderRadius: '8px', cursor: 'pointer', display: 'flex', flexDirection: 'column',
                                        gap: '6px', flexShrink: 0
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                                        <span style={{ color: visto ? '#4CAF50' : '#d4af37', fontWeight: 'bold', fontSize: esMovil ? '0.88rem' : '0.95rem', lineHeight: 1.3, display: 'flex', alignItems: 'center', gap: '5px' }}>
                                            {visto && <VaultIcon name="check" size={12} color="#4CAF50" />}
                                            <VaultIcon name={esYoutube ? 'youtube' : 'drive'} size={13} color={esYoutube ? '#ff6b6b' : '#8fa8ff'} />
                                            <span>{video.nombre}</span>
                                        </span>
                                        <span style={{ color: '#555', fontSize: '0.62rem', whiteSpace: 'nowrap', paddingTop: '3px' }}>{video.modalidad}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px', fontSize: '0.68rem', color: '#777' }}>
                                        <span style={{ color: '#d4af37', fontWeight: 600 }}>{video.autor}</span>
                                        <span style={{ opacity: 0.4 }}>•</span>
                                        <span style={{ color: '#bbb' }}>{video.cursoTitulo}</span>
                                        {video.duracion && <><span style={{ opacity: 0.4 }}>•</span><span>{video.duracion}</span></>}
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                        <span style={{ fontSize: '0.62rem', color: '#0a0a0a', backgroundColor: '#d4af37', borderRadius: '3px', padding: '2px 6px', fontWeight: 'bold' }}>{video.posicion}</span>
                                        <span style={{ fontSize: '0.62rem', color: '#d4af37', border: '1px solid #3a3320', borderRadius: '3px', padding: '2px 6px' }}>{video.tipo}</span>
                                        {(video.etiquetas || []).slice(0, 4).map((etiqueta) => (
                                            <span key={etiqueta} style={{ fontSize: '0.6rem', color: '#8a8a8a', border: '1px solid #262626', borderRadius: '3px', padding: '2px 6px' }}>{etiqueta}</span>
                                        ))}
                                    </div>
                                </button>
                            );
                        })}

                        {gruposVisibles.map((grupo) => {
                            const forzadoPorFiltro = Boolean(filtros.autor && grupo.autor === filtros.autor);
                            const expandido = estaExpandido(grupo);
                            const items = expandido ? grupo.items : grupo.items.slice(0, 2);
                            return (
                                <section
                                    key={grupo.autor}
                                    style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '8px',
                                        paddingTop: '5px',
                                        borderTop: '1px solid #151515'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', padding: '0 2px' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#d4af37', fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.3px' }}>
                                            <VaultIcon name="user" size={12} /> {grupo.autor}
                                            <span style={{ color: '#666', fontSize: '0.62rem', fontWeight: 500 }}>
                                                {grupo.items.length} video{grupo.items.length === 1 ? '' : 's'}
                                            </span>
                                        </span>
                                        {grupo.items.length > 2 && !forzadoPorFiltro && (
                                            <button
                                                type="button"
                                                onClick={() => toggleAutor(grupo.autor)}
                                                style={{ background: 'none', border: 'none', color: '#d4af37', cursor: 'pointer', fontSize: '0.62rem', fontWeight: 700, textDecoration: 'underline', padding: 0 }}
                                            >
                                                {expandido ? 'VER MENOS' : `VER TODOS (${grupo.items.length})`}
                                            </button>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                        {items.map((t) => renderTecnica(t))}
                                    </div>
                                </section>
                            );
                        })}

                        {grupos.length > gruposVisibles.length && (
                            <button
                                type="button"
                                onClick={() => setLimiteGrupos(l => l + 12)}
                                style={{ ...(styles?.btnOutline || {}), width: '100%', padding: '12px', borderColor: '#d4af37', color: '#d4af37', backgroundColor: '#0d0d0d', borderRadius: '8px', cursor: 'pointer', flexShrink: 0 }}
                            >
                                VER MÁS AUTORES ({grupos.length - gruposVisibles.length} restantes)
                            </button>
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
};

export default BusquedaPage;
