import fs from 'node:fs';
import path from 'node:path';
import { TECNICAS, registrarCursosDinamicos } from '../src/data/vaultIndex.js';
const docs = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'scripts', '_tmp-cursos-vault.json'), 'utf8'));
registrarCursosDinamicos(docs);

const norm = (s='') => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const pick = ({ autores=[], cursos=[], volumenes=[], tipos=[], modalidades=[], palabras=[], limite=8, usados=null }) => {
  const cursoSet = new Set(cursos);
  const autorSet = new Set(autores);
  const out = [];
  for (const t of TECNICAS) {
    if (autores.length && !autorSet.has(t.autor)) continue;
    if (cursos.length && !cursoSet.has(t.cursoTitulo)) continue;
    if (tipos.length && !tipos.includes(t.tipo)) continue;
    if (['INTRO','SPARRING','ACONDICIONAMIENTO','JUEGOS / DRILLS','CONCEPTOS'].includes(t.tipo)) continue;
    if (modalidades.length && !modalidades.includes(t.modalidad) && t.modalidad !== 'AMBOS') continue;
    if (volumenes.length && !volumenes.some(v => norm(t.volumenNombre).includes(norm(v)))) continue;
    if (palabras.length && !palabras.some(p => norm(t.nombre).includes(norm(p)))) continue;
    if (usados && usados.has(t.id)) continue;
    out.push(t);
    if (usados) usados.add(t.id);
    if (out.length >= limite) break;
  }
  return out;
};

const routes = [
  { nombre:'Blanco · Fundamentos', nivel:'Principiante', sections:[
    { titulo:'Escapes y supervivencia', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations I - Escapes'], tipos:['ESCAPES','TÉCNICA'], limite:8 }) },
    { titulo:'Guardia y retención', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations II - Guard'], tipos:['RETENCIÓN','TÉCNICA','SWEEPS'], limite:8 }) },
    { titulo:'Derribos y control', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations III - Takedown','Foundations V - Controls & Submissions'], tipos:['DERRIBOS','CONTROLES','TOMAS DE ESPALDA'], limite:8 }) },
    { titulo:'Pases y primeras sumisiones', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations IV - Passing','Foundations V - Controls & Submissions'], tipos:['PASES','SUMISIONES'], limite:8 }) }
  ]},
  { nombre:'Azul · Fundamentos', nivel:'Intermedio', sections:[
    { titulo:'Media guardia', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Half Guard','Underhook Half Guard','Half Guard Retention'], tipos:['RETENCIÓN','SWEEPS','CONTROLES','TÉCNICA'], limite:8 }) },
    { titulo:'Pases', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Passing the Half Guard','Smash Pass','Stripping Grips to Pass'], tipos:['PASES'], limite:8 }) },
    { titulo:'Espalda', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Taking The Back','Back Control and Finishes','Escaping Back Control'], tipos:['CONTROLES','TOMAS DE ESPALDA','SUMISIONES','ESCAPES'], limite:8 }) },
    { titulo:'Sumisiones', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Armbar','Triangle','Kimura','Bow and Arrow Choke'], tipos:['SUMISIONES'], limite:8 }) }
  ]},
  { nombre:'Morada · Fundamentos', nivel:'Avanzado', sections:[
    { titulo:'Guardias avanzadas', pick: () => pick({ autores:['Lachlan Giles'], cursos:['X Guard','Single Leg X and X-Guard','De La Riva (Gi)','Reverse De La Riva (RDLR)'], tipos:['ENTRADAS','SWEEPS','SUMISIONES','TÉCNICA'], limite:8 }) },
    { titulo:'Piernas', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Straight Ankle and Aoki','Understanding Heel Hooks','Saddle','50-50 and 90-10 Seated'], tipos:['LEG LOCKS','SUMISIONES','ESCAPES'], limite:8 }) },
    { titulo:'Pases avanzados', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Under The Legs Passing','Headquarters','Cross Knee Through'], tipos:['PASES'], limite:8 }) },
    { titulo:'Ataques y sistemas', pick: () => pick({ autores:['Lachlan Giles'], cursos:['T-Kimura','Crab Ride','Choi Bar From Open Guard','Back Control and Finishes'], tipos:['SUMISIONES','TOMAS DE ESPALDA'], limite:8 }) }
  ]},
  { nombre:'NO GI · Básico', nivel:'Principiante', sections:[
    { titulo:'Fundamentos No-Gi', pick: () => pick({ cursos:['No Gi De La Riva','No Gi Open Guard Overview','Double Pull No-Gi','BOTTOM AND TOP Game NoGi'], tipos:['TÉCNICA','ENTRADAS','RETENCIÓN'], modalidades:['NO GI'], limite:8 }) },
    { titulo:'Wrestling', pick: () => pick({ cursos:['Wrestling Foundations I - Offense','Wrestling Foundations II - Defense','Wrestling Foundations III - Upper Body Controls','Feet To Floor ; Volume 1 Fundamental Standing Skills'], tipos:['DERRIBOS','CONTROLES','ESCAPES'], modalidades:['NO GI'], limite:8 }) },
    { titulo:'Guardia No-Gi', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Half Guard','Seated Guard','Butterfly Guard','No Gi De La Riva'], tipos:['RETENCIÓN','SWEEPS','ENTRADAS'], modalidades:['NO GI'], limite:8 }) },
    { titulo:'Sumisiones No-Gi', pick: () => pick({ cursos:['ENTER THE SYSTEM','Systematically Attacking The','Triangle','Armbar','Kimura'], tipos:['SUMISIONES','LEG LOCKS'], modalidades:['NO GI'], limite:8 }) }
  ]},
  { nombre:'GI · Básico', nivel:'Principiante', sections:[
    { titulo:'Agarres y postura', pick: () => pick({ cursos:['Gracie Combatives 2.0','Stripping Grips to Pass','Opening Closed Guard','Closed Guard Essential'], tipos:['TÉCNICA','ENTRADAS','PASES','ESCAPES'], modalidades:['GI'], limite:8 }) },
    { titulo:'Guardia cerrada', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Closed Guard','Closed Guard Arm Across','Overhook Closed Guard','Triangle'], tipos:['SUMISIONES','TÉCNICA','ENTRADAS'], modalidades:['GI'], limite:8 }) },
    { titulo:'Pases con gi', pick: () => pick({ cursos:['Passing','Smash Pass','Weave and Cross Grip Pass','Foundations IV - Passing'], tipos:['PASES'], modalidades:['GI'], limite:8 }) },
    { titulo:'Sumisiones con gi', pick: () => pick({ cursos:['Gracie Combatives 2.0','Bow and Arrow Choke','Armbar','Triangle','Kimura'], tipos:['SUMISIONES'], modalidades:['GI'], limite:8 }) }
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
