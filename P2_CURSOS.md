# CURSOS: catálogo y accesos masivos

## 1. Dónde está

**Hub → CONTROL DE ACCESOS → CURSOS**

Es la pestaña central para administrar el catálogo completo, no solo los cursos
que se ven en una academia concreta.

## 2. Fuente de datos

La lista sale del índice fusionado `src/data/vaultIndex.js` (`CURSOS`):

| Origen | Cantidad | Notas |
|---|---|---|
| `src/data/instruccionales.js` | 37 válidos | El curso `PRUEBA` no tiene videos válidos y el índice lo omite. |
| `cursosVault` (Firestore) | 195 importados | Se registran al cargar la app con `registrarCursosDinamicos`. |
| **Total** | **232** | |

`vaultVersion` (en `App.jsx`) se incrementa cuando cambia el snapshot de
`cursosVault`. `AdminPage` y esta pestaña lo usan para recalcular la lista
cuando termina la carga o después de importar/editar/borrar.

## 3. Contadores

Cada curso se evalúa contra el estado real de accesos:

- **globales** — `acceso === 'todos'`; visibles para cualquier usuario validado.
- **sin liberar** — no es global y no está en ninguna academia, sede ni alumno.
- **con academia** — aparece en `academias/{id}.cursos_liberados`.
- **con sede** — aparece en `sedes/{id}.cursos_liberados`.
- **con alumnos** — aparece en `usuario.cursos_liberados`.

Un curso puede sumar en varios contadores a la vez. La cabecera muestra además
total de cursos, importados y videos.

> Los cursos estáticos no pueden marcarse como globales desde aquí: su `acceso`
> vive en el archivo estático. Sí se liberan por academia, sede o alumno.

## 4. Filtros y navegación

- Búsqueda por título, autor, eje o etiqueta.
- **Origen:** todos / solo importados / solo estáticos.
- **Acceso:** todos / global / academia / sede / alumnos / sin liberar.
- Los filtros se combinan. Ejemplo: *Importados + Sin liberar*.
- Paginación de 30 en 30. Al cambiar un filtro se vuelve a la página 1.

Cada fila muestra:

- Tipo (`IMPORTADO` / `ESTÁTICO`).
- Autor, número de videos y hasta 3 ejes.
- Badges de acceso (`TODOS`, `ACADEMIA n`, `SEDE n`, `ALUMNOS n`, `SIN LIBERAR`).
- Botón **ACCESO** para gestionar ese curso suelto.

## 5. Operaciones masivas

1. Filtra los cursos que quieras (por ejemplo importados sin liberar).
2. **SELECCIONAR FILTRADOS** (o marca filas a mano).
3. **LIBERAR** o **QUITAR**.
4. Elige una o varias academias y/o sedes.
5. Confirma.

Detalles:

- La selección se conserva al cambiar de página o de filtro.
- La escritura se hace en un solo `writeBatch`: una actualización por destino,
  no una por curso. Límite de Firestore: 500 escrituras por batch.
- En modo **QUITAR** se preseleccionan los destinos que ya tenían todos los
  cursos seleccionados.
- Si la selección incluye cursos globales, aparece un aviso: quitarlos de una
  academia no retira el acceso global.

### Hacer global / quitar global

Disponible solo si **todos** los cursos seleccionados son importados:

- **HACER GLOBAL** → `acceso: 'todos'` en `cursosVault/{id}`.
- **QUITAR GLOBAL** → vuelve a `acceso: 'academia'` y el acceso depende de
  academia, sede o alumno.

## 6. Diferencia con ESTRUCTURAS → Contenido

| Vista | Alcance |
|---|---|
| **CURSOS** | Catálogo completo; compara y opera entre academias y sedes. |
| **ESTRUCTURAS → Contenido** | Una academia o sede concreta; libera su contenido. |

Ambas escriben los mismos campos (`cursos_liberados`, `ultimaActualizacion`), así
que los cambios se reflejan en las dos vistas mediante los snapshots de
`App.jsx`.

## 7. Después de aplicar

No hay actualización optimista local. La UI se refresca cuando llega el snapshot
de `academias`, `sedes` o `cursosVault`. Si el cambio no aparece de inmediato:

1. Revisa la consola por errores de permisos.
2. Confirma que el usuario es admin (`V3vfEnmtSzRNljxJVG8Za4gOb9W2` o
   `zamna.ed@gmail.com`).
3. Recarga una vez para descartar caché del service worker.

## 8. Pendientes sugeridos

- Deshacer una operación reciente.
- Historial filtrado por academia/sede en el servidor.

La auditoría ya está implementada en **`P4_AUDITORIA.md`**. La ficha de detalle
por curso, los filtros por autor/eje y la exportación CSV están en
**`P3_ACCESOS.md`**.
