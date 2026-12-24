'use strict';
// Registo de peso. Usa as funções comuns de app.js ($, criar, dia, textoData).
// Cada registo é [dia AAAA-MM-DD, momento (0 levantar, 1 deitar), kg].

const CHAVE_PESO = 'aplica-o:peso';
const MOMENTOS = ['ao levantar', 'ao deitar'];
const ERRO_KG = 'Escreve o peso em kg, entre 30 e 300, por exemplo 72,4';
let peso = lerPeso();
let verTodos = false;

function lerPeso() {
  const vazio = { log: [], metas: [], anular: null };
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE_PESO));
    return p && Array.isArray(p.log) && Array.isArray(p.metas) ? { ...vazio, ...p } : vazio;
  } catch {
    return vazio;
  }
}

function guardarPeso() {
  peso.log = peso.log.sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]).slice(-1200);
  try {
    localStorage.setItem(CHAVE_PESO, JSON.stringify(peso));
  } catch {
    alert('Não foi possível guardar o peso neste telemóvel.');
  }
  mostrarPeso();
}

const kg = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

function lerKg(texto) {
  const m = /^\s*(\d{2,3})(?:[.,](\d{1,2}))?\s*(?:kg)?\s*$/i.exec(texto);
  const v = m ? Number(m[1] + '.' + (m[2] || 0)) : 0;
  return v >= 30 && v <= 300 ? v : null;
}

function diaValido(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const data = new Date(d + 'T00:00:00Z');
  return !isNaN(data) && data.toISOString().slice(0, 10) === d;
}

const mesmo = (d, m) => (e) => e[0] === d && e[1] === m;

function registar(d, m, v) {
  const anterior = peso.log.find(mesmo(d, m));
  peso.log = peso.log.filter((e) => !mesmo(d, m)(e));
  peso.log.push([d, m, v]);
  return anterior || null;
}

// Das 4h às 15h59 é ao levantar. Antes das 4h, deitar conta para o dia anterior.
const horaLevantar = () => { const h = new Date().getHours(); return h >= 4 && h < 16; };
const diaDoMomento = (m) => dia(m === 1 && new Date().getHours() < 4 ? -1 : 0);
function preencher() {
  $('#momento').value = horaLevantar() ? '0' : '1';
  $('#dia-peso').value = diaDoMomento(Number($('#momento').value));
}

function proximaMeta() {
  const deitar = peso.log.filter((e) => e[1] === 1).at(-1);
  return { deitar, meta: peso.metas.find((g) => !deitar || deitar[2] > g) };
}

function mostrarPeso() {
  const { log, metas } = peso;
  const ultimo = log.at(-1);
  $('#peso-valor').textContent = ultimo ? kg(ultimo[2]) + ' kg' : 'Sem peso';
  $('#peso-quando').textContent = ultimo ? textoData(ultimo[0]) + ', ' + MOMENTOS[ultimo[1]] : 'Regista o primeiro em baixo.';

  const { deitar, meta } = proximaMeta();
  $('#peso-meta').textContent = !metas.length ? '' : !deitar ? 'Meta: ' + kg(meta) + ' kg ao deitar'
    : meta ? 'Ao deitar, faltam ' + kg(deitar[2] - meta) + ' kg para ' + kg(meta) + ' kg' : 'Metas atingidas ao deitar';

  const manhas = log.filter((e) => e[1] === 0);
  const dif = manhas.length > 1 ? Math.round((manhas.at(-1)[2] - manhas[0][2]) * 100) / 100 : null;
  $('#peso-diferenca').textContent = dif === null ? ''
    : 'Ao levantar, ' + (dif > 0 ? '+' : dif < 0 ? '−' : '') + kg(Math.abs(dif)) + ' kg desde ' + textoData(manhas[0][0]).toLowerCase();

  $('#anular-peso').hidden = !peso.anular;
  mostrarTabela();
  desenhar();
}

function mostrarTabela() {
  const dias = [...new Set(peso.log.map((e) => e[0]))].reverse();
  $('#historico').hidden = !dias.length;
  $('#ver-todos').hidden = verTodos || dias.length <= 14;
  $('#dias').replaceChildren(...(verTodos ? dias : dias.slice(0, 14)).map((d) => {
    const tr = criar('tr');
    const th = criar('th', '', textoData(d));
    th.scope = 'row';
    tr.append(th, ...[0, 1].map((m) => {
      const e = peso.log.find(mesmo(d, m));
      return criar('td', '', e ? kg(e[2]) : '–');
    }));
    return tr;
  }));
}

function svg(tag, atributos, texto) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  if (texto) el.textContent = texto;
  return el;
}

const numeroDia = (d) => Date.parse(d + 'T00:00:00Z') / 86400000;
let escolher60 = () => {};

function desenhar() {
  const fim = peso.log.length ? numeroDia(peso.log.at(-1)[0]) : 0;
  const recentes = peso.log.filter((e) => numeroDia(e[0]) >= fim - 60);
  const caixa = $('#curva');
  $('#grafico').hidden = recentes.length < 2;
  if (recentes.length < 2 || !caixa.clientWidth) return;

  const L = caixa.clientWidth, A = 220, esq = 34, dir = 10, cima = 10, baixo = 26;
  const { meta } = proximaMeta();
  const alvo = meta ?? peso.metas.at(-1);
  $('#k-meta').hidden = alvo === undefined;
  const valores = recentes.map((e) => e[2]).concat(alvo ?? []);
  const passo = [1, 2, 5, 10, 20, 50].find((p) => (Math.max(...valores) - Math.min(...valores)) / p <= 5) || 100;
  const min = Math.floor(Math.min(...valores) / passo) * passo;
  const max = Math.max(Math.ceil(Math.max(...valores) / passo) * passo, min + passo);
  const t = (e) => numeroDia(e[0]) + (e[1] ? 0.45 : -0.2);
  const t0 = t(recentes[0]), t1 = Math.max(t(recentes.at(-1)), t0 + 0.5);
  const x = (e) => esq + 6 + ((t(e) - t0) / (t1 - t0)) * (L - esq - dir - 6);
  const y = (v) => cima + ((max - v) / (max - min)) * (A - cima - baixo);

  const g = svg('svg', { viewBox: `0 0 ${L} ${A}`, 'aria-hidden': 'true' });
  for (let v = min; v <= max; v += passo) {
    g.append(svg('line', { class: 'grelha', x1: esq, x2: L - dir, y1: y(v), y2: y(v) }),
      svg('text', { x: esq - 6, y: y(v) + 4, 'text-anchor': 'end' }, String(v)));
  }
  g.append(svg('text', { x: esq, y: A - 6 }, textoData(recentes[0][0])));
  if (recentes.at(-1)[0] !== recentes[0][0]) g.append(svg('text', { x: L - dir, y: A - 6, 'text-anchor': 'end' }, textoData(recentes.at(-1)[0])));
  if (alvo !== undefined) g.append(svg('line', { class: 'meta', x1: esq, x2: L - dir, y1: y(alvo), y2: y(alvo) }));
  for (const m of [0, 1]) {
    const serie = recentes.filter((e) => e[1] === m);
    if (!serie.length) continue;
    g.append(svg('path', { class: 's' + m, d: 'M' + serie.map((e) => x(e) + ' ' + y(e[2])).join('L') }));
    for (const e of serie.length <= 12 ? serie : serie.slice(-1)) g.append(svg('circle', { class: 'p' + m, cx: x(e), cy: y(e[2]), r: 5 }));
  }
  const mira = svg('line', { class: 'mira', y1: cima, y2: A - baixo });
  g.append(mira);

  // Tocar, arrastar ou usar as setas mostra os valores do dia mais próximo.
  const dias = [...new Set(recentes.map((e) => e[0]))];
  let i;
  const ler = (n) => {
    i = Math.max(0, Math.min(dias.length - 1, n));
    const doDia = recentes.filter((e) => e[0] === dias[i]);
    const px = doDia.reduce((s, e) => s + x(e), 0) / doDia.length;
    mira.setAttribute('x1', px);
    mira.setAttribute('x2', px);
    $('#leitura').textContent = textoData(dias[i]) + ': ' + doDia.map((e) => kg(e[2]) + ' kg ' + MOMENTOS[e[1]]).join(', ');
  };
  escolher60 = (acao, valor) => {
    if (acao === 'mover') return ler(i + valor);
    const px = (d) => { const s = recentes.filter((e) => e[0] === d); return s.reduce((a, e) => a + x(e), 0) / s.length; };
    ler(dias.reduce((melhor, d, n) => (Math.abs(px(d) - valor) < Math.abs(px(dias[melhor]) - valor) ? n : melhor), 0));
  };
  caixa.setAttribute('aria-label', `Curva do peso desde ${textoData(recentes[0][0])}, de ${kg(recentes[0][2])} para ${kg(recentes.at(-1)[2])} kg. Os valores estão na tabela em baixo.`);
  caixa.replaceChildren(g);
  ler(dias.length - 1);
}

for (const tipo of ['pointerdown', 'pointermove']) {
  $('#curva').addEventListener(tipo, (e) => escolher60('tocar', e.clientX - $('#curva').getBoundingClientRect().left));
}
$('#curva').addEventListener('keydown', (e) => {
  const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (n) { e.preventDefault(); escolher60('mover', n); }
});

function erroPeso(texto) {
  $('#kg-erro').textContent = texto;
  $('#kg-erro').hidden = !texto;
}

$('#momento').addEventListener('change', () => {
  // Só corrige o dia se ainda estiver no valor sugerido.
  const outro = Number($('#momento').value);
  if ($('#dia-peso').value === diaDoMomento(1 - outro)) $('#dia-peso').value = diaDoMomento(outro);
});

$('#form-peso').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = lerKg($('#kg').value), d = $('#dia-peso').value, m = Number($('#momento').value);
  if (v === null) { erroPeso(ERRO_KG); $('#kg').focus(); return; }
  if (!diaValido(d) || d > dia()) { erroPeso('Escolhe um dia até hoje.'); return; }
  erroPeso('');
  peso.anular = { d, m, antes: registar(d, m, v) };
  $('#kg').value = '';
  $('#kg').blur();
  preencher();
  guardarPeso();
});

$('#anular-peso').addEventListener('click', () => {
  const { d, m, antes } = peso.anular;
  peso.log = peso.log.filter((e) => !mesmo(d, m)(e));
  if (antes) peso.log.push(antes);
  peso.anular = null;
  guardarPeso();
});

$('#ver-todos').addEventListener('click', () => { verTodos = true; mostrarTabela(); });

function mostrarMetas() {
  $('#meta1').value = peso.metas[0] ? kg(peso.metas[0]) : '';
  $('#meta2').value = peso.metas[1] ? kg(peso.metas[1]) : '';
}

$('#form-metas').addEventListener('submit', (e) => {
  e.preventDefault();
  const textos = [$('#meta1').value, $('#meta2').value].filter((t) => t.trim());
  const metas = textos.map(lerKg);
  if (metas.includes(null)) { $('#metas-estado').textContent = ERRO_KG; return; }
  peso.metas = metas.sort((a, b) => b - a);
  guardarPeso();
  mostrarMetas();
  $('#metas-estado').textContent = 'Metas guardadas.';
});

// Texto simples, uma linha por registo: "2026-01-31 levantar 72,4" e "metas 70 68".
$('#form-dados').addEventListener('submit', (e) => {
  e.preventDefault();
  const estado = $('#dados-estado');
  const novos = [];
  let metas = null;
  for (const linhaTexto of $('#dados').value.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const [a, b, c, extra] = linhaTexto.split(/\s+/);
    if (/^metas$/i.test(a) && extra === undefined) {
      metas = [b, c].filter(Boolean).map(lerKg);
      if (!metas.includes(null)) continue;
    } else {
      const m = /^levantar$/i.test(b) ? 0 : /^deitar$/i.test(b) ? 1 : null;
      const v = lerKg(c || '');
      if (m !== null && v !== null && extra === undefined && diaValido(a) && a <= dia()) { novos.push([a, m, v]); continue; }
    }
    estado.textContent = 'Não percebi esta linha: "' + linhaTexto + '". Nada foi importado.';
    return;
  }
  if (!novos.length && !metas) { estado.textContent = 'Cola primeiro os dados.'; return; }
  novos.forEach((n) => registar(...n));
  if (metas) peso.metas = metas.sort((x, y) => y - x);
  peso.anular = null;
  $('#dados').value = '';
  guardarPeso();
  mostrarMetas();
  estado.textContent = novos.length === 1 ? '1 registo importado.' : novos.length + ' registos importados.';
});

$('#copiar').addEventListener('click', async () => {
  const texto = [peso.metas.length ? 'metas ' + peso.metas.map(kg).join(' ') : '',
    ...peso.log.map(([d, m, v]) => `${d} ${m ? 'deitar' : 'levantar'} ${kg(v)}`)].filter(Boolean).join('\n');
  const estado = $('#dados-estado');
  if (!texto) { estado.textContent = 'Ainda não há dados para copiar.'; return; }
  try {
    await navigator.clipboard.writeText(texto);
    estado.textContent = 'Dados copiados. Cola-os num sítio seguro.';
  } catch {
    $('#dados').value = texto;
    estado.textContent = 'Seleciona e copia o texto da caixa.';
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (!$('#kg').value) preencher();
  mostrarPeso();
});
window.addEventListener('storage', (e) => { if (e.key === CHAVE_PESO) { peso = lerPeso(); mostrarPeso(); mostrarMetas(); } });
new ResizeObserver(desenhar).observe($('#curva').parentElement.parentElement);

preencher();
mostrarMetas();
mostrarPeso();
