import fs from 'node:fs';
import path from 'node:path';
import { TECNICAS, registrarCursosDinamicos } from '../src/data/vaultIndex.js';
const docs = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'scripts', '_tmp-cursos-vault.json'), 'utf8'));
registrarCursosDinamicos(docs);

const norm = (s='') => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const BLOQUEADAS = [
  'introduction','intro','overview','summary','strategic','strategy','importance','layers','guard types',
  'differences','how to improve','advice','next steps','recap','drill','level of detail','what will be covered',
  'opponents options','their options','your options','situations overview','positional overview','nomenclature',
  'when to tap','training advice','safety','illegal','dangerous','philosophy','mindset','concept'
];
const esMala = (t) => {
  const nombre = norm(t.nombre);
  if (BLOQUEADAS.some(p => nombre.includes(p))) return true;
  const vol = norm(t.volumenNombre);
  if (['overview','introduction','summary'].some(p => vol.includes(p))) return true;
  if (['intro','sparring','acondicionamiento','juegos / drills','conceptos'].includes(norm(t.tipo))) return true;
  return false;
};

const pick = ({ autores=[], cursos=[], volumenes=[], tipos=[], modalidades=[], limite=6, usados=null }) => {
  const autorSet = new Set(autores);
  const cursoSet = new Set(cursos);
  const candidatos = TECNICAS.filter(t => {
    if (autores.length && !autorSet.has(t.autor)) return false;
    if (cursos.length && !cursoSet.has(t.cursoTitulo)) return false;
    if (tipos.length && !tipos.includes(t.tipo)) return false;
    if (modalidades.length && !modalidades.includes(t.modalidad) && t.modalidad !== 'AMBOS') return false;
    if (volumenes.length && !volumenes.some(v => norm(t.volumenNombre).includes(norm(v)))) return false;
    if (esMala(t)) return false;
    if (usados && usados.has(t.id)) return false;
    return true;
  });

  const ordenCursos = cursos.length ? cursos : [...new Set(candidatos.map(t => t.cursoTitulo))];
  const buckets = [];
  for (const curso of ordenCursos) {
    const delCurso = candidatos.filter(t => t.cursoTitulo === curso);
    if (!delCurso.length) continue;
    const vols = volumenes.length
      ? volumenes.map(v => delCurso.filter(t => norm(t.volumenNombre).includes(norm(v)))).filter(l => l.length)
      : [...new Map(delCurso.map(t => [t.volumenNombre, []])).keys()].map(v => delCurso.filter(t => t.volumenNombre === v));
    for (const lista of vols) {
      if (lista.length) buckets.push([...lista]);
    }
  }

  const out = [];
  let avanzar = true;
  while (avanzar && out.length < limite) {
    avanzar = false;
    for (const bucket of buckets) {
      if (out.length >= limite) break;
      const t = bucket.shift();
      if (!t) continue;
      avanzar = true;
      if (usados && usados.has(t.id)) continue;
      out.push(t);
      if (usados) usados.add(t.id);
    }
  }
  return out;
};

const routes = [
  { nombre:'Blanco · Fundamentos', nivel:'Principiante', sections:[
    { titulo:'Escapes y supervivencia', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations I - Escapes'], volumenes:['Mount Escapes','Side Control Escapes','North South Escapes','Back Control Escapes'], tipos:['ESCAPES','TÉCNICA'], limite:6 }) },
    { titulo:'Guardia y retención', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations II - Guard'], volumenes:['Half Guard Retention','Open Guard Retention','Guard Offense'], tipos:['RETENCIÓN','TÉCNICA','SWEEPS'], limite:6 }) },
    { titulo:'Derribos y control', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations III - Takedown','Foundations V - Controls & Submissions'], tipos:['DERRIBOS','CONTROLES','TOMAS DE ESPALDA','TÉCNICA'], limite:6 }) },
    { titulo:'Pases y primeras sumisiones', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations IV - Passing','Foundations V - Controls & Submissions'], tipos:['PASES','SUMISIONES'], limite:6 }) }
  ]},
  { nombre:'Azul · Fundamentos', nivel:'Intermedio', sections:[
    { titulo:'Media guardia', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Half Guard','Underhook Half Guard','Half Guard Retention'], tipos:['RETENCIÓN','SWEEPS','CONTROLES','TÉCNICA'], limite:6 }) },
    { titulo:'Pases', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Passing the Half Guard','Smash Pass','Stripping Grips to Pass'], tipos:['PASES'], limite:6 }) },
    { titulo:'Espalda', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Taking The Back','Back Control and Finishes','Escaping Back Control'], tipos:['CONTROLES','TOMAS DE ESPALDA','SUMISIONES','ESCAPES'], limite:6 }) },
    { titulo:'Sumisiones', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Armbar','Triangle','Kimura','Bow and Arrow Choke'], tipos:['SUMISIONES'], limite:6 }) }
  ]},
  { nombre:'Morada · Fundamentos', nivel:'Avanzado', sections:[
    { titulo:'Guardias avanzadas', pick: () => pick({ autores:['Lachlan Giles'], cursos:['X Guard','Single Leg X and X-Guard','De La Riva (Gi)','Reverse De La Riva (RDLR)'], tipos:['ENTRADAS','SWEEPS','SUMISIONES','TÉCNICA'], limite:6 }) },
    { titulo:'Piernas', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Straight Ankle and Aoki','Understanding Heel Hooks','Saddle','50-50 and 90-10 Seated'], tipos:['LEG LOCKS','SUMISIONES','ESCAPES'], limite:6 }) },
    { titulo:'Pases avanzados', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Under The Legs Passing','Headquarters','Cross Knee Through','Leg Drag Retention'], tipos:['PASES'], limite:6 }) },
    { titulo:'Ataques y sistemas', pick: () => pick({ autores:['Lachlan Giles'], cursos:['T-Kimura','Crab Ride','Choi Bar From Open Guard','Back Control and Finishes'], tipos:['SUMISIONES','TOMAS DE ESPALDA'], limite:6 }) }
  ]},
  { nombre:'NO GI · Básico', nivel:'Principiante', sections:[
    { titulo:'Fundamentos No-Gi', pick: () => pick({ cursos:['No Gi De La Riva','No Gi Open Guard Overview','Double Pull No-Gi','Half Guard','BOTTOM AND TOP Game NoGi'], tipos:['TÉCNICA','ENTRADAS','RETENCIÓN'], modalidades:['NO GI'], limite:6 }) },
    { titulo:'Wrestling', pick: () => pick({ cursos:['Wrestling Foundations I - Offense','Wrestling Foundations II - Defense','Wrestling Foundations III - Upper Body Controls','Feet To Floor ; Volume 1 Fundamental Standing Skills'], tipos:['DERRIBOS','CONTROLES','ESCAPES'], modalidades:['NO GI'], limite:6 }) },
    { titulo:'Guardia No-Gi', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Half Guard','Seated Guard','Butterfly Guard','No Gi De La Riva'], tipos:['RETENCIÓN','SWEEPS','ENTRADAS'], modalidades:['NO GI'], limite:6 }) },
    { titulo:'Sumisiones No-Gi', pick: () => pick({ cursos:['Triangle','Armbar','Kimura','ENTER THE SYSTEM','Systematically Attacking The'], tipos:['SUMISIONES','LEG LOCKS'], modalidades:['NO GI'], limite:6 }) }
  ]},
  { nombre:'GI · Básico', nivel:'Principiante', sections:[
    { titulo:'Agarres y postura', pick: () => pick({ cursos:['Gracie Combatives 2.0','Opening Closed Guard','Closed Guard Essential','Stripping Grips to Pass'], tipos:['TÉCNICA','ENTRADAS','PASES','ESCAPES'], modalidades:['GI'], limite:6 }) },
    { titulo:'Guardia cerrada', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Closed Guard','Closed Guard Arm Across','Overhook Closed Guard','Triangle'], tipos:['SUMISIONES','TÉCNICA','ENTRADAS'], modalidades:['GI'], limite:6 }) },
    { titulo:'Pases con gi', pick: () => pick({ cursos:['Smash Pass','Weave and Cross Grip Pass','Foundations IV - Passing','Passing'], tipos:['PASES'], modalidades:['GI'], limite:6 }) },
    { titulo:'Sumisiones con gi', pick: () => pick({ cursos:['Gracie Combatives 2.0','Bow and Arrow Choke','Armbar','Triangle','Kimura'], tipos:['SUMISIONES'], modalidades:['GI'], limite:6 }) }
  ]}
];

for (const r of routes) {
  console.log('\n##', r.nombre, '|', r.nivel);
  const usados = new Set();
  for (const s of r.sections) {
    const items = s.pick();
    console.log('  -', s.titulo, `(${items.length})`);
    for (const t of items) console.log('     ', t.cursoTitulo, '|', t.volumenNombre, '|', t.nombre, '[', t.tipo, '/', t.modalidad, ']');
  }
}
