// Lê um PDF de análises no próprio telemóvel. O ficheiro nunca sai daqui.
// Na dúvida (unidade diferente, dois valores possíveis) não devolve o valor e explica porquê.

const UNI = String.raw`(?<![a-z])(?:mg\s*\/\s*100\s*ml|mg\s*%|(?:[munpµμ]?(?:mol|eq|g|ui|iu|u))\s*\/\s*(?:[dcm]?l\b|k?g\b|mol\b))|%`;
const NUM = String.raw`(?<![a-z0-9.,])\d+(?:[.,]\d+)?(?!\d|[.,]\d|\.?[ºª])(?=\s*(?:${UNI})|[^a-z]|$)`;
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DATA = String.raw`(?<![\d.,/-])(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.](?:\d{4}|\d{2})|\d{1,2}(?:\s+de\s+|[\s-/]+)(?:${MESES.join('|')})[a-z]*\.?(?:\s+de\s+|[\s-/]+)\d{4})(?![\d/])`;
const TOKENS = new RegExp([
  `(?<data>${DATA})`,
  String.raw`(?<hora>\b\d{1,2}[:h]\d{2}(?::\d{2})?\b)`,
  String.raw`(?<par>\([^()]*\)|\[[^\[\]]*\])`,
  // Intervalos e limites: 70 - 110, < 100, até 200, 6,5 % ou superior.
  String.raw`(?<ref>${NUM}\s*(?:${UNI})?\s*(?:[-–—]|\ba\b|\bate\b)\s*${NUM}|${NUM}\s*(?:${UNI})?\s*ou\s+(?:superior|inferior|mais|menos)|(?:[<>≤≥=]+|\b(?:ate|inferior|superior|menor|maior|abaixo|acima)\b[a-z\s]{0,8})\s*\d+(?:[.,]\d+)?)`,
  `(?<uni>${UNI})`,
  `(?<num>${NUM})`,
  String.raw`(?<fim>\b(?:refer\w*|v\.?r\.?(?=\W)|norma(?:l|is)|desejave\w*|otimo|ideal|risco|alvo|objetivo|limite|anterior\w*|recomend\w*|historico)\b)`,
].join('|'), 'g');

const RACIO = String.raw`relac|ratio|racio|indice|quociente`;
// [campo, nome no relatório, o que o exclui, unidade]
const ANALISES = [
  ['gli', /glicose|glicemia|glucose/, new RegExp(String.raw`urin|liquor|\blcr\b|prandial|\bapos\b|ptgo|sobrecarga|\bprova|\bmedia|estimad|toleranc|ocasional|desidrogenase|fosfato|insulina|\d\s*min\b|${RACIO}`), 'mg/dl'],
  ['a1c', /hb\s*a\s*1\s*c|hemoglobina\s*(?:glic\w*|a\s*1\s*c)|\ba1c\b/, new RegExp(`\\bmedia|estimad|${RACIO}`), '%'],
  ['nhdl', /(?:\bnao|\bnon)\b.{0,12}hdl/, new RegExp(RACIO), 'mg/dl'],
  ['ldl', /(?<!v)ldl/, new RegExp(`hdl|total|oxidad|particul|${RACIO}`), 'mg/dl'],
  ['hdl', /hdl/, new RegExp(`\\bnao\\b|\\bnon\\b|ldl|total|triglicer|particul|${RACIO}`), 'mg/dl'],
  ['ct', /colesterol/, new RegExp(`hdl|ldl|${RACIO}`), 'mg/dl'],
  ['tg', /triglicer|triacilglicer/, new RegExp(RACIO), 'mg/dl'],
];

// Sem acentos nem maiúsculas, mantendo o número de caracteres.
const simples = (s) => Array.from({ length: s.length }, (_, i) => (/\s/.test(s[i]) ? ' ' : s[i] === '−' ? '-' : (s[i].normalize('NFD')[0].toLowerCase()[0]))).join('');

// Junta os pedaços de texto do PDF em linhas, guardando a posição de cada carácter.
export function linhas(itens) {
  const rs = [];
  for (const it of [...itens].sort((a, b) => a.y - b.y)) {
    const r = rs.findLast((q) => Math.abs(q.y - it.y) < 0.4 * Math.min(q.h, it.h));
    if (r) r.its.push(it); else rs.push({ y: it.y, h: it.h, its: [it] });
  }
  return rs.map(({ its, y }) => {
    let t = '', ant = null;
    const xs = [];
    for (const it of its.sort((a, b) => a.x - b.x)) {
      if (ant && it.str === ant.str && Math.abs(it.x - ant.x) < 1.5) continue; // negrito desenhado duas vezes
      if (ant && it.x - ant.x - ant.w > 0.15 * it.h) { t += ' '; xs.push(ant.x + ant.w); }
      for (let i = 0; i < it.str.length; i++) xs.push(it.x + it.w * i / it.str.length);
      t += it.str;
      ant = it;
    }
    if (ant) xs.push(ant.x + ant.w);
    return { t: simples(t), xs, y };
  });
}

function isoData(s) {
  let a, m, d;
  const n = s.match(/\d+/g).map(Number), mes = s.match(/[a-z]{3,}/);
  if (mes) { [d, a] = n; m = MESES.indexOf(mes[0].slice(0, 3)) + 1; }
  else if (/^\d{4}/.test(s)) [a, m, d] = n;
  else [d, m, a] = n;
  if (a < 100) a += 2000;
  const x = new Date(a, m - 1, d, 12);
  if (x.getFullYear() !== a || x.getMonth() !== m - 1 || x.getDate() !== d) return null;
  return [a, String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-');
}

const distancia = (a, b) => Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
const zona = (r, i, n) => ({ x0: r.xs[i], x1: r.xs[i + n] });

function datasColheita(rs) {
  const out = new Set();
  rs.forEach((r, i) => {
    for (const c of r.t.matchAll(/colheita|colhid[oa]|recolha|coleta/g)) {
      const resto = r.t.slice(c.index + c[0].length);
      if (/^\s*anterior/.test(resto)) continue;
      const m = resto.match(new RegExp(DATA));
      if (m) {
        const meio = resto.slice(0, m.index).replace(/^[\s:/-]*data(?:\s*(?:e|\/)\s*hora)?/, '');
        if (meio.length <= 30 && !/data|emiss|emit|nasc|valid|entrada|pedido|admiss|anterior|impress|relatorio|registo/.test(meio)) out.add(isoData(m[0]));
        continue;
      }
      // Data por baixo do título, na mesma coluna.
      const titulo = zona(r, c.index, c[0].length);
      for (const s of rs.slice(i + 1, i + 3)) {
        const ds = [...s.t.matchAll(new RegExp(DATA, 'g'))].map((d) => ({ d: isoData(d[0]), l: distancia(zona(s, d.index, d[0].length), titulo) })).sort((a, b) => a.l - b.l);
        if (!ds.length) continue;
        if (ds[0].l < 40 && s.y - r.y < 40) out.add(ds[0].d);
        break;
      }
    }
  });
  out.delete(null);
  return [...out];
}

// Reconhece a linha de títulos da tabela e o que cada coluna contém.
const TITULOS = [
  ['ant', /(?:resultados?|valor(?:es)?)?\s*(?:anterior(?:es)?|historico)/g],
  ['ref', /(?:valor(?:es)?|intervalos?|val\.?|v\.?)?\s*(?:de|biologicos?)?\s*(?:de\s*)?(?:referencia|ref\b\.?|normais)/g],
  ['uni', /unidades?|\bunid?\b\.?/g],
  ['nome', /analises?|exames?|parametros?|determinac\w+|designac\w+|descric\w+|testes?|metodos?/g],
  ['atual', /resultados?(?:\s*atua(?:l|is))?|valor(?:es)?(?:\s*atua(?:l|is))?/g],
];
function colunas(rs, i, colheita) {
  const r = rs[i], cs = [];
  let t = r.t;
  const tirar = (tipo, re) => { t = t.replace(re, (s, ...a) => { const k = a.find((x) => typeof x === 'number'); const v = s.length - s.trimStart().length; cs.push({ tipo, ...zona(r, k + v, s.length - v) }); return '#'.repeat(s.length); }); };
  t = t.replace(new RegExp(DATA, 'g'), (s, ...a) => {
    const k = a.find((x) => typeof x === 'number');
    cs.push({ tipo: !colheita ? 'data' : isoData(s) === colheita ? 'atual' : 'ant', data: 1, ...zona(r, k, s.length) });
    return '#'.repeat(s.length);
  });
  for (const [tipo, re] of TITULOS) tirar(tipo, re);
  if (/\d/.test(t) || t.replace(/[^a-z]/g, '').length > 25) return null;
  const datas = cs.filter((c) => c.data).length, tipos = new Set(cs.map((c) => c.tipo));
  if (!(datas > 1 || (tipos.has('atual') && tipos.size > 1) || (datas && tipos.has('uni')))) return null;
  // Títulos em duas linhas: "Resultado" com "anterior" por baixo ou por cima.
  for (const s of [rs[i - 1], rs[i + 1]]) {
    if (!s || Math.abs(s.y - r.y) > 18) continue;
    for (const m of s.t.matchAll(new RegExp(`anterior(?:es)?|referencia|${DATA}`, 'g'))) {
      const z = zona(s, m.index, m[0].length), c = cs.filter((q) => distancia(q, z) === 0 && !q.data)[0];
      const tipo = m[0].startsWith('anterior') ? 'ant' : m[0] === 'referencia' ? 'ref' : colheita && isoData(m[0]) !== colheita ? 'ant' : null;
      if (!tipo) continue;
      if (!c) cs.push({ tipo, ...z }); else if (c.tipo === 'atual') c.tipo = tipo;
    }
  }
  // Uma data sem dizer de quando é, ao lado de "Resultado", é de um resultado anterior.
  if (cs.some((c) => c.tipo === 'atual')) for (const c of cs) if (c.tipo === 'data') c.tipo = 'ant';
  return cs;
}

function pedacos(r, de, cols, colheita) {
  let ts = [];
  for (const m of r.t.slice(de).matchAll(TOKENS)) {
    let [tipo, s] = Object.entries(m.groups).find(([, v]) => v !== undefined);
    if (tipo === 'hora') continue;
    if (tipo === 'par') {
      const d = s.slice(1, -1).trim();
      if (new RegExp(`^(?:${UNI})$`).test(d)) { tipo = 'uni'; s = d; }
      else if (new RegExp(`^${DATA}$`).test(d)) { tipo = 'data'; s = d; }
      else continue;
    }
    const tk = { tipo, s, i: de + m.index, ...zona(r, de + m.index, m[0].length) };
    if (cols) {
      const centro = (z) => (z.x0 + z.x1) / 2;
      tk.col = [...cols].sort((a, b) => distancia(tk, a) - distancia(tk, b) || Math.abs(centro(tk) - centro(a)) - Math.abs(centro(tk) - centro(b)))[0].tipo;
    }
    ts.push(tk);
  }
  if (cols) {
    const fora = ts.filter((t) => t.tipo === 'uni' && ['ref', 'ant'].includes(t.col)).map((t) => ({ ...t, tipo: 'uniref' }));
    ts = ts.filter((t) => !['ref', 'ant'].includes(t.col) && !(t.col === 'nome' && t.tipo !== 'uni')).concat(fora);
  }
  // Um número colado a outra data é de um resultado anterior.
  const outra = (t) => t?.tipo === 'data' && isoData(t.s) !== colheita;
  return ts.filter((t, k) => !(t.tipo === 'num' && (outra(ts[k - 1]) || outra(ts[k + 1])))).filter((t) => t.tipo !== 'data');
}

function avaliar(ts, esperada) {
  const nums = [];
  let antes = null, refAntes = false;
  for (let k = 0; k < ts.length; k++) {
    const t = ts[k];
    if (t.tipo === 'num') nums.push({ v: Number(t.s.replace(',', '.')), u: null });
    else if (t.tipo === 'uni') {
      const u = t.s.replace(/\s/g, ''), sem = nums.filter((n) => !n.u);
      if (nums.length) sem.forEach((n) => { n.u = u; }); else antes = u;
    } else if (t.tipo === 'ref' || t.tipo === 'fim') {
      if (nums.length || t.tipo === 'fim') {
        const u = ts.slice(k).find((x) => x.tipo === 'uni' || x.tipo === 'uniref');
        if (u && !antes && nums.every((n) => !n.u)) antes = u.s.replace(/\s/g, '');
        break;
      }
      refAntes = true;
    } else if (t.tipo === 'uniref' && !antes && nums.every((n) => !n.u)) antes = t.s.replace(/\s/g, '');
  }
  if (!nums.length) return { estado: refAntes || ts.some((t) => t.tipo === 'ref' || t.tipo === 'fim') ? 'ref' : 'nada' };
  if (nums.every((n) => !n.u)) nums.forEach((n) => { n.u = antes; });
  const certos = nums.filter((n) => n.u === esperada), sem = nums.filter((n) => !n.u);
  if (certos.length) return certos.length + sem.length > 1 || refAntes ? { estado: 'varios' } : { estado: 'ok', v: certos[0].v };
  return sem.length === nums.length ? { estado: 'semunidade' } : { estado: 'unidade', u: nums.find((n) => n.u).u };
}

// A ordem de ANALISES conta: "Colesterol LDL" é LDL e não colesterol total.
function rotulo(t) {
  for (const [campo, re, nao, uni] of ANALISES) {
    const m = t.match(re);
    if (m && m.index <= 25) return { campo, nao, uni, fim: m.index + m[0].length };
  }
  return null;
}

// paginas: lista de listas de { str, x, y, w, h }. Devolve valores, data e avisos por campo.
export function interpretar(paginas) {
  const pags = paginas.map(linhas), datas = [...new Set(pags.flatMap(datasColheita))];
  const data = datas.length === 1 ? datas[0] : null;
  const achados = {};
  let cols = null, seccao = '';
  for (const rs of pags) {
    const larg = Math.max(1, ...rs.map((r) => r.xs.at(-1)));
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i], c = colunas(rs, i, data);
      if (c) { cols = c; if (seccao === 'ant') seccao = ''; continue; }
      const rot = rotulo(r.t);
      if (!rot) {
        if (!/\d/.test(r.t) && r.t.trim().length < 60) {
          if (/urina|urinari/.test(r.t)) seccao = 'urina';
          else if (/(?:resultados|valores|analises)\s+anteriores|historico|evolucao/.test(r.t) && r.xs[0] < 0.45 * larg && !(cols && rs[i - 1] && colunas(rs, i - 1, data))) seccao = 'ant';
          else if (/bioquimica|quimica|hematologia|\bsoro\b|sangue|imunologia|endocrin|serologia|lipid/.test(r.t)) seccao = '';
        }
        continue;
      }
      if (seccao === 'ant' || (seccao === 'urina' && rot.campo === 'gli')) continue;
      const ts = pedacos(r, rot.fim, cols, data);
      const ate = r.t.slice(rot.fim).search(new RegExp(NUM));
      const nome = r.t.slice(0, ate < 0 ? undefined : rot.fim + ate);
      if (rot.nao.test(nome) || (rot.campo === 'gli' && rot.nao.test(r.t))) continue;
      let res = avaliar(ts, rot.uni), jejum = /jejum/.test(r.t);
      // O resultado pode vir nas linhas seguintes, por baixo do nome.
      for (let j = i + 1; j <= i + 3 && j < rs.length && ['nada', 'unidade'].includes(res.estado); j++) {
        const s = rs[j];
        if (rotulo(s.t) || colunas(rs, j, data) || s.y - r.y > 60) break;
        const k = s.t.search(new RegExp(NUM));
        if (k < 0) { if (/jejum/.test(s.t)) jejum = true; continue; }
        if (s.t.slice(0, k).replace(/resultado|valor|dcct|ngsp|ifcc|soro|plasma|sangue|jejum|metodo/g, '').replace(/[^a-z<>≤≥]/g, '')) break;
        const seg = avaliar(pedacos(s, 0, cols, data), rot.uni);
        if (seg.estado !== 'nada' && !(res.estado === 'unidade' && seg.estado !== 'ok')) res = seg;
      }
      (achados[rot.campo] ??= []).push({ ...res, jejum });
    }
  }
  const valores = {}, avisos = {};
  let jejum = false;
  for (const [campo, , , uni] of ANALISES) {
    const q = achados[campo] ?? [];
    let ok = q.filter((a) => a.estado === 'ok');
    if (campo === 'gli' && ok.some((a) => a.jejum)) { ok = ok.filter((a) => a.jejum); jejum = true; }
    const vs = [...new Set(ok.map((a) => a.v))];
    const outra = q.find((a) => a.estado === 'unidade');
    if (vs.length === 1) valores[campo] = vs[0];
    else if (vs.length > 1 || q.some((a) => a.estado === 'varios')) avisos[campo] = 'há mais do que um valor possível';
    else if (outra) avisos[campo] = `está em ${outra.u.replace(/\/(d?)l$/, '/$1L')} e não em ${uni.replace('dl', 'dL')}`;
    else if (q.some((a) => a.estado === 'semunidade')) avisos[campo] = 'não encontrei a unidade';
  }
  return { data, datas: datas.length, valores, avisos, jejum };
}

export async function lerPdf(ficheiro) {
  const pdfjs = await import('./pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await ficheiro.arrayBuffer()), disableFontFace: true, verbosity: 0 });
  try {
    const doc = await tarefa.promise, paginas = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pag = await doc.getPage(n), vp = pag.getViewport({ scale: 1 }), itens = [];
      for (const it of (await pag.getTextContent()).items) {
        if (!it.str?.trim()) continue;
        const [a, b, , , x, y] = pdfjs.Util.transform(vp.transform, it.transform);
        if (Math.abs(b) > Math.abs(a)) continue; // texto na vertical, na margem
        itens.push({ str: it.str, x, y, w: it.width, h: it.height || 10 });
      }
      paginas.push(itens);
      pag.cleanup();
    }
    const letras = paginas.map((p) => p.reduce((s, it) => s + it.str.trim().length, 0));
    // Uma digitalização pode trazer um carimbo ou número de página em texto.
    return { ...interpretar(paginas), paginas: letras.length, semTexto: letras.filter((n) => !n).length, digitalizado: letras.every((n) => n < 30) };
  } finally {
    await tarefa.destroy();
  }
}
