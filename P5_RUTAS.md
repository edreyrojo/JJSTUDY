# Rutas 2.0: progreso real y asignaciones masivas

## 1. Punto de partida

Hasta ahora el progreso de una ruta se deducía de `usuarios.vistos`, un array
global de videos vistos. Eso tenía tres problemas:

- Ver un video en el mapa contaba para todas las rutas que lo contuvieran.
- No había fechas, última lección ni estado por sección.
- El admin no tenía forma de saber quién empezó o terminó una ruta.

Las asignaciones (`asignacionesRuta`) ya soportaban `estado` y `expiraEn`, pero
la interfaz solo asignaba de una en una y no exponía vigencia ni pausa.

## 2. Fase A: progreso real

### 2.1 Colección

```
progresoRutas/{usuarioUid}_{rutaId}
```

```js
{
  usuarioUid, usuarioNombre, usuarioEmail,
  academiaId, teamId, sedeId,
  rutaId, rutaNombre,

  iniciadaEn, actualizadaEn, completadaEn,
  ultimaLeccionId,

  lecciones: {
    "l1": { completadaEn: <timestamp>, origen: "manual" },
    "l2": { completadaEn: null, origen: "migracion" }
  },

  totalLecciones: 4,
  completadas: 2,
  porcentaje: 50,
  origen: "ruta" | "migracion"
}
```

- Un documento por alumno y ruta.
- La presencia de una lección en `lecciones` significa **completada**.
- `totalLecciones` cuenta solo lecciones reproducibles.
- `porcentaje = completadas / totalLecciones`.
- `completadaEn` se marca al llegar al 100 % y se limpia si se desmarca una
  lección.
- **No otorga acceso**: el acceso sigue viniendo de `rutas` +
  `asignacionesRuta`.

### 2.2 Migración desde `vistos`

No hay script masivo. La primera vez que se abre una ruta o una lección:

1. Si no existe el documento, se crea.
2. Se recorren las lecciones reproducibles.
3. Si el `visto` del alumno incluye el video de la lección, se marca como
   completada con `origen: "migracion"` y `completadaEn: null`.
4. El resto queda pendiente.

El progreso se guarda con el mismo ID determinista, así que no se duplica.

### 2.3 Escrituras

- **Abrir ruta** (`iniciarRuta`): crea el documento si no existe. No reescribe
  `ultimaLeccionId`.
- **Abrir lección** (`abrirLeccionRuta`): crea el documento si hace falta y
  actualiza `ultimaLeccionId` + `actualizadaEn`.
- **Completar / desmarcar** (`completarLeccionRuta`):
  - Recalcula `lecciones`, `totalLecciones`, `completadas`, `porcentaje` y
    `completadaEn`.
  - Escribe el documento completo para que al desmarcar **desaparezca** la
    clave de la lección (un `merge` de mapas no borra claves).
- Los timestamps usan `Timestamp.now()` para el progreso. La auditoría de
  accesos sigue usando hora del servidor.

### 2.4 Interfaz del alumno

**Rutas de aprendizaje**

- La tarjeta usa el porcentaje real del documento.
- “CONTINUAR” abre la **primera lección pendiente**; si terminó, la última para
  repasar.
- La mini-ruta marca secciones completas.

**Detalle de ruta**

- Progreso, lecciones completadas y fecha de finalización.
- Cada sección muestra `completadas/total`.
- Cada lección tiene dos acciones separadas:
  - **Play** para abrir el video.
  - **Círculo de check** para marcar/desmarcar como completada.
- Los cursos liberados y el acceso no cambian.

## 3. Fase B: asignaciones 2.0

### 3.1 Asignación múltiple

En **CONSTRUCTOR → DESTINOS**:

- Los destinos no asignados se seleccionan con un clic.
- **SELECCIONAR VISIBLES** selecciona todos los del tab actual.
- **ASIGNAR (n)** escribe todas las asignaciones en un solo `writeBatch`.
- Se puede fijar una **vigencia** antes de asignar.
- El tab cambia la selección para no mezclar sedes con usuarios.

Límite: **400 destinos por lote** (400 asignaciones + 1 auditoría, dentro del
máximo de 500 escrituras por batch).

### 3.2 Vigencia y pausa

- `expiraEn` se guarda como ISO al final del día elegido.
- `asignacionVigente` ya ocultaba la ruta al vencer; ahora se puede fijar desde
  la UI.
- Cada asignación muestra “vence dd-mmm”.
- Botón **pausar / reactivar** por asignación. Pausar pone `estado: "inactiva"`
  y la ruta deja de verse sin borrar el destino.

### 3.3 Ruta global

- La tarjeta **Toda la comunidad** crea/elimina una asignación
  `destinoTipo: "global"`.
- `coincideDestino` ya la trataba como global para cualquier usuario validado.

### 3.4 Duplicar ruta

- Botón **DUPLICAR** en el editor.
- Copia secciones y lecciones con **IDs nuevos** para que el progreso de la
  ruta original no se mezcle.
- La copia nace en **borrador**, sin asignaciones.
- Hay que guardarla para publicarla.

### 3.5 Auditoría

Las operaciones de rutas se registran en `auditoriaAccesos`:

- `asignar-ruta`, `quitar-ruta`, `pausar-ruta`, `reactivar-ruta`.
- `origen: "rutas"`.
- `rutaId` y `rutaNombre` en la entrada; `cursos` vacío.
- El historial muestra “Ruta: …” y el CSV tiene columna **Ruta**.

## 4. Reglas de Firestore

```js
match /progresoRutas/{progresoId} {
  allow read: if isAuthenticated() && (
    esAdminTotal() ||
    resource.data.get('usuarioUid', '') == request.auth.uid
  );

  allow create: if isAuthenticated()
    && request.resource.data.usuarioUid == request.auth.uid
    && request.resource.data.rutaId is string
    && request.resource.data.rutaId != ''
    && progresoId == request.auth.uid + '_' + request.resource.data.rutaId
    && request.resource.data.lecciones is map
    && request.resource.data.totalLecciones is number
    && request.resource.data.completadas is number
    && request.resource.data.porcentaje is number
    && request.resource.data.porcentaje >= 0
    && request.resource.data.porcentaje <= 100
    && request.resource.data.completadas <= request.resource.data.totalLecciones;

  allow update: if isAuthenticated()
    && resource.data.get('usuarioUid', '') == request.auth.uid
    && request.resource.data.usuarioUid == resource.data.get('usuarioUid', '')
    && request.resource.data.rutaId == resource.data.get('rutaId', '')
    && request.resource.data.academiaId == resource.data.get('academiaId', '')
    && request.resource.data.sedeId == resource.data.get('sedeId', '')
    && request.resource.data.lecciones is map
    && request.resource.data.totalLecciones is number
    && request.resource.data.completadas is number
    && request.resource.data.porcentaje >= 0
    && request.resource.data.porcentaje <= 100
    && request.resource.data.completadas <= request.resource.data.totalLecciones;

  allow delete: if esAdminTotal();
}
```

El admin puede leer todo `progresoRutas` para la futura Fase C. El alumno no
puede cambiar su UID, ruta, academia ni sede.

### Despliegue

```
npx firebase-tools deploy --only firestore:rules --project jjstudy-a1a4c
```

No se necesitó un índice nuevo: la consulta del alumno filtra por
`usuarioUid` (índice automático).

## 5. Verificación

- Progreso con ruta simulada de 4 lecciones:
  - 2 completadas → 50 %.
  - “CONTINUAR” abre la lección 3.
  - Completar la 3 → 75 %.
  - Desmarcar → 50 %.
  - Completar las 4 → 100 % y “Completada el …”.
- Secciones: 2/2 y 0/2, luego 1/2, luego 2/2.
- Migración desde `vistos` probada en los helpers.
- Asignaciones:
  - seleccionar 2 sedes y asignarlas con vigencia;
  - chips con “vence dd-mmm”;
  - global on/off;
  - pausar y reactivar;
  - selección se limpia al cambiar de tab.
- Móvil 390 px sin desbordamiento en rutas y asignaciones.
- `npm run lint` y `npm run build` limpios.
- Reglas compiladas y publicadas.

## 6. Pendientes (Fase C)

- Panel de progreso para admin/profesor: empezados, completados, porcentaje
  medio, alumnos atascados y CSV.
- Badge “NUEVA” y notificaciones al asignar.
- Prerrequisitos entre rutas o secciones.
- Versionado de rutas publicadas.
- Deshacer una asignación desde el historial.
