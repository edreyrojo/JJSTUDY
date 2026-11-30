/**
 * Escapa una celda para CSV con separador `;`.
 * Antepone un apóstrofo a valores que Excel podría interpretar como fórmula.
 */
export const celdaCsv = (valor) => {
  let texto = String(valor ?? '');
  if (/^[=+\-@]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
};

/**
 * Descarga un CSV UTF-8 con BOM para conservar acentos en Excel.
 */
export const descargarCsv = ({ nombre, cabecera, filas }) => {
  const lineas = [cabecera, ...filas];
  const csv = `\uFEFF${lineas.map((linea) => linea.map(celdaCsv).join(';')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
};
