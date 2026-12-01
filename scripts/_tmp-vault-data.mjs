import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TECNICAS, CURSOS, registrarCursosDinamicos } from '../src/data/vaultIndex.js';

const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json'), 'utf8'));
const token = cfg.tokens.access_token;
const base = 'https://firestore.googleapis.com/v1/projects/jjstudy-a1a4c/databases/(default)/documents';

const parseValue = (v) => {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if (v.arrayValue) return (v.arrayValue.values || []).map(parseValue);
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, val]) => [k, parseValue(val)]));
  return undefined;
};

const docs = [];
let pageToken = '';
do {
  const url = `${base}/cursosVault?pageSize=100${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const json = await res.json();
  for (const d of json.documents || []) {
    docs.push({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, parseValue(v)])) });
  }
  pageToken = json.nextPageToken || '';
} while (pageToken);

registrarCursosDinamicos(docs);
fs.writeFileSync(path.join(process.cwd(), 'scripts', '_tmp-cursos-vault.json'), JSON.stringify(docs, null, 2));

const seleccionados = CURSOS.filter(c =>
  /lachlan/i.test(c.autor) ||
  c.titulo === 'Gracie Combatives 2.0' ||
  c.titulo === 'Go Further Faster' ||
  c.titulo === 'Pillars Of Defense' ||
  c.titulo === 'Passing' ||
  c.titulo === 'ENTER THE SYSTEM' ||
  c.titulo === 'Feet To Floor ; Volume 1 Fundamental Standing Skills'
);
for (const curso of seleccionados.sort((a,b)=>a.autor.localeCompare(b.autor) || a.titulo.localeCompare(b.titulo))) {
  console.log('\n###', curso.autor, '—', curso.titulo, '| total', curso.total);
  for (const vol of curso.volumenes) {
    console.log(' VOL:', vol.nombre, '(', vol.partes.length, ')');
    console.log('   ', vol.partes.slice(0, 6).map(p => `${p.nombre} [${p.tipo}]`).join(' || '));
  }
}
