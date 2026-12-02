# Búsqueda: agrupación por autor y estado persistente

## 1. Agrupación por autor

Antes, el buscador mostraba un listado plano ordenado por relevancia. Si un
autor tenía muchos videos de un tema, tapaba a los demás.

Ahora los resultados del Vault se agrupan por autor:

- Cada autor muestra **dos videos** inicialmente.
- El encabezado indica el autor y cuántos videos tiene.
- **VER TODOS (N)** expande solo ese autor.
- **VER MENOS** lo contrae.
- **EXPANDIR AUTORES** expande los grupos visibles.
- **VER MÁS AUTORES** carga más grupos (12 por lote).
- Si hay un filtro de autor activo, ese grupo se muestra expandido.

Los videos de rutas del usuario siguen apareciendo en su sección aparte.

## 2. Estado persistente

Al entrar a un video y volver a la búsqueda se conserva:

- Término de búsqueda.
- Filtros (posición, tipo, modalidad, autor, etiqueta).
- Autores expandidos.
- Cantidad de grupos cargados.
- Posición del scroll del listado.

Se guarda en `sessionStorage` por usuario:

```
lafortuna_busqueda_v2_<uid>
```

- Es por pestaña y por usuario.
- No se comparte entre alumnos distintos.
- **Limpiar todo** reinicia término, filtros y agrupación.

## 3. Verificación

Con la búsqueda `kids`:

- Aparecieron **5 autores** desde el inicio:
  la fortuna, Scott Templeton, Joel Bouhey, Nicolas Renier y Kyvanng.
- Se expandió Scott Templeton con **VER TODOS (7)**.
- Se bajó el listado a `scrollTop 700`.
- Se abrió un video y se volvió con **Volver al mapa**.
- Se restauraron: término `kids`, grupo de Scott expandido y `scrollTop 700`.

## 4. Archivo

`src/components/BusquedaPage.jsx`
