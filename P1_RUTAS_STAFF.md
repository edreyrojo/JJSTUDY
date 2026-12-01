# Rutas de aprendizaje para staff (GI, NO GI y cinturones)

## 1. Rutas creadas

| Ruta | Nivel | Secciones | Lecciones | ID |
|---|---|---:|---:|---|
| Blanco · Fundamentos | Principiante | 5 | 29 | `FFsI7k26nDRDtuwQVW0E` |
| Azul · Fundamentos | Intermedio | 4 | 23 | `eM4drp9PgX40GRTmvae3` |
| Morada · Fundamentos | Avanzado | 4 | 24 | `uRwTV1Qxh00qHaJzEke1` |
| NO GI · Básico | Principiante | 4 | 20 | `DvxUSu7XcNx3X7eewmcb` |
| GI · Básico | Principiante | 4 | 24 | `CuCmR0vs7m56U6iSfMzA` |

Todas están **publicadas** y basadas en contenido existente del Vault.

## 2. Visibilidad

Cada ruta tiene:

```js
rolesVisibles: ['profesor', 'instructor']
estado: 'publicada'
```

Esto significa:

- **Profesores e instructores** de **cualquier academia** las ven.
- **Alumnos** no las ven.
- **Admin** las ve siempre.
- No se usan asignaciones por academia o sede; la liberación es global por rol.

La regla está en `src/utils/rutasAprendizaje.js`:

```js
const roles = Array.isArray(ruta.rolesVisibles) ? ruta.rolesVisibles : [];
if (roles.length > 0) return roles.includes(usuario.rol);
```

Si una ruta no tiene `rolesVisibles`, se mantiene el comportamiento anterior
por asignaciones (`global`, academia, sede, usuario).

## 3. Dónde se editan

**Hub → CONSTRUCTOR DE RUTAS → seleccionar ruta**

- **Contenido:** secciones y lecciones.
- **Ajustes:** nombre, descripción, nivel, tipo y **Visible para**.
- Las rutas con roles muestran el indicador **GLOBAL POR ROL** en la lista.
- Al publicar, no exige destinos si ya tiene roles marcados.

## 4. Contenido de las rutas

- **Blanco:** escapes fundamentales, retención de guardia, derribos/control,
  pases y primeras sumisiones.
- **Azul:** media guardia, pases, espalda y sumisiones.
- **Morada:** guardias avanzadas, piernas, pases avanzados y sistemas.
- **NO GI:** fundamentos sin gi, wrestling, guardia y sumisiones.
- **GI:** agarres/postura, guardia cerrada, pases y sumisiones con gi.

Fuentes principales: Foundations I-VI de Lachlan Giles, Half Guard, X-Guard,
Leg Locks, Gracie Combatives, Danaher y Gordon Ryan, entre otros.

## 5. Verificación

Probado con cuentas temporales:

- **Instructor:** vio las 5 rutas y pudo abrir una lección y reproducir el video.
- **Alumno:** no vio las 5 rutas; solo la ruta antigua con asignación global.
- **Admin:** ve todas las rutas.
- Cuentas temporales eliminadas.

## 6. Nota sobre la ruta antigua

La ruta existente **“Cinta blanca”** sigue publicada con una asignación global,
por lo que los alumnos aún pueden verla. Si quieres que también sea solo para
staff, hay que quitarle la asignación global o marcarla con roles.

## 7. Cuenta de asistente

La cuenta `asistente.opencode@jjstudy.app` quedó validada como **admin** para
poder crear estas rutas. Conviene cambiar su contraseña o eliminarla cuando
termine el trabajo.
