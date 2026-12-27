'use strict';

const CHAVE = 'aplica-o:tarefas';
const $ = (s) => document.querySelector(s);
const lista = $('#lista');
const aviso = $('#aviso');

let tarefas = ler();
let filtro = 'porfazer';
let apagada = null;
let temporizador;

function ler() {
  try {
    const dados = JSON.parse(localStorage.getItem(CHAVE));
    return Array.isArray(dados) ? dados : [];
  } catch {
    return [];
  }
}

function guardar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(tarefas));
  } catch {
    alert('Não foi possível guardar as tarefas neste telemóvel.');
  }
  mostrar();
}

// Data local no formato AAAA-MM-DD, igual ao do campo de data.
function dia(desvio = 0) {
  const d = new Date();
  d.setDate(d.getDate() + desvio);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function textoData(data) {
  if (data === dia()) return 'Hoje';
  if (data === dia(1)) return 'Amanhã';
  if (data === dia(-1)) return 'Ontem';
  const [a, m, d] = data.split('-').map(Number);
  const opcoes = { day: 'numeric', month: 'short' };
  if (a !== new Date().getFullYear()) opcoes.year = 'numeric';
  return new Date(a, m - 1, d).toLocaleDateString('pt-PT', opcoes);
}

function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto) el.textContent = texto;
  return el;
}

function linha(t) {
  const li = criar('li', t.feita ? 'feita' : '');
  const label = criar('label');
  const caixa = criar('input');
  caixa.type = 'checkbox';
  caixa.checked = t.feita;
  caixa.addEventListener('change', () => { t.feita = caixa.checked; guardar(); });

  const corpo = criar('span', 'corpo');
  const info = criar('small', '', t.categoria);
  if (t.data) {
    const atrasada = !t.feita && t.data < dia();
    info.append(' · ', criar('span', atrasada ? 'atrasada' : '', (atrasada ? 'Atrasada: ' : '') + textoData(t.data)));
  }
  corpo.append(criar('span', 'titulo', t.texto), info);
  label.append(caixa, corpo);

  const apagar = criar('button', 'apagar', '×');
  apagar.type = 'button';
  apagar.setAttribute('aria-label', 'Apagar: ' + t.texto);
  apagar.addEventListener('click', () => {
    apagada = { tarefa: t, posicao: tarefas.indexOf(t) };
    tarefas = tarefas.filter((x) => x !== t);
    guardar();
    aviso.firstElementChild.textContent = 'Tarefa apagada';
    aviso.hidden = false;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { aviso.hidden = true; }, 6000);
  });
  li.append(label, apagar);
  return li;
}

function mostrar() {
  const porFazer = tarefas.filter((t) => !t.feita).length;
  $('#resumo').textContent = porFazer === 0 ? 'Nada por fazer' : porFazer === 1 ? '1 tarefa por fazer' : porFazer + ' tarefas por fazer';

  // Por fazer primeiro; depois por data, com as tarefas sem data no fim.
  const visiveis = tarefas
    .filter((t) => filtro === 'todas' || t.feita === (filtro === 'feitas'))
    .sort((a, b) => a.feita - b.feita || (a.data || '9999').localeCompare(b.data || '9999'));
  lista.replaceChildren(...visiveis.map(linha));

  $('#vazio').hidden = visiveis.length > 0;
  $('#vazio').textContent = filtro === 'feitas' ? 'Ainda não concluíste nenhuma tarefa.' : 'Escreve em cima a tua próxima tarefa.';
}

$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  const texto = $('#texto').value.trim();
  if (!texto) return;
  tarefas.push({ texto, categoria: $('#categoria').value, data: $('#data').value, feita: false });
  $('#texto').value = '';
  $('#data').value = '';
  if (filtro === 'feitas') escolher('porfazer');
  guardar();
});

function escolher(novo) {
  filtro = novo;
  document.querySelectorAll('[data-filtro]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.filtro === novo));
  mostrar();
}
document.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => escolher(b.dataset.filtro)));

aviso.querySelector('button').addEventListener('click', () => {
  if (apagada) tarefas.splice(apagada.posicao, 0, apagada.tarefa);
  apagada = null;
  aviso.hidden = true;
  guardar();
});

// Atualiza "Hoje" e "Atrasada" quando a app volta a ser aberta.
document.addEventListener('visibilitychange', () => { if (!document.hidden) mostrar(); });
// Mantém iguais as tarefas se a app estiver aberta em dois sítios.
window.addEventListener('storage', (e) => { if (e.key === CHAVE) { tarefas = ler(); mostrar(); } });

// Separadores: a app reabre no último usado.
function abrir(nome) {
  document.querySelectorAll('[data-ecra]').forEach((b) => {
    const atual = b.dataset.ecra === nome;
    if (atual) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    $('#' + b.dataset.ecra).hidden = !atual;
  });
  scrollTo(0, 0);
  try { localStorage.setItem('aplica-o:ecra', nome); } catch { /* só não fica lembrado */ }
}
document.querySelectorAll('[data-ecra]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.ecra)));
let ultimo = 'peso';
try { ultimo = localStorage.getItem('aplica-o:ecra') || ultimo; } catch { /* fica no peso */ }
abrir(document.querySelector(`[data-ecra="${CSS.escape(ultimo)}"]`) ? ultimo : 'peso');

mostrar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

function aEscrever() {
  return document.activeElement?.closest('#fc') ||
    [...document.querySelectorAll('#texto, #kg, #nota, #alt, #dados, #vsis, #vdias, #vfc, #vnota, #fk input, #fa input, #apdff')].some((c) => c.value);
}

// Atualização automática: ao voltar à app, compara os ficheiros publicados com
// os que estão abertos e recarrega se houver uma versão nova. As tarefas mantêm-se.
async function versao() {
  const partes = await Promise.all(['./', 'app.js', 'saude.js', 'analises-pdf.mjs', 'style.css'].map(async (f) => {
    const r = await fetch(f, { cache: 'no-cache' });
    if (!r.ok) throw new Error(f);
    return r.text();
  }));
  return partes.join('');
}
let versaoAberta = versao().catch(() => null);
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return;
  const aberta = await versaoAberta;
  const nova = await versao().catch(() => null);
  if (!nova) return;
  if (!aberta) versaoAberta = Promise.resolve(nova);
  // Não interrompe quem está a escrever; tenta de novo na próxima vez.
  else if (nova !== aberta && !aEscrever()) location.reload();
});
