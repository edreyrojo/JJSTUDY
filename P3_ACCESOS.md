# Accesos: detalle por curso y exportación

## 1. Dónde está

**Hub → CONTROL DE ACCESOS → CURSOS**

- Pulsa el **título** de un curso o su botón **DETALLE**.
- Se abre una ficha con la matriz real de accesos.

## 2. Ficha de curso

Cabecera:

- Tipo (`IMPORTADO` / `ESTÁTICO`) y estado (`Visible para todos`, `Liberado`, `Sin liberar`).
- Título, autor, número de videos y ejes.

Contadores:

- **academias** liberadas / total.
- **sedes** liberadas / total.
- **alumnos directos** con el curso en `usuario.cursos_liberados`.
- **por herencia**: alumnos que lo ven por su academia o sede, sin acceso directo.

Pestañas:

| Pestaña | Qué muestra |
|---|---|
| **ACADEMIAS** | Nombre, ciudad, número de alumnos y botón LIBERAR / QUITAR. |
| **SEDES** | Nombre, academia a la que pertenece, alumnos y botón. |
| **ALUMNOS** | Nombre, correo, academia, sede y badges de acceso. |

La pestaña **ALUMNOS** cuenta a quienes **ven** el curso (directo o heredado).
El contador «alumnos directos» cuenta solo el acceso explícito.

### Badges de acceso

- **DIRECTO** — está en `usuario.cursos_liberados`.
- **ACADEMIA** — hereda porque su academia tiene el curso.
- **SEDE** — hereda porque su sede tiene el curso.
- **SIN ACCESO** — no lo ve por ninguna vía.

El botón de cada alumno actúa solo sobre el acceso **directo**. Dar acceso a un
alumno que ya lo hereda no cambia nada visible, pero deja el permiso explícito.

> La ficha no incluye los accesos temporales que otorgan las rutas de
> aprendizaje (`ACCESO_DINAMICO`). Esos se gestionan desde **Rutas**.

### Búsqueda

- Busca por nombre, correo, academia o sede.
- En alumnos hay un filtro **Solo con acceso**.
- Se muestran como máximo **200 alumnos**; usa la búsqueda para afinar.
  El orden pone primero a quienes tienen acceso y usa orden natural
  (`Alumno 2` antes que `Alumno 10`).

## 3. Cómo se escribe

Cada botón actualiza **un solo documento** y registra la operación en el mismo
`writeBatch`:

```js
const batch = writeBatch(db);
batch.update(doc(db, tipo, id), {
  cursos_liberados: liberar ? arrayUnion(cursoId) : arrayRemove(cursoId),
  ultimaActualizacion: new Date().toISOString()
});
agregarAuditoriaAlBatch(batch, {
  accion: liberar ? 'liberar' : 'quitar',
  origen: 'detalle',
  cursos: [{ id: curso.id, titulo: curso.titulo }],
  destinos: [{ tipo, id, nombre }]
});
await batch.commit();
```

- El cambio de acceso y el log son atómicos.
- `arrayUnion` / `arrayRemove` son atómicos: no pisan cambios hechos desde otra
  pestaña o por otro admin.
- Los botones se bloquean mientras hay una escritura en curso.
- La UI se actualiza cuando llega el snapshot de `academias`, `sedes` o
  `usuarios`; no hay actualización optimista.
- El historial se consulta en **CURSOS → HISTORIAL** (`P4_AUDITORIA.md`).

## 4. Cursos globales

Si `curso.acceso === 'todos'`:

- La ficha muestra un aviso verde: todos los usuarios validados lo ven.
- Los botones por academia/sede/alumno se sustituyen por `GLOBAL` o `EN LISTA`:
  cambiar esas listas no altera el acceso mientras sea global.
- **QUITAR GLOBAL** (solo cursos importados) pone `acceso: 'academia'` en
  `cursosVault/{id}` y pide confirmación.

Los cursos estáticos no pueden cambiar su `acceso` desde Firestore; si fueran
globales, el aviso lo indica y el botón no aparece.

## 5. Filtros por autor y eje

En la barra superior de **CURSOS**:

- **Autor** — lista de autores presentes en el catálogo.
- **Eje** — lista de ejes presentes.

Se combinan con texto, origen y estado de acceso. Ejemplo:
*Craig Jones + NO GI + Sin liberar*.

## 6. Exportar CSV

Botón **CSV** en la barra de filtros. Exporta **todos los resultados filtrados**,
no solo la página visible.

Columnas:

`ID;Título;Autor;Origen;Videos;Acceso;Academias;Sedes;Alumnos;Estado`

- Separador `;` (Excel en español).
- UTF-8 con BOM para conservar acentos.
- Campos entre comillas; las comillas internas se duplican.
- Protección básica contra fórmulas: si una celda empieza por `=`, `+`, `-` o
  `@`, se antepone un apóstrofo.
- Nombre: `cursos-accesos-AAAA-MM-DD.csv`.

## 7. Verificación

Probado con un catálogo simulado de 237 cursos y 60 alumnos:

- Filtro por autor: 44 cursos de Craig Jones.
- Autor + eje: 2 cursos (`Craig Jones` + `NO GI`).
- Ficha de curso no global: 1/3 academias, 0/2 sedes, 1 directo, 24 heredados.
- Alumnos: badges DIRECTO / ACADEMIA / SIN ACCESO correctos.
- Curso global: aviso, botón QUITAR GLOBAL y estados `GLOBAL` / `EN LISTA`.
- CSV: 238 líneas (cabecera + 237), BOM, separador `;` y acentos.
- Móvil 390 px: sin desbordamiento horizontal.
- `npm run lint` y `npm run build` limpios.

## 8. Pendientes

- **Auditoría**: implementada en **`P4_AUDITORIA.md`**.
- Exportar también el detalle (quién tiene acceso directo/heredado).
- Paginación o virtualización si se superan varios cientos de alumnos.
- Deshacer una operación de acceso desde el historial.
