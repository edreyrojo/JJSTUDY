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
  'when to','when you','hardest','training advice','safety','illegal','dangerous','philosophy','mindset','concept',
  'revision','what is','defenders options','ways our opponent','pro s and con','dilemma','should','how styles','narration',
  'solo drill','specific training','belt system','learning in layers','linking','advantage','pass selection',
  'hygiene','cardio','closed loops','divide and conquer'
];
const esMala = (t) => {
  const nombre = norm(t.nombre);
  if (BLOQUEADAS.some(p => nombre.includes(p))) return true;
  if (nombre === 'positioning' || nombre === 'positioning and controls') return true;
  const vol = norm(t.volumenNombre);
  if (['overview','introduction','summary'].some(p => vol.includes(p))) return true;
  if (['intro','sparring','acondicionamiento','juegos / drills','conceptos'].includes(norm(t.tipo))) return true;
  return false;
};
const pick = ({ autores=[], cursos=[], volumenes=[], tipos=[], modalidades=[], palabras=[], limite=6, usados=null }) => {
  const autorSet = new Set(autores);
  const cursoSet = new Set(cursos);
  const candidatos = TECNICAS.filter(t => {
    if (autores.length && !autorSet.has(t.autor)) return false;
    if (cursos.length && !cursoSet.has(t.cursoTitulo)) return false;
    if (tipos.length && !tipos.includes(t.tipo)) return false;
    if (modalidades.length && !modalidades.includes(t.modalidad) && t.modalidad !== 'AMBOS') return false;
    if (volumenes.length && !volumenes.some(v => norm(t.volumenNombre).includes(norm(v)))) return false;
    if (palabras.length && !palabras.some(p => norm(t.nombre).includes(norm(p)))) return false;
    if (esMala(t)) return false;
    if (usados && usados.has(t.id)) return false;
    return true;
  });
  const ordenCursos = cursos.length ? cursos : [...new Set(candidatos.map(t => t.cursoTitulo))];
  const cap = ordenCursos.length > 1 ? Math.max(1, Math.ceil(limite / ordenCursos.length)) : limite;
  const buckets = [];
  for (const curso of ordenCursos) {
    const delCurso = candidatos.filter(t => t.cursoTitulo === curso);
    if (!delCurso.length) continue;
    const vols = volumenes.length
      ? volumenes.map(v => delCurso.filter(t => norm(t.volumenNombre).includes(norm(v)))).filter(l => l.length)
      : [...new Map(delCurso.map(t => [t.volumenNombre, []])).keys()].map(v => delCurso.filter(t => t.volumenNombre === v));
    for (const lista of vols) if (lista.length) buckets.push({ curso, lista: [...lista] });
  }
  const out = [];
  const cuenta = new Map();
  let avanzar = true;
  while (avanzar && out.length < limite) {
    avanzar = false;
    for (const bucket of buckets) {
      if (out.length >= limite) break;
      if ((cuenta.get(bucket.curso) || 0) >= cap) continue;
      const t = bucket.lista.shift();
      if (!t) continue;
      avanzar = true;
      if (usados && usados.has(t.id)) continue;
      out.push(t);
      if (usados) usados.add(t.id);
      cuenta.set(bucket.curso, (cuenta.get(bucket.curso) || 0) + 1);
    }
  }
  return out;
};
const buscar = (curso, nombre) => TECNICAS.find(t => t.cursoTitulo === curso && norm(t.nombre).includes(norm(nombre))) || null;
const pickNames = (lista) => lista.map(([curso, nombre]) => buscar(curso, nombre)).filter(Boolean);

const routes = [
  { nombre:'Blanco · Fundamentos', nivel:'Principiante', descripcion:'Ruta base para cintas blancas: escapes, guardia, derribos, control, pases y primeras sumisiones.', sections:[
    { titulo:'Escapes y supervivencia', descripcion:'Salir de las posiciones más comunes y mantener la calma.', pick: () => pickNames([
      ['Foundations I - Escapes','Hip Escape from Mount'],
      ['Foundations I - Escapes','Hip Escape to Leg Entanglement'],
      ['Foundations I - Escapes','Hip Escape - 4 Frame Approach'],
      ['Foundations I - Escapes','Underhook Escape to the Knees'],
      ['Foundations I - Escapes','Leg Cross Recovery - from North-South'],
      ['Foundations I - Escapes','Standard Back Control Escape - Choking Hand Up']
    ]) },
    { titulo:'Guardia y retención', descripcion:'Recuperar y mantener la guardia ante los pases básicos.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations II - Guard'], volumenes:['Half Guard Retention','Open Guard Retention','Guard Offense'], tipos:['RETENCIÓN','TÉCNICA','SWEEPS'], limite:6 }) },
    { titulo:'Derribos y control', descripcion:'Primeros derribos y controles desde arriba.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations III - Takedown','Foundations V - Controls & Submissions'], tipos:['DERRIBOS','CONTROLES','TOMAS DE ESPALDA','TÉCNICA'], limite:6 }) },
    { titulo:'Pases de guardia', descripcion:'Abrir y pasar la guardia de forma segura.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Foundations IV - Passing'], tipos:['PASES'], limite:5 }) },
    { titulo:'Primeras sumisiones', descripcion:'Finalizaciones fundamentales y defensas iniciales.', pick: () => pickNames([
      ['Foundations V - Controls & Submissions','Far Side Armbar from Side Control'],
      ['Foundations V - Controls & Submissions','Americana from Mount'],
      ['Foundations V - Controls & Submissions','Armbar from Mount'],
      ['Foundations V - Controls & Submissions','The Rear Naked Choke'],
      ['Triangle','Mechanics of locking the triangle'],
      ['Triangle','Finishing the triangle']
    ]) }
  ]},
  { nombre:'Azul · Fundamentos', nivel:'Intermedio', descripcion:'Ruta para cintas azules: media guardia, pases, espalda y sumisiones.', sections:[
    { titulo:'Media guardia', descripcion:'Retención, barridos y dogfight desde media guardia.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Half Guard','Underhook Half Guard','Half Guard Retention'], tipos:['RETENCIÓN','SWEEPS','CONTROLES','TÉCNICA'], limite:6 }) },
    { titulo:'Pases', descripcion:'Pases de media guardia y guardias abiertas.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Passing the Half Guard','Smash Pass','Stripping Grips to Pass'], tipos:['PASES'], limite:6 }) },
    { titulo:'Espalda', descripcion:'Tomar, controlar y mantener la espalda.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Taking The Back','Back Control and Finishes','Escaping Back Control'], tipos:['CONTROLES','TOMAS DE ESPALDA','SUMISIONES','ESCAPES'], limite:6 }) },
    { titulo:'Sumisiones', descripcion:'Armbar, triángulo y kimura con sus entradas principales.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Armbar','Triangle','Kimura','Bow and Arrow Choke'], tipos:['SUMISIONES'], palabras:['armbar','triangle','kimura','bow and arrow','choke'], limite:6 }) }
  ]},
  { nombre:'Morada · Fundamentos', nivel:'Avanzado', descripcion:'Ruta para cintas moradas: guardias avanzadas, piernas, pases y sistemas de ataque.', sections:[
    { titulo:'Guardias avanzadas', descripcion:'X-Guard, Single Leg X, De La Riva y RDLR.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['X Guard','Single Leg X and X-Guard','De La Riva (Gi)','Reverse De La Riva (RDLR)'], tipos:['ENTRADAS','SWEEPS','SUMISIONES','TÉCNICA'], limite:6 }) },
    { titulo:'Piernas', descripcion:'Tobillo, heel hook, saddle y 50-50.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Straight Ankle and Aoki','Understanding Heel Hooks','Saddle','50-50 and 90-10 Seated'], tipos:['LEG LOCKS','SUMISIONES','ESCAPES'], limite:6 }) },
    { titulo:'Pases avanzados', descripcion:'Pases por debajo de las piernas, headquarters y cross knee.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Under The Legs Passing','Headquarters','Cross Knee Through','Leg Drag Retention'], tipos:['PASES'], limite:6 }) },
    { titulo:'Ataques y sistemas', descripcion:'Kimura, crab ride, choi bar y control de espalda.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['T-Kimura','Crab Ride','Choi Bar From Open Guard','Back Control and Finishes'], tipos:['SUMISIONES','TOMAS DE ESPALDA'], limite:6 }) }
  ]},
  { nombre:'NO GI · Básico', nivel:'Principiante', descripcion:'Fundamentos sin gi: guardia, wrestling y sumisiones.', sections:[
    { titulo:'Fundamentos No-Gi', descripcion:'Guardia abierta, media guardia y conceptos sin agarres.', pick: () => pick({ cursos:['No Gi De La Riva','Half Guard','Seated Guard','Double Pull No-Gi','BOTTOM AND TOP Game NoGi'], tipos:['TÉCNICA','ENTRADAS','RETENCIÓN'], modalidades:['NO GI'], limite:6 }) },
    { titulo:'Wrestling', descripcion:'Stance, derribos y defensa de derribos.', pick: () => pick({ cursos:['Wrestling Foundations I - Offense','Wrestling Foundations II - Defense','Wrestling Foundations III - Upper Body Controls','Feet To Floor ; Volume 1 Fundamental Standing Skills'], tipos:['DERRIBOS','CONTROLES','ESCAPES'], modalidades:['NO GI'], limite:6 }) },
    { titulo:'Guardia No-Gi', descripcion:'Retención, barridos y entradas sin gi.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Half Guard','Seated Guard','Butterfly Guard','No Gi De La Riva'], tipos:['RETENCIÓN','SWEEPS','ENTRADAS'], modalidades:['NO GI'], limite:6 }) },
    { titulo:'Sumisiones No-Gi', descripcion:'Armbar, triángulo, kimura y estrangulaciones.', pick: () => pick({ cursos:['Armbar','Triangle','Kimura','ENTER THE SYSTEM','Systematically Attacking The'], tipos:['SUMISIONES','LEG LOCKS'], palabras:['armbar','triangle','kimura','choke','rear naked','guillotine','leg lock'], modalidades:['NO GI'], limite:6 }) }
  ]},
  { nombre:'GI · Básico', nivel:'Principiante', descripcion:'Fundamentos con gi: agarres, guardia cerrada, pases y sumisiones.', sections:[
    { titulo:'Agarres y postura', descripcion:'Controles, agarres y apertura de guardia cerrada.', pick: () => pickNames([
      ['Stripping Grips to Pass','Collar Grip'],
      ['Stripping Grips to Pass','Sleeve Grip'],
      ['Stripping Grips to Pass','Wrist Grip'],
      ['Stripping Grips to Pass','Ankle Grip'],
      ['Stripping Grips to Pass','Pant Sleeve'],
      ['Stripping Grips to Pass','Foot on Hip']
    ]) },
    { titulo:'Guardia cerrada', descripcion:'Postura, quiebre y ataques desde guardia cerrada.', pick: () => pick({ autores:['Lachlan Giles'], cursos:['Closed Guard','Closed Guard Arm Across','Overhook Closed Guard','Triangle'], tipos:['SUMISIONES','TÉCNICA','ENTRADAS'], modalidades:['GI'], limite:6 }) },
    { titulo:'Pases con gi', descripcion:'Pases con agarres y control de mangas.', pick: () => pick({ cursos:['Smash Pass','Weave and Cross Grip Pass','Foundations IV - Passing','Passing'], tipos:['PASES'], modalidades:['GI'], limite:6 }) },
    { titulo:'Sumisiones con gi', descripcion:'Americana, armbar, triángulo, kimura y bow and arrow.', pick: () => pickNames([
      ['Gracie Combatives 2.0','Lesson 2 Americana Armlock'],
      ['Gracie Combatives 2.0','Lesson 5 Rear Naked Choke'],
      ['Gracie Combatives 2.0','Lesson 9 Armbar (Mount)'],
      ['Gracie Combatives 2.0','Lesson 10 Triangle Choke'],
      ['Gracie Combatives 2.0','Lesson 19 Armbar (Guard)'],
      ['Gracie Combatives 2.0','Lesson 25 Kimura Armlock']
    ]) }
  ]}
];

for (const r of routes) {
  console.log('\n##', r.nombre, '|', r.nivel);
  for (const s of r.sections) {
    const items = s.pick();
    console.log('  -', s.titulo, `(${items.length})`);
    for (const t of items) console.log('     ', t.cursoTitulo, '|', t.volumenNombre, '|', t.nombre, '[', t.tipo, '/', t.modalidad, ']');
  }
}
