'use strict';
// Peso, IMC, sinais vitais, medicação, corridas e análises.
{
const $=i=>document.getElementById(i),DAY=864e5;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const nf=(n,d=2)=>Number(n).toLocaleString('pt-PT',{maximumFractionDigits:d});
const num=s=>{s=String(s).trim().replace(',','.');return /^\d+(\.\d+)?$/.test(s)?+s:NaN};
const p2=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const D=s=>{const[a,b,c]=String(s).split('-');return new Date(+a,b-1,+c,12)};
const add=(s,n)=>{const d=D(s);d.setDate(d.getDate()+n);return iso(d)};
const diff=(a,b)=>Math.round((D(b)-D(a))/DAY);
const fd=(s,o={day:'numeric',month:'short'})=>D(s).toLocaleDateString('pt-PT',o);
const today=()=>iso(new Date());
const nome={deitar:'ao deitar',levantar:'ao levantar'};
const C0={meta1:'',meta2:'',altura:'',un:'',mg:'',med:''};
let db=null,A=[],aEdit=null,aPdf=false,K=[],kEdit=null,V=[],MD=[],TD=[],vEdit=null,vT=false,P=[],T=[],C={...C0},ready=0,edit=null,dT=false,mT=false,tT=false,timer;
// [id do campo, chave, nome, mínimo e máximo plausíveis, aceita uma casa decimal]
const VF=[['vsis','sis','tensão máxima',50,300],['vdias','dias','tensão mínima',20,200],['vfc','fc','frequência cardíaca',20,250],['vspo2','spo2','saturação de oxigénio',50,100],['vgli','gli','glicemia capilar',10,800],['vtemp','temp','temperatura',30,45,1]];
const vValido=(x,[,,,lo,hi,dec])=>x>=lo&&x<=hi&&(dec?Math.round(x*10)/10===x:Number.isInteger(x));
const ord=p=>D(p.data).getTime()+(p.momento==='deitar'?.45:-.2)*DAY;

function toast(t,undo){const e=$('toast');e.hidden=false;e.querySelector('span').textContent=t;const b=e.querySelector('button');b.hidden=!undo;b.onclick=async()=>{e.hidden=true;try{await undo()}catch{toast('Não foi possível anular.')}};clearTimeout(timer);timer=setTimeout(()=>e.hidden=true,8000)}
const strip=o=>{const{id,...r}=o;return r};
async function del(col,o){try{await db.doc(col+'/'+o.id).delete();toast('Registo apagado.',()=>db.doc(col+'/'+o.id).set(strip(o)))}catch{toast('Não foi possível apagar. Tenta de novo.')}}

function defaults(){const h=new Date().getHours();
 if(!mT&&!edit)$(h>=4&&h<16?'mlevantar':'mdeitar').checked=true;
 if(!dT&&!edit)$('dia').value=h<4&&$('mdeitar').checked?add(today(),-1):today();
 if(!tT)$('tdia').value=today();
 if(!vT&&!vEdit){$('vdata').value=today();$('vhora').value=agora()}}
function pend(){const s=[...T].sort((a,b)=>a.data<b.data?-1:1),out=[],t=today();let next=null;
 s.forEach((x,i)=>{const lim=s[i+1]?add(s[i+1].data,-3):null;let d=add(x.data,7);
  if(lim)while(d<lim){out.push(d);d=add(d,7)}else{while(d<t){out.push(d);d=add(d,7)}next=d}});
 return{out,next}}

function render(){
 P.sort((a,b)=>ord(a)-ord(b));const last=P.at(-1),N=P.filter(p=>p.momento==='deitar'),L=N.at(-1),F=N[0];
 $('num').firstChild.data=last?nf(last.kg):'–';
 $('quando').textContent=last?fd(last.data,{day:'numeric',month:'long'})+', '+nome[last.momento]:ready?'Regista o primeiro peso aqui em baixo.':'A carregar os registos…';
 const metas=C.meta1&&C.meta2;document.querySelector('.hero').classList.toggle('semmetas',!metas);
 const a=F&&metas?Math.max(F.kg,C.meta1+.1):null,span=a-C.meta2;
 $('k0').textContent=F?nf(F.kg)+' início':'';$('k2').textContent='Metas: '+nf(C.meta1)+' e '+nf(C.meta2);
 $('m1').style.left=a?100*(a-C.meta1)/span+'%':'80%';
 $('fill').style.width=L&&a?Math.max(0,Math.min(100,100*(a-L.kg)/span))+'%':0;
 $('falta').textContent=!metas?(last?'Define as metas em "Metas e dados".':''):!L?'':L.kg>C.meta1?`Ao deitar: ${nf(L.kg)} kg. Faltam ${nf(L.kg-C.meta1)} kg para os ${nf(C.meta1)}.`:L.kg>C.meta2?`1.ª meta atingida. Faltam ${nf(L.kg-C.meta2)} kg para os ${nf(C.meta2)}.`:'2.ª meta atingida. Agora é manter.';
 // ritmo: ultimas 4 semanas
 let r=null;if(L){const b=N.find(p=>diff(p.data,L.data)<=28),n=diff(b.data,L.data);if(n>=7)r=(L.kg-b.kg)/n*7}
 const sg=x=>(x>0?'+':x<0?'−':'')+nf(Math.abs(x),1)+' kg';
 $('f1').textContent=r===null?'–':sg(r);
 let nt=null;for(const p of P)if(p.momento==='levantar'){const q=N.find(x=>x.data===add(p.data,-1));if(q)nt=p.kg-q.kg}
 $('f2').textContent=nt===null?'–':sg(nt);
 $('f3').textContent=last&&C.altura?nf(last.kg/(C.altura/100)**2,1):'–';
 let m='';if(r!==null){if(r<-1)m='O ritmo está acima do habitual de 0,5 a 1 kg por semana. Vale a pena falar disso com a tua médica. ';
  const alvo=L.kg>C.meta1?C.meta1:C.meta2,f=L.kg-alvo;if(metas&&f>0)m+=`A 0,5 a 1 kg por semana, chegas aos ${nf(alvo)} kg entre ${fd(add(L.data,Math.ceil(f*7)))} e ${fd(add(L.data,Math.ceil(f*14)))}.`}
 else m='O ritmo aparece quando houver pesos ao deitar com pelo menos 7 dias de intervalo.';
 $('ritmo').textContent=m;
 // tomas
 const{out,next}=pend(),t=today();$('mednome').textContent=C.med||'Medicação';
 $('prox').textContent=next?'Próxima toma: '+fd(next,{weekday:'long',day:'numeric',month:'long'}):'Regista a primeira toma';
 $('proxs').textContent=next?(next===t?'É hoje':'Daqui a '+diff(t,next)+(diff(t,next)===1?' dia':' dias'))+(C.un?`, ${nf(C.un)} un`:'')+(C.mg?`, ${nf(C.mg)} mg`:''):'';
 const rows=[...out.map(d=>({data:d,p:1})),...T].sort((a,b)=>a.data<b.data?1:-1);
 $('tomas').innerHTML=rows.map(x=>x.p?`<div class="row"><span>${fd(x.data)}: tomaste?</span><button class="go" data-ok="${esc(x.data)}">Tomei</button><button data-no="${esc(x.data)}">Não</button></div>`:`<div class="row"><span>${fd(x.data)}: ${x.estado==='falhada'?'não tomada':x.un?nf(x.un)+' un':'tomada'}</span><button data-dt="${esc(x.id)}">Apagar</button></div>`).join('');
 // historico
 $('hist').innerHTML=[...P].reverse().map(p=>`<div class="row"><div><b>${nf(p.kg)} kg</b><span>${fd(p.data)}, ${nome[p.momento]||''}</span>${p.nota?`<small>${esc(p.nota)}</small>`:''}</div><button data-ed="${esc(p.id)}">Editar</button><button data-dp="${esc(p.id)}">Apagar</button></div>`).join('')||'<p class="dim">Os pesos que guardares aparecem aqui.</p>';
 draw();corridas();diarias()}

// medicação diária: uma toma por dia. Depois da meia-noite, a toma ao deitar ainda é a da véspera.
const quando={deitar:'ao deitar',levantar:'ao levantar',almoco:'ao almoço',jantar:'ao jantar'};
const diaDe=m=>m.momento==='deitar'&&new Date().getHours()<4?add(today(),-1):today();
function diarias(){const abertas=new Set([...document.querySelectorAll('#diarias details[open]')].map(e=>e.dataset.h));
 $('diarias').innerHTML=[...MD].sort((a,b)=>a.id<b.id?-1:1).map(m=>{
  const h=diaDe(m),ds=[];for(let d=h;d>=m.inicio&&ds.length<30;d=add(d,-1))ds.push(d);if(!ds.length)ds.push(h);
  const est=d=>TD.find(t=>t.med===m.id&&t.data===d)?.estado,quem=d=>d===today()?'Hoje':d===add(today(),-1)?'Ontem':fd(d);
  const linha=d=>{const e=est(d),k=`data-m="${esc(m.id)}" data-d="${esc(d)}"`;return`<div class="row"><span>${quem(d)}: ${e?e==='tomada'?'tomada':'não tomada':d===h?'por registar':'tomaste?'}</span>${e?`<button ${k} data-a="apagar">Apagar</button>`:`<button class="go" ${k} data-a="tomada">Tomei</button><button ${k} data-a="falhada">Não</button>`}</div>`};
  // À vista: o dia de hoje e a véspera, se ainda estiver por registar.
  const n=ds[1]&&!est(ds[1])?2:1,resto=ds.slice(n);
  return`<article class="med"><h3>${esc(m.nome)}</h3><p class="dim">1 toma por dia, ${quando[m.momento]}</p>${ds.slice(0,n).map(linha).join('')}<details data-h="${esc(m.id)}"${abertas.has(m.id)?' open':''}><summary>Dias anteriores</summary>${resto.map(linha).join('')||'<p class="dim">Os dias anteriores aparecem aqui.</p>'}<button data-m="${esc(m.id)}" data-a="remover">Remover esta medicação</button></details></article>`}).join('')||'<p class="dim">As medicações que tomas todos os dias aparecem aqui.</p>'}

// corridas: {data, hora, km, seg, fc, kcal, elev}
const KF=['kdia','khora','kkm','ktempo','kfc','kcal','kelev'];
const dur=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return(h?h+':'+p2(m):m)+':'+p2(s%60)};
const seg=t=>{t=t.trim().toLowerCase().replace(/\s|min$/g,'');let m=/^(\d+)h(\d{0,2})$/.exec(t);if(m)return m[1]*3600+(+m[2]||0)*60;if(/^\d+$/.test(t))return t*60;m=/^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(t);return m?(+m[1]||0)*3600+m[2]*60+ +m[3]:NaN};
const seguna=s=>add(s,-((D(s).getDay()+6)%7));
function corridas(){K.sort((a,b)=>a.data+(a.hora||'')<b.data+(b.hora||'')?-1:1);
 const l=K.at(-1),s0=seguna(today()),W=[...Array(10)].map((_,i)=>add(s0,-7*(9-i)));
 $('cres').textContent=l?`Última corrida: ${fd(l.data,{day:'numeric',month:'long'})}, ${nf(l.km)} km a ${dur(l.seg/l.km)} por km.`:'As corridas que guardares aparecem aqui.';
 const S=W.map(w=>{const f=add(w,6),q=P.filter(p=>p.data>=w&&p.data<=f);return{w,km:K.filter(k=>k.data>=w&&k.data<=f).reduce((n,k)=>n+k.km,0),kg:q.length?q.reduce((n,p)=>n+p.kg,0)/q.length:null}}),mx=Math.max(1,...S.map(x=>x.km));
 $('sem').innerHTML=S.map(x=>`<div>${x.km?nf(x.km,1):''}<i style="height:${x.km?Math.max(4,90*x.km/mx):2}px"></i><em>${x.w.slice(8)}/${x.w.slice(5,7)}</em><b>${x.kg?nf(x.kg,1):'–'}</b></div>`).join('');
 $('cor').innerHTML=[...K].reverse().map(k=>{const q=P.filter(p=>Math.abs(diff(p.data,k.data))<=7).sort((a,b)=>Math.abs(diff(a.data,k.data))-Math.abs(diff(b.data,k.data)))[0];
  const x=[dur(k.seg),dur(k.seg/k.km)+' /km',k.fc&&nf(k.fc,0)+' bpm',k.kcal&&nf(k.kcal,0)+' kcal',typeof k.elev==='number'&&'+'+nf(k.elev,0)+' m',q&&'peso '+nf(q.kg)+' kg'].filter(Boolean).join(' · ');
  return`<div class="row"><div><b>${nf(k.km)} km</b><span>${fd(k.data,{day:'numeric',month:'short',year:'numeric'})}</span><small>${esc(x)}</small></div><button data-ke="${esc(k.id)}">Editar</button><button data-kd="${esc(k.id)}">Apagar</button></div>`}).join('')}
function kstop(){kEdit=null;$('fk').reset();$('kt').textContent='Acrescentar corrida';$('kcancel').hidden=true}
$('kcancel').onclick=()=>{kstop();$('kmsg').textContent=''};
$('cor').onclick=e=>{const d=e.target.dataset,k=K.find(x=>x.id===(d.ke||d.kd));if(!k)return;if(d.kd){if(kEdit===k.id)kstop();return del('corridas',k)}
 kEdit=k.id;const t=v=>v==null?'':String(v).replace('.',',');$('kdia').value=k.data;$('khora').value=k.hora||'';$('kkm').value=t(k.km);$('ktempo').value=dur(k.seg);$('kfc').value=t(k.fc);$('kcal').value=t(k.kcal);$('kelev').value=t(k.elev);
 $('kt').textContent='Editar corrida';$('kcancel').hidden=false;$('dk').open=true;$('kt').scrollIntoView()};
$('fk').onsubmit=async e=>{e.preventDefault();const m=$('kmsg');if(off(m))return;const data=$('kdia').value,hora=$('khora').value,km=num($('kkm').value),s=seg($('ktempo').value);
 if(!data||data>today()){m.textContent='Escolhe uma data até hoje.';return}
 if(!(km>0&&km<=300)){m.textContent='Escreve a distância em km, por exemplo 10,05.';$('kkm').focus();return}
 if(!(s/km>=140&&s/km<=1500)){m.textContent='Revê o tempo. Usa minutos:segundos (57:27) ou horas:minutos:segundos (1:12:30).';$('ktempo').focus();return}
 const v={data,hora,km,seg:s};for(const[i,c,n,lo,hi]of[['kfc','fc','frequência cardíaca',30,250],['kcal','kcal','calorias',1,20000],['kelev','elev','elevação',0,10000]]){const t=$(i).value.trim();if(!t)continue;const x=num(t);if(!(x>=lo&&x<=hi)){m.textContent=`Revê o valor de ${n}.`;$(i).focus();return}v[c]=x}
 const dup=hora&&K.find(k=>k.id!==kEdit&&k.data===data&&k.hora===hora);if(dup){m.textContent='Já há uma corrida nessa data e hora. Edita-a na lista.';return}
 const was=kEdit&&K.find(k=>k.id===kEdit),id=was?was.id:data+'-'+Date.now();
 try{await db.doc('corridas/'+id).set(v);m.textContent='';kstop();toast('Corrida guardada.',()=>was?db.doc('corridas/'+id).set(strip(was)):db.doc('corridas/'+id).delete())}catch{m.textContent='Não ficou guardado. Tenta de novo.'}};

// sinais vitais: {data, hora, sis, dias, fc, spo2, gli, temp, nota}. Cada parâmetro pode vir em separado.
// Escalões da tensão medida no consultório (DGS/ESC); conta o pior dos dois valores.
const ta=(s,d)=>s>=180||d>=110?['Na faixa de hipertensão grau 3',1]:s>=160||d>=100?['Na faixa de hipertensão grau 2',1]:s>=140||d>=90?['Na faixa de hipertensão grau 1',1]:s<90||d<60?['Baixa',1]:s>=130||d>=85?['Normal alta',0]:s>=120||d>=80?['Normal',0]:['Ótima',0];
const pulso=f=>f<60?['Abaixo de 60. Pode ser normal em quem treina',0]:f<=100?['Normal em repouso',0]:['Alta em repouso',1];
const oxi=s=>s>=95?['Normal',0]:s>90?['Abaixo do normal',1]:['Muito baixa',1];
// A glicemia capilar não diz se foi em jejum, por isso o texto cobre os dois casos.
const glic=g=>g<70?['Baixa',1]:g<100?['Normal',0]:g<140?['Normal depois de comer. Em jejum, acima do normal',0]:g<200?['Acima do normal, mesmo 2 horas depois de comer',1]:['Alta',1];
const febre=t=>t<35?['Muito baixa',1]:t<36?['Um pouco baixa',0]:t<37.5?['Normal',0]:t<38?['Um pouco alta',0]:['Febre',1];
// [chave, nome, unidade, estado, aviso urgente]
const SV=[['fc','Frequência cardíaca','bpm',pulso],
['spo2','Saturação de oxigénio','%',oxi,s=>s<=90&&'Saturação de oxigénio muito baixa. Aquece as mãos, tira o verniz das unhas e repete a medição. Se continuar em 90% ou menos, contacta já o SNS 24 (808 24 24 24). Se tiveres falta de ar, lábios azulados, dor no peito ou confusão, liga para o 112.'],
['gli','Glicemia capilar','mg/dL',glic,g=>g<70?'Glicemia baixa. Se consegues engolir, toma 15 g de açúcar (2 a 3 pacotes) e repete a medição ao fim de 15 minutos. Se continuar abaixo de 70, repete o açúcar. Em caso de confusão, desmaio ou convulsões, alguém deve ligar para o 112 e não te dar nada pela boca.':g>=300&&'Glicemia muito alta. Lava as mãos e repete a medição. Se continuar assim, contacta a tua médica ou o SNS 24 (808 24 24 24). Se tiveres vómitos, muita sonolência, confusão ou respiração acelerada, liga para o 112.'],
['temp','Temperatura','°C',febre,t=>t<35?'Temperatura muito baixa. Repete a medição. Se continuar abaixo de 35 °C, agasalha-te e contacta o SNS 24 (808 24 24 24). Se houver confusão ou muita sonolência, liga para o 112.':t>=40&&'Febre muito alta. Contacta o SNS 24 (808 24 24 24). Se houver confusão, falta de ar, rigidez do pescoço ou convulsões, liga para o 112.']];
const comU=(x,u)=>nf(x,1)+(u==='%'?'':' ')+u;
const quandoV=v=>new Date(D(v.data).setHours(+v.hora.slice(0,2),+v.hora.slice(3))).getTime(),agora=()=>{const d=new Date();return p2(d.getHours())+':'+p2(d.getMinutes())};
const dataV=v=>fd(v.data,{day:'numeric',month:'long',...(v.data.slice(0,4)===today().slice(0,4)?{}:{year:'numeric'})})+' às '+v.hora;
function sinais(){V.sort((a,b)=>quandoV(a)-quandoV(b));
 const t=V.findLast(v=>v.sis),U=SV.map(s=>[s,V.findLast(v=>v[s[0]])]).filter(([,v])=>v),cx=(n,v,x,u,[s,al])=>`<div><h3>${n}</h3><b>${x}<small>${u}</small></b><p class="st ${al?'al':''}">${s}</p><p>${dataV(v)}</p></div>`;
 $('vult').innerHTML=t||U.length?`<div class="two">${t?cx('Tensão arterial',t,t.sis+'/'+t.dias,'mmHg',ta(t.sis,t.dias)):''}${U.map(([[k,n,u,e],v])=>cx(n,v,nf(v[k],1),u,e(v[k]))).join('')}</div>`
  +(t&&(t.sis>=180||t.dias>=110)&&diff(t.data,today())<=1?'<p class="urg">Tensão muito alta. Repete a medição depois de 5 minutos em repouso. Se continuar assim, contacta a tua médica ou o SNS 24 (808 24 24 24). Se tiveres dor no peito, falta de ar, fraqueza num lado do corpo, dificuldade em falar ou alterações da visão, liga já para o 112.</p>':'')
  +U.map(([[k,,,,av],v])=>{const a=diff(v.data,today())<=1&&av?.(v[k]);return a?`<p class="urg">${a}</p>`:''}).join(''):'<p>Regista a primeira avaliação aqui em baixo.</p>';
 $('vhist').innerHTML=[...V].reverse().map(v=>`<div class="row"><div>${v.sis?`<b>${v.sis}/${v.dias} mmHg</b>`:''}${SV.map(([k,,u])=>v[k]?`<b>${comU(v[k],u)}</b>`:'').join('')}<small>${esc(dataV(v))}${v.sis?' · '+ta(v.sis,v.dias)[0]:''}</small>${v.nota?`<small>${esc(v.nota)}</small>`:''}</div><button data-ve="${esc(v.id)}">Editar</button><button data-vd="${esc(v.id)}">Apagar</button></div>`).join('')||'<p class="dim">As avaliações que guardares aparecem aqui.</p>';
 drawV()}
let vSel=null,GV=null;
function drawV(){const W=$('chv').clientWidth;if(!W)return;
 const from=per?add(today(),1-per):'',Q=V.filter(v=>v.data>=from),md=(k,c=1)=>{const q=Q.filter(v=>v[k]);return q.length?Math.round(c*q.reduce((n,v)=>n+v[k],0)/q.length)/c:null};
 GV=null;$('tipv').textContent='';
 const s=md('sis'),d=md('dias');
 $('vmed').textContent=[s&&`Tensão média: ${s}/${d} mmHg`,...SV.map(([k,n,u])=>{const x=md(k,k==='temp'?10:1);return x&&`${n} média: ${comU(x,u)}`})].filter(Boolean).join(' · ');
 const x0=per?D(from).getTime()-DAY/2:Q.length?quandoV(Q[0]):0,x1=per?D(today()).getTime()+DAY/2:Q.length?Math.max(quandoV(Q.at(-1)),x0+7*DAY):1,L=32,R=W-52,X=v=>L+8+(quandoV(v)-x0)/(x1-x0)*(R-L-16);
 if(Q.length){const at=Q.find(v=>v.id===vSel)??Q.at(-1);GV={Q,X,at};
  $('tipv').textContent=dataV(at)+': '+[at.sis&&`${at.sis}/${at.dias} mmHg`,...SV.map(([k,,u])=>at[k]&&comU(at[k],u))].filter(Boolean).join(', ')}
 // u: arredondamento da escala; ps: intervalos possíveis entre linhas; max: limite do eixo
 const graf=(id,H,ks,refs,u=10,ps=[10,20,40,50],max=1/0)=>{const el=$(id),q=Q.filter(v=>v[ks[0][0]]);
  if(!q.length){el.innerHTML=`<text x="0" y="30">${V.some(v=>v[ks[0][0]])?'Sem registos neste período.':'O gráfico aparece com o primeiro registo.'}</text>`;return}
  const vs=[...q.flatMap(v=>ks.map(([k])=>v[k])),...refs],hi=Math.min(max,Math.ceil((Math.max(...vs)+.4*u)/u)*u),lo=Math.floor((Math.min(...vs)-.4*u)/u)*u,Y=n=>12+(hi-n)/(hi-lo)*(H-44),st=ps.find(n=>(hi-lo)/n<=H/40)||10*u;let o='';
  for(let k=Math.ceil(lo/st)*st;k<=hi;k+=st)o+=`<line x1="${L}" x2="${R}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--line)" opacity=".55"/><text x="0" y="${Y(k)+5}">${nf(k,1)}</text>`;
  for(const k of refs)o+=`<line x1="${L}" x2="${R}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="3 5"/>`;
  const dx=X(GV.at);o+=`<line x1="${dx}" x2="${dx}" y1="8" y2="${H-32}" stroke="var(--dim)"/><text x="${L}" y="${H-6}">${fd(per?from:Q[0].data)}</text><text x="${R}" y="${H-6}" text-anchor="end">${fd(iso(new Date(per?D(today()):x1)))}</text>`;
  const E=ks.map(([k,c,cheio])=>{o+=`<polyline fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${q.map(v=>X(v)+','+Y(v[k])).join(' ')}"/>`
   +q.filter(v=>q.length<40||v===GV.at).map(v=>`<circle cx="${X(v)}" cy="${Y(v[k])}" r="${v===GV.at?6:4.5}" fill="${cheio?c:'var(--bg)'}" stroke="${c}" stroke-width="2.5"/>`).join('');
   return{y:Y(q.at(-1)[k]),c,t:q.at(-1)[k]}});
  if(E[1]&&E[1].y-E[0].y<18)E[1].y=E[0].y+18;
  el.innerHTML=o+E.map(e=>`<circle cx="${R+9}" cy="${e.y}" r="4" fill="${e.c}"/><text x="${R+18}" y="${e.y+5}" style="fill:var(--ink);font-weight:600">${nf(e.t,1)}</text>`).join('')};
 graf('chv',260,[['sis','var(--noite)',1],['dias','var(--dia)',0]],[135,85]);
 graf('chf',180,[['fc','var(--noite)',1]],[]);
 // Os restantes gráficos só aparecem quando há registos.
 for(const[i,k,...r]of[['cho','spo2',[95],5,[5,10],100],['chg','gli',[70],10,[10,20,40,50,100,200]],['cht','temp',[38],1,[.5,1,2,5]]]){$(i).parentElement.hidden=!V.some(v=>v[k]);graf(i,180,[[k,'var(--noite)',1]],...r)}}
for(const i of['chv','chf','cho','chg','cht']){
 $(i).onpointerdown=$(i).onpointermove=e=>{if(!GV)return;const x=e.clientX-$(i).getBoundingClientRect().left,f=v=>Math.abs(GV.X(v)-x),v=GV.Q.reduce((a,b)=>f(b)<f(a)?b:a);if(v!==GV.at){vSel=v.id;drawV()}};
 $(i).onkeydown=e=>{const n={ArrowLeft:-1,ArrowRight:1}[e.key];if(!n||!GV)return;e.preventDefault();vSel=GV.Q[Math.max(0,Math.min(GV.Q.length-1,GV.Q.indexOf(GV.at)+n))].id;drawV()}}
function vstop(){vEdit=null;vT=false;$('fv').reset();$('vt').textContent='Registar avaliação';$('vsave').textContent='Guardar avaliação';$('vcancel').hidden=true;defaults()}
$('vcancel').onclick=()=>{vstop();$('vmsg').textContent=''};
$('vdata').oninput=$('vhora').oninput=()=>vT=true;
document.querySelector('[data-ecra=sinais]').addEventListener('click',()=>defaults());
$('vhist').onclick=e=>{const d=e.target.dataset,v=V.find(x=>x.id===(d.ve||d.vd));if(!v)return;if(d.vd){if(vEdit===v.id)vstop();return del('sinais',v)}
 vEdit=v.id;$('vmsg').textContent='';for(const[i,k]of[...VF,['vdata','data'],['vhora','hora'],['vnota','nota']])$(i).value=k==='temp'&&v.temp?nf(v.temp,1):v[k]??'';
 $('vt').textContent='Editar avaliação';$('vsave').textContent='Guardar alteração';$('vcancel').hidden=false;$('vt').scrollIntoView()};
$('fv').onsubmit=async e=>{e.preventDefault();const m=$('vmsg');if(off(m))return;defaults();
 const v={data:$('vdata').value,hora:$('vhora').value,nota:$('vnota').value.trim()};
 for(const c of VF){const[i,k,n,lo,hi,dec]=c;const t=$(i).value.trim();if(!t)continue;const x=num(t);if(!vValido(x,c)){m.textContent=`Revê a ${n}. Escreve um número ${dec?'com até uma casa decimal,':'inteiro'} entre ${lo} e ${hi}.`;$(i).focus();return}v[k]=x}
 if(!VF.some(([,k])=>v[k])){m.textContent='Escreve pelo menos um valor.';$('vsis').focus();return}
 if(!v.sis!==!v.dias){m.textContent='Escreve os dois valores da tensão: a máxima e a mínima.';$(v.sis?'vdias':'vsis').focus();return}
 if(v.sis<=v.dias){m.textContent='A tensão máxima tem de ser maior do que a mínima. Vê se não estão trocadas.';$('vsis').focus();return}
 if(!v.data||!v.hora||v.data+v.hora>today()+agora()){m.textContent='Escolhe uma data e hora até agora.';return}
 if(V.some(x=>x.id!==vEdit&&x.data===v.data&&x.hora===v.hora)){m.textContent='Já há uma avaliação nessa data e hora. Edita-a no histórico ou muda a hora.';return}
 const was=vEdit&&V.find(x=>x.id===vEdit),id=was?was.id:v.data+'-'+Date.now();
 try{await db.doc('sinais/'+id).set(v);m.textContent='';vstop();vSel=null;drawV();toast(was?'Avaliação atualizada.':'Avaliação guardada.',()=>was?db.doc('sinais/'+id).set(strip(was)):db.doc('sinais/'+id).delete())}catch{m.textContent='Não ficou guardado. Tenta de novo.'}};

// [campo, nome, unidade, min plausivel, max plausivel, estado(v)=>[texto, alerta], referencia]
const M=[
['gli','Glicemia em jejum','mg/dL',20,800,v=>v<70?['Baixa',1]:v<100?['Normal',0]:v<110?['No limite',0]:v<126?['Alterada, faixa intermédia',1]:['Na faixa de diabetes, a confirmar',1],'Diabetes: a partir de 126'],
['a1c','HbA1c','%',3,20,v=>v<5.7?['Normal',0]:v<6.5?['Faixa intermédia',1]:['Na faixa de diabetes, a confirmar',1],'Normal: abaixo de 5,7'],
['ct','Colesterol total','mg/dL',50,700,v=>v<190?['Dentro da referência',0]:['Alto',1],'Referência: abaixo de 190'],
['ldl','LDL','mg/dL',5,500,v=>v<116?['Dentro da referência geral',0]:['Alto',1],'Referência geral: abaixo de 116'],
['hdl','HDL','mg/dL',5,200,v=>v<40?['Baixo',1]:['Dentro da referência',0],'Homens: 40 ou mais'],
['nhdl','Não-HDL','mg/dL',10,600,v=>v<145?['Dentro da referência geral',0]:['Alto',1],'Referência geral: abaixo de 145'],
['tg','Triglicéridos','mg/dL',10,5000,v=>v<150?['Normal',0]:['Altos',1],'Referência: abaixo de 150']];
const da=(d,l)=>d.length===4?d:d.length===7?D(d+'-01').toLocaleDateString('pt-PT',{month:l?'long':'2-digit',year:l?'numeric':'2-digit'}):D(d).toLocaleDateString('pt-PT',l?{day:'numeric',month:'long',year:'numeric'}:{month:'2-digit',year:'2-digit'});
function analises(){A.sort((a,b)=>a.data<b.data?-1:1);
 $('ans').innerHTML=M.map(([k,n,u,,,f,ref])=>{const q=A.filter(a=>typeof a[k]==='number');if(!q.length)return k==='a1c'||k==='gli'?`<div class="an"><div><h3>${n}</h3><p>Ainda sem valor. ${ref}</p></div></div>`:'';
  const l=q.at(-1),[t,al]=f(l[k]),z=q.slice(-5),mx=Math.max(...z.map(a=>a[k]));
  return`<div class="an"><div><h3>${n}</h3><b>${nf(l[k],1)}<small>${u}</small></b><p class="st ${al?'al':''}">${t}</p><p>${da(l.data,1)}</p><p>${ref}</p></div><div class="cols">${z.map(a=>`<div>${nf(a[k],1)}<i style="height:${Math.max(3,70*a[k]/mx)}px"></i>${da(a.data)}</div>`).join('')}</div></div>`}).join('');
 $('col').innerHTML=[...A].reverse().map(a=>`<div class="row"><span>${da(a.data,1)}</span><button data-ae="${esc(a.id)}">Editar</button><button data-ad="${esc(a.id)}">Apagar</button></div>`).join('')||'<p class="dim">Ainda não há colheitas.</p>'}
const gs=()=>[C.meta1,C.meta2].filter(Boolean);
let per=0,sel=null,G=null;
const imc=kg=>Math.round(kg/(C.altura/100)**2*10)/10,cat=v=>v<18.5?'baixo peso':v<25?'peso normal':v<30?'excesso de peso':'obesidade';
function drawI(){const s=$('chi'),W=s.clientWidth,H=290;if(!W)return;
 if(!C.altura){$('tipi').textContent='';s.innerHTML='';return}
 if(!G){$('tipi').textContent='';s.innerHTML=`<text x="0" y="30">${P.length?'Sem pesos neste período.':'O gráfico aparece com o primeiro peso.'}</text>`;return}
 const{Q,X,day,from,end}=G,I=kg=>kg/(C.altura/100)**2,vs=Q.map(p=>I(p.kg)),hi=Math.ceil(Math.max(...vs,...gs().map(I),25)+.3),lo=Math.floor(Math.min(...vs,...gs().map(I))-.3),L=28,R=W-62,Y=v=>14+(hi-v)/(hi-lo)*(H-62);
 const st=[1,2,5,10].find(n=>(hi-lo)/n<=8)||20;let o='';
 if(lo<25)o+=`<rect x="${L}" width="${R-L}" y="${Y(25)}" height="${Y(Math.max(lo,18.5))-Y(25)}" fill="var(--soft)"/>`;
 for(let k=Math.ceil(lo/st)*st;k<=hi;k+=st)o+=`<line x1="${L}" x2="${R}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--line)" opacity=".55"/><text x="0" y="${Y(k)+5}">${k}</text>`;
 for(const[k,b,a]of[[18.5,'Baixo peso',''],[25,'Peso normal','Excesso de peso'],[30,'','Obesidade']])if(k>lo&&k<hi)o+=`<line x1="${L}" x2="${R}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--dim)" stroke-width="1.5"/><text x="${L+4}" y="${Y(k)-5}">${a}</text><text x="${L+4}" y="${Y(k)+16}">${b}</text>`;
 for(const k of gs()){const y=Y(I(k));o+=`<line x1="${L}" x2="${R}" y1="${y}" y2="${y}" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="3 5"/><text x="${R-4}" y="${y-5}" text-anchor="end">Meta ${nf(k)} kg</text>`}
 const dx=X(D(day).getTime());o+=`<line x1="${dx}" x2="${dx}" y1="8" y2="${H-48}" stroke="var(--dim)"/><text x="${L}" y="${H-22}">${from}</text><text x="${R}" y="${H-22}" text-anchor="end">${end}</text>`;
 const E=[];for(const m of['deitar','levantar']){const q=Q.filter(p=>p.momento===m),n=m==='deitar',c=n?'var(--noite)':'var(--dia)';if(!q.length)continue;
  o+=`<polyline fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${q.map(p=>X(ord(p))+','+Y(I(p.kg))).join(' ')}"/>`;
  o+=q.filter(p=>q.length<40||p.data===day).map(p=>`<circle cx="${X(ord(p))}" cy="${Y(I(p.kg))}" r="${p.data===day?6:4.5}" fill="${n?c:'var(--bg)'}" stroke="${c}" stroke-width="2.5"/>`).join('');
  E.push({y:Y(I(q.at(-1).kg)),c,t:nf(imc(q.at(-1).kg),1)})}
 E.sort((a,b)=>a.y-b.y);if(E[1]&&E[1].y-E[0].y<18)E[1].y=E[0].y+18;
 o+=E.map(e=>`<circle cx="${R+9}" cy="${e.y}" r="4" fill="${e.c}"/><text x="${R+18}" y="${e.y+5}" style="fill:var(--ink);font-weight:600">${e.t}</text>`).join('');
 s.innerHTML=o;
 const v=m=>{const p=Q.find(p=>p.data===day&&p.momento===m);return p?nf(imc(p.kg),1)+' ('+cat(imc(p.kg))+')':'sem registo'};
 $('tipi').textContent=`${fd(day,{day:'numeric',month:'long'})}: ao levantar ${v('levantar')}, ao deitar ${v('deitar')}`}
function draw(){drawP();drawI();drawV()}
function drawP(){const s=$('ch'),W=s.clientWidth,H=290;if(!W)return;
 const from=per?add(today(),1-per):'',Q=P.filter(p=>p.data>=from);G=null;
 if(!Q.length){$('tip').textContent='';s.innerHTML=`<text x="0" y="30">${P.length?'Sem pesos neste período.':'O gráfico aparece com o primeiro peso.'}</text>`;return}
 const x0=per?D(from).getTime()-DAY/2:ord(Q[0]),x1=per?D(today()).getTime()+DAY/2:Math.max(ord(Q.at(-1)),x0+14*DAY),ks=Q.map(p=>p.kg),hi=Math.ceil(Math.max(...ks,...gs())+1),lo=Math.floor(Math.min(...ks,...gs())-1),L=28,R=W-62;
 const X=v=>L+8+(v-x0)/(x1-x0)*(R-L-16),Y=k=>14+(hi-k)/(hi-lo)*(H-62);
 const days=[...new Set(Q.map(p=>p.data))],day=days.includes(sel)?sel:days.at(-1);G={days,day,X,Q,from:fd(per?from:Q[0].data),end:fd(iso(new Date(per?D(today()):x1)))};
 const st=[1,2,5,10].find(n=>(hi-lo)/n<=8)||20;let o='';
 for(let k=Math.ceil(lo/st)*st;k<=hi;k+=st)o+=`<line x1="${L}" x2="${R}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--line)" opacity=".55"/><text x="0" y="${Y(k)+5}">${k}</text>`;
 for(const k of gs())o+=`<line x1="${L}" x2="${R}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="3 5"/><text x="${L+4}" y="${Y(k)-5}">Meta ${nf(k)}</text>`;
 const dx=X(D(day).getTime());o+=`<line x1="${dx}" x2="${dx}" y1="8" y2="${H-48}" stroke="var(--dim)"/>`;
 for(const t of T)if(t.estado!=='falhada'){const x=X(D(t.data).getTime());if(x>=L&&x<=R)o+=`<path d="M${x} ${H-44}l6 11h-12z" fill="var(--ink)"/>`}
 o+=`<text x="${L}" y="${H-6}">${fd(per?from:Q[0].data)}</text><text x="${R}" y="${H-6}" text-anchor="end">${fd(iso(new Date(per?D(today()):x1)))}</text>`;
 const E=[];for(const m of['deitar','levantar']){const q=Q.filter(p=>p.momento===m),n=m==='deitar',c=n?'var(--noite)':'var(--dia)';if(!q.length)continue;
  o+=`<polyline fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${q.map(p=>X(ord(p))+','+Y(p.kg)).join(' ')}"/>`;
  o+=q.filter(p=>q.length<40||p.data===day).map(p=>`<circle cx="${X(ord(p))}" cy="${Y(p.kg)}" r="${p.data===day?6:4.5}" fill="${n?c:'var(--bg)'}" stroke="${c}" stroke-width="2.5"/>`).join('');
  E.push({y:Y(q.at(-1).kg),c,t:nf(q.at(-1).kg)})}
 E.sort((a,b)=>a.y-b.y);if(E[1]&&E[1].y-E[0].y<18)E[1].y=E[0].y+18;
 o+=E.map(e=>`<circle cx="${R+9}" cy="${e.y}" r="4" fill="${e.c}"/><text x="${R+18}" y="${e.y+5}" style="fill:var(--ink);font-weight:600">${e.t}</text>`).join('');
 s.innerHTML=o;
 const v=m=>{const p=Q.find(p=>p.data===day&&p.momento===m);return p?nf(p.kg)+' kg':'sem registo'};
 $('tip').textContent=`${fd(day,{day:'numeric',month:'long'})}: ao levantar ${v('levantar')}, ao deitar ${v('deitar')}`}
const PB=document.querySelectorAll('.per button');for(const b of PB)b.onclick=()=>{per=+b.dataset.n;sel=vSel=null;for(const x of PB)x.setAttribute('aria-pressed',x.dataset.n===b.dataset.n);draw()};
const pick=e=>{if(!G)return;const x=e.clientX-$('ch').getBoundingClientRect().left,f=d=>Math.abs(G.X(D(d).getTime())-x),d=G.days.reduce((a,b)=>f(b)<f(a)?b:a);if(d!==G.day){sel=d;draw()}};
for(const i of['ch','chi'])$(i).onpointerdown=$(i).onpointermove=pick;
$('ch').onkeydown=$('chi').onkeydown=e=>{const n={ArrowLeft:-1,ArrowRight:1}[e.key];if(!n||!G)return;e.preventDefault();sel=G.days[Math.max(0,Math.min(G.days.length-1,G.days.indexOf(G.day)+n))];draw()};
const ro=new ResizeObserver(draw);ro.observe($('ch'));ro.observe($('chv'));

function stop(){edit=null;dT=mT=false;$('fp').reset();$('ft').textContent='Registar peso';$('save').textContent='Guardar peso';$('cancel').hidden=true;defaults()}
$('cancel').onclick=()=>{stop();$('msg').textContent=''};
for(const i of['mdeitar','mlevantar'])$(i).onchange=()=>{mT=true;defaults()};
$('dia').oninput=()=>dT=true;$('tdia').oninput=()=>tT=true;
const off=e=>{if(!db||!ready){e.textContent='Ainda sem ligação aos registos. Tenta daqui a pouco.';return true}};
$('fp').onsubmit=async e=>{e.preventDefault();const M=$('msg');if(off(M))return;defaults();
 const kg=num($('kg').value),data=$('dia').value,momento=$('mdeitar').checked?'deitar':'levantar';
 if(!(kg>=30&&kg<=300)){M.textContent='Escreve o peso em kg, por exemplo 83,55.';$('kg').focus();return}
 if(!data||data>today()){M.textContent='Escolhe uma data até hoje.';return}
 const id=data+'-'+momento,old=P.find(p=>p.id===id),was=edit&&P.find(p=>p.id===edit);
 $('save').disabled=true;
 try{await db.doc('pesos/'+id).set({data,momento,kg,nota:$('nota').value.trim()});
  if(was&&was.id!==id)await db.doc('pesos/'+was.id).delete();
  M.textContent='';stop();
  toast(old?'Registo atualizado.':'Peso guardado.',async()=>{if(old)await db.doc('pesos/'+id).set(strip(old));else await db.doc('pesos/'+id).delete();if(was&&was.id!==id)await db.doc('pesos/'+was.id).set(strip(was))})
 }catch{M.textContent='Não ficou guardado. Verifica a ligação e tenta de novo.'}
 $('save').disabled=false};
$('hist').onclick=e=>{const b=e.target.closest('button');if(!b)return;const p=P.find(x=>x.id===(b.dataset.ed||b.dataset.dp));if(!p)return;
 if(b.dataset.dp){if(edit===p.id)stop();return del('pesos',p)}
 edit=p.id;$(p.momento==='deitar'?'mdeitar':'mlevantar').checked=true;$('kg').value=nf(p.kg).replace(/\s/g,'');$('dia').value=p.data;$('nota').value=p.nota||'';
 $('ft').textContent='Editar peso';$('save').textContent='Guardar alteração';$('cancel').hidden=false;$('ft').scrollIntoView();$('kg').focus({preventScroll:true})};
function astop(){aEdit=null;aPdf=false;$('apdfr').hidden=true;$('apdfm').textContent='';$('fa').reset();$('at').textContent='Acrescentar análises';$('acancel').hidden=$('anota').hidden=true}
$('acancel').onclick=()=>{astop();$('amsg').textContent=''};
$('col').onclick=e=>{const d=e.target.dataset,a=A.find(x=>x.id===(d.ae||d.ad));if(!a)return;if(d.ad){if(aEdit===a.id)astop();return del('analises',a)}
 astop();$('amsg').textContent='';aEdit=a.id;$('adia').value=a.data.length===10?a.data:'';$('anota').hidden=a.data.length===10;$('anota').textContent=`Só tenho "${da(a.data,1)}". Indica o dia exato se o souberes.`;
 for(const[k]of M)$('a_'+k).value=typeof a[k]==='number'?String(a[k]).replace('.',','):'';$('at').textContent='Editar análises';$('acancel').hidden=false;$('da').open=true;$('at').scrollIntoView()};
$('fa').onsubmit=async e=>{e.preventDefault();const m=$('amsg');if(off(m))return;const was=aEdit&&A.find(a=>a.id===aEdit),data=$('adia').value||(was&&was.data.length<10?was.data:'');
 if(!data||data>today()){m.textContent='Indica a data da colheita.';return}
 const v={data};for(const[k,n,,lo,hi]of M){const t=$('a_'+k).value.trim();if(!t)continue;const x=num(t);if(!(x>=lo&&x<=hi)){m.textContent=`Revê o valor de ${n}.`;$('a_'+k).focus();return}v[k]=x}
 if(Object.keys(v).length<2){m.textContent='Escreve pelo menos um valor.';return}
 if(!aPdf&&v.nhdl===undefined&&v.ct&&v.hdl&&v.ct>v.hdl)v.nhdl=Math.round((v.ct-v.hdl)*10)/10;
 const old=A.find(a=>a.id===data);if(old&&was&&was.id!==data){m.textContent='Já há uma colheita nessa data. Edita-a em "Colheitas guardadas".';return}
 if(old&&!was){const li=o=>M.filter(([k])=>typeof o[k]==='number').map(([k,n,u])=>`${n}: ${nf(o[k],1)} ${u}`).join('\n'),falta=M.filter(([k])=>typeof old[k]==='number'&&v[k]===undefined).map(x=>x[1]);
  if(!confirm(`Já há análises de ${da(data,1)}:\n${li(old)}\n\nSubstituir por:\n${li(v)}`+(falta.length?`\n\nDeixas de ter: ${falta.join(', ')}.`:''))){m.textContent='Nada foi alterado. As análises que já tinhas nessa data mantêm-se.';return}}
 try{await db.doc('analises/'+data).set(v);if(was&&was.id!==data)await db.doc('analises/'+was.id).delete();m.textContent='';astop();
  toast('Análises guardadas.',async()=>{if(old&&!was)return db.doc('analises/'+data).set(strip(old));if(was)await db.doc('analises/'+was.id).set(strip(was));if(!was||was.id!==data)await db.doc('analises/'+data).delete()})}catch{m.textContent='Não ficou guardado. Tenta de novo.'}};
// Importar PDF: preenche o formulário; só "Guardar análises" é que guarda.
$('apdf').onclick=()=>$('apdff').click();
$('apdff').onchange=async()=>{const f=$('apdff').files[0],m=$('apdfm');if(!f)return;
 const fim=t=>{m.textContent=t};$('apdf').disabled=true;m.textContent='A ler o PDF…';
 try{const{lerPdf}=await import('./analises-pdf.mjs'),r=await lerPdf(f),q=M.filter(([k])=>r.valores[k]!==undefined);
  if(r.digitalizado)return fim('Este PDF é uma digitalização, sem texto que se possa ler. Escreve os valores à mão em "Acrescentar análises".');
  const av=M.filter(([k])=>r.avisos[k]).map(([k,n])=>`${n}: ${r.avisos[k]}. Ficou em branco.`);
  for(const x of[...q])if(!(r.valores[x[0]]>=x[3]&&r.valores[x[0]]<=x[4])){q.splice(q.indexOf(x),1);av.push(`${x[1]}: li ${nf(r.valores[x[0]])} ${x[2]}, que não parece possível. Ficou em branco.`)}
  if(!q.length)return fim(['Não encontrei valores que possa preencher neste PDF.',...av,r.semTexto?`Páginas sem texto, que não foram lidas: ${r.semTexto} de ${r.paginas}.`:''].join(' ').trim());
  if([...$('fa').elements].some(e=>e.value)&&!confirm('O formulário das análises já tem dados. Substituir pelos do PDF?'))return fim('');
  astop();$('amsg').textContent='';aPdf=true;for(const[k]of q)$('a_'+k).value=String(r.valores[k]).replace('.',',');
  const futura=r.data&&r.data>today();if(r.data&&!futura)$('adia').value=r.data;
  const nada=M.filter(([k])=>r.valores[k]===undefined&&!r.avisos[k]).map(x=>x[1]);
  if(futura)av.unshift('A data da colheita no PDF está no futuro. Indica-a tu.');else if(!r.data)av.unshift(r.datas>1?'Há mais do que uma data de colheita no PDF. Indica a certa.':'Não encontrei a data da colheita. Indica-a tu.');
  if(r.valores.gli!==undefined&&!r.jejum)av.push('Glicemia: o PDF não diz que foi em jejum. Apaga o valor se não foi.');
  if(nada.length)av.push(`Não encontrei: ${nada.join(', ')}.`);
  if(r.semTexto)av.push(`Páginas sem texto, que não foram lidas: ${r.semTexto} de ${r.paginas}.`);
  $('apdfr').innerHTML=['Compara com o PDF antes de guardar. Ainda nada foi guardado.',...av].map(t=>`<p>${esc(t)}</p>`).join('');$('apdfr').hidden=false;
  fim('');$('at').textContent='Confirmar análises do PDF';$('acancel').hidden=false;$('da').open=true;$('at').scrollIntoView()
 }catch(e){fim(e?.name==='PasswordException'?'Este PDF está protegido com palavra-passe. Guarda uma cópia sem palavra-passe e tenta de novo.':e?.name==='InvalidPDFException'?'Este ficheiro não é um PDF válido ou está danificado.':'Não foi possível ler este PDF. Tenta de novo.')}
 finally{$('apdf').disabled=false;$('apdff').value=''}};
async function toma(data,estado,un){const o=T.find(t=>t.id===data);try{await db.doc('tomas/'+data).set({data,estado,un});toast(estado==='tomada'?'Toma registada.':'Marcada como não tomada.',()=>o?db.doc('tomas/'+data).set(strip(o)):db.doc('tomas/'+data).delete());return true}catch{toast('Não ficou guardado. Tenta de novo.')}}
$('tomas').onclick=e=>{const d=e.target.dataset;if(d.ok)toma(d.ok,'tomada',C.un);else if(d.no)toma(d.no,'falhada',0);else if(d.dt){const t=T.find(x=>x.id===d.dt);if(t)del('tomas',t)}};
$('diarias').onclick=async e=>{const{m,d,a}=e.target.dataset,med=MD.find(x=>x.id===m);if(!a||!med)return;
 if(a==='remover'){const ts=TD.filter(t=>t.med===m),sem=Object.fromEntries(Object.entries(B.tomasdiarias).filter(([,t])=>t.med!==m)),{[m]:_,...ms}=B.diarias;
  try{gravar({...B,diarias:ms,tomasdiarias:sem});toast('Medicação removida.',async()=>gravar({...B,diarias:{...B.diarias,[m]:strip(med)},tomasdiarias:{...B.tomasdiarias,...Object.fromEntries(ts.map(t=>[t.id,strip(t)]))}}))}catch{toast('Não foi possível apagar. Tenta de novo.')}return}
 const id=m+'_'+d;if(a==='apagar'){const t=TD.find(x=>x.id===id);if(t)del('tomasdiarias',t);return}
 try{await db.doc('tomasdiarias/'+id).set({med:m,data:d,estado:a});toast(a==='tomada'?'Toma registada.':'Marcada como não tomada.',()=>db.doc('tomasdiarias/'+id).delete())}catch{toast('Não ficou guardado. Tenta de novo.')}};
$('fd2').onsubmit=async e=>{e.preventDefault();const M=$('dmsg');if(off(M))return;const n=$('dnome').value.trim(),momento=$('dmom').value;
 if(!n){M.textContent='Escreve o nome e a dose.';$('dnome').focus();return}
 if(MD.some(m=>m.nome.toLowerCase()===n.toLowerCase())){M.textContent='Essa medicação já está na lista.';return}
 try{await db.doc('diarias/'+Date.now().toString(36)).set({nome:n,momento,inicio:diaDe({momento})});M.textContent='';$('fd2').reset();$('dnova').open=false;toast('Medicação guardada.')}catch{M.textContent='Não ficou guardado. Tenta de novo.'}};
$('ft2').onsubmit=async e=>{e.preventDefault();const M=$('tmsg');if(off(M))return;defaults();const u=num($('tun').value),d=$('tdia').value;
 if(!(u>0)){M.textContent='Escreve as unidades da toma.';return}if(!d||d>today()){M.textContent='Escolhe uma data até hoje.';return}
 const near=T.find(t=>t.estado==='tomada'&&t.data!==d&&Math.abs(diff(t.data,d))<3);
 if(near){M.textContent=`Já há uma toma a ${fd(near.data)}. São menos de 3 dias entre tomas. Confirma a data; se tomaste mesmo as duas, fala com a tua médica ou farmacêutico.`;return}
 M.textContent='';if(await toma(d,'tomada',u)){tT=false;defaults()}};
$('fc').onsubmit=async e=>{e.preventDefault();const M=$('cmsg');if(off(M))return;const v={meta1:num($('c1').value),meta2:num($('c2').value),altura:num($('ca').value),un:$('cu').value.trim()?num($('cu').value):'',med:$('cn').value.trim(),mg:$('cm').value.trim()?num($('cm').value):''};
 const min=18.5*(v.altura/100)**2;
 if(!(v.altura>=120&&v.altura<=230)||!(v.un===''||v.un>0)||Number.isNaN(v.mg)||!(v.meta1>v.meta2)){M.textContent='Revê os valores. A 1.ª meta tem de ser maior do que a 2.ª.';return}
 if(v.meta2<min){M.textContent=`Para a tua altura, abaixo de ${nf(min,0)} kg é peso a menos. Escolhe uma meta acima.`;return}
 try{await db.doc('config/plano').set(v);M.textContent='Dados guardados.'}catch{M.textContent='Não ficou guardado. Tenta de novo.'}};
$('fh').onsubmit=async e=>{e.preventDefault();const v=num($('alt').value);
 if(!(v>=120&&v<=230)){$('hmsg').textContent='Escreve a altura em cm, entre 120 e 230.';$('alt').focus();return}
 try{await db.doc('config/plano').set({...C,altura:v});toast('Altura guardada.')}catch{$('hmsg').textContent='Não ficou guardado. Tenta de novo.'}};
$('copy').onclick=async()=>{const t=['Data\tMomento\tPeso (kg)\tNota',...P.map(p=>[p.data,nome[p.momento],nf(p.kg),p.nota||''].join('\t')),'','Toma'+(C.med?' '+C.med:'')+'\tUnidades',...[...T].sort((a,b)=>a.data<b.data?-1:1).map(t=>t.data+'\t'+(t.estado==='falhada'?'não tomada':t.un?nf(t.un):'tomada')),'','Medicação diária\tData\tToma',...MD.flatMap(m=>[`${m.nome} (${quando[m.momento]})`,...TD.filter(t=>t.med===m.id).sort((a,b)=>a.data<b.data?-1:1).map(t=>['',t.data,t.estado==='falhada'?'não tomada':'tomada'].join('\t'))]),'',['Análises',...M.map(m=>m[1]+' ('+m[2]+')')].join('\t'),...A.map(a=>[a.data,...M.map(m=>typeof a[m[0]]==='number'?nf(a[m[0]],1):'')].join('\t')),'','Corrida\tkm\tTempo\tRitmo (/km)\tFC média (bpm)',...K.map(k=>[k.data,nf(k.km),dur(k.seg),dur(k.seg/k.km),k.fc||''].join('\t')),'','Sinais vitais\tHora\tTensão máxima (mmHg)\tTensão mínima (mmHg)\tFrequência cardíaca (bpm)\tSaturação de oxigénio (%)\tGlicemia capilar (mg/dL)\tTemperatura (°C)\tNota',...V.map(v=>[v.data,v.hora,v.sis||'',v.dias||'',v.fc||'',v.spo2||'',v.gli||'',v.temp?nf(v.temp,1):'',v.nota||''].join('\t'))].join('\n');
 try{await navigator.clipboard.writeText(t);toast('Copiado. Podes colar numa mensagem.')}catch{toast('Este ecrã não deixou copiar.')}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden){defaults();render()}});
function fillC(){for(const[i,k]of[['c1','meta1'],['c2','meta2'],['ca','altura'],['cu','un'],['cm','mg'],['cn','med']])if(document.activeElement!==$(i))$(i).value=C[k]===''||C[k]==null?'':k==='med'?C.med:nf(C[k]);if(document.activeElement!==$('tun'))$('tun').value=C.un?nf(C.un):''}

// Dados guardados só neste telemóvel (localStorage), no formato {colecao:{id:registo}}.
const CHAVE='aplica-o:saude',COLS=['pesos','tomas','analises','corridas','sinais','config','diarias','tomasdiarias'];
const vazio=()=>Object.fromEntries(COLS.map(c=>[c,{}]));
let B=vazio();
const ler=()=>{try{const x=JSON.parse(localStorage.getItem(CHAVE));return x?limpar(x).dados:null}catch{return null}};
const gravar=x=>{localStorage.setItem(CHAVE,JSON.stringify(x));B=x;mostrar()};
function mostrar(){const l=c=>Object.entries(B[c]).map(([id,r])=>({...r,id}));
 ready=1;P=l('pesos');T=l('tomas');A=l('analises');K=l('corridas');V=l('sinais');MD=l('diarias');TD=l('tomasdiarias');C={...C0,...B.config.plano};$('fh').hidden=!!C.altura;$('chi').style.display=C.altura?'':'none';fillC();render();sinais();analises()}
db={doc:p=>{const[c,id]=p.split('/');return{
 async set(v){gravar({...B,[c]:{...B[c],[id]:v}})},
 async delete(){const{[id]:_,...r}=B[c];gravar({...B,[c]:r})}}}};

// Aceita só campos conhecidos e valores plausíveis; o resto conta como inválido.
function limpar(x){const dados=vazio();let maus=0;
 const n=(v,a,b)=>typeof v==='number'&&v>=a&&v<=b,dia=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&iso(D(s))===s;
 const R={
  pesos:(id,r)=>dia(r.data)&&nome[r.momento]&&id===r.data+'-'+r.momento&&n(r.kg,30,300)&&{data:r.data,momento:r.momento,kg:r.kg,nota:String(r.nota??'').slice(0,120)},
  tomas:(id,r)=>dia(r.data)&&id===r.data&&['tomada','falhada'].includes(r.estado)&&{data:r.data,estado:r.estado,un:n(r.un,0,1000)?r.un:''},
  analises:(id,r)=>{if(id!==r.data||!(dia(id)||/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(id)))return;const o={data:id};for(const[k,,,a,b]of M)if(n(r[k],a,b))o[k]=r[k];return Object.keys(o).length>1&&o},
  corridas:(id,r)=>{if(!/^[\w-]{1,40}$/.test(id)||!dia(r.data)||!n(r.km,.01,300)||!n(r.seg,1,2e5))return;const o={data:r.data,hora:/^\d\d:\d\d$/.test(r.hora)?r.hora:'',km:r.km,seg:r.seg};for(const[k,a,b]of[['fc',30,250],['kcal',1,20000],['elev',0,10000]])if(n(r[k],a,b))o[k]=r[k];return o},
  sinais:(id,r)=>{if(!/^[\w-]{1,40}$/.test(id)||!dia(r.data)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.hora))return;const o={data:r.data,hora:r.hora,nota:String(r.nota??'').slice(0,120)};for(const c of VF){const k=c[1];if(r[k]===undefined)continue;if(typeof r[k]!=='number'||!vValido(r[k],c))return;o[k]=r[k]}return(o.sis||o.dias?o.sis>o.dias:SV.some(([k])=>o[k]))&&o},
  diarias:(id,r)=>/^[a-z0-9]{1,20}$/.test(id)&&typeof r.nome==='string'&&r.nome.trim()&&Object.hasOwn(quando,r.momento)&&dia(r.inicio)&&{nome:r.nome.trim().slice(0,80),momento:r.momento,inicio:r.inicio},
  tomasdiarias:(id,r)=>dia(r.data)&&/^[a-z0-9]{1,20}$/.test(r.med)&&id===r.med+'_'+r.data&&['tomada','falhada'].includes(r.estado)&&{med:r.med,data:r.data,estado:r.estado},
  config:(id,r)=>{if(id!=='plano')return;const o={med:String(r.med??'').slice(0,40)};for(const[k,a,b]of[['meta1',30,300],['meta2',30,300],['altura',120,230],['un',.01,1000],['mg',.01,1000]])o[k]=n(r[k],a,b)?r[k]:'';return o}};
 for(const c of COLS)for(const[id,r]of Object.entries(x?.[c]??{})){const v=r&&typeof r==='object'&&R[c](id,r);if(v)dados[c][id]=v;else maus++}
 return{dados,maus}}

// Traz os pesos da primeira versão da app.
function antigos(){const d=vazio();try{const x=JSON.parse(localStorage.getItem('aplica-o:peso'));
 for(const[data,m,kg]of x?.log??[]){const momento=m?'deitar':'levantar';d.pesos[data+'-'+momento]={data,momento,kg,nota:''}}
 if(x?.metas?.length>1)d.config.plano={meta1:x.metas[0],meta2:x.metas[1]}}catch{}return limpar(d).dados}

$('fi').onsubmit=e=>{e.preventDefault();const m=$('imsg');let x;
 try{x=JSON.parse($('dados').value)}catch{m.textContent='Este texto não está completo. Copia-o todo e tenta de novo.';return}
 const{dados,maus}=limpar(x),q=[...COLS.slice(0,5),'diarias','tomasdiarias'].map(c=>Object.keys(dados[c]).length);
 if(maus||!(q.some(Boolean)||dados.config.plano)){m.textContent=maus?`Há ${maus} registo(s) com valores inválidos. Nada foi importado.`:'Não encontrei dados neste texto.';return}
 try{gravar(Object.fromEntries(COLS.map(c=>[c,{...B[c],...dados[c]}])))}catch{m.textContent='Não ficou guardado. Tenta de novo.';return}
 $('dados').value='';m.textContent=`Importado: ${q[0]} pesos, ${q[1]} tomas, ${q[2]} análises, ${q[3]} corridas, ${q[4]} avaliações de sinais vitais e ${q[5]} medicações diárias (${q[6]} tomas).`};
$('copia').onclick=async()=>{const t=JSON.stringify(B);try{await navigator.clipboard.writeText(t);$('imsg').textContent='Cópia feita. Cola-a num sítio privado.'}catch{$('dados').value=t;$('imsg').textContent='Seleciona e copia o texto da caixa.'}};
addEventListener('storage',e=>{if(e.key===CHAVE){B=ler()??vazio();mostrar()}});

defaults();B=ler()??antigos();mostrar();
navigator.storage?.persist?.().catch(()=>{});
}
