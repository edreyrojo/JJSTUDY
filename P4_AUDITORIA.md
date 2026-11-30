# Auditoría e historial de accesos

## 1. Qué registra

Cada operación que cambia el acceso a un curso deja **un documento** en:

```
auditoriaAccesos/{logId}
```

No se guarda un documento por curso ni por destino. Liberar 195 cursos a 2
destinos genera **1 entrada** con dos arrays.

```js
{
  creadoEn: <serverTimestamp>,
  actorUid: "V3vf...",
  actorEmail: "zamna.ed@gmail.com",
  actorNombre: "Zamna",
  accion: "liberar" | "quitar" | "global" | "quitar-global" | "importar",
  origen: "cursos" | "detalle" | "estructuras" | "usuarios" | "importar",
  cursoIds: ["mock-1", ...],          // máx. 500, para consultas
  cursos: [{ id, titulo }],           // título congelado al momento
  destinos: [{ tipo, id, nombre }],   // academia | sede | usuario
  resumen: { cursos, destinos }
}
```

Se guardan los **títulos y nombres del momento**: si luego se renombra o se
borra un curso, el historial sigue siendo legible.

## 2. Dónde se genera

| Punto | `origen` | `accion` |
|---|---|---|
| CURSOS → LIBERAR / QUITAR masivo | `cursos` | `liberar` / `quitar` |
| CURSOS → HACER / QUITAR GLOBAL | `cursos` | `global` / `quitar-global` |
| Ficha de curso → academia/sede/alumno | `detalle` | `liberar` / `quitar` |
| Ficha de curso → QUITAR GLOBAL | `detalle` | `quitar-global` |
| ESTRUCTURAS → Contenido (toggle o visibles) | `estructuras` | `liberar` / `quitar` |
| USUARIOS → añadir/quitar instruccional | `usuarios` | `liberar` / `quitar` |
| IMPORTAR → curso nuevo | `importar` | `importar` |
| IMPORTAR → editar acceso del curso | `importar` | `global` / `quitar-global` |
| RUTAS → asignar destinos | `rutas` | `asignar-ruta` |
| RUTAS → quitar destinos | `rutas` | `quitar-ruta` |
| RUTAS → pausar / reactivar | `rutas` | `pausar-ruta` / `reactivar-ruta` |

Las operaciones de rutas guardan además `rutaId` y `rutaNombre` en la entrada.
No afectan cursos, así que `cursos` queda vacío y el historial muestra la ruta.

El log se escribe **en el mismo `writeBatch`** que el cambio de acceso. Si falla
una de las dos escrituras, no se aplica ninguna.

## 3. Dónde se ve

**Hub → CONTROL DE ACCESOS → CURSOS → HISTORIAL**

- Operaciones más recientes primero.
- Filtros: texto (actor, curso, destino), acción, actor y periodo.
- Cada fila muestra fecha, acción, origen, actor, número de cursos y destinos.
- Al expandir: lista de cursos y destinos.
- Exportación CSV de lo filtrado, con columna **Ruta** cuando aplica.
- Se cargan 100 operaciones; el botón **CARGAR MÁS** sube hasta 500.

**Ficha de curso → HISTORIAL**

- Últimos 20 cambios de ese curso.
- Consulta por `cursoIds array-contains` + `creadoEn DESC`, con el índice
  compuesto `auditoriaAccesos: cursoIds CONTAINS + creadoEn DESC`.
- Muestra fecha, acción, origen, actor y destinos.

## 4. Reglas de Firestore

```js
match /auditoriaAccesos/{logId} {
  allow read: if esAdminTotal();

  allow create: if esAdminTotal()
    && request.resource.data.actorUid == request.auth.uid
    && request.resource.data.actorEmail == request.auth.token.get('email', '')
    && request.resource.data.creadoEn == request.time
    && request.resource.data.accion in
      ['liberar', 'quitar', 'global', 'quitar-global', 'importar',
       'asignar-ruta', 'quitar-ruta', 'pausar-ruta', 'reactivar-ruta']
    && request.resource.data.origen in
      ['cursos', 'detalle', 'estructuras', 'usuarios', 'importar', 'rutas']
    && request.resource.data.cursoIds.size() <= 500
    && request.resource.data.destinos.size() <= 500;

  allow update, delete: if false;
}
```

- Solo el admin lee.
- El admin solo puede crear entradas a su propio nombre y con la hora del
  servidor.
- El historial es inmutable: nadie puede editarlo ni borrarlo desde la app.

Las reglas se desplegaron en `jjstudy-a1a4c` con:

```
npx firebase-tools deploy --only firestore:rules --project jjstudy-a1a4c
```

El índice compuesto se desplegó con:

```
npx firebase-tools deploy --only firestore:indexes --project jjstudy-a1a4c
```

## 5. Límites

- `cursoIds` se corta a 500 y `destinos` a 500 por entrada.
- Los títulos se recortan a 160 caracteres.
- Firestore limita un batch a 500 escrituras. Un bulk actualiza un documento
  por destino, no por curso.
- El historial empieza vacío: no hay cambios retroactivos.
- No registra:
  - accesos temporales de rutas de aprendizaje;
  - mover un alumno de academia/sede (cambia herencia, pero no es una acción de
    curso);
  - eliminación de academias, sedes, usuarios o cursos;
  - logins ni otras acciones administrativas.

## 6. Verificación

- Payload puro probado con Node: deduplicación, límites 500/500, recorte de
  títulos, destinos sin id y campos de actor.
- CSV: BOM, separador `;`, escape de comillas y fórmulas.
- UI con 6 operaciones simuladas:
  - filtros por acción, actor, periodo y texto;
  - expansión de cursos/destinos;
  - 70 cursos en una entrada muestra “+10 más…”;
  - CSV con cabecera y 7 líneas.
- Integración en CURSOS:
  - la vista HISTORIAL sustituye al catálogo;
  - volver a CATÁLOGO conserva el buscador;
  - la pestaña HISTORIAL de la ficha muestra el error de permisos sin romper la
    UI cuando no hay sesión.
- Móvil 390 px sin desbordamiento.
- `npm run lint` y `npm run build` limpios.
- Reglas compiladas y publicadas en Firestore.

## 7. Pendientes

- Deshacer una operación reciente (escritura inversa + nuevo log).
- Historial por academia/sede con filtros del servidor.
- Retención o TTL para entradas antiguas.
- Incluir movimientos de alumnos y eliminaciones como eventos propios.
