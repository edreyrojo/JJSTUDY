import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { db, auth } from '../firebase';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  writeBatch
} from 'firebase/firestore';
import Swal from 'sweetalert2';
import VaultIcon from './VaultIcon';
import { agregarAuditoriaAlBatch } from '../utils/auditoriaAccesos';
import {
  extraerDriveFolderId,
  listarVideosDeCarpeta,
  obtenerArchivoDrive
} from '../utils/driveVideo';
import { extraerDriveId } from '../utils/rutasAprendizaje';
import { CURSOS, FACETAS } from '../data/vaultIndex';
import { normalizar } from '../data/taxonomia';
import { useDialogA11y } from '../hooks/useDialogA11y';

const notify = (texto, icono = 'success') => Swal.fire({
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

const hoyIso = () => new Date().toISOString();

const normalizarOpcion = (valor = '') => String(valor).trim().toUpperCase();

const muestrearVideos = (videos = [], cantidad = 4) => {
  if (videos.length <= cantidad) return videos;
  const elegidos = [0, 1 / 3, 2 / 3, 1].map((factor) => (
    videos[Math.round((videos.length - 1) * factor)]
  ));
  const vistos = new Set();
  return elegidos.filter((video) => {
    if (!video || vistos.has(video.id)) return false;
    vistos.add(video.id);
    return true;
  });
};

const VideoThumb = ({ video }) => {
  const [error, setError] = useState(false);
  const miniatura = `https://drive.google.com/thumbnail?id=${encodeURIComponent(video.id)}&sz=w200`;
  return (
    <a
      href={`https://drive.google.com/file/d/${video.id}/view`}
      target="_blank"
      rel="noreferrer"
      style={s.thumbLink}
      title={`${video.nombre} · abrir en Drive`}
    >
      {error ? (
        <span style={s.thumbFallback}><VaultIcon name="play" size={14} color="#777" /></span>
      ) : (
        <img
          src={miniatura}
          alt=""
          loading="lazy"
          style={s.thumbImg}
          onError={() => setError(true)}
        />
      )}
    </a>
  );
};

const MultiSelect = ({ label, value, onChange, options, recientes = [], placeholder }) => {
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const termino = normalizar(texto);
  const yaSeleccionado = (opcion) => value.some((item) => normalizar(item) === normalizar(opcion));
  const recientesNormalizados = [...new Set(recientes.map(normalizarOpcion))];
  const base = [...new Set([...recientesNormalizados, ...options.map(normalizarOpcion)])];
  const coincidencias = base
    .filter((opcion) => !yaSeleccionado(opcion))
    .filter((opcion) => !termino || normalizar(opcion).includes(termino));
  const ordenadas = [...coincidencias].sort((a, b) => {
    const ia = recientesNormalizados.indexOf(a);
    const ib = recientesNormalizados.indexOf(b);
    const ra = ia === -1 ? 999 : ia;
    const rb = ib === -1 ? 999 : ib;
    return ra - rb || a.localeCompare(b, 'es');
  });
  const visibles = ordenadas.slice(0, 14);
  const mostrarGrupos = !texto.trim() && recientesNormalizados.some((opcion) => visibles.includes(opcion));
  const puedeCrear = Boolean(texto.trim())
    && !yaSeleccionado(texto)
    && !base.some((opcion) => normalizar(opcion) === termino);

  const agregar = (valor) => {
    const opcion = normalizarOpcion(valor);
    if (!opcion) return;
    if (!yaSeleccionado(opcion)) onChange([...value, opcion]);
    setTexto('');
    setAbierto(true);
  };

  const quitar = (opcion) => onChange(value.filter((item) => item !== opcion));

  return (
    <div style={s.field}>
      <span style={s.label}>{label}</span>
      <div
        style={s.multiBox}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setAbierto(false);
        }}
      >
        {value.map((opcion) => (
          <span key={opcion} style={s.chip}>
            {opcion}
            <button
              type="button"
              onClick={() => quitar(opcion)}
              style={s.chipX}
              aria-label={`Quitar ${opcion}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          value={texto}
          onFocus={() => setAbierto(true)}
          onChange={(event) => {
            setTexto(event.target.value);
            setAbierto(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ',') {
              event.preventDefault();
              agregar(texto);
            } else if (event.key === 'Backspace' && !texto && value.length > 0) {
              quitar(value[value.length - 1]);
            } else if (event.key === 'Escape') {
              setAbierto(false);
            }
          }}
          placeholder={value.length ? '' : placeholder}
          style={s.multiInput}
          role="combobox"
          aria-expanded={abierto}
          aria-autocomplete="list"
        />
        {abierto && (visibles.length > 0 || puedeCrear) && (
          <div style={s.multiList} role="listbox">
            {puedeCrear && (
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => agregar(texto)}
                style={s.multiOption}
              >
                Agregar «{normalizarOpcion(texto)}»
              </button>
            )}
            {visibles.map((opcion, index) => {
              const esReciente = recientesNormalizados.includes(opcion);
              const anteriorReciente = index > 0 && recientesNormalizados.includes(visibles[index - 1]);
              return (
                <React.Fragment key={opcion}>
                  {mostrarGrupos && esReciente && index === 0 && (
                    <div style={s.multiGroupLabel}>RECIENTES</div>
                  )}
                  {mostrarGrupos && !esReciente && anteriorReciente && (
                    <div style={s.multiGroupLabel}>TODOS</div>
                  )}
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => agregar(opcion)}
                    style={s.multiOption}
                  >
                    {opcion}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
      <small style={s.fieldHint}>Escribe o elige varias opciones de la lista.</small>
    </div>
  );
};

const totalVideosDeCurso = (curso) => (Array.isArray(curso?.volumenes) ? curso.volumenes : [])
  .reduce((total, volumen) => total + (Array.isArray(volumen?.partes) ? volumen.partes.length : 0), 0);

const primerVideoDeCurso = (curso) => {
  const volumenes = Array.isArray(curso?.volumenes) ? curso.volumenes : [];
  for (const volumen of volumenes) {
    if (Array.isArray(volumen?.partes) && volumen.partes.length > 0) {
      return volumen.partes[0].id || '';
    }
  }
  return '';
};

const fechaDeCurso = (curso, campo = 'creadoEn') => {
  const valor = campo === 'actualizadoEn'
    ? (curso?.actualizadoEn || curso?.creadoEn)
    : (curso?.creadoEn || curso?.actualizadoEn);
  const fecha = Date.parse(valor || '');
  return Number.isFinite(fecha) ? fecha : 0;
};

const formatearFechaCurso = (curso) => {
  const valor = curso?.creadoEn || curso?.actualizadoEn;
  const fecha = new Date(valor || '');
  if (Number.isNaN(fecha.getTime())) return 'Sin fecha';
  return fecha.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
};

// Devuelve los valores usados por los cursos más recientes (para ponerlos
// primero en los selectores de ejes y etiquetas).
const valoresRecientesDeCursos = (cursos = [], campo = 'ejes', limite = 8) => {
  const ordenados = [...cursos].sort(
    (a, b) => fechaDeCurso(b, 'actualizadoEn') - fechaDeCurso(a, 'actualizadoEn')
  );
  const vistos = new Set();
  const salida = [];
  for (const curso of ordenados) {
    const lista = Array.isArray(curso?.[campo]) ? curso[campo] : [];
    for (const valor of lista) {
      const opcion = normalizarOpcion(valor);
      if (!opcion || vistos.has(opcion)) continue;
      vistos.add(opcion);
      salida.push(opcion);
      if (salida.length >= limite) return salida;
    }
  }
  return salida;
};

// Distancia de edición simple para detectar errores como Josef/Jozef.
const distanciaLevenshtein = (a = '', b = '') => {
  const fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let anterior = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const actual = fila[j];
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, anterior + costo);
      anterior = actual;
    }
  }
  return fila[b.length];
};

const ImportarVaultPage = () => {
  const [links, setLinks] = useState('');
  const [escaneando, setEscaneando] = useState(false);
  const [carpetaRaiz, setCarpetaRaiz] = useState('');
  const [titulo, setTitulo] = useState('');
  const [autor, setAutor] = useState('');
  const [categoria, setCategoria] = useState('');
  const [ejes, setEjes] = useState([]);
  const [etiquetas, setEtiquetas] = useState([]);
  const [volumenNombre, setVolumenNombre] = useState('Contenido');
  const [mostrarVolumenes, setMostrarVolumenes] = useState(false);
  const [acceso, setAcceso] = useState('academia');
  const [academiaDestino, setAcademiaDestino] = useState('');
  const [academias, setAcademias] = useState([]);
  const [videos, setVideos] = useState([]);
  const [importando, setImportando] = useState(false);
  const [cursos, setCursos] = useState([]);
  const [busquedaCursos, setBusquedaCursos] = useState('');
  const [ordenCursos, setOrdenCursos] = useState('recientes');
  const [cursoEditando, setCursoEditando] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const editDialogRef = useDialogA11y(Boolean(cursoEditando), () => setCursoEditando(null));

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'cursosVault'),
      (snap) => setCursos(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (error) => {
        console.error('No se pudieron cargar los cursos importados:', error);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'academias'),
      (snap) => setAcademias(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (error) => console.error('No se pudieron cargar las academias:', error)
    );
    return () => unsub();
  }, []);

  const seleccionados = useMemo(
    () => videos.filter((video) => video.incluido),
    [videos]
  );

  const autoresExistentes = useMemo(() => {
    const valores = [
      ...(FACETAS.AUTORES || []).map((autorFaceta) => autorFaceta.valor),
      ...cursos.map((curso) => curso.autor)
    ].filter(Boolean);
    return [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'es'));
  }, [cursos]);

  const categoriasExistentes = useMemo(() => {
    const valores = [
      ...CURSOS.map((curso) => curso.categoria),
      ...cursos.map((curso) => curso.categoria)
    ].map((valor) => String(valor || '').trim()).filter(Boolean);
    return [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'es'));
  }, [cursos]);

  const ejesDisponibles = useMemo(() => {
    const valores = [
      ...CURSOS.flatMap((curso) => (Array.isArray(curso.ejes) ? curso.ejes : [])),
      ...cursos.flatMap((curso) => (Array.isArray(curso.ejes) ? curso.ejes : []))
    ].map(normalizarOpcion).filter(Boolean);
    return [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'es'));
  }, [cursos]);

  const etiquetasDisponibles = useMemo(() => {
    const valores = [
      ...(FACETAS.ETIQUETAS || []).map((etiqueta) => etiqueta.valor),
      ...cursos.flatMap((curso) => (Array.isArray(curso.tags) ? curso.tags : []))
    ].map(normalizarOpcion).filter(Boolean);
    return [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'es'));
  }, [cursos]);

  const recientesEjes = useMemo(
    () => valoresRecientesDeCursos(cursos, 'ejes'),
    [cursos]
  );
  const recientesEtiquetas = useMemo(
    () => valoresRecientesDeCursos(cursos, 'tags'),
    [cursos]
  );

  const totalVideosImportados = useMemo(
    () => cursos.reduce((total, curso) => total + totalVideosDeCurso(curso), 0),
    [cursos]
  );

  const cursosVista = useMemo(() => {
    const texto = normalizar(busquedaCursos);
    const filtrados = texto
      ? cursos.filter((curso) => normalizar([
          curso.titulo,
          curso.autor,
          ...(Array.isArray(curso.tags) ? curso.tags : []),
          ...(Array.isArray(curso.ejes) ? curso.ejes : [])
        ].filter(Boolean).join(' ')).includes(texto))
      : cursos;

    const ordenados = [...filtrados];
    switch (ordenCursos) {
      case 'antiguos':
        return ordenados.sort((a, b) => fechaDeCurso(a) - fechaDeCurso(b));
      case 'actualizados':
        return ordenados.sort((a, b) => fechaDeCurso(b, 'actualizadoEn') - fechaDeCurso(a, 'actualizadoEn'));
      case 'alfabetico':
        return ordenados.sort((a, b) => String(a.titulo || '').localeCompare(String(b.titulo || ''), 'es'));
      case 'alfabetico-desc':
        return ordenados.sort((a, b) => String(b.titulo || '').localeCompare(String(a.titulo || ''), 'es'));
      case 'videos-desc':
        return ordenados.sort((a, b) => totalVideosDeCurso(b) - totalVideosDeCurso(a));
      case 'videos-asc':
        return ordenados.sort((a, b) => totalVideosDeCurso(a) - totalVideosDeCurso(b));
      case 'autor':
        return ordenados.sort((a, b) => (
          String(a.autor || '').localeCompare(String(b.autor || ''), 'es')
          || String(a.titulo || '').localeCompare(String(b.titulo || ''), 'es')
        ));
      case 'recientes':
      default:
        return ordenados.sort((a, b) => fechaDeCurso(b) - fechaDeCurso(a));
    }
  }, [cursos, busquedaCursos, ordenCursos]);

  const resolverCategoria = (texto) => {
    const limpio = String(texto || '').trim();
    if (!limpio) return '';
    const norm = normalizar(limpio);
    const exacta = categoriasExistentes.find((nombre) => normalizar(nombre) === norm);
    return exacta || limpio;
  };

  const resolverAutor = async (texto, { preguntar = true } = {}) => {
    const limpio = String(texto || '').trim() || 'La Fortuna';
    const norm = normalizar(limpio);
    const exacto = autoresExistentes.find((nombre) => normalizar(nombre) === norm);
    if (exacto) return exacto;

    const cercano = autoresExistentes.find((nombre) => {
      const candidato = normalizar(nombre);
      return candidato.length >= 4
        && norm.length >= 4
        && distanciaLevenshtein(candidato, norm) <= 2;
    });
    if (!cercano) return limpio;
    // En el editor no abrimos un diálogo encima del modal: si el nombre es
    // muy parecido a uno existente, lo integramos automáticamente.
    if (!preguntar) return cercano;

    const res = await Swal.fire({
      title: '¿Usar el autor existente?',
      html: `Escribiste <b>${limpio}</b>, pero ya existe <b>${cercano}</b>.<br/>¿Quieres integrarlo con ese autor?`,
      icon: 'question',
      showCancelButton: true,
      background: '#0a0a0a',
      color: '#fff',
      confirmButtonColor: '#d4af37',
      cancelButtonColor: '#333',
      confirmButtonText: 'Usar existente',
      cancelButtonText: 'Mantener mi texto'
    });
    return res.isConfirmed ? cercano : limpio;
  };

  const volumenesDetectados = useMemo(() => {
    const grupos = new Map();
    seleccionados.forEach((video) => {
      const nombre = (video.carpeta && video.carpeta !== carpetaRaiz)
        ? video.carpeta
        : (volumenNombre.trim() || 'Contenido');
      if (!grupos.has(nombre)) grupos.set(nombre, []);
      grupos.get(nombre).push(video);
    });
    return [...grupos.entries()];
  }, [seleccionados, volumenNombre, carpetaRaiz]);

  const actualizarVideo = (id, cambios) => {
    setVideos((prev) => prev.map((video) => (
      video.id === id ? { ...video, ...cambios } : video
    )));
  };

  const escanear = async () => {
    const lineas = links.split(/\r?\n/).map((linea) => linea.trim()).filter(Boolean);
    if (lineas.length === 0) {
      return notify('Pega al menos un enlace de carpeta o de video de Drive.', 'error');
    }

    setEscaneando(true);
    const encontrados = [];
    const errores = [];
    let carpetaPrincipal = '';

    try {
      for (const linea of lineas) {
        try {
          const carpetaId = extraerDriveFolderId(linea);
          if (carpetaId) {
            const { carpeta, videos: videosCarpeta } = await listarVideosDeCarpeta(carpetaId);
            if (!carpetaPrincipal) carpetaPrincipal = carpeta;
            encontrados.push(...videosCarpeta);
            continue;
          }

          const archivoId = extraerDriveId(linea)
            || (/^[A-Za-z0-9_-]{10,}$/.test(linea) ? linea : '');
          if (archivoId) {
            const archivo = await obtenerArchivoDrive(archivoId);
            encontrados.push({ ...archivo, carpeta: '' });
            continue;
          }

          errores.push(linea);
        } catch (error) {
          errores.push(`${linea} → ${error.message}`);
        }
      }

      const unicos = new Map();
      encontrados.forEach((video) => {
        if (video?.id && !unicos.has(video.id)) {
          unicos.set(video.id, { ...video, incluido: true });
        }
      });
      const lista = [...unicos.values()].sort((a, b) => (
        (a.carpeta || '').localeCompare(b.carpeta || '', 'es', { numeric: true })
        || a.nombre.localeCompare(b.nombre, 'es', { numeric: true })
      ));

      setVideos(lista);
      setCarpetaRaiz(carpetaPrincipal);
      const subcarpetas = new Set(
        lista.map((video) => video.carpeta).filter((carpeta) => carpeta && carpeta !== carpetaPrincipal)
      );
      setMostrarVolumenes(subcarpetas.size > 0);
      if (!titulo && carpetaPrincipal) setTitulo(carpetaPrincipal);
      if (!autor) setAutor('La Fortuna');
      if (lista.length === 0) {
        notify('No se encontraron videos en esos enlaces.', 'error');
      } else {
        notify(`${lista.length} video(s) encontrados`);
      }
      if (errores.length > 0) {
        console.warn('Enlaces no procesados:', errores);
        notify(
          `${errores.length} enlace(s) no se pudieron leer. Revisa que la carpeta sea pública ("Cualquier persona con el enlace").`,
          'error'
        );
      }
    } finally {
      setEscaneando(false);
    }
  };

  const importar = async () => {
    const nombreCurso = titulo.trim();
    if (!nombreCurso) return notify('Escribe el título del curso.', 'error');
    if (seleccionados.length === 0) return notify('Selecciona al menos un video.', 'error');

    const grupos = new Map();
    seleccionados.forEach((video) => {
      const nombre = (video.carpeta && video.carpeta !== carpetaRaiz)
        ? video.carpeta
        : (volumenNombre.trim() || 'Contenido');
      if (!grupos.has(nombre)) grupos.set(nombre, []);
      grupos.get(nombre).push(video);
    });

    const volumenes = [...grupos.entries()].map(([nombre, lista], indice) => ({
      id: `V${indice + 1}`,
      nombre,
      partes: lista.map((video) => ({
        id: video.id,
        nombre: video.nombre,
        duracion: video.duracion || '',
        subcategoria: ''
      }))
    }));

    const autorFinal = await resolverAutor(autor);
    const categoriaFinal = resolverCategoria(categoria);
    setImportando(true);
    try {
      const cursoRef = doc(collection(db, 'cursosVault'));
      const batch = writeBatch(db);
      batch.set(cursoRef, {
        titulo: nombreCurso,
        autor: autorFinal,
        categoria: categoriaFinal,
        ejes,
        tags: etiquetas,
        acceso: acceso === 'todos' ? 'todos' : 'academia',
        origen: carpetaRaiz ? 'drive-carpeta' : 'drive-enlaces',
        mostrarVolumenes: volumenes.length > 1 ? true : mostrarVolumenes,
        volumenes,
        creadoPor: auth.currentUser?.uid || '',
        creadoEn: hoyIso(),
        actualizadoEn: hoyIso()
      });

      if (acceso === 'academia' && academiaDestino) {
        batch.update(doc(db, 'academias', academiaDestino), {
          cursos_liberados: arrayUnion(cursoRef.id),
          ultimaActualizacion: hoyIso()
        });
      }

      const academiaInfo = academias.find((aca) => aca.id === academiaDestino);
      agregarAuditoriaAlBatch(batch, {
        accion: 'importar',
        origen: 'importar',
        cursos: [{ id: cursoRef.id, titulo: nombreCurso }],
        destinos: acceso === 'academia' && academiaDestino
          ? [{
            tipo: 'academia',
            id: academiaDestino,
            nombre: academiaInfo?.nombreAcademia || academiaInfo?.nombre || 'Academia'
          }]
          : [],
        extra: { global: acceso === 'todos' }
      });

      await batch.commit();

      notify(
        academiaDestino && acceso === 'academia'
          ? 'Curso agregado y liberado a la academia'
          : 'Curso agregado al Vault'
      );
      setLinks('');
      setVideos([]);
      setCarpetaRaiz('');
      setTitulo('');
      // La categoría se mantiene para importar varias carpetas seguidas
      // dentro de la misma categoría (por ejemplo Beginner > Foundation 1-5).
      setEjes([]);
      setEtiquetas([]);
      setVolumenNombre('Contenido');
      setMostrarVolumenes(false);
      setAcceso('academia');
      setAcademiaDestino('');
      setCategoria(categoriaFinal);
      // Autor y categoría se conservan para importar varias carpetas
      // seguidas del mismo instructor (por ejemplo Foundation 1-5).
    } catch (error) {
      console.error(error);
      notify(
        error?.code === 'permission-denied'
          ? 'No tienes permiso para importar cursos.'
          : `No se pudo importar: ${error.message}`,
        'error'
      );
    } finally {
      setImportando(false);
    }
  };

  const abrirEditor = (curso) => {
    setCursoEditando(curso);
    setEditDraft({
      titulo: curso.titulo || '',
      autor: curso.autor || '',
      categoria: curso.categoria || '',
      acceso: curso.acceso === 'todos' ? 'todos' : 'academia',
      ejes: Array.isArray(curso.ejes) ? [...curso.ejes] : [],
      etiquetas: Array.isArray(curso.tags) ? [...curso.tags] : [],
      mostrarVolumenes: curso.mostrarVolumenes === true,
      volumenes: (curso.volumenes || []).map((volumen) => ({
        id: volumen.id || '',
        nombre: volumen.nombre || '',
        partes: (volumen.partes || []).map((parte) => ({ ...parte }))
      }))
    });
  };

  const actualizarEdit = (campo, valor) => {
    setEditDraft((prev) => (prev ? { ...prev, [campo]: valor } : prev));
  };

  const actualizarVolumen = (indice, valor) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      const volumenes = prev.volumenes.map((volumen, i) => (
        i === indice ? { ...volumen, nombre: valor } : volumen
      ));
      return { ...prev, volumenes };
    });
  };

  const actualizarParte = (indiceVolumen, indiceParte, valor) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      const volumenes = prev.volumenes.map((volumen, i) => {
        if (i !== indiceVolumen) return volumen;
        return {
          ...volumen,
          partes: volumen.partes.map((parte, j) => (
            j === indiceParte ? { ...parte, nombre: valor } : parte
          ))
        };
      });
      return { ...prev, volumenes };
    });
  };

  const guardarEdicion = async () => {
    if (!cursoEditando || !editDraft) return;
    const tituloFinal = editDraft.titulo.trim();
    if (!tituloFinal) return notify('Escribe el título del curso.', 'error');

    const volumenes = editDraft.volumenes
      .map((volumen, indice) => ({
        ...volumen,
        id: volumen.id || `V${indice + 1}`,
        nombre: (volumen.nombre || '').trim() || `Volumen ${indice + 1}`,
        partes: volumen.partes
          .filter((parte) => parte.id)
          .map((parte) => ({
            ...parte,
            nombre: (parte.nombre || '').trim() || 'Video sin título'
          }))
      }))
      .filter((volumen) => volumen.partes.length > 0);

    if (volumenes.length === 0) return notify('El curso debe tener al menos un video.', 'error');

    setGuardandoEdicion(true);
    try {
      // En el editor no abrimos otra alerta encima del modal: los nombres
      // muy parecidos se integran al autor existente para no duplicarlo.
      const autorFinal = await resolverAutor(editDraft.autor, { preguntar: false });
      const accesoAnterior = cursoEditando.acceso === 'todos' ? 'todos' : 'academia';
      const accesoNuevo = editDraft.acceso === 'todos' ? 'todos' : 'academia';
      const batch = writeBatch(db);
      batch.update(doc(db, 'cursosVault', cursoEditando.id), {
        titulo: tituloFinal,
        autor: autorFinal,
        categoria: resolverCategoria(editDraft.categoria),
        acceso: accesoNuevo,
        ejes: editDraft.ejes,
        tags: editDraft.etiquetas,
        mostrarVolumenes: volumenes.length > 1 ? true : editDraft.mostrarVolumenes,
        volumenes,
        actualizadoEn: hoyIso()
      });
      if (accesoNuevo !== accesoAnterior) {
        agregarAuditoriaAlBatch(batch, {
          accion: accesoNuevo === 'todos' ? 'global' : 'quitar-global',
          origen: 'importar',
          cursos: [{ id: cursoEditando.id, titulo: tituloFinal }],
          destinos: []
        });
      }
      await batch.commit();
      notify('Curso actualizado');
      setCursoEditando(null);
      setEditDraft(null);
    } catch (error) {
      notify(`No se pudo actualizar: ${error.message}`, 'error');
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const eliminarCurso = async (curso) => {
    const res = await Swal.fire({
      title: '¿Eliminar curso?',
      text: `${curso.titulo} dejará de aparecer en el Vault. Los videos seguirán en Drive.`,
      icon: 'warning',
      showCancelButton: true,
      background: '#0a0a0a',
      color: '#fff',
      confirmButtonColor: '#ff6b6b',
      cancelButtonColor: '#333',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    });
    if (!res.isConfirmed) return;
    try {
      await deleteDoc(doc(db, 'cursosVault', curso.id));
      notify('Curso eliminado');
    } catch (error) {
      notify(`No se pudo eliminar: ${error.message}`, 'error');
    }
  };

  return (
    <div style={s.root}>
      <style>{`
        .swal2-container { z-index: 20000 !important; }
      `}</style>
      <div style={s.header}>
        <div>
          <h2 style={s.title}><VaultIcon name="bookOpen" size={20} /> Importar instruccionales</h2>
          <p style={s.subtitle}>
            Pega una carpeta pública de Google Drive o varios enlaces de videos.
            La app lee los nombres y la duración automáticamente.
          </p>
        </div>
        <span style={s.counter}>{cursos.length} curso(s) importado(s)</span>
      </div>

      <div style={s.layout}>
        <section style={s.panel}>
          <h3 style={s.panelTitle}><VaultIcon name="link" size={15} /> 1. Enlaces de Drive</h3>
          <p style={s.help}>
            Un enlace por línea. Ejemplos: carpeta <code>/drive/folders/...</code> o video
            <code> /file/d/...</code>. La carpeta debe estar compartida como
            <strong> “Cualquier persona con el enlace”</strong>.
          </p>
          <textarea
            value={links}
            onChange={(event) => setLinks(event.target.value)}
            placeholder={'https://drive.google.com/drive/folders/ABC123...\nhttps://drive.google.com/file/d/XYZ789.../view'}
            rows={5}
            style={s.textarea}
          />
          <div style={s.actions}>
            <button type="button" onClick={escanear} disabled={escaneando} style={s.goldBtn}>
              <VaultIcon name={escaneando ? 'clock' : 'search'} size={13} />
              {escaneando ? 'ESCANEANDO...' : 'ESCANEAR DRIVE'}
            </button>
            {videos.length > 0 && (
              <span style={s.meta}>{videos.length} video(s) · {seleccionados.length} seleccionado(s)</span>
            )}
          </div>

          {videos.length > 0 && (
            <>
              <div style={s.separator} />
              <h3 style={s.panelTitle}><VaultIcon name="bookOpen" size={15} /> 2. Datos del curso</h3>
              <div style={s.formGrid}>
                <label style={s.field}>
                  <span style={s.label}>TÍTULO DEL CURSO</span>
                  <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Seminario de defensa personal" style={s.input} />
                </label>
                <label style={s.field}>
                  <span style={s.label}>AUTOR / ACADEMIA</span>
                  <input
                    list="autores-vault"
                    value={autor}
                    onChange={(e) => setAutor(e.target.value)}
                    placeholder="Escribe o elige un autor"
                    autoComplete="off"
                    style={s.input}
                  />
                  <small style={s.fieldHint}>Elige uno existente para no crear un autor duplicado.</small>
                </label>
                <label style={s.field}>
                  <span style={s.label}>CATEGORÍA / COLECCIÓN (OPCIONAL)</span>
                  <input
                    list="categorias-vault"
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                    placeholder="Beginner, Advanced..."
                    autoComplete="off"
                    style={s.input}
                  />
                  <small style={s.fieldHint}>Agrupa varios cursos bajo una categoría en el mapa.</small>
                </label>
                <label style={s.field}>
                  <span style={s.label}>VOLUMEN (SI ES UNA SOLA CARPETA)</span>
                  <input value={volumenNombre} onChange={(e) => setVolumenNombre(e.target.value)} placeholder="Contenido" style={s.input} />
                </label>
                <label style={s.checkField}>
                  <input
                    type="checkbox"
                    checked={mostrarVolumenes}
                    onChange={(e) => setMostrarVolumenes(e.target.checked)}
                  />
                  <span>Mostrar volumen/carpeta en el mapa</span>
                </label>
                <label style={s.field}>
                  <span style={s.label}>ACCESO</span>
                  <select value={acceso} onChange={(e) => setAcceso(e.target.value)} style={s.input}>
                    <option value="academia">Liberar por academia (manual)</option>
                    <option value="todos">Visible para todos los validados</option>
                  </select>
                </label>
                {acceso === 'academia' && (
                  <label style={s.field}>
                    <span style={s.label}>LIBERAR A ACADEMIA (OPCIONAL)</span>
                    <select value={academiaDestino} onChange={(e) => setAcademiaDestino(e.target.value)} style={s.input}>
                      <option value="">Liberar después</option>
                      {academias.map((aca) => (
                        <option key={aca.id} value={aca.id}>
                          {aca.nombreAcademia || aca.nombre || 'Academia'}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <MultiSelect
                  label="EJES"
                  value={ejes}
                  onChange={setEjes}
                  options={ejesDisponibles}
                  recientes={recientesEjes}
                  placeholder="NO GI, ESCAPES..."
                />
                <MultiSelect
                  label="ETIQUETAS"
                  value={etiquetas}
                  onChange={setEtiquetas}
                  options={etiquetasDisponibles}
                  recientes={recientesEtiquetas}
                  placeholder="SEMINARIO, DEFENSA PERSONAL..."
                />
              </div>
              <p style={s.help}>
                {acceso === 'academia'
                  ? 'Puedes liberarlo ahora a una academia o después en Estructuras → Contenido (también por sede).'
                  : 'Todos los usuarios validados podrán abrirlo desde el Mapa y la Búsqueda.'}
                {' '}Si hay varias subcarpetas, sus volúmenes se muestran siempre para separar el contenido.
              </p>
              <div style={s.importBar}>
                <span style={s.meta}>
                  {seleccionados.length} de {videos.length} video(s) seleccionados
                </span>
                <button
                  type="button"
                  onClick={importar}
                  disabled={importando || seleccionados.length === 0}
                  style={s.goldBtn}
                >
                  <VaultIcon name={importando ? 'clock' : 'check'} size={13} />
                  {importando ? 'IMPORTANDO...' : `IMPORTAR ${seleccionados.length} VIDEO(S)`}
                </button>
              </div>
            </>
          )}
        </section>

        <section style={s.panel}>
          <h3 style={s.panelTitle}><VaultIcon name="drive" size={15} /> 3. Videos detectados</h3>
          {videos.length === 0 ? (
            <div style={s.empty}>
              <VaultIcon name="folder" size={34} color="#d4af37" />
              <p>Escanea una carpeta o pega enlaces para ver los videos aquí.</p>
            </div>
          ) : (
            <>
              {volumenesDetectados.map(([nombre, lista]) => (
                <div key={nombre} style={s.volume}>
                  <div style={s.volumeHead}>
                    <strong>{nombre}</strong>
                    <span>{lista.length} video(s)</span>
                  </div>
                  <div style={s.thumbStrip}>
                    {muestrearVideos(lista).map((video) => (
                      <VideoThumb key={video.id} video={video} />
                    ))}
                    {lista.length > 4 && (
                      <span style={s.thumbMore}>+{lista.length - 4}</span>
                    )}
                  </div>
                  <p style={s.thumbHint}>Muestra de miniaturas para identificar GI / NO GI y el tipo de contenido.</p>
                  {lista.map((video) => (
                    <div key={video.id} style={s.videoRow}>
                      <input
                        type="checkbox"
                        checked={video.incluido}
                        onChange={(e) => actualizarVideo(video.id, { incluido: e.target.checked })}
                        aria-label={`Incluir ${video.nombre}`}
                      />
                      <input
                        value={video.nombre}
                        onChange={(e) => actualizarVideo(video.id, { nombre: e.target.value })}
                        style={s.videoName}
                        aria-label="Nombre del video"
                      />
                      <span style={s.videoTime}>{video.duracion || '—'}</span>
                    </div>
                  ))}
                </div>
              ))}
              <p style={s.help}>
                Revisa y ajusta los nombres aquí. La importación se confirma desde
                el panel izquierdo.
              </p>
            </>
          )}
        </section>
      </div>

      <section style={{ ...s.panel, marginTop: '12px' }}>
        <div style={s.listHead}>
          <h3 style={s.panelTitle}><VaultIcon name="bookOpen" size={15} /> Cursos importados</h3>
          <span style={s.meta}>{cursos.length} cursos · {totalVideosImportados} videos</span>
        </div>

        <div style={s.courseToolbar}>
          <div style={s.searchBoxSmall}>
            <VaultIcon name="search" size={13} color="#777" />
            <input
              value={busquedaCursos}
              onChange={(event) => setBusquedaCursos(event.target.value)}
              placeholder="Buscar por título, autor o etiqueta..."
              aria-label="Buscar cursos importados"
              style={s.searchInput}
            />
          </div>
          <select
            value={ordenCursos}
            onChange={(event) => setOrdenCursos(event.target.value)}
            style={s.sortSelect}
            aria-label="Ordenar cursos importados"
          >
            <option value="recientes">Más recientes</option>
            <option value="antiguos">Más antiguos</option>
            <option value="actualizados">Actualizados recientemente</option>
            <option value="alfabetico">Título A-Z</option>
            <option value="alfabetico-desc">Título Z-A</option>
            <option value="videos-desc">Más videos</option>
            <option value="videos-asc">Menos videos</option>
            <option value="autor">Autor A-Z</option>
          </select>
        </div>

        {cursos.length === 0 && <p style={s.help}>Aún no has importado cursos.</p>}
        {cursos.length > 0 && cursosVista.length === 0 && (
          <p style={s.help}>No hay cursos que coincidan con esa búsqueda.</p>
        )}

        <div style={s.courseGrid}>
          {cursosVista.map((curso) => {
            const videoId = primerVideoDeCurso(curso);
            const totalVideos = totalVideosDeCurso(curso);
            return (
              <article key={curso.id} style={s.courseCard}>
                <div style={s.courseThumb}>
                  <VaultIcon name="bookOpen" size={28} color="#d4af37" />
                  {videoId && (
                    <img
                      src={`https://drive.google.com/thumbnail?id=${videoId}&sz=w400`}
                      alt=""
                      loading="lazy"
                      style={s.courseThumbImg}
                      onError={(event) => { event.currentTarget.style.display = 'none'; }}
                    />
                  )}
                  <span style={curso.acceso === 'todos' ? s.badgeTodos : s.badgeAcademia}>
                    {curso.acceso === 'todos' ? 'TODOS' : 'ACADEMIA'}
                  </span>
                </div>
                <div style={s.courseCardBody}>
                  <strong style={s.courseCardTitle}>{curso.titulo}</strong>
                  <small style={s.courseCardAuthor}>{curso.autor || 'Sin autor'}</small>
                  <div style={s.courseCardMeta}>
                    <span><VaultIcon name="play" size={11} /> {totalVideos} videos</span>
                    <span><VaultIcon name="clock" size={11} /> {formatearFechaCurso(curso)}</span>
                  </div>
                  <div style={s.courseCardActions}>
                    <button type="button" onClick={() => abrirEditor(curso)} style={s.cardEditBtn} title="Editar curso">
                      <VaultIcon name="edit" size={12} /> EDITAR
                    </button>
                    <button type="button" onClick={() => eliminarCurso(curso)} style={s.cardDeleteBtn} title="Eliminar curso">
                      <VaultIcon name="trash" size={13} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <p style={s.help}>
          Los cursos importados aparecen en el Mapa y la Búsqueda. Si eliges
          “Liberable por academia”, adminístralos en Estructuras → Contenido.
        </p>
      </section>

      {cursoEditando && editDraft && createPortal(
        <div style={s.modalOverlay}>
          <div
            ref={editDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Editar curso"
            style={s.modal}
          >
            <div style={s.modalHead}>
              <h3 style={s.modalTitle}>Editar curso</h3>
              <button type="button" onClick={() => setCursoEditando(null)} style={s.secondaryBtn}>
                CERRAR
              </button>
            </div>

            <div style={s.modalBody}>
              <div style={s.formGrid}>
                <label style={s.field}>
                  <span style={s.label}>TÍTULO DEL CURSO</span>
                  <input
                    value={editDraft.titulo}
                    onChange={(e) => actualizarEdit('titulo', e.target.value)}
                    style={s.input}
                  />
                </label>
                <label style={s.field}>
                  <span style={s.label}>AUTOR / ACADEMIA</span>
                  <input
                    list="autores-vault"
                    value={editDraft.autor}
                    onChange={(e) => actualizarEdit('autor', e.target.value)}
                    autoComplete="off"
                    style={s.input}
                  />
                </label>
                <label style={s.field}>
                  <span style={s.label}>CATEGORÍA / COLECCIÓN</span>
                  <input
                    list="categorias-vault"
                    value={editDraft.categoria}
                    onChange={(e) => actualizarEdit('categoria', e.target.value)}
                    placeholder="Beginner, Advanced..."
                    autoComplete="off"
                    style={s.input}
                  />
                  <small style={s.fieldHint}>Autor › Categoría › Curso en el mapa.</small>
                </label>
                <label style={s.field}>
                  <span style={s.label}>ACCESO</span>
                  <select
                    value={editDraft.acceso}
                    onChange={(e) => actualizarEdit('acceso', e.target.value)}
                    style={s.input}
                  >
                    <option value="academia">Liberable por academia</option>
                    <option value="todos">Visible para todos los validados</option>
                  </select>
                </label>
                <MultiSelect
                  label="EJES"
                  value={editDraft.ejes}
                  onChange={(valor) => actualizarEdit('ejes', valor)}
                  options={ejesDisponibles}
                  recientes={recientesEjes}
                  placeholder="NO GI, ESCAPES..."
                />
                <MultiSelect
                  label="ETIQUETAS"
                  value={editDraft.etiquetas}
                  onChange={(valor) => actualizarEdit('etiquetas', valor)}
                  options={etiquetasDisponibles}
                  recientes={recientesEtiquetas}
                  placeholder="SEMINARIO, DEFENSA PERSONAL..."
                />
                <label style={s.checkField}>
                  <input
                    type="checkbox"
                    checked={editDraft.volumenes.length > 1 || editDraft.mostrarVolumenes}
                    disabled={editDraft.volumenes.length > 1}
                    onChange={(e) => actualizarEdit('mostrarVolumenes', e.target.checked)}
                  />
                  <span>Mostrar volumen/carpeta en el mapa</span>
                </label>
              </div>

              <div style={s.editVolumes}>
                {editDraft.volumenes.map((volumen, vi) => (
                  <div key={volumen.id || vi} style={s.editVolume}>
                    <input
                      value={volumen.nombre}
                      onChange={(e) => actualizarVolumen(vi, e.target.value)}
                      style={{ ...s.input, fontWeight: 700, color: '#d4af37' }}
                      aria-label={`Nombre del volumen ${vi + 1}`}
                    />
                    {volumen.partes.map((parte, pi) => (
                      <div key={parte.id || pi} style={s.editVideoRow}>
                        <input
                          value={parte.nombre}
                          onChange={(e) => actualizarParte(vi, pi, e.target.value)}
                          style={s.input}
                          aria-label={`Nombre del video ${pi + 1}`}
                        />
                        <span style={s.videoTime}>{parte.duracion || '—'}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              <p style={s.help}>
                Corrige títulos, nombres de videos, autor, acceso y etiquetas.
                Los archivos siguen en Drive; aquí no se agregan ni se borran videos.
              </p>
            </div>

            <div style={s.modalActions}>
              <button type="button" onClick={() => setCursoEditando(null)} style={s.secondaryBtn}>
                CANCELAR
              </button>
              <button type="button" onClick={guardarEdicion} disabled={guardandoEdicion} style={s.goldBtn}>
                <VaultIcon name={guardandoEdicion ? 'clock' : 'check'} size={13} />
                {guardandoEdicion ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <datalist id="autores-vault">
        {autoresExistentes.map((nombre) => <option key={nombre} value={nombre} />)}
      </datalist>
      <datalist id="categorias-vault">
        {categoriasExistentes.map((nombre) => <option key={nombre} value={nombre} />)}
      </datalist>
    </div>
  );
};

const s = {
  root: { display: 'flex', flexDirection: 'column', gap: '12px' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' },
  title: { margin: 0, color: '#d4af37', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' },
  subtitle: { margin: '4px 0 0', color: '#777', fontSize: '0.7rem', lineHeight: 1.45, maxWidth: '720px' },
  counter: { border: '1px solid rgba(212,175,55,0.35)', color: '#d4af37', borderRadius: '999px', padding: '6px 12px', fontSize: '0.62rem', fontWeight: 800 },
  layout: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 330px), 1fr))', gap: '12px', alignItems: 'start' },
  panel: { background: '#0a0a0a', border: '1px solid #1f1f1f', borderRadius: '10px', padding: '12px' },
  panelTitle: { margin: '0 0 8px', color: '#e5e5e5', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '6px' },
  help: { margin: '4px 0 8px', color: '#777', fontSize: '0.65rem', lineHeight: 1.45 },
  textarea: { width: '100%', minHeight: '110px', background: '#000', border: '1px solid #333', color: '#fff', borderRadius: '6px', padding: '9px', fontSize: '0.72rem', lineHeight: 1.45, outline: 'none', resize: 'vertical', boxSizing: 'border-box' },
  actions: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '9px' },
  importBar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #222' },
  goldBtn: { display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#d4af37', color: '#000', border: 'none', borderRadius: '7px', padding: '9px 12px', fontSize: '0.64rem', fontWeight: 800, cursor: 'pointer' },
  secondaryBtn: { display: 'inline-flex', alignItems: 'center', gap: '5px', background: 'transparent', border: '1px solid #333', color: '#ccc', borderRadius: '7px', padding: '8px 10px', fontSize: '0.62rem', fontWeight: 700, cursor: 'pointer' },
  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10050, padding: '16px', boxSizing: 'border-box' },
  modal: { width: '100%', maxWidth: '760px', maxHeight: '88vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#0a0a0a', border: '1px solid #d4af37', borderRadius: '12px', padding: '16px', boxSizing: 'border-box', outline: 'none' },
  modalHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px', flexShrink: 0 },
  modalTitle: { margin: 0, color: '#d4af37', fontSize: '0.95rem' },
  modalBody: { display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', paddingRight: '4px', paddingBottom: '4px' },
  modalActions: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px', flexWrap: 'wrap', flexShrink: 0, background: '#0a0a0a', paddingTop: '10px', borderTop: '1px solid #222' },
  editVolumes: { display: 'flex', flexDirection: 'column', gap: '9px', marginTop: '10px' },
  editVolume: { background: '#070707', border: '1px solid #222', borderRadius: '8px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '5px' },
  editVideoRow: { display: 'flex', alignItems: 'center', gap: '7px' },
  meta: { color: '#777', fontSize: '0.62rem' },
  separator: { height: '1px', background: '#1e1e1e', margin: '13px 0' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' },
  field: { display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 },
  label: { color: '#888', fontSize: '0.56rem', fontWeight: 700, letterSpacing: '0.5px' },
  fieldHint: { color: '#666', fontSize: '0.55rem', lineHeight: 1.3 },
  checkField: { display: 'flex', alignItems: 'center', gap: '6px', color: '#ccc', fontSize: '0.63rem', paddingTop: '14px' },
  input: { width: '100%', background: '#000', border: '1px solid #333', color: '#fff', borderRadius: '6px', padding: '8px', fontSize: '0.72rem', outline: 'none', boxSizing: 'border-box' },
  multiBox: { position: 'relative', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px', minHeight: '36px', background: '#000', border: '1px solid #333', borderRadius: '6px', padding: '4px 6px', boxSizing: 'border-box' },
  multiInput: { flex: '1 1 80px', minWidth: '70px', background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '0.7rem', padding: '3px 1px' },
  chip: { display: 'inline-flex', alignItems: 'center', gap: '3px', background: 'rgba(212,175,55,0.14)', border: '1px solid rgba(212,175,55,0.35)', color: '#d4af37', borderRadius: '4px', padding: '2px 5px', fontSize: '0.58rem', fontWeight: 700 },
  chipX: { background: 'transparent', border: 'none', color: '#d4af37', cursor: 'pointer', fontSize: '0.7rem', lineHeight: 1, padding: 0 },
  multiList: { position: 'absolute', top: 'calc(100% + 3px)', left: 0, right: 0, zIndex: 80, background: '#0b0b0b', border: '1px solid #333', borderRadius: '6px', maxHeight: '180px', overflowY: 'auto', boxShadow: '0 8px 20px rgba(0,0,0,0.6)' },
  multiOption: { display: 'block', width: '100%', textAlign: 'left', background: 'transparent', border: 'none', borderBottom: '1px solid #161616', color: '#ddd', padding: '7px 8px', fontSize: '0.66rem', cursor: 'pointer' },
  multiGroupLabel: { padding: '5px 8px 3px', color: '#666', fontSize: '0.5rem', fontWeight: 800, letterSpacing: '0.6px' },
  empty: { textAlign: 'center', padding: '38px 16px', color: '#777', border: '1px dashed #242424', borderRadius: '10px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '7px', fontSize: '0.7rem' },
  volume: { border: '1px solid #1e1e1e', borderRadius: '8px', padding: '8px', marginBottom: '8px', background: '#070707' },
  volumeHead: { display: 'flex', justifyContent: 'space-between', gap: '8px', color: '#d4af37', fontSize: '0.67rem', marginBottom: '6px' },
  thumbStrip: { display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', marginBottom: '5px' },
  thumbLink: { width: '86px', height: '48px', borderRadius: '5px', overflow: 'hidden', border: '1px solid #242424', background: '#050505', display: 'block', flexShrink: 0 },
  thumbImg: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  thumbFallback: { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#080808' },
  thumbMore: { width: '42px', height: '48px', borderRadius: '5px', border: '1px solid #242424', background: '#0d0d0d', color: '#777', fontSize: '0.58rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  thumbHint: { margin: '0 0 6px', color: '#5f5f5f', fontSize: '0.55rem', lineHeight: 1.35 },
  videoRow: { display: 'flex', alignItems: 'center', gap: '7px', padding: '5px 0', borderTop: '1px solid #151515' },
  videoName: { flex: 1, minWidth: 0, background: '#0b0b0b', border: '1px solid #242424', color: '#ddd', borderRadius: '5px', padding: '6px 7px', fontSize: '0.68rem', outline: 'none' },
  videoTime: { color: '#888', fontSize: '0.6rem', fontVariantNumeric: 'tabular-nums', flexShrink: 0 },
  listHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' },
  courseToolbar: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' },
  searchBoxSmall: { display: 'flex', alignItems: 'center', gap: '7px', background: '#050505', border: '1px solid #232323', borderRadius: '7px', padding: '0 9px', height: '34px', flex: '1 1 220px', minWidth: 0 },
  searchInput: { flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '0.72rem' },
  sortSelect: { background: '#0d0d0d', border: '1px solid #333', color: '#ccc', borderRadius: '7px', padding: '8px 9px', fontSize: '0.64rem', outline: 'none', cursor: 'pointer', flexShrink: 0 },
  courseGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', gap: '10px' },
  courseCard: { background: '#0d0d0d', border: '1px solid #1c1c1c', borderRadius: '10px', overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0 },
  courseThumb: { position: 'relative', aspectRatio: '16 / 9', background: '#050505', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #1a1a1a', overflow: 'hidden' },
  courseThumbImg: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' },
  badgeTodos: { position: 'absolute', top: '6px', right: '6px', background: '#4CAF50', color: '#000', borderRadius: '4px', padding: '2px 6px', fontSize: '0.5rem', fontWeight: 800, letterSpacing: '0.4px' },
  badgeAcademia: { position: 'absolute', top: '6px', right: '6px', background: '#d4af37', color: '#000', borderRadius: '4px', padding: '2px 6px', fontSize: '0.5rem', fontWeight: 800, letterSpacing: '0.4px' },
  courseCardBody: { padding: '9px', display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 },
  courseCardTitle: { color: '#eee', fontSize: '0.76rem', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  courseCardAuthor: { color: '#d4af37', fontSize: '0.6rem' },
  courseCardMeta: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '9px', color: '#777', fontSize: '0.57rem', marginTop: 'auto' },
  courseCardActions: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginTop: '6px' },
  cardEditBtn: { display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(212,175,55,0.08)', border: '1px solid rgba(212,175,55,0.35)', color: '#d4af37', borderRadius: '5px', padding: '6px 8px', fontSize: '0.55rem', fontWeight: 800, cursor: 'pointer' },
  cardDeleteBtn: { background: 'rgba(255,107,107,0.06)', border: '1px solid rgba(255,107,107,0.3)', color: '#ff6b6b', borderRadius: '5px', padding: '6px', display: 'flex', cursor: 'pointer', flexShrink: 0 },
  editBtn: { background: 'rgba(212,175,55,0.06)', border: '1px solid rgba(212,175,55,0.3)', color: '#d4af37', borderRadius: '5px', padding: '6px', display: 'flex', cursor: 'pointer', flexShrink: 0 },
  trashBtn: { background: 'rgba(255,107,107,0.06)', border: '1px solid rgba(255,107,107,0.3)', color: '#ff6b6b', borderRadius: '5px', padding: '6px', display: 'flex', cursor: 'pointer', flexShrink: 0 }
};

export default ImportarVaultPage;
