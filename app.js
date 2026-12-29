'use strict';

// Agenda: mostra o mês e importa ficheiros .ics exportados do Google Calendar.
// Cada evento guardado tem {t: título, l: local, n: nota, i: início, f: fim}.
// i e f são datas AAAA-MM-DD nos dias inteiros (fim exclusivo) e milissegundos nos restantes.
const CHAVE = 'aplica-o:agenda';
const $ = (s) => document.querySelector(s);
const DIAS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DIA_MS = 864e5;

let agenda = ler();
let hoje = texto(new Date());
let escolhido = hoje;
let mes = hoje.slice(0, 7);

function ler() {
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE));
    return Array.isArray(x?.eventos) ? x : null;
  } catch {
    return null;
  }
}

function criar(tag, classe, conteudo) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (conteudo) el.textContent = conteudo;
  return el;
}

// Data local no formato AAAA-MM-DD.
function texto(d) {
  return [String(d.getFullYear()).padStart(4, '0'), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
function data(s) {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d || 1);
}
function maisDias(s, n) {
  const d = data(s);
  d.setDate(d.getDate() + n);
  return texto(d);
}

/* Leitura de ficheiros .ics */

// Instante correspondente a uma hora local num fuso. Sem fuso, usa o do telemóvel.
function instante(p, fuso) {
  if (fuso === 'UTC') return Date.UTC(...p);
  try {
    if (!fuso) throw 0;
    const formato = new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    const alvo = Date.UTC(...p);
    let ms = alvo;
    for (let i = 0; i < 2; i++) {
      const v = Object.fromEntries(formato.formatToParts(ms).map((x) => [x.type, +x.value]));
      ms += alvo - Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second);
    }
    return ms;
  } catch {
    return new Date(...p).getTime();
  }
}

function lerData(valor, fuso) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(valor.trim());
  if (!m) return null;
  const p = [+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)];
  const z = m[7] ? 'UTC' : fuso;
  const dia = `${m[1]}-${m[2]}-${m[3]}`;
  return { p, z, inteiro: !m[4], v: m[4] ? instante(p, z) : dia };
}

function duracao(s) {
  const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s || '');
  return m ? ((+m[1] || 0) * 7 + (+m[2] || 0)) * DIA_MS + (+m[3] || 0) * 36e5 + (+m[4] || 0) * 6e4 + (+m[5] || 0) * 1e3 : null;
}

// Dias (AAAA, mês, dia em UTC) em que uma repetição acontece, até ao limite.
// Devolve null se a regra usar partes que a app não conhece.
function repeticoes(regra, inicio, limite) {
  const r = Object.fromEntries(regra.toUpperCase().split(';').map((x) => x.split('=')));
  const conhecidas = ['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'WKST'];
  if (Object.keys(r).some((k) => k && !conhecidas.includes(k)) || !['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.FREQ)) return null;
  const [a0, m0, d0] = inicio.p;
  const zero = Date.UTC(a0, m0, d0);
  const cada = +r.INTERVAL || 1;
  const maximo = +r.COUNT || Infinity;
  const ate = r.UNTIL ? lerData(r.UNTIL, inicio.z) : null;
  if (r.UNTIL && !ate) return null;
  const porDia = r.BYDAY?.split(',').map((x) => /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x));
  if (porDia?.some((x) => !x) || (r.FREQ === 'YEARLY' && porDia && !r.BYMONTH)) return null;
  const porDiaMes = r.BYMONTHDAY?.split(',').map(Number);
  const porMes = r.BYMONTH?.split(',').map(Number);
  const primeiroDia = DIAS.indexOf(r.WKST || 'MO');
  const semana = (t) => Math.floor((t - ((new Date(t).getUTCDay() - primeiroDia + 7) % 7) * DIA_MS) / DIA_MS / 7);
  const dias = [];
  let n = 0;
  for (let t = zero; t <= limite && n < maximo; t += DIA_MS) {
    const x = new Date(t), a = x.getUTCFullYear(), m = x.getUTCMonth(), d = x.getUTCDate(), s = x.getUTCDay();
    const passo = r.FREQ === 'DAILY' ? (t - zero) / DIA_MS : r.FREQ === 'WEEKLY' ? semana(t) - semana(zero) : r.FREQ === 'MONTHLY' ? (a - a0) * 12 + m - m0 : a - a0;
    if (t !== zero) { // o primeiro dia conta sempre
      if (passo % cada) continue;
      if (porMes ? !porMes.includes(m + 1) : r.FREQ === 'YEARLY' && !porDiaMes && m !== m0) continue;
      const ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
      if (porDiaMes && !porDiaMes.some((k) => (k < 0 ? ultimo + 1 + k : k) === d)) continue;
      if (porDia) {
        if (!porDia.some(([, k, nome]) => DIAS[s] === nome && (!k || (+k > 0 ? Math.ceil(d / 7) === +k : Math.ceil((ultimo - d + 1) / 7) === -k)))) continue;
      } else if (!porDiaMes) {
        if (r.FREQ === 'WEEKLY' && s !== new Date(zero).getUTCDay()) continue;
        if ((r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY') && d !== d0) continue;
      }
    }
    if (ate && (ate.inteiro || inicio.inteiro ? t > Date.UTC(...ate.p.slice(0, 3)) : instante([a, m, d, ...inicio.p.slice(3)], inicio.z) > ate.v)) break;
    n++;
    dias.push([a, m, d]);
  }
  return dias;
}

function lerIcs(ics) {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(ics)) return null;
  const blocos = [];
  let atual = null, dentro = 0;
  for (const linha of ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (/^BEGIN:VEVENT$/i.test(linha)) { atual = { EXDATE: [] }; dentro = 0; continue; }
    if (!atual) continue;
    if (/^END:VEVENT$/i.test(linha)) { blocos.push(atual); atual = null; continue; }
    // Ignora o que está dentro do evento mas não é dele, como os alarmes.
    if (/^BEGIN:/i.test(linha)) { dentro++; continue; }
    if (/^END:/i.test(linha)) { dentro--; continue; }
    const m = !dentro && /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^":;]*))*):(.*)$/.exec(linha);
    if (!m) continue;
    const nome = m[1].toUpperCase();
    const fuso = /;TZID="?([^";]+)"?/i.exec(m[2])?.[1];
    if (nome === 'EXDATE') atual.EXDATE.push(...m[3].split(',').map((v) => lerData(v, fuso)?.v));
    else if (['DTSTART', 'DTEND', 'RECURRENCE-ID'].includes(nome)) atual[nome] = lerData(m[3], fuso);
    else atual[nome] ??= m[3];
  }
  const limpo = (s) => (s || '').replace(/\\([\\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c)).replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '').trim();
  // Ocorrências alteradas de um evento repetido substituem a original.
  const alteradas = new Set(blocos.filter((b) => b['RECURRENCE-ID']).map((b) => b.UID + '|' + b['RECURRENCE-ID'].v));
  const ano = new Date().getFullYear();
  const desde = new Date(ano - 1, 0, 1).getTime(), limite = Date.UTC(ano + 2, 11, 31);
  const eventos = [];
  let incompletos = 0;
  for (const b of blocos) {
    const ini = b.DTSTART;
    if (!ini || /^CANCELLED$/i.test(b.STATUS || '')) continue;
    const base = { t: limpo(b.SUMMARY) || '(Sem título)', l: limpo(b.LOCATION), n: limpo(b.DESCRIPTION).slice(0, 1000) };
    const meu = (v) => (typeof v === 'string' ? data(v).getTime() : v);
    let dura = b.DTEND ? (ini.inteiro ? Date.UTC(...b.DTEND.p.slice(0, 3)) - Date.UTC(...ini.p.slice(0, 3)) : meu(b.DTEND.v) - ini.v) : duracao(b.DURATION) ?? 0;
    dura = ini.inteiro ? Math.max(1, Math.round(dura / DIA_MS)) : Math.max(0, dura);
    let dias = [ini.p.slice(0, 3)];
    if (b.RRULE && !b['RECURRENCE-ID']) {
      const r = repeticoes(b.RRULE, ini, limite);
      if (r) dias = r; else incompletos++;
    }
    for (const d of dias) {
      const i = ini.inteiro ? new Date(Date.UTC(...d)).toISOString().slice(0, 10) : instante([...d, ...ini.p.slice(3)], ini.z);
      if (!b['RECURRENCE-ID'] && (b.EXDATE.includes(i) || alteradas.has(b.UID + '|' + i))) continue;
      const f = ini.inteiro ? maisDias(i, dura) : i + dura;
      if (meu(f) >= desde && meu(i) <= limite) eventos.push({ ...base, i, f });
    }
  }
  return { eventos, incompletos };
}

async function importar(ficheiros) {
  const msg = $('#gmsg');
  let eventos = [], incompletos = 0;
  for (const f of ficheiros) {
    const r = lerIcs(await f.text().catch(() => ''));
    if (!r) {
      const imagem = f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|gif)$/i.test(f.name);
      msg.textContent = 'Nada foi importado. ' + (imagem
        ? 'Escolheste uma imagem e a app não consegue ler eventos em imagens ou capturas de ecrã. Precisas do ficheiro .ics do Google Calendar: vê os passos em "Como obter o ficheiro".'
        : /\.zip$/i.test(f.name)
          ? 'Escolheste um .zip. Extrai-o primeiro e importa os ficheiros .ics que estão lá dentro.'
          : `"${f.name}" não é um ficheiro .ics. Vê os passos em "Como obter o ficheiro".`);
      $('#gajuda').open = true;
      msg.scrollIntoView({ block: 'center' });
      return;
    }
    eventos.push(...r.eventos);
    incompletos += r.incompletos;
  }
  // O mesmo evento pode vir em dois calendários (por exemplo, os feriados).
  eventos = [...new Map(eventos.map((e) => [e.t + '|' + e.i + '|' + e.f, e])).values()];
  if (!eventos.length) { msg.textContent = 'Não encontrei eventos recentes ou futuros. Nada foi importado.'; return; }
  const nova = { eventos, em: Date.now() };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(nova));
  } catch {
    msg.textContent = 'Não ficou guardado neste telemóvel. Tenta de novo.';
    return;
  }
  agenda = nova;
  mostrar();
  msg.textContent = (eventos.length === 1 ? '1 evento importado.' : eventos.length + ' eventos importados.') +
    (incompletos ? ` Em ${incompletos}, a repetição não é suportada e só aparece a primeira data.` : '');
}

/* Mês */

function eventosDe(dia) {
  const a = data(dia).getTime(), b = data(maisDias(dia, 1)).getTime();
  return (agenda?.eventos ?? [])
    .filter((e) => (typeof e.i === 'string' ? e.i <= dia && dia < e.f : e.i < b && (e.f > a || e.i >= a)))
    .sort((x, y) => (typeof y.i === 'string') - (typeof x.i === 'string') || (typeof x.i === 'string' ? x.t.localeCompare(y.t) : x.i - y.i));
}

function horas(e) {
  if (typeof e.i === 'string') return 'Todo o dia';
  const hora = (ms) => new Date(ms).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  const curto = (ms) => new Date(ms).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' });
  if (e.f === e.i) return hora(e.i);
  return texto(new Date(e.i)) === texto(new Date(e.f)) ? `${hora(e.i)} – ${hora(e.f)}` : `${curto(e.i)}, ${hora(e.i)} – ${curto(e.f)}, ${hora(e.f)}`;
}

function mostrar() {
  const primeiro = data(mes);
  const total = new Date(primeiro.getFullYear(), primeiro.getMonth() + 1, 0).getDate();
  const nome = primeiro.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
  $('#gmes').textContent = nome[0].toUpperCase() + nome.slice(1);
  $('#ghoje').hidden = mes === hoje.slice(0, 7) && escolhido === hoje;

  const porExtenso = (s) => data(s).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  const botoes = Array.from({ length: total }, (_, k) => {
    const dia = `${mes}-${String(k + 1).padStart(2, '0')}`;
    const eventos = eventosDe(dia);
    const b = criar('button', dia === hoje ? 'hoje' : '');
    b.type = 'button';
    b.dataset.dia = dia;
    b.setAttribute('aria-pressed', dia === escolhido);
    if (dia === hoje) b.setAttribute('aria-current', 'date');
    b.setAttribute('aria-label', porExtenso(dia) + (eventos.length ? ': ' + eventos.map((e) => e.t).join(', ') : ''));
    // Na célula só cabe o código do turno ("M5"); o nome completo aparece em baixo.
    b.append(criar('b', '', String(k + 1)), ...eventos.slice(0, 2).map((e) => criar('span', '', e.t.replace(/^Turno (?=\S)/i, ''))));
    if (eventos.length > 2) b.append(criar('em', '', '+' + (eventos.length - 2)));
    return b;
  });
  botoes[0].style.gridColumnStart = ((primeiro.getDay() + 6) % 7) + 1;
  $('#gdias').replaceChildren(...botoes);

  $('#gdia').textContent = (escolhido === hoje ? 'Hoje, ' : '') + porExtenso(escolhido);
  const lista = eventosDe(escolhido).map((e) => {
    const el = criar('div', 'evento');
    el.append(criar('small', '', horas(e)), criar('b', '', e.t));
    if (e.l) el.append(criar('p', '', e.l));
    if (e.n) el.append(criar('p', '', e.n));
    return el;
  });
  $('#gev').replaceChildren(...(lista.length ? lista : [criar('p', 'dim', 'Sem eventos neste dia.')]));
  $('#gest').textContent = agenda ? `Importado a ${new Date(agenda.em).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Ainda não importaste o teu calendário.';
}

function escolher(dia) {
  escolhido = dia;
  mes = dia.slice(0, 7);
  mostrar();
}
function mudarMes(n) {
  const d = data(mes);
  d.setMonth(d.getMonth() + n);
  const novo = texto(d);
  escolher(novo.slice(0, 7) === hoje.slice(0, 7) ? hoje : novo);
}
$('#gant').addEventListener('click', () => mudarMes(-1));
$('#gseg').addEventListener('click', () => mudarMes(1));
$('#ghoje').addEventListener('click', () => escolher(hoje));
$('#gdias').addEventListener('click', (e) => {
  const dia = e.target.closest('button')?.dataset.dia;
  if (!dia) return;
  escolher(dia);
  $(`[data-dia="${dia}"]`).focus({ preventScroll: true });
});
$('#gimp').addEventListener('click', () => $('#gfich').click());
$('#gfich').addEventListener('change', async (e) => {
  const ficheiros = [...e.target.files];
  if (ficheiros.length) await importar(ficheiros);
  e.target.value = '';
});

// Passa para o novo dia quando a app volta a ser aberta.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const agora = texto(new Date());
  if (agora !== hoje) { hoje = agora; escolher(hoje); }
});
// Mantém a agenda igual se a app estiver aberta em dois sítios.
window.addEventListener('storage', (e) => { if (e.key === CHAVE) { agenda = ler(); mostrar(); } });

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
if (ultimo === 'tarefas') ultimo = 'agenda'; // nome antigo do separador
abrir(document.querySelector(`[data-ecra="${CSS.escape(ultimo)}"]`) ? ultimo : 'peso');

mostrar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

function aEscrever() {
  return document.activeElement?.closest('#fc') ||
    [...document.querySelectorAll('#kg, #nota, #alt, #dados, #vsis, #vdias, #vfc, #vnota, #fk input, #fa input, #apdff, #dnome')].some((c) => c.value);
}

// Atualização automática: ao voltar à app, compara os ficheiros publicados com
// os que estão abertos e recarrega se houver uma versão nova. Os dados mantêm-se.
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
