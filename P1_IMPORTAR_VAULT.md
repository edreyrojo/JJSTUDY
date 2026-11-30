# Importar instruccionales desde Google Drive

## 1. Dónde está

**Hub → CONTROL DE ACCESOS → IMPORTAR**

Desde ahí puedes crear un curso completo a partir de:

- Una **carpeta pública** de Google Drive.
- Una lista de **enlaces de videos** (uno por línea).
- Una mezcla de ambos.

## 2. Antes de importar

La carpeta o los archivos deben estar compartidos en Drive como:

**Cualquier persona con el enlace → Lector**

Si no, Google devuelve un error de permisos. La app lo muestra y no crea
registros a medias.

## 3. Flujo

1. Pega la carpeta o los enlaces.
2. Pulsa **ESCANEAR DRIVE**.
3. Revisa la lista:
   - **Miniaturas de muestra** (hasta 4 por carpeta/volumen) para identificar
     rápido si es GI / NO GI y el tipo de contenido. Al hacer clic se abre el
     video en Drive.
   - Nombre detectado (editable).
   - Duración detectada.
   - Volumen/carpeta.
   - **Ejes y etiquetas:** los valores usados en los cursos más recientes
     aparecen primero, bajo el grupo **RECIENTES**, para agregarlos con un
     clic sin volver a escribirlos.
4. Completa:
   - **Título del curso**.
   - **Autor / academia**.
   - **Volumen** (si es una sola carpeta o enlaces sueltos).
   - **Acceso**:
     - **Liberar por academia**: eliges una academia ahora o lo dejas para
       después desde **Estructuras → Contenido**. También se puede liberar
       solo a una sede.
     - **Visible para todos los validados**: aparece de inmediato en el Mapa
       y la Búsqueda para todos.
   - **Ejes y etiquetas**: selectores múltiples. Puedes escribir una opción
     nueva o elegir varias de la lista de ejes/etiquetas existentes.
   - **Mostrar volumen/carpeta en el mapa**: desactivado por defecto cuando hay
     un solo grupo, para que los videos aparezcan directo bajo el curso.
5. Pulsa **IMPORTAR**.

El curso se guarda en Firestore (`cursosVault`) y se suma al índice del Vault
sin editar código ni volver a desplegar.

## 4. Lista de cursos importados

La sección **Cursos importados** muestra una tarjeta por curso con miniatura,
título, autor, cantidad de videos, fecha, acceso y acciones.

Incluye:

- **Buscador** por título, autor, ejes o etiquetas.
- **Orden**:
  - Más recientes / más antiguos.
  - Actualizados recientemente.
  - Título A-Z / Z-A.
  - Más videos / menos videos.
  - Autor A-Z.
- Contador total de **cursos y videos**.
- Botón **EDITAR** y botón de eliminar en cada tarjeta.

## 5. Categorías / colecciones

Sirven para agrupar varios cursos bajo un mismo nivel dentro de un autor:

```
Lachlan Giles
  └── Beginner
        ├── Foundation 1
        ├── Foundation 2
        └── Foundation 3
```

- El campo **Categoría / colección** está en el importador y en el editor.
- Se mantiene después de importar, para cargar varias carpetas seguidas en la
  misma categoría.
- En el mapa la jerarquía queda:
  **Autor › Categoría › Curso › Volúmenes › Videos**.
- Los cursos sin categoría siguen apareciendo directo bajo el autor.
- La categoría solo aparece cuando al menos un curso la tiene.

Para el caso de Lachlan:

1. Importa cada carpeta **Foundation** como un curso.
2. Escribe o selecciona la categoría **Beginner**.
3. Repite con las demás; la categoría se conserva.
4. Si ya tienes los cursos importados, usa el **lápiz** de cada uno para
   asignarles la categoría.

Importar la carpeta padre completa crea **un curso** con volúmenes, no una
categoría con varios cursos. Para una categoría con cursos separados, importa
cada carpeta hija y asígnales la misma categoría.

## 6. Qué pasa después

- Aparece en **Mapa** y **Búsqueda** como un curso normal.
- Si el curso tiene **un solo volumen**, el mapa muestra los videos directo
  bajo el curso, sin la entrada “Contenido”. Puedes activar el volumen desde
  el importador o desde el editor del curso.
- El botón de **lápiz** en Cursos importados abre un editor completo:
  título, autor, acceso, ejes y etiquetas (con selectores múltiples), nombre
  del volumen y nombres de los videos.
- Sus videos usan el reproductor nativo de Drive, con búsqueda exacta de
  tiempo y marcas globales.
- En **Estructuras → Contenido** puedes liberarlo a una academia o a una sede
  concreta, como cualquier otro curso.
- En **MARCAS** puedes agregarle marcas de tiempo globales.

## 7. Carpetas y volúmenes

- Si la carpeta tiene **subcarpetas**, cada subcarpeta se convierte en un
  volumen.
- Si todos los videos están en la carpeta raíz, se agrupan en un solo volumen
  (puedes cambiarle el nombre antes de importar).
- Se lee **un nivel** de subcarpetas. Para cursos con más niveles, importa cada
  bloque como un curso separado o usa enlaces de archivos.

## 8. Límites y notas

- Solo se admiten archivos de video de Drive (`video/*`). YouTube se puede
  indexar desde el constructor de rutas, no desde este importador.
- Drive debe ser público; el importador no pide contraseñas ni accede a
  archivos privados.
- La app usa la Google Drive API con una clave pública restringida por
  referrer a `jjstudy.vercel.app`. Si cambias de dominio, hay que actualizar
  la restricción de la clave en Google Cloud.
- Si borras un curso importado, los videos **no** se borran de Drive.
- Para cambiar el título, autor, acceso, etiquetas o nombres de videos usa el
  botón de **lápiz** del curso; no hace falta borrar y reimportar (reimportar
  crea un ID nuevo y pierde la liberación a academias).
- El autor es un combobox: puedes escribir o elegir uno existente. Si escribes
  un nombre muy parecido a uno existente, la app te propone integrarlo.

## 9. Técnico

- Colección: `cursosVault/{cursoId}`.
- Reglas: lectura para validados, escritura solo admin.
- El índice estático (`src/data/instruccionales.js`) sigue siendo la base; los
  cursos de Firestore se registran con `registrarCursosDinamicos` en
  `src/data/vaultIndex.js`.
- El importador usa `src/utils/driveVideo.js`:
  - `listarVideosDeCarpeta`
  - `obtenerArchivoDrive`
  - `driveMediaUrl`
- La duración se lee de `videoMediaMetadata.durationMillis`.
