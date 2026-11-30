/* Trilha de início do Compasso (prévia). Nada é salvo nem enviado: tudo fica em memória. */
(()=>{
'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const MO=window.COMPASSO_MOTION||{duration:{tap:120,state:240,selection:300,check:360,strike:420,collapse:280,confirmationHold:520},easing:{standard:'cubic-bezier(.2,.8,.2,1)',exit:'cubic-bezier(.4,0,1,1)',check:'cubic-bezier(.34,1.56,.64,1)'}};
const T=MO.duration,EZ=MO.easing;
const RM=matchMedia('(prefers-reduced-motion: reduce)');
const Q=new URLSearchParams(location.search);
const STILL=Q.has('still');
// no app (public/inicio.html) a trilha envia o link de verdade pela página do Compasso; na prévia nada sai daqui
const APP=!!window.COMPASSO_INICIO;
const calm=()=>STILL||RM.matches;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/* Molas: SPRING tem rebote (toques e "pop"), SOFT quase não tem (deslocamentos maiores). Caem nas curvas oficiais sem linear(). */
const springCurve=(z,w,n,fallback)=>{
  const wd=w*Math.sqrt(1-z*z),pts=[];
  for(let i=0;i<=n;i++){const t=i/n,x=1-Math.exp(-z*w*t)*(Math.cos(wd*t)+(z*w/wd)*Math.sin(wd*t));pts.push(+x.toFixed(4))}
  pts[pts.length-1]=1;const v='linear('+pts.join(',')+')';
  return CSS.supports('animation-timing-function',v)?v:fallback;
};
const SPRING=springCurve(.42,14,48,EZ.check);
const POP=springCurve(.3,19,60,EZ.check); // mola rápida e com bastante rebote
const SOFT=springCurve(.72,11,40,EZ.standard);
const springAt=(p,z=.58,w=10)=>{const wd=w*Math.sqrt(1-z*z);return 1-Math.exp(-z*w*p)*(Math.cos(wd*p)+(z*w/wd)*Math.sin(wd*p))};
const easeInOut=p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;

/* ---------- ícones (Fluent e Hugeicons, como no Figma) ---------- */
const IC={
  heart:'<path fill="currentColor" d="m12.82 5.58l-.82.822l-.824-.824a5.375 5.375 0 1 0-7.601 7.602l7.895 7.895a.75.75 0 0 0 1.06 0l7.902-7.897a5.376 5.376 0 0 0-.001-7.599a5.38 5.38 0 0 0-7.611 0m6.548 6.54L12 19.485L4.635 12.12a3.875 3.875 0 1 1 5.48-5.48l1.358 1.357a.75.75 0 0 0 1.073-.012L13.88 6.64a3.88 3.88 0 0 1 5.487 5.48"/>',
  person:'<path fill="currentColor" d="M17.755 14a2.25 2.25 0 0 1 2.248 2.25v.575c0 .894-.32 1.759-.9 2.438c-1.57 1.833-3.957 2.738-7.103 2.738s-5.532-.905-7.098-2.74a3.750 3.750 0 0 1-.898-2.434v-.578A2.250 2.250 0 0 1 6.253 14zm0 1.5H6.252a.75.75 0 0 0-.75.75v.577c0 .535.192 1.053.54 1.460c1.253 1.469 3.220 2.214 5.957 2.214c2.739 0 4.706-.745 5.963-2.213a2.250 2.250 0 0 0 .54-1.463v-.576a.75.75 0 0 0-.748-.749M12 2.005a5 5 0 1 1 0 10a5 5 0 0 1 0-10m0 1.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7"/>',
  briefcase:'<path fill="currentColor" d="M13.75 2A2.25 2.25 0 0 1 16 4.25V6h2.75A3.25 3.25 0 0 1 22 9.25v8.5A3.25 3.25 0 0 1 18.75 21H5.25A3.25 3.25 0 0 1 2 17.75v-8.5A3.25 3.25 0 0 1 5.25 6H8V4.25A2.25 2.25 0 0 1 10.25 2zm6.75 11.487a3.23 3.23 0 0 1-1.75.513H14a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1H5.25a3.23 3.23 0 0 1-1.75-.513v4.263c0 .966.784 1.75 1.75 1.75h13.5a1.75 1.75 0 0 0 1.75-1.75zM5.25 7.5A1.75 1.75 0 0 0 3.5 9.25v1.5c0 .966.784 1.75 1.75 1.75H10V12a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v.5h4.75a1.75 1.75 0 0 0 1.75-1.75v-1.5a1.75 1.75 0 0 0-1.75-1.75zm5-4a.75.75 0 0 0-.75.75V6h5V4.25a.75.75 0 0 0-.75-.75z"/>',
  home:'<path fill="currentColor" d="M10.55 2.532a2.25 2.25 0 0 1 2.9 0l6.75 5.692c.507.428.8 1.057.8 1.72v9.31a1.75 1.75 0 0 1-1.75 1.75h-3.5a1.75 1.75 0 0 1-1.75-1.75v-5.007a.25.25 0 0 0-.25-.25h-3.5a.25.25 0 0 0-.25.25v5.007a1.75 1.75 0 0 1-1.75 1.75h-3.5A1.75 1.75 0 0 1 3 19.254v-9.31c0-.663.293-1.292.8-1.72zm1.933 1.147a.75.75 0 0 0-.966 0L4.767 9.370a.75.75 0 0 0-.267.573v9.310c0 .138.112.25.25.25h3.5a.25.25 0 0 0 .25-.25v-5.007c0-.967.784-1.75 1.75-1.75h3.5c.966 0 1.75.783 1.75 1.75v5.007c0 .138.112.25.25.25h3.5a.25.25 0 0 0 .25-.25v-9.310a.75.75 0 0 0-.267-.573z"/>',
  book:'<path fill="currentColor" d="M7 6a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1zm1.5 1.5h7v-1h-7zM4 4.5A2.5 2.5 0 0 1 6.5 2H18a2.5 2.5 0 0 1 2.5 2.5v14.25a.75.75 0 0 1-.75.75H5.5a1 1 0 0 0 1 1h13.25a.75.75 0 0 1 0 1.5H6.5A2.5 2.5 0 0 1 4 19.5zM5.5 18H19V4.5a1 1 0 0 0-1-1H6.5a1 1 0 0 0-1 1z"/>',
  ball:'<path fill="currentColor" d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10s10-4.477 10-10S17.523 2 12 2m-1.926 1.72a8.5 8.5 0 0 1 3.852 0l-1.924 1.153zm-1.83.653l3.008 1.8v2.193l-2.791 2.028l-2.044-.707l-.587-3.534a8.5 8.5 0 0 1 2.414-1.78M4.59 7.835l.358 2.157L3.52 11.42a8.45 8.45 0 0 1 1.07-3.585m-.968 5.604l2.327-2.327l2.04.705L9.07 15.15l-.97 1.575l-3.293-.194a8.5 8.5 0 0 1-1.186-3.092m2.47 4.67l1.904.112l.675 1.602a8.5 8.5 0 0 1-2.58-1.714m4.439 2.264l-1.184-2.809l.963-1.567h3.372l.912 1.581l-1.04 2.78a8.6 8.6 0 0 1-3.023.015m4.83-.563l.567-1.517l1.67.105a8.5 8.5 0 0 1-2.238 1.412m3.532-2.834l-3.024-.19l-.938-1.624l1.087-3.345l2.013-.696l2.312 2.52a8.5 8.5 0 0 1-1.45 3.335m1.598-5.391l-1.44-1.57l.362-2.178a8.45 8.45 0 0 1 1.078 3.748m-2.318-5.43l-.589 3.534l-2.04.705l-2.791-2.028V6.172l3.002-1.8a8.5 8.5 0 0 1 2.418 1.784m-8.705 5.362L12 9.676l2.535 1.842l-.968 2.98h-3.134z"/>',
  money:'<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path d="M12 22.001c6.93 0 9.592-2.05 8.891-7c-.495-3.5-4.08-7-6.39-8h-5c-2.311 1-5.897 4.5-6.392 8c-.7 4.95 1.96 7 8.892 7M14 6.999c1-.5 2-1.998 2-3.498c0-.83-.672-1.502-1.502-1.502H9.502C8.672 1.999 8 2.671 8 3.501c0 1.5 1 2.998 2 3.498"/><path d="M12 17.501h.5a1.5 1.5 0 0 0 0-3h-1a1.5 1.5 0 0 1 0-3h.5m0 6h-2m2 0v1m2-7h-2m0 0v-1"/></g>'
};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
IC.edit='<path fill="currentColor" d="M20.952 3.048a3.58 3.58 0 0 0-5.06 0L3.94 15a3.1 3.1 0 0 0-.825 1.476L2.02 21.078a.75.75 0 0 0 .904.903l4.601-1.096a3.1 3.1 0 0 0 1.477-.825l11.95-11.95a3.58 3.58 0 0 0 0-5.06m-4 1.06a2.078 2.078 0 1 1 2.94 2.94L19 7.939L16.06 5zM15 6.062L17.94 9l-10 10c-.21.21-.474.357-.763.426l-3.416.814l.813-3.416c.069-.29.217-.554.427-.764z"/>';
IC.check='<path fill="currentColor" d="M19.707 6.293a1 1 0 0 1 0 1.414l-10 10a1 1 0 0 1-1.414 0l-4-4a1 1 0 1 1 1.414-1.414L9 15.586l9.293-9.293a1 1 0 0 1 1.414 0"/>';
IC.left='<path fill="currentColor" d="M15.53 4.22a.75.75 0 0 1 0 1.06L8.81 12l6.72 6.72a.75.75 0 1 1-1.06 1.06l-7.25-7.25a.75.75 0 0 1 0-1.06l7.25-7.25a.75.75 0 0 1 1.06 0"/>';
IC.right='<path fill="currentColor" d="M8.47 4.22a.75.75 0 0 0 0 1.06L15.19 12l-6.72 6.72a.75.75 0 1 0 1.06 1.06l7.25-7.25a.75.75 0 0 0 0-1.06L9.53 4.22a.75.75 0 0 0-1.06 0"/>';

/* ---------- áreas, cores e sugestões (cores medidas nas telas do Figma) ---------- */
const PAL={
  fin:{icon:'money',pill:'#8dcbad',ink:'#008947',light:'#a6d6bf'},
  saude:{icon:'heart',pill:'#cde5ff',ink:'#4589d1',light:'#97caff'},
  vida:{icon:'person',pill:'#ffd9e4',ink:'#d6003d',light:'#ffbed0'},
  trab:{icon:'briefcase',pill:'#fff2c9',ink:'#f2ba00',light:'#f9d978'},
  casa:{icon:'home',pill:'#ffc4c5',ink:'#ff2729',light:'#ffa1a2'},
  estudo:{icon:'book',pill:'#ffe1b5',ink:'#ff9900',light:'#ffc878'},
  lazer:{icon:'ball',pill:'#c5c5ff',ink:'#7c7aff',light:'#a7a6ff'}
};
const SUG={
  fin:['Revisar gastos do dia','Guardar dinheiro','Anotar despesas'],
  saude:['Treino de Força (Superiores)','Beber 4L de água','Sessão de Alongamento','Caminhar 20 min.'],
  vida:['Planejamento Semanal','Leitura 20 minutos','Passar no Mercado'],
  trab:['Revisar a agenda','Responder e-mails','Foco sem distrações 1h'],
  casa:['Arrumar a cama','Regar as plantas','Lavar a louça'],
  estudo:['Estudar 30 minutos','Revisar anotações','Praticar um idioma'],
  lazer:['Jogar bola','Pedalar 30 min.','Tempo sem celular']
};
const BASE=[{id:'fin',name:'Minhas Finanças',pal:'fin'},{id:'saude',name:'Minha Saúde',pal:'saude'},{id:'vida',name:'Minha Vida Pessoal',pal:'vida'},{id:'trab',name:'Meu Trabalho',pal:'trab'}];
const DAYS=['s','t','q','q','s','s','d'],DAYN=['segunda','terça','quarta','quinta','sexta','sábado','domingo'];
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const MESN=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const st={areas:BASE.map(a=>({...a})),sel:new Set(),habits:[],cur:null,wstep:0,sent:null};
let uidN=0;const uid=p=>p+(++uidN);
const areaOf=id=>st.areas.find(a=>a.id===id);
const habit=id=>st.habits.find(h=>h.id===id);
const palOf=a=>PAL[a.pal];
const vars=a=>{const p=palOf(a);return `--pill:${p.pill};--ink-a:${p.ink};--light:${p.light}`};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function palFor(name){
  const n=name.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  if(/estud|curso|facul|escola|idioma|ingles|livro|leitur|aprend/.test(n))return'estudo';
  if(/casa|lar|limp|famil|filh|pet|jardim|cozinh/.test(n))return'casa';
  if(/lazer|esport|futebol|jogo|hobby|divers|music|arte|viag|amig|bike|corrida/.test(n))return'lazer';
  if(/dinheir|financ|grana|invest/.test(n))return'fin';
  if(/saude|treino|academ|corpo|medic/.test(n))return'saude';
  if(/trabalh|empresa|carreira|negoc/.test(n))return'trab';
  const used=new Set(st.areas.map(a=>a.pal));
  return['estudo','casa','lazer'].find(p=>!used.has(p))||['estudo','casa','lazer','fin','saude','vida','trab'][st.areas.length%7];
}
function habitsFor(id){
  if(!st.habits.some(h=>h.area===id)){
    const a=areaOf(id);(SUG[a.id]||SUG[a.pal]||[]).forEach(name=>st.habits.push(mkHabit(id,name,false)));
  }
  return st.habits.filter(h=>h.area===id);
}
function mkHabit(area,name,on){
  const now=new Date();
  return{id:uid('h'),area,name,on,freq:'daily',days:new Set([0,2,4]),mdays:new Set([now.getDate()]),months:new Set(MES.map((_,i)=>i)),cal:{y:now.getFullYear(),m:now.getMonth()},time:'09:00',remind:false};
}
const chosen=()=>st.habits.filter(h=>h.on&&st.sel.has(h.area));
const orderedSel=()=>st.areas.filter(a=>st.sel.has(a.id));

/* ---------- tamanho real: o quadro do Figma (402 × 874) ocupa a largura toda da tela ----------
   Quando falta altura (Safari com as barras, telas menores), nada encolhe: só o espaço vazio diminui.
   O conteúdo das telas sobe 31% do que falta, a abertura (logo e frases) sobe metade para seguir
   centralizada e o botão principal acompanha a borda de baixo (68%). Janela baixa demais (computador
   deitado) reduz tudo para caber com pelo menos 690 de altura. */
const stage=$('#stage'),MIN_H=690;let VIEW={cut:0,w:402,h:874};
function fit(){
  const s=Math.min(innerWidth/402,innerHeight/MIN_H),h=Math.min(874,innerHeight/s),cut=874-h;
  stage.style.setProperty('--s',s);stage.style.setProperty('--cut',cut.toFixed(2));
  stage.style.setProperty('--top',Math.max(0,(innerHeight-874*s)/2)+'px');
  VIEW={cut,w:innerWidth/s,h};
}
addEventListener('resize',()=>{fit();if(wanderRAF)wander()});fit();
// no app a trilha fica numa camada fixa e o Safari não a rola até o campo: quando o teclado cobre o campo
// em foco, o quadro sobe só o necessário e volta quando o teclado fecha
if(APP&&parent.visualViewport){
  const vv=parent.visualViewport;
  const lift=()=>{
    const a=document.activeElement,cur=parseFloat(stage.style.getPropertyValue('--kb'))||0;let k=0;
    if(a&&a.matches&&a.matches('input')){const r=a.getBoundingClientRect();k=Math.max(0,Math.round(r.bottom+cur+24-(vv.height+vv.offsetTop)))}
    if(k!==cur)stage.style.setProperty('--kb',k+'px');
  };
  vv.addEventListener('resize',lift);vv.addEventListener('scroll',lift);
  document.addEventListener('focusin',()=>setTimeout(lift,60));document.addEventListener('focusout',()=>setTimeout(lift,60));
}

/* ---------- animações ---------- */
let run=0;const alive=id=>id===run;
const wait=ms=>new Promise(r=>setTimeout(r,calm()?Math.min(ms,80):ms));
// telas de abertura avançam sozinhas; no modo de comparação (?still) ficam paradas
const hold=ms=>STILL?new Promise(()=>{}):wait(RM.matches?Math.max(ms*.6,900):ms);
function anim(el,kf,o){if(!el||!el.animate)return null;try{return el.animate(kf,o)}catch{return null}}
function splitText(el,chars=false){
  if(el._units)return el._units;
  const plain=el.textContent.replace(/\s+/g,' ').trim(),units=[];
  // cada palavra vira uma unidade (ou cada letra, no nome "Compasso");
  // _gap diz se havia espaço antes da palavra e _br se ela abre uma linha nova
  let gap=true,br=false;
  const walk=node=>{
    [...node.childNodes].forEach(n=>{
      if(n.nodeType===3){
        const frag=document.createDocumentFragment();
        n.data.split(/(\s+)/).forEach(part=>{
          if(!part)return;
          if(/^\s+$/.test(part)){frag.append(document.createTextNode(' '));gap=true;return}
          const w=document.createElement('span');w.className='wd';
          if(chars)[...part].forEach(c=>{const s=document.createElement('span');s.className='ch';s.textContent=c;w.append(s);units.push(s)});
          else{w.textContent=part;w._gap=gap;w._br=br;units.push(w)}
          gap=br=false;frag.append(w);
        });
        n.replaceWith(frag);
      }else if(n.nodeType===1){if(n.tagName==='BR')gap=br=true;else walk(n)}
    });
  };
  walk(el);
  const vis=document.createElement('span');vis.setAttribute('aria-hidden','true');vis.append(...el.childNodes);
  // o bloco visível é a referência das medidas das palavras e do pontinho
  if(!chars)Object.assign(vis.style,{display:'block',position:'relative'});
  const sr=document.createElement('span');sr.className='sr';sr.textContent=plain;
  el.append(sr,vis);el._units=units;el._vis=vis;return units;
}
// o nome "Compasso" continua surgindo letra a letra, como antes
function typeChars(el,{speed=52,jitter=22}={}){
  const units=splitText(el,true);let t=0;
  units.forEach((u,i)=>{
    u.getAnimations().forEach(a=>a.cancel());
    if(calm()){anim(u,[{opacity:0},{opacity:1}],{duration:T.tap,fill:'backwards'});return}
    anim(u,[{opacity:0,transform:'translateY(.06em)'},{opacity:1,transform:'none'}],{duration:110,delay:t,easing:'ease-out',fill:'backwards'});
    const next=units[i+1];let step=speed+Math.random()*jitter;
    if(next&&next.parentElement!==u.parentElement)step+=speed*.8;
    if(/[,.!?…]/.test(u.textContent))step+=speed*1.6;
    t+=step;
  });
  return calm()?T.tap:t+110;
}
/* Digitação no ritmo de um texto sendo gerado: o pontinho é o cursor. Ele aparece onde a frase começa e
   anda pela palavra; as letras surgem logo atrás dele (sem esmaecer), numa cadência com respiro depois
   da pontuação. Frase de uma linha cresce a partir do centro, deslizando; nas de várias linhas cada
   palavra surge no seu lugar e o cursor desce de linha. Devolve a duração em ms. */
const PUNCT=/^[^\p{L}\p{N}&]+$/u;
const DOT_LEAD=220,DOT_HOLD=140;
// o cursor anda num passo quase constante, como quem digita (as curvas oficiais concentram o movimento no começo)
const TYPE_EZ='cubic-bezier(.4,.1,.6,1)';
const CLIP=r=>`inset(-40% ${r}% -40% -20%)`;
function stopType(el){
  (el._units||[]).forEach(u=>u.getAnimations().forEach(a=>a.cancel()));
  el._vis?.getAnimations().forEach(a=>a.cancel());
  el._dot?.remove();el._dot=null;
}
function typeIn(el,{delay=0,pace=1}={}){
  const units=splitText(el);stopType(el);
  if(calm()){units.forEach(u=>anim(u,[{opacity:0},{opacity:1}],{duration:T.tap,fill:'backwards'}));return T.tap}
  // a pontuação colada chega junto com a palavra ("tarefas," aparece inteiro)
  const groups=[];units.forEach(u=>{if(groups.length&&!u._gap&&PUNCT.test(u.textContent))groups.at(-1).push(u);else groups.push([u])});
  // quando cada palavra começa (times) e quanto o cursor leva para atravessá-la (glide)
  const times=[],glide=[];let t=delay+DOT_LEAD;
  groups.forEach((g,i)=>{
    times.push(t);
    const txt=g.map(u=>u.textContent).join(''),letters=txt.replace(/[^\p{L}\p{N}]/gu,'').length;
    let step=(100+14*Math.min(letters,10)+Math.random()*30)*pace;
    glide.push(Math.min(step*.85,clamp(40+20*letters,120,320)));
    if(/[.!?…]$/.test(txt))step+=300*pace;else if(/[,;:]$/.test(txt))step+=170*pace;
    if(groups[i+1]?.[0]._br)step+=90*pace;
    t+=step;
  });
  const last=times.length-1,end=times[last]+glide[last];
  // medidas no bloco visível (sem transformações): bordas de cada palavra e linha de base do texto
  const vis=el._vis,fs=parseFloat(getComputedStyle(el).fontSize)||20,D=.46*fs,GAP=.16*fs;
  const probe=document.createElement('span');probe.style.cssText='display:inline-block;width:0;height:0';
  units[0].after(probe);const base=probe.offsetTop-units[0].offsetTop;probe.remove();
  const L=g=>g[0].offsetLeft,R=g=>g.at(-1).offsetLeft+g.at(-1).offsetWidth;
  const yOf=u=>u.offsetTop+base-.27*fs-D/2;
  // onde o cursor está quando a palavra começa (S) e onde para depois dela (E)
  const S=[],E=[];
  groups.forEach((g,i)=>{
    const y=yOf(g.at(-1)),prev=E[i-1];
    S.push(prev&&Math.abs(prev[1]-y)<1?prev:[L(g),y]);
    E.push([R(g)+GAP,y]);
  });
  // as letras aparecem logo atrás do cursor: a palavra vai sendo revelada no mesmo passo em que ele anda
  groups.forEach((g,i)=>{
    const sx=S[i][0],span=Math.max(1,E[i][0]-sx);
    g.forEach(u=>{
      const e0=clamp((u.offsetLeft+1-sx)/span,0,1),e1=clamp((u.offsetLeft+u.offsetWidth+1-sx)/span,e0,1);
      anim(u,[{offset:0,clipPath:CLIP(100)},{offset:e0,clipPath:CLIP(100)},{offset:e1,clipPath:CLIP(0)},{offset:1,clipPath:CLIP(-20)}],
        {duration:glide[i],delay:times[i],easing:TYPE_EZ,fill:'backwards'});
    });
  });
  // uma linha só: o que já foi escrito fica centralizado; a frase desliza e cresce para os dois lados
  const top=units[0].offsetTop;
  if(groups.length>1&&units.every(u=>Math.abs(u.offsetTop-top)<u.offsetHeight/2)){ // negrito pode ficar 1px acima
    const fin=R(groups[last]),X=i=>`translateX(${((fin-R(groups[i]))/2).toFixed(2)}px)`;
    const kf=[{offset:0,transform:X(0)}];
    for(let i=1;i<groups.length;i++)kf.push({offset:times[i]/end,transform:X(i-1),easing:TYPE_EZ},{offset:(times[i]+glide[i])/end,transform:X(i)});
    anim(vis,kf,{duration:end});
  }
  // o cursor: aparece onde a frase começa, atravessa cada palavra, desce de linha e some no fim
  const dot=document.createElement('span');dot.className='tdot';dot.setAttribute('aria-hidden','true');dot.append(document.createElement('i'));
  vis.append(dot);el._dot=dot;
  const TOT=end+DOT_HOLD+T.state,kf=[];
  const at=(ms,p,s,o,easing='linear')=>kf.push({offset:Math.min(1,ms/TOT),transform:`translate(${p[0].toFixed(2)}px,${p[1].toFixed(2)}px) scale(${s})`,opacity:o,easing});
  at(0,S[0],.3,0);at(delay,S[0],.3,0,EZ.standard);at(delay+200,S[0],1,1);
  groups.forEach((g,i)=>{
    const from=i?E[i-1]:S[0];
    at(times[i],from,1,1,TYPE_EZ);
    if(S[i]!==from)at(times[i],S[i],1,1,TYPE_EZ); // linha nova: o cursor vai para o começo dela
    at(times[i]+glide[i],E[i],1,1);
  });
  at(end+DOT_HOLD,E[last],1,1,EZ.exit);at(TOT,E[last],.3,0);
  const a=anim(dot,kf,{duration:TOT,fill:'forwards'});
  const done=()=>{dot.remove();if(el._dot===dot)el._dot=null};a?a.onfinish=done:done();
  return end+60;
}
// um título que já foi digitado volta pronto (ao voltar de tela, por exemplo); só os outros elementos se animam
function typeOnce(el,opts){
  if(el._typed){splitText(el);stopType(el);return 0}
  el._typed=true;return typeIn(el,opts);
}
function fadeIn(el,delay=0){
  if(!el)return;el.getAnimations().forEach(a=>a.cancel());
  if(calm())return anim(el,[{opacity:0},{opacity:1}],{duration:T.state,fill:'backwards'});
  return anim(el,[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:560,delay,easing:EZ.standard,fill:'backwards'});
}
function riseIn(el,delay=0){
  if(!el)return;
  if(calm())return anim(el,[{opacity:0},{opacity:1}],{duration:T.state,fill:'backwards'});
  return anim(el,[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:640,delay,easing:SOFT,fill:'backwards'});
}
function popIn(el,delay=0,from=.4){
  if(calm())return anim(el,[{opacity:0},{opacity:1}],{duration:T.state,fill:'backwards'});
  anim(el,[{opacity:0,transform:`scale(${from})`},{opacity:1,transform:'none'}],{duration:700,delay,easing:SPRING,fill:'backwards'});
}
// toque: afunda já no aperto e volta com a mola ao soltar
stage.addEventListener('pointerdown',e=>{
  const b=e.target.closest('.cta,.acard,.hp,.add,.fq button,.days button,.mdays button,.months button,.radio,.time,.acc-btn,.ipill.plus');
  if(!b||b.getAttribute('aria-disabled')==='true'||calm())return;
  b._press?.cancel();
  b._press=anim(b,[{transform:'scale(1)'},{transform:'scale(.95)'}],{duration:T.tap,easing:EZ.standard,fill:'forwards'});
  const up=()=>{removeEventListener('pointerup',up);removeEventListener('pointercancel',up);
    const p=b._press;b._press=null;anim(b,[{transform:'scale(.95)'},{transform:'scale(1)'}],{duration:560,easing:SPRING});p?.cancel()};
  addEventListener('pointerup',up);addEventListener('pointercancel',up);
});

/* ---------- energia no símbolo: um pequeno relevo percorre o traço de cada órbita ---------- */
// linhas centrais das três órbitas, medidas no próprio logo.svg (traço com ~3,4 de espessura)
const ORB=[{cx:53.154,cy:70.819,rx:49.915,ry:16.771,rot:0},{cx:55.274,cy:70.825,rx:49.748,ry:16.812,rot:45.03},{cx:55.295,cy:70.821,rx:49.178,ry:9.725,rot:-45.01}];
const PULSES=[{o:0,d:2600,p:0},{o:0,d:2600,p:.5},{o:1,d:2900,p:.22},{o:2,d:3100,p:.68}];
// camadas empilhadas formam um inchaço suave, mais largo no centro; a sombra curta dá o volume
const SWELL=[{w:3.8,len:12},{w:4.3,len:7.5},{w:4.75,len:3.8}];
let energyAnims=[];
function buildEnergy(){
  const g=$('#orbits');if(g.childNodes.length)return;
  const ns='http://www.w3.org/2000/svg';
  const defs=document.createElementNS(ns,'defs');
  defs.innerHTML='<filter id="relief" x="-20%" y="-40%" width="140%" height="180%"><feDropShadow dx="0" dy=".7" stdDeviation=".6" flood-color="#000" flood-opacity=".3"/></filter>';
  g.ownerSVGElement.prepend(defs);
  PULSES.forEach(pu=>{
    const o=ORB[pu.o],grp=document.createElementNS(ns,'g');grp.setAttribute('filter','url(#relief)');g.append(grp);
    const mk=(len,w,color,op,shift)=>{const e=document.createElementNS(ns,'ellipse');
      Object.entries({cx:o.cx,cy:o.cy,rx:o.rx,ry:o.ry,pathLength:100,'stroke-dasharray':`${len} ${100-len}`,'stroke-width':w,stroke:color,opacity:op,fill:'none','stroke-linecap':'round',transform:`${shift?'translate(0 -.45) ':''}rotate(${o.rot} ${o.cx} ${o.cy})`}).forEach(([k,v])=>e.setAttribute(k,v));
      grp.append(e);return{e,len}};
    pu.parts=SWELL.map(l=>mk(l.len,l.w,'#000',1,false));
  });
}
function startEnergy(){
  buildEnergy();stopEnergy(true);
  const svg=$('.energy');svg.style.opacity=1;
  if(calm()){svg.style.opacity=0;return}
  PULSES.forEach(pu=>pu.parts.forEach(({e,len})=>{
    const off=len/2-pu.p*100; // cada camada fica centrada no mesmo ponto do traço
    energyAnims.push(anim(e,[{strokeDashoffset:off},{strokeDashoffset:off-100}],{duration:pu.d,iterations:Infinity}));
  }));
  anim(svg,[{opacity:0},{opacity:1}],{duration:700,easing:'ease-out'});
}
function stopEnergy(now){
  const svg=$('.energy');
  const end=()=>{energyAnims.forEach(a=>a?.cancel());energyAnims=[];svg.style.opacity=0};
  if(now||calm()||!energyAnims.length)return end();
  const f=anim(svg,[{opacity:1},{opacity:0}],{duration:600,easing:'ease-out'});f?f.onfinish=end:end();
}

/* ---------- navegação ---------- */
const top=$('#top'),cta=$('#cta'),skip=$('#skip'),logo=$('#logo');
const SCR={w:$('#s-w'),a:$('#s-a'),b:$('#s-b'),c:$('#s-c'),d:$('#s-d'),e:$('#s-e'),f:$('#s-f')};
function chrome(name){
  top.classList.toggle('on',name!=='w'&&name!=='e');
  skip.classList.toggle('off',name==='f');
  cta.classList.toggle('on',name==='w'?st.wstep===5:name!=='f'&&name!=='e');
  cta.classList.toggle('small',name==='w');
  cta.textContent=name==='w'?'Começar agora':'Próximo';
  cta.setAttribute('aria-disabled',String(name==='a'&&!st.sel.size));
}
let ctaTimer=0;
function hideCta(){clearTimeout(ctaTimer);cta.getAnimations().forEach(a=>a.cancel());cta.style.visibility='hidden'}
function revealCta(delay){
  hideCta();const id=run;
  ctaTimer=setTimeout(()=>{
    if(!alive(id))return;cta.style.visibility='';
    if(calm())anim(cta,[{opacity:0},{opacity:1}],{duration:T.state});
    else anim(cta,[{opacity:0,transform:'translateY(8px) scale(.6)'},{opacity:1,transform:'none'}],{duration:700,easing:SPRING});
  },calm()?0:Math.max(0,delay));
}
async function go(name,{dir=1,keepChips=false}={}){
  const id=++run;const prev=st.cur,from=prev&&SCR[prev];
  hideCta();
  closePop(true);commitEdits();stopOrbit();
  if(prev==='w'&&name!=='w'){stopEnergy();fadeLogo()}
  if(!keepChips){stopWander();if($('#chips').childNodes.length)clearChips()}
  const cont=prev==='b'&&name==='c'&&dir>0;
  if(cont){[$('#hab'),$('#orbit')].forEach(el=>fadeOut(el,dir));await wait(calm()?0:T.state)}
  else if(from&&prev!==name){fadeOut(from,dir);await wait(calm()?0:150)}
  if(!alive(id))return;
  st.cur=name;
  Object.entries(SCR).forEach(([k,el])=>{el.classList.toggle('on',k===name);el.getAnimations().forEach(a=>a.cancel());el.style.opacity=''});
  chrome(name);
  ENTER[name]?.(id,dir,cont);
}
function fadeOut(el,dir){
  if(calm()){el.style.opacity=0;return}
  anim(el,[{opacity:1,transform:'none'},{opacity:0,transform:`translateX(${-18*dir}px)`}],{duration:T.state,easing:EZ.exit,fill:'forwards'});
}
// o símbolo sai só esmaecendo, no lugar em que está (sem voltar ao centro)
function fadeLogo(){
  const done=()=>{if(st.cur!=='w')logo.classList.remove('on')};
  if(calm()){logo.style.opacity=0;return done()}
  const a=anim(logo,[{opacity:1},{opacity:0}],{duration:T.state,easing:EZ.exit,fill:'forwards'});a?a.onfinish=done:done();
}

/* ---------- Welcome ---------- */
const wtext=$('#wtext'),word=$('#word');
const LOGO_TOP='translateY(-266.2px) scale(.578)';
function logoAt(topState){logo.getAnimations().forEach(a=>a.cancel());logo.style.opacity='';logo.style.transform=topState?LOGO_TOP:'none';logo.classList.add('on')}
function setWText(html,top){wtext.getAnimations().forEach(a=>a.cancel());wtext._units=null;wtext.innerHTML=html;wtext.style.top=top+'px'}
function showWord(type){word._units=null;word.textContent='Compasso';word.style.opacity=1;return type?typeChars(word):(splitText(word,true),0)}
async function wSeq(id,step,again=false){
  st.wstep=step;if(step<5)hideCta();chrome('w');
  if(step===0){
    logoAt(false);word.style.opacity=0;setWText('',430);startEnergy();
    await hold(2300);if(alive(id))wSeq(id,1);
  }else if(step===1){
    logoAt(false);const d=showWord(true);
    await hold(Math.max(1500,d+700));if(alive(id))wSeq(id,2);
  }else if(step===2){
    if(word.style.opacity!=='1'||!word._units)showWord(false);
    stopEnergy();
    if(!calm())anim(logo,[{transform:getComputedStyle(logo).transform},{transform:LOGO_TOP}],{duration:900,easing:SOFT});
    logo.style.transform=LOGO_TOP;
    setWText('Entenda sua rotina <br>melhor.',430);
    const d=typeIn(wtext,{delay:calm()?0:650,pace:1.1});
    await hold(d+1300);if(alive(id))wSeq(id,3);
  }else if(step===3){
    logoAt(true);if(!word._units)showWord(false);
    await swapOut(wtext);if(!alive(id))return;
    setWText('Controle <span class="w-blue">tarefas</span>, <br><span class="w-red">compromissos</span>, <span class="w-yellow">hábitos</span> <br>&amp; <span class="w-green">fitness</span>.',415);
    const d=typeIn(wtext);
    await hold(d+1700);if(alive(id))wSeq(id,5);
  }else if(step===5){
    logoAt(true);if(!word._units)showWord(false);
    if(wtext.textContent.trim())await swapOut(wtext);if(!alive(id))return;
    setWText('Pronto para começar?',427);
    const d=again?(splitText(wtext),0):typeIn(wtext);
    chrome('w');revealCta(d+150);
  }
}
function swapOut(el){
  if(calm()){el.innerHTML='';return Promise.resolve()}
  return new Promise(r=>{const a=anim(el,[{opacity:1,transform:'none',filter:'blur(0)'},{opacity:0,transform:'translateY(-8px)',filter:'blur(2px)'}],{duration:T.state,easing:EZ.exit});
    const done=()=>{el.innerHTML='';r()};a?a.onfinish=done:done()});
}
// tocar durante a abertura adianta a próxima frase
SCR.w.addEventListener('click',()=>{if(st.cur!=='w'||st.wstep>=5)return;const id=++run;wSeq(id,st.wstep===2?3:st.wstep===3?5:st.wstep+1)});

/* ---------- Áreas ---------- */
function areaCard(a){
  const p=palOf(a),on=st.sel.has(a.id);
  return `<button type="button" class="acard${on?' sel':''}" data-area="${a.id}" aria-pressed="${on}" style="${vars(a)}"><span class="ipill" style="background:${p.pill};color:${p.ink}">${icon(p.icon)}</span><span class="lbl">${esc(a.name)}</span></button>`;
}
function renderAreas(){$('#areas').innerHTML=st.areas.map(areaCard).join('')}
$('#areas').addEventListener('click',e=>{
  const b=e.target.closest('.acard');if(!b)return;
  const id=b.dataset.area,on=!st.sel.has(id);
  on?st.sel.add(id):st.sel.delete(id);
  b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on);
  if(on)habitsFor(id);
  chrome('a');
});
$('#outra').addEventListener('submit',e=>{
  e.preventDefault();const inp=$('#outra-in'),name=inp.value.trim();
  if(!name){inp.focus();return}
  if(st.areas.some(a=>a.name.toLowerCase()===name.toLowerCase())){inp.value='';return}
  const a={id:uid('a'),name,pal:palFor(name),custom:true};st.areas.push(a);st.sel.add(a.id);habitsFor(a.id);
  $('#areas').insertAdjacentHTML('beforeend',areaCard(a));
  popIn($('#areas').lastElementChild,0,.85);
  inp.value='';chrome('a');
  const sc=$('#a-scroll');sc.scrollTo({top:sc.scrollHeight,behavior:calm()?'auto':'smooth'});
});

/* ---------- Hábitos: criar, marcar e editar nomes ---------- */
const editBtn=a=>`<button type="button" class="add edit" data-edit="${a.id}" aria-label="Editar nomes dos hábitos de ${esc(a.name)}">${icon('edit')}</button>`;
const addBtn=a=>`<button type="button" class="add" data-add="${a.id}" aria-label="Criar hábito em ${esc(a.name)}"></button>`;
function pillsC(a){return habitsFor(a.id).map(h=>`<button type="button" class="hp${h.on?' on':''}" data-h="${h.id}" aria-pressed="${h.on}">${esc(h.name)}</button>`).join('')+`<span class="pbtns">${addBtn(a)}${editBtn(a)}</span>`}
function pillsD(a){return chosen().filter(h=>h.area===a.id).map(h=>`<button type="button" class="hp on" data-h="${h.id}" aria-expanded="false">${esc(h.name)}</button>`).join('')}
function renderC(){
  $('#c-list').innerHTML=orderedSel().map(a=>{const p=palOf(a);return `<div class="sec" data-area="${a.id}" style="${vars(a)}">
    <div class="ah"><span class="ipill">${icon(p.icon)}</span><span class="lbl">${esc(a.name)}</span></div>
    <div class="pills">${pillsC(a)}</div></div>`}).join('')||'<p class="empty">Escolha ao menos uma área para ver sugestões de hábitos.</p>';
}
function renderD(){
  const list=orderedSel().filter(a=>chosen().some(h=>h.area===a.id));
  $('#d-list').innerHTML=list.map(a=>{const p=palOf(a);return `<div class="sec" data-area="${a.id}" style="${vars(a)}">
    <div class="ah"><span class="ipill">${icon(p.icon)}</span><span class="lbl">${esc(a.name)}</span><span class="tools">${editBtn(a)}${addBtn(a)}</span></div>
    <div class="pills">${pillsD(a)}</div></div>`}).join('')||'<p class="empty">Nenhum hábito escolhido. Volte para escolher ou siga em frente.</p>';
}
let measureCtx=null;
function textWidth(s){measureCtx??=document.createElement('canvas').getContext('2d');measureCtx.font='500 11px "Helvetica Neue",Helvetica,Arial,sans-serif';return Math.ceil(measureCtx.measureText(s).width)}
const fieldW=s=>clamp(textWidth(s||'Nome do hábito')+30,70,300);
function newHabitInput(btn,after){
  const area=btn.dataset.add;
  const inp=document.createElement('input');inp.className='hp-in';inp.placeholder='Nome do hábito';inp.maxLength=40;inp.setAttribute('enterkeyhint','done');inp.setAttribute('aria-label','Nome do novo hábito');
  inp.style.width=fieldW('')+'px';inp.addEventListener('input',()=>inp.style.width=fieldW(inp.value)+'px');
  btn.before(inp);popIn(inp,0,.8);inp.focus();
  let done=false;
  const commit=()=>{if(done)return;done=true;const name=inp.value.trim();inp.remove();
    if(!name)return;const h=mkHabit(area,name,true);st.habits.push(h);after(h)};
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();commit()}if(e.key==='Escape'){inp.value='';commit()}});
  inp.addEventListener('blur',commit);
}
// lápis: os nomes viram campos para corrigir; o lápis vira um visto para concluir (nome apagado remove o hábito)
function toggleEdit(sec){
  const row=$('.pills',sec),btn=$('[data-edit]',sec),add=$('[data-add]',sec),a=areaOf(sec.dataset.area),ctx=sec.closest('#c-list')?'c':'d';
  if(!sec.classList.contains('editing')){
    closePop(true);sec.classList.add('editing');btn.innerHTML=icon('check');btn.setAttribute('aria-label','Concluir edição');add.hidden=true;
    const fields=$$('.hp',row).map(p=>{
      const h=habit(p.dataset.h),i=document.createElement('input');
      i.className='hp-in hp-edit'+(p.classList.contains('on')?' on':'');i.value=h.name;i.dataset.h=h.id;i.maxLength=40;i.setAttribute('aria-label','Nome do hábito');i.setAttribute('enterkeyhint','next');
      i.style.width=fieldW(h.name)+'px';i.addEventListener('input',()=>i.style.width=fieldW(i.value)+'px');
      p.replaceWith(i);popIn(i,0,.9);return i;
    });
    fields.forEach((f,k)=>f.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();fields[k+1]?fields[k+1].focus():toggleEdit(sec)}if(e.key==='Escape'){e.preventDefault();f.value=habit(f.dataset.h).name;toggleEdit(sec)}}));
    fields[0]?.focus();
  }else{
    $$('.hp-edit',row).forEach(i=>{const h=habit(i.dataset.h),v=i.value.trim();if(v)h.name=v;else st.habits.splice(st.habits.indexOf(h),1)});
    sec.classList.remove('editing');
    if(ctx==='c'){row.innerHTML=pillsC(a)}
    else if(!chosen().some(h=>h.area===a.id)){sec.remove()}
    else{btn.innerHTML=icon('edit');btn.setAttribute('aria-label',`Editar nomes dos hábitos de ${a.name}`);add.hidden=false;row.innerHTML=pillsD(a)}
    $$('.hp',row).forEach((p,k)=>popIn(p,k*25,.85));
  }
}
function commitEdits(){$$('.sec.editing').forEach(toggleEdit)}
$('#c-list').addEventListener('click',e=>{
  const ed=e.target.closest('[data-edit]');if(ed)return toggleEdit(ed.closest('.sec'));
  const p=e.target.closest('.hp');
  if(p){const h=habit(p.dataset.h);h.on=!h.on;p.classList.toggle('on',h.on);p.setAttribute('aria-pressed',h.on);return}
  const add=e.target.closest('[data-add]');
  if(add)newHabitInput(add,h=>{add.insertAdjacentHTML('beforebegin',`<button type="button" class="hp on" data-h="${h.id}" aria-pressed="true">${esc(h.name)}</button>`);popIn(add.previousElementSibling,0,.6)});
});

/* ---------- Frequência ---------- */
let pop=null;
const pad=n=>String(n).padStart(2,'0');
function freqSummary(h){
  const t=h.remind?` · lembrete ${h.time}`:'';
  if(h.freq==='weekly')return[...h.days].sort().map(i=>DAYN[i]).join(', ')+t;
  if(h.freq==='monthly'){const ms=h.months.size===12?'todo mês':[...h.months].sort((a,b)=>a-b).map(i=>MES[i]).join(', ');return'dia '+[...h.mdays].sort((a,b)=>a-b).join(', ')+' · '+ms+t}
  return'todo dia'+t;
}
function monthHTML(h){
  const {y,m}=h.cal,first=(new Date(y,m,1).getDay()+6)%7,len=new Date(y,m+1,0).getDate(),on=h.months.has(m);
  const cells=DAYS.map(d=>`<span class="wk" aria-hidden="true">${d}</span>`).join('')+'<span></span>'.repeat(first)+
    Array.from({length:len},(_,i)=>i+1).map(n=>`<button type="button" class="${h.mdays.has(n)?'on':''}" data-mday="${n}" aria-pressed="${h.mdays.has(n)}" aria-label="dia ${n}">${n}</button>`).join('');
  return `<p class="mlabel">Meses</p>
  <div class="months" role="group" aria-label="Meses">${MES.map((x,i)=>`<button type="button" class="${h.months.has(i)?'on':''}" data-month="${i}" aria-pressed="${h.months.has(i)}" aria-label="${MESN[i]}">${x}</button>`).join('')}</div>
  <div class="calh"><button type="button" data-cal="-1" aria-label="Mês anterior">${icon('left')}</button><span>${MESN[m]} de ${y}</span><button type="button" data-cal="1" aria-label="Próximo mês">${icon('right')}</button></div>
  <div class="mdays${on?'':' off'}" role="group" aria-label="Dias de ${MESN[m]}">${cells}</div>${on?'':'<p class="mnote">Este mês não está entre os meses escolhidos.</p>'}`;
}
/* ---------- Horário: caixas fixas e régua num pop-up ----------
   No cartão o horário fica como no Figma: 09 : 30 em duas caixas. Tocar nelas abre, logo abaixo, um
   pop-up com a régua. Arraste a régua sob a marca do centro e a hora corre junto nas caixas (os dígitos
   rolam); solte com impulso e ela desliza e assenta no passo de 5 minutos mais próximo, numa só mola.
   Perto da marca os traços ficam altos e escuros e somem para as bordas, como a face de uma roda. Tocar
   num ponto da régua leva até ele; as setas do teclado andam 5 minutos e PageUp/PageDown, uma hora.
   Tocar fora, Esc ou Enter fecham o pop-up. */
const DAY=1440,STEP=5,PXM=2; // 2 px por minuto
const toMin=t=>{const [a,b]=t.split(':').map(Number);return a*60+b};
const wrapM=m=>((m%DAY)+DAY)%DAY;
const fmtM=m=>{const t=wrapM(Math.round(m/STEP)*STEP);return pad(Math.floor(t/60))+':'+pad(t%60)};
const DG=24; // altura de cada dígito, a mesma da caixa
const digitsHTML=s=>[...s].map(d=>`<span class="rc"><span class="rs" style="transform:translateY(${-d*DG}px)">${[...'0123456789'].map(n=>`<span>${n}</span>`).join('')}</span></span>`).join('');
const timeLabel=t=>`Horário: ${t}. Toque para alterar`;
function initScrub(ruler,h,btn){
  const W=ruler.clientWidth||304,HALF=W/2,cols=$$('.rs',btn);
  const ticks=[],labels=[];
  for(let i=0;i<Math.ceil(W/(PXM*STEP))+4;i++){const t=document.createElement('i');t.className='tk';ruler.append(t);ticks.push(t)}
  for(let i=0;i<4;i++){const l=document.createElement('b');l.className='hl';ruler.append(l);labels.push(l)}
  const p={x:toMin(h.time),v:0,to:toMin(h.time)};let raf=0,shown='';
  const draw=()=>{
    const x=p.x,span=HALF/PXM+STEP;let k=0,j=0;
    for(let m=Math.ceil((x-span)/STEP)*STEP;m<=x+span&&k<ticks.length;m+=STEP){
      const dx=(m-x)*PXM,f=clamp(1-(dx/HALF)**2,0,1),w=wrapM(m),el=ticks[k++];
      el.dataset.k=w%60===0?'h':w%15===0?'q':'f';el.hidden=false;
      el.style.transform=`translateX(${dx.toFixed(2)}px) scaleY(${(.55+.45*f).toFixed(3)})`;el.style.opacity=(.18+.82*f).toFixed(3);
      if(w%60===0&&j<labels.length){const l=labels[j++];l.hidden=false;l.textContent=Math.floor(w/60)+'h';
        l.style.transform=`translateX(${dx.toFixed(2)}px) translateX(-50%)`;l.style.opacity=(.15+.85*f).toFixed(3)}
    }
    for(;k<ticks.length;k++)ticks[k].hidden=true;for(;j<labels.length;j++)labels[j].hidden=true;
    const s=fmtM(x);
    if(s!==shown){shown=s;[...s.replace(':','')].forEach((d,i)=>cols[i]&&(cols[i].style.transform=`translateY(${-d*DG}px)`));
      ruler.setAttribute('aria-valuenow',toMin(s));ruler.setAttribute('aria-valuetext',s)}
  };
  // a hora escolhida é decidida assim que a régua é solta (ou ao usar o teclado)
  const commit=()=>{const s=fmtM(p.to);h.time=s;btn.setAttribute('aria-label',timeLabel(s))};
  const run=()=>{
    if(raf)return;let prev=0;
    const tick=t=>{
      if(!ruler.isConnected){raf=0;return}
      const dt=prev?clamp((t-prev)/16.67,0,2.5):1;prev=t;
      // quase crítica: desliza, assenta com um leve ceder e não volta nem se arrasta no fim
      p.v+=((p.to-p.x)*.022-p.v*.26)*dt;p.x+=p.v*dt;
      if(Math.abs(p.to-p.x)<.01&&Math.abs(p.v)<.01){p.x=p.to;p.v=0;draw();raf=0;return}
      draw();raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
  };
  const goTo=(to,v=p.v)=>{p.to=to;p.v=v;commit();if(calm()){cancelAnimationFrame(raf);raf=0;p.x=to;p.v=0;draw();return}run()};
  let g=null;
  ruler.addEventListener('pointerdown',e=>{
    if(e.button>0)return;try{ruler.setPointerCapture(e.pointerId)}catch{}
    cancelAnimationFrame(raf);raf=0;p.v=0;
    g={x:e.clientX,x0:e.clientX,t:performance.now(),v:0,k:ruler.getBoundingClientRect().width/ruler.offsetWidth||1,moved:false};
  });
  ruler.addEventListener('pointermove',e=>{
    if(!g)return;const now=performance.now();
    const dm=-(e.clientX-g.x)/g.k/PXM,dt=Math.max(1,now-g.t)/16.67; // para a esquerda é mais tarde
    if(Math.abs(e.clientX-g.x0)>4)g.moved=true;
    g.v=g.v*.5+(dm/dt)*.5;g.x=e.clientX;g.t=now;p.x+=dm;p.to=p.x;draw();
  });
  const up=e=>{
    if(!g)return;const G=g;g=null;try{ruler.releasePointerCapture(e.pointerId)}catch{}
    if(!G.moved&&e.type==='pointerup'){const r=ruler.getBoundingClientRect();return goTo(Math.round((p.x+(e.clientX-r.left-r.width/2)/G.k/PXM)/STEP)*STEP,0)}
    // mão que parou antes de soltar não lança nada; o lançamento tem limite (horas, nunca dias)
    const v=e.type!=='pointerup'||performance.now()-G.t>80?0:clamp(G.v,-10,10);
    goTo(Math.round((p.x+v*16)/STEP)*STEP,v*.6);
  };
  ruler.addEventListener('pointerup',up);ruler.addEventListener('pointercancel',up);
  ruler.addEventListener('keydown',e=>{
    const d={ArrowRight:STEP,ArrowUp:STEP,ArrowLeft:-STEP,ArrowDown:-STEP,PageUp:60,PageDown:-60}[e.key];
    if(!d)return;e.preventDefault();goTo(Math.round(p.to/STEP)*STEP+d,0);
  });
  // deslizar de lado no trackpad também move a régua (só de lado, para não prender a rolagem)
  let idle=0;
  ruler.addEventListener('wheel',e=>{
    if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();
    cancelAnimationFrame(raf);raf=0;p.x+=e.deltaX/PXM;p.to=p.x;draw();
    clearTimeout(idle);idle=setTimeout(()=>goTo(Math.round(p.x/STEP)*STEP,0),120);
  },{passive:false});
  draw();
}
// o pop-up da régua nasce das caixas do horário, com a mesma entrada e saída do cartão da frequência
let tpop=null;
function openTime(btn){
  if(tpop){closeTime(false,true);return}
  const el=document.createElement('div');el.className='tpop';el.setAttribute('role','dialog');el.setAttribute('aria-label','Alterar horário');
  el.innerHTML=`<div class="ruler" role="slider" tabindex="0" aria-label="Horário" aria-valuemin="0" aria-valuemax="1435" aria-valuenow="${toMin(pop.h.time)}" aria-valuetext="${pop.h.time}"><span class="rmark" aria-hidden="true"></span></div>`;
  el.style.top=(btn.offsetTop+btn.offsetHeight+8)+'px';
  el.style.setProperty('--ox',(btn.offsetLeft-15+btn.offsetWidth/2)+'px');
  pop.el.append(el);
  const ruler=$('.ruler',el);initScrub(ruler,pop.h,btn);
  btn.classList.add('open');btn.setAttribute('aria-expanded','true');
  tpop={el,btn};
  if(!calm())anim(el,[{opacity:0,transform:'translateY(-6px) scale(.94)'},{opacity:1,transform:'none'}],{duration:560,easing:SPRING});
  else anim(el,[{opacity:0},{opacity:1}],{duration:T.tap});
  ruler.focus({preventScroll:true});
  fitPop();
}
function closeTime(now,focus){
  if(!tpop)return;const {el,btn}=tpop;tpop=null;
  btn.classList.remove('open');btn.setAttribute('aria-expanded','false');
  if(focus)btn.focus({preventScroll:true});
  if(now||calm())return el.remove();
  const a=anim(el,[{opacity:1,transform:'none'},{opacity:0,transform:'scale(.97)'}],{duration:T.collapse,easing:EZ.exit});a?a.onfinish=()=>el.remove():el.remove();
}
function popHTML(h){
  const [hh,mm]=h.time.split(':');
  const days=h.freq==='weekly'?`<div class="days" role="group" aria-label="Dias da semana">${DAYS.map((d,i)=>`<button type="button" class="${h.days.has(i)?'on':''}" data-day="${i}" aria-pressed="${h.days.has(i)}" aria-label="${DAYN[i]}">${d}</button>`).join('')}</div>`:'';
  return `<h3>Frequência</h3>
  <div class="fq" role="radiogroup" aria-label="Frequência">${[['daily','Diariamente'],['weekly','Semanalmente'],['monthly','Mensalmente']].map(([v,l])=>`<button type="button" role="radio" class="${h.freq===v?'on':''}" data-freq="${v}" aria-checked="${h.freq===v}">${l}</button>`).join('')}</div>
  ${days}${h.freq==='monthly'?monthHTML(h):''}
  <div class="prow">
    <div><h4>Horário</h4><button type="button" class="time" data-time aria-haspopup="dialog" aria-expanded="false" aria-label="${timeLabel(h.time)}"><span class="tbox"><span class="dg" aria-hidden="true">${digitsHTML(hh)}</span></span><span class="colon" aria-hidden="true">:</span><span class="tbox"><span class="dg" aria-hidden="true">${digitsHTML(mm)}</span></span></button></div>
    <div><h4>Adicionar Lembrete?</h4><div class="radios" role="radiogroup" aria-label="Adicionar lembrete"><button type="button" class="radio" role="radio" data-rem="1" aria-checked="${h.remind}"><i></i>Sim</button><button type="button" class="radio" role="radio" data-rem="0" aria-checked="${!h.remind}"><i></i>Não</button></div></div>
  </div>`;
}
function openPop(pill){
  const h=habit(pill.dataset.h);
  if(pop&&pop.h===h){closePop();return}
  closePop(true);
  const sec=pill.closest('.sec'),list=$('#d-list');
  const el=document.createElement('div');el.className='pop';el.setAttribute('role','dialog');el.setAttribute('aria-label','Frequência de '+h.name);
  el.style.cssText=sec.getAttribute('style');el.innerHTML=popHTML(h);
  el.style.top=(pill.offsetTop+pill.offsetHeight+6)+'px';
  el.style.setProperty('--ox',(pill.offsetLeft-34+pill.offsetWidth/2)+'px');
  list.append(el);pill.classList.add('open');pill.setAttribute('aria-expanded','true');
  pop={el,h,pill};
  if(!calm())anim(el,[{opacity:0,transform:'translateY(-6px) scale(.94)'},{opacity:1,transform:'none'}],{duration:560,easing:SPRING});
  else anim(el,[{opacity:0},{opacity:1}],{duration:T.tap});
  fitPop();
}
function fitPop(){
  if(!pop)return;const list=$('#d-list'),sc=$('#d-scroll');
  const bottom=pop.el.offsetTop+Math.max(pop.el.offsetHeight,tpop?tpop.el.offsetTop+tpop.el.offsetHeight:0)+24;
  list.style.minHeight=bottom+'px';
  const need=bottom-sc.clientHeight;
  if(need>sc.scrollTop)sc.scrollTo({top:need,behavior:calm()?'auto':'smooth'});
}
function closePop(now){
  if(!pop)return;const {el,pill}=pop;pop=null;tpop=null;
  pill.classList.remove('open');pill.setAttribute('aria-expanded','false');
  $('#d-list').style.minHeight='';
  if(now||calm())return el.remove();
  const a=anim(el,[{opacity:1,transform:'none'},{opacity:0,transform:'scale(.97)'}],{duration:T.collapse,easing:EZ.exit});a?a.onfinish=()=>el.remove():el.remove();
}
function refreshPop(){if(!pop)return;tpop=null;pop.el.innerHTML=popHTML(pop.h);fitPop()}
function toggleIn(set,v,t,keepOne=true){set.has(v)?(!keepOne||set.size>1)&&set.delete(v):set.add(v);t.classList.toggle('on',set.has(v));t.setAttribute('aria-pressed',set.has(v))}
$('#d-list').addEventListener('click',e=>{
  const ed=e.target.closest('[data-edit]');if(ed)return toggleEdit(ed.closest('.sec'));
  const pill=e.target.closest('.hp');if(pill)return openPop(pill);
  const add=e.target.closest('.tools [data-add]');
  if(add){closePop(true);const sec=add.closest('.sec'),row=$('.pills',sec);
    const holder=document.createElement('span');holder.dataset.add=add.dataset.add;holder.hidden=true;row.append(holder);
    newHabitInput(holder,h=>{row.insertAdjacentHTML('beforeend',`<button type="button" class="hp on" data-h="${h.id}" aria-expanded="false">${esc(h.name)}</button>`);const p=row.lastElementChild;popIn(p,0,.6);setTimeout(()=>openPop(p),calm()?0:260)});
    $('.hp-in',row)?.addEventListener('blur',()=>holder.remove(),{once:true});return}
  if(!pop||!pop.el.contains(e.target))return;
  const tb=e.target.closest('[data-time]');if(tb)return openTime(tb);
  if(e.target.closest('.tpop'))return;
  const h=pop.h,t=e.target.closest('button');if(!t)return;
  if(t.dataset.freq){h.freq=t.dataset.freq;refreshPop()}
  else if(t.dataset.day!=null)toggleIn(h.days,+t.dataset.day,t);
  else if(t.dataset.mday!=null)toggleIn(h.mdays,+t.dataset.mday,t);
  else if(t.dataset.month!=null){toggleIn(h.months,+t.dataset.month,t);if(+t.dataset.month===h.cal.m)refreshPop()}
  else if(t.dataset.cal){const d=new Date(h.cal.y,h.cal.m+ +t.dataset.cal,1);h.cal={y:d.getFullYear(),m:d.getMonth()};refreshPop()}
  else if(t.dataset.rem!=null){h.remind=t.dataset.rem==='1';$$('.radio',pop.el).forEach(r=>r.setAttribute('aria-checked',String((r.dataset.rem==='1')===h.remind)))}
});
document.addEventListener('pointerdown',e=>{
  if(tpop&&!tpop.el.contains(e.target)&&!tpop.btn.contains(e.target))closeTime();
  if(pop&&!pop.el.contains(e.target)&&!e.target.closest('.hp'))closePop();
});
document.addEventListener('keydown',e=>{
  if(tpop&&(e.key==='Escape'||e.key==='Enter'&&tpop.el.contains(e.target))){e.preventDefault();closeTime(false,true);return}
  if(e.key==='Escape'&&pop){const p=pop.pill;closePop();p.focus()}});

/* ---------- Consistência: "hábitos?" salta e as áreas explodem e passam a orbitar ---------- */
const CHIP_KEYS=['estudo','vida','fin','casa','trab','saude','lazer'];
const ORBIT_KEYS=['casa','estudo','fin','saude','vida','trab','lazer'];
const E_POS={estudo:[135,213,8],saude:[228.5,236.5,-8],casa:[72.5,286,-10],lazer:[297.5,294.5,8],trab:[81.5,414,-15],vida:[175,434,-11],fin:[279.5,392.5,5]};
// espalhados nos espaços livres da tela da conta: entre o título e o cartão, e abaixo do cartão
const F_POS={estudo:[34,178,-8],saude:[300,170,7],vida:[158,226,-5],fin:[318,240,6],casa:[48,250,9],trab:[74,712,-7],lazer:[284,748,8]};
const chipHTML=k=>{const p=PAL[k];return `<div class="chip" style="--bg-c:${p.pill};--ink-c:${p.ink}">${icon(p.icon)}</div>`};
const ORBIT={rx:106,ry:84,period:22000};
let orbitRAF=0;
function stopOrbit(){cancelAnimationFrame(orbitRAF);orbitRAF=0}
function enterB(id){
  const orbit=$('#orbit');stopOrbit();orbit.innerHTML='';orbit.getAnimations().forEach(a=>a.cancel());
  const hab=$('#hab');hab.getAnimations().forEach(a=>a.cancel());hab.style.opacity=0;
  const d=typeOnce($('.ttl',SCR.b),{pace:.9}),habAt=calm()?0:(d?d+700:350);
  setTimeout(()=>{
    if(!alive(id))return;hab.style.opacity='';
    if(calm())anim(hab,[{opacity:0},{opacity:1}],{duration:T.state});
    // salta para fora da tela: cresce além do tamanho e assenta com a mola
    else anim(hab,[{opacity:0,transform:'scale(0)'},{opacity:1,offset:.12},{opacity:1,transform:'none'}],{duration:620,easing:POP});
    setTimeout(()=>{if(alive(id))burst(orbit)},calm()?0:140);
  },habAt);
  revealCta(habAt+140+700+1150+6*45);
}
function burst(orbit){
  stopOrbit();orbit.innerHTML='';
  const n=ORBIT_KEYS.length,{rx,ry,period}=ORBIT,base=i=>-Math.PI/2+i*2*Math.PI/n;
  const els=ORBIT_KEYS.map(k=>{const a=document.createElement('div');a.className='arm';a.innerHTML=chipHTML(k);orbit.append(a);return a});
  if(calm()){els.forEach((el,i)=>{el.style.transform=`translate(${Math.cos(base(i))*rx}px,${Math.sin(base(i))*ry}px)`;anim(el,[{opacity:0},{opacity:1}],{duration:T.state,fill:'backwards'})});return}
  // cada ícone é lançado para um ponto distante da tela, na direção da sua órbita
  const far=els.map((_,i)=>{const a=base(i)+.32;return[clamp(Math.cos(a)*rx*1.6,-162,162),clamp(Math.sin(a)*ry*2.1,-132,300)]});
  const P1=700,P2=1150,STG=45,t0=performance.now(),w=2*Math.PI/period;
  const frame=now=>{
    if(st.cur!=='b'||!orbit.isConnected){orbitRAF=0;return}
    const t=now-t0;
    els.forEach((el,i)=>{
      const ti=t-i*STG,ang=base(i)+w*Math.max(0,t-P1),ox=Math.cos(ang)*rx,oy=Math.sin(ang)*ry;
      let x=0,y=0,s=.25,o=0;
      if(ti>0&&ti<P1){const p=ti/P1,k=springAt(p);x=far[i][0]*k;y=far[i][1]*k;s=.25+.75*Math.min(1,p*2.4);o=Math.min(1,p*5)}
      else if(ti>=P1&&ti<P1+P2){const q=easeInOut((ti-P1)/P2);x=far[i][0]+(ox-far[i][0])*q;y=far[i][1]+(oy-far[i][1])*q;s=1;o=1}
      else if(ti>=P1+P2){x=ox;y=oy;s=1;o=1}
      el.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${s.toFixed(3)})`;el.style.opacity=o;
    });
    orbitRAF=requestAnimationFrame(frame);
  };
  orbitRAF=requestAnimationFrame(frame);
}

/* ---------- Perfeito: carregando a próxima tela ---------- */
function clearChips(){
  const c=$('#chips');if(calm()||!c.childNodes.length){c.innerHTML='';return}
  c.dataset.clearing='1';
  const a=anim(c,[{opacity:1},{opacity:0}],{duration:T.state});a?a.onfinish=()=>{c.innerHTML='';c.style.opacity='';delete c.dataset.clearing}:(c.innerHTML='',delete c.dataset.clearing);
}
// ordem do "carregamento": em volta do texto, no sentido horário a partir do topo
const LOAD_ORDER=['estudo','saude','lazer','fin','vida','trab','casa'];
function popChip(el,delay){
  if(calm())return anim(el,[{opacity:0},{opacity:1}],{duration:T.state,fill:'backwards'});
  anim(el,[{opacity:0,transform:'scale(0) rotate(-14deg)'},{opacity:1,offset:.15},{opacity:1,transform:'none'}],{duration:560,delay,easing:POP,fill:'backwards'});
}
function placeChips(pos,{bob=false,popAt=null,step=0,order=CHIP_KEYS}={}){
  const c=$('#chips');c.getAnimations().forEach(a=>a.cancel());c.innerHTML='';c.style.opacity='';delete c.dataset.clearing;
  CHIP_KEYS.forEach((k,i)=>{
    const [x,y,r=0]=pos[k];
    const w=document.createElement('div');w.className='pos';w.dataset.k=k;w.style.cssText=`position:absolute;left:0;top:0;transform:translate(${x}px,${y}px) rotate(${r}deg)`;
    w.innerHTML=chipHTML(k);c.append(w);
    const chip=w.firstElementChild;
    if(bob&&!calm()){chip.classList.add('bob','drift'+(i%3));chip.style.setProperty('--d',(5.2+((i*.61)%2.4)).toFixed(2)+'s');chip.style.setProperty('--dl',(-i*.9).toFixed(2)+'s')}
    if(popAt!=null)popChip(chip,popAt+order.indexOf(k)*step);
  });
}
function enterE(id){
  const per=$('.perfect',SCR.e),sub=$('.sub',SCR.e);
  [per,sub].forEach(el=>el.getAnimations().forEach(a=>a.cancel()));
  const d1=typeOnce($('#e1'));
  const d2=d1?typeOnce($('#e2'),{delay:d1+400,pace:.9}):typeOnce($('#e2'));
  // os ícones aparecem um a um, como uma barra de carregamento; depois o texto de apoio
  const STEP=calm()?0:95,tChips=d2+120;
  placeChips(E_POS,{bob:true,popAt:calm()?0:tChips,step:STEP,order:LOAD_ORDER});
  const tSub=calm()?0:tChips+CHIP_KEYS.length*STEP+350;
  fadeIn(sub,tSub);
  // tempo para ler o texto de apoio antes de seguir
  setTimeout(()=>{if(alive(id)&&st.cur==='e')organize()},calm()?2600:tSub+4600);
}
// Perfeito → Conta: o texto sai e a tela da conta entra na hora; os ícones não "voam para o lugar",
// eles só continuam flutuando, agora ao redor do cartão do e-mail (veja wander)
function organize(){
  if(st.cur!=='e'||organize.busy)return;organize.busy=true;const id=++run;
  [$('.perfect',SCR.e),$('.sub',SCR.e)].forEach(el=>{el.getAnimations().forEach(a=>a.cancel());anim(el,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-10px)'}],{duration:T.state,easing:EZ.exit,fill:'forwards'})});
  // se ainda havia ícone por aparecer, ele termina de aparecer já flutuando
  $$('#chips .chip').forEach(c=>c.getAnimations().forEach(a=>{if(!(window.CSSAnimation&&a instanceof CSSAnimation))a.finish()}));
  wander();
  setTimeout(()=>{organize.busy=false;if(alive(id))go('f',{keepChips:true})},calm()?0:120);
}
let wanderRAF=0;
function stopWander(){cancelAnimationFrame(wanderRAF);wanderRAF=0}
function chipState(w){
  const cs=getComputedStyle(w.firstElementChild);
  const m=w.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*rotate\(([-\d.]+)deg\)(?:\s*scale\(([-\d.]+)\))?/)||[0,0,0,0];
  const tr=(cs.translate&&cs.translate!=='none'?cs.translate:'0px 0px').split(' ').map(parseFloat);
  const ro=cs.rotate&&cs.rotate!=='none'?parseFloat(cs.rotate):0;
  return{x:+m[1]+(tr[0]||0),y:+m[2]+(tr[1]||0),r:+m[3]+ro,k:+(m[4]||1)};
}
// Conta: os ícones flutuam ao redor do cartão do e-mail, sem passar por cima dele. Seguem um contorno
// afastado do cartão: devagar acima e abaixo dele, onde sobem e descem livres, e mais depressa pelos
// lados. O limite é a tela de verdade: o cartão tem 300 de largura para sobrar ao lado dele uma faixa
// de 51 onde o ícone (41) passa inteiro, sem ser cortado pela borda nem encostar no cartão. Todos têm
// sempre o mesmo tamanho. Cada um começa de onde já está, sem "voar para o lugar".
function makeRing(){
  const lift=VIEW.cut*.31,ex=(VIEW.w-402)/2;            // a camada dos ícones sobe junto com o conteúdo
  const L=-ex,Rr=402+ex,visBottom=874-VIEW.cut+lift;    // bordas da tela, no plano dos ícones
  // o cartão (51–351 × 350–631) sobe mais um quarto do que falta de altura, para ficar centrado entre o título e o fim da tela
  const cx=201,cy=490.5-VIEW.cut*.25,card={l:51,r:351},ay=168,rc=24,RAMP=110;
  const room=Math.min(card.l-L,Rr-card.r),K=clamp((room-8)/41,.6,1); // um só tamanho; 1 em todo iPhone
  const ax=Math.min(cx-(L+card.l)/2,(card.r+Rr)/2-cx,196);
  const dTop=clamp(cy-ay-14-154,0,172),dBot=clamp(visBottom-24-(cy+ay),0,165); // quanto sobe acima / desce abaixo do cartão
  const hx=ax-rc,hy=ay-rc,arc=Math.PI*rc/2,q=Math.PI/2;
  // nas faixas de cima e de baixo o ícone ganha liberdade aos poucos (b vai de 0 a 1 longe das quinas)
  const ramp=(u,len)=>{const a=clamp(Math.min(u,len-u)/RAMP,0,1);return a*a*(3-2*a)};
  const corner=(ox,oy,a0)=>u=>{const a=a0+u*q;return[ox+rc*Math.cos(a),oy+rc*Math.sin(a),0,0]};
  // cada trecho devolve [x, y, lado, b]: lado -1 acima do cartão, 1 abaixo; b é a liberdade de subir/descer
  const segs=[
    {len:2*hx,f:u=>[cx-hx+2*hx*u,cy-ay,-1,ramp(u*2*hx,2*hx)]},{len:arc,f:corner(cx+hx,cy-hy,-q)},
    {len:2*hy,f:u=>[cx+ax,cy-hy+2*hy*u,0,0]},{len:arc,f:corner(cx+hx,cy+hy,0)},
    {len:2*hx,f:u=>[cx+hx-2*hx*u,cy+ay,1,ramp(u*2*hx,2*hx)]},{len:arc,f:corner(cx-hx,cy+hy,q)},
    {len:2*hy,f:u=>[cx-ax,cy+hy-2*hy*u,0,0]},{len:arc,f:corner(cx-hx,cy-hy,2*q)}];
  const P=segs.reduce((n,g)=>n+g.len,0);
  const point=s=>{s=((s%P)+P)%P;for(const g of segs){if(s<=g.len)return g.f(s/g.len);s-=g.len}return segs[0].f(0)};
  // tabela tempo × posição no contorno: velocidade 1,8 nos lados e 0,45 no meio das faixas
  const ds=2,S=[0],TT=[0];
  for(let s=ds;s<=P+1e-6;s+=ds){const b=point(s-ds/2)[3];TT.push(TT.at(-1)+ds/(1.8-1.35*b));S.push(s)}
  const LOOP=TT.at(-1);
  const sAt=tau=>{tau=((tau%LOOP)+LOOP)%LOOP;let lo=0,hi=TT.length-1;while(hi-lo>1){const m=(lo+hi)>>1;TT[m]<=tau?lo=m:hi=m}return S[lo]+(S[hi]-S[lo])*(tau-TT[lo])/(TT[hi]-TT[lo])};
  // ponto do contorno mais perto de onde o ícone está, em "tempo" do contorno
  const nearest=(x,y)=>{let best=0,bd=Infinity;for(let k=0;k<S.length;k+=2){const [px,py]=point(S[k]),d=(px-x)**2+(py-y)**2;if(d<bd){bd=d;best=k}}return TT[best]};
  return{point,LOOP,sAt,nearest,K,dTop,dBot,visBottom};
}
function wander(){
  stopWander();
  const ws=$$('#chips .pos');if(!ws.length)return;
  const R=makeRing();
  if(calm()){ws.forEach(w=>{const [x,y,r=0]=F_POS[w.dataset.k];w.style.transform=`translate(${x}px,${Math.min(y,R.visBottom-38)}px) rotate(${r}deg)${R.K<1?` scale(${R.K})`:''}`});return}
  const start=ws.map(chipState),N=ws.length,BL=1600,PERIOD=52000,rate=R.LOOP/PERIOD,t0=performance.now();
  ws.forEach(w=>w.firstElementChild.classList.remove('bob','soft','wide','drift0','drift1','drift2'));
  // espaçados por igual no contorno, na ordem em que já estão, e o mais perto possível de onde estão
  const near=start.map(p=>R.nearest(p.x+20.5*p.k,p.y+14*p.k)),order=[...near.keys()].sort((a,b)=>near[a]-near[b]),gap=R.LOOP/N;
  let sx=0,sy=0;order.forEach((i,k)=>{const a=2*Math.PI*(near[i]-k*gap)/R.LOOP;sx+=Math.cos(a);sy+=Math.sin(a)});
  const base=Math.atan2(sy,sx)/(2*Math.PI)*R.LOOP,tau=[];order.forEach((i,k)=>tau[i]=base+k*gap);
  const paths=ws.map((_,i)=>({tau:tau[i],wd:2*Math.PI/(14000+i*1700),pd:i*2.1,wx:2*Math.PI/(9000+i*1300),px:i*1.3,wr:2*Math.PI/(7000+i*900),pr:i}));
  // o contorno descreve o centro do ícone; o .pos guarda o canto de cima à esquerda (ícone de 41 × 28)
  const at=(p,t)=>{
    const [x0,y0,side,b]=R.point(R.sAt(p.tau+t*rate)),k=R.K;
    const d=(side<0?R.dTop:R.dBot)*(.5-.5*Math.cos(p.wd*t+p.pd));
    return{x:x0-20.5*k+14*Math.sin(p.wx*t+p.px)*b,y:y0-14*k+side*d*b,r:9*Math.sin(p.wr*t+p.pr)*(.2+.8*b),k};
  };
  const frame=now=>{
    if(st.cur!=='e'&&st.cur!=='f'){wanderRAF=0;return}
    const t=now-t0;
    ws.forEach((w,i)=>{
      const a=at(paths[i],t);let {x,y,r,k}=a;
      if(t<BL){const q=easeInOut(t/BL),s0=start[i];x=s0.x+(a.x-s0.x)*q;y=s0.y+(a.y-s0.y)*q;r=s0.r+(a.r-s0.r)*q;k=s0.k+(a.k-s0.k)*q}
      w.style.transform=`translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${k.toFixed(3)})`;
    });
    wanderRAF=requestAnimationFrame(frame);
  };
  wanderRAF=requestAnimationFrame(frame);
}
function enterF(){
  // o cartão do e-mail entra junto, enquanto os ícones flutuam
  if($$('#chips .pos').length!==CHIP_KEYS.length||$('#chips').dataset.clearing){placeChips(F_POS,{popAt:0,step:calm()?0:60});wander()}
  else if(!wanderRAF)wander();
  const d=typeOnce($('.ttl',SCR.f),{pace:.85});
  const acc=$('#account');
  if(calm())anim(acc,[{opacity:0},{opacity:1}],{duration:T.state,fill:'backwards'});
  else anim(acc,[{opacity:0,transform:'translateY(36px) scale(.97)'},{opacity:1,transform:'none'}],{duration:900,delay:Math.min(d,300),easing:SOFT,fill:'backwards'});
  $('#again').classList.toggle('on',step==='code');
}

/* ---------- entrada de cada tela: título digitado, subtítulo num único movimento ---------- */
function enterStd(scr,cont=false){
  const ttl=$('.ttl',scr);
  if(cont){
    splitText(ttl);stopType(ttl);ttl._typed=true;
    const from=parseFloat($('.ttl',SCR.b).style.top)-parseFloat(ttl.style.top);
    if(!calm())anim(ttl,[{transform:`translateY(${from}px)`},{transform:'none'}],{duration:760,easing:SOFT});
    fadeIn($('.sub',scr),calm()?0:520);
    return calm()?0:520;
  }
  const d=typeOnce(ttl,{pace:.85});
  fadeIn($('.sub',scr),d+120);
  return d;
}
const ENTER={
  w:(id,dir)=>{if(dir<0){st.wstep=5;wtext.innerHTML='';stopEnergy(true);logoAt(true);showWord(false);if(!calm())anim(logo,[{opacity:0},{opacity:1}],{duration:T.state});wSeq(id,5,true)}else wSeq(id,st.wstep||0)},
  a:()=>{renderAreas();const d=enterStd(SCR.a),els=[...$$('#areas .acard'),$('#outra-l'),$('#outra')];els.forEach((c,i)=>riseIn(c,(calm()?0:d+300)+i*60));revealCta(d+300+els.length*60+450)},
  b:id=>enterB(id),
  c:(id,dir,cont)=>{renderC();const d=enterStd(SCR.c,cont),secs=$$('#c-list .sec');secs.forEach((s,i)=>riseIn(s,(calm()?0:d+300)+i*90));revealCta(d+300+secs.length*90+450)},
  d:()=>{renderD();const d=enterStd(SCR.d),secs=$$('#d-list .sec');secs.forEach((s,i)=>riseIn(s,(calm()?0:d+300)+i*90));revealCta(d+300+secs.length*90+450)},
  e:id=>enterE(id),
  f:()=>enterF()
};

/* ---------- botões ---------- */
cta.addEventListener('click',()=>{
  if(cta.getAttribute('aria-disabled')==='true'){
    if(!calm())$$('#areas .acard').forEach((c,i)=>anim(c,[{transform:'translateX(0)'},{transform:'translateX(-5px)'},{transform:'translateX(4px)'},{transform:'translateX(0)'}],{duration:360,delay:i*30,easing:EZ.standard}));
    return;
  }
  const c=st.cur;
  if(c==='w')go('a');
  else if(c==='a')go('b');
  else if(c==='b')go('c');
  else if(c==='c'){commitEdits();go(chosen().length?'d':'e')}
  else if(c==='d')go('e');
  else if(c==='e')organize();
});
$('#back').addEventListener('click',()=>{
  const c=st.cur,back=chosen().length?'d':st.sel.size?'c':'a',to={a:'w',b:'a',c:'b',d:'c',e:back,f:back}[c];
  if(to)go(to,{dir:-1});
});
skip.addEventListener('click',()=>go('f'));

/* ---------- conta ----------
   Na prévia nada é enviado. No app, o pedido do link vai para a página do Compasso (que fala com o
   Supabase). As escolhas ficam guardadas neste aparelho e viram categorias e hábitos depois do login,
   só se a conta ainda não tiver hábitos. */
const KEEP='compasso:inicio:escolhas',DONE='compasso:inicio:feito';
const store=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
const escolhas=()=>({v:1,habitos:chosen().map(h=>{const a=areaOf(h.area);return{nome:h.name,area:a.name,pal:a.pal,freq:h.freq,
  dias:[...h.days].sort((x,y)=>x-y),diasMes:[...h.mdays].sort((x,y)=>x-y),meses:[...h.months].sort((x,y)=>x-y),horario:h.time,lembrete:!!h.remind}})});
const ask=msg=>new Promise(res=>{const id=uid('r');
  const on=e=>{if(e.origin!==location.origin||e.source!==parent||!e.data||e.data.id!==id)return;removeEventListener('message',on);res(e.data)};
  addEventListener('message',on);parent.postMessage({...msg,id},location.origin)});
const say=t=>{const sub=$('#acc-sub');sub.innerHTML=t;fadeIn(sub)};
const PEND='compasso:inicio:codigo',SUB0=$('#acc-sub').innerHTML;
let cool=0,espera=0,step='mail',busy=false;
const request=msg=>APP?ask(msg):new Promise(res=>setTimeout(()=>res(msg.type==='compasso-inicio:verificar'&&msg.code==='000000'
  ?{ok:false,message:'Código incorreto ou expirado.\nConfira o e-mail mais recente.'}:{ok:true}),500));
const shake=inp=>{inp.setAttribute('aria-invalid','true');inp.focus();
  if(!calm())anim(inp,[{transform:'translateX(0)'},{transform:'translateX(-6px)'},{transform:'translateX(5px)'},{transform:'translateX(-3px)'},{transform:'translateX(0)'}],{duration:380,easing:EZ.standard})};
function paint(){
  const b=$('#send'),code=step==='code';
  $('#code').hidden=$('#code-l').hidden=!code;$('#mail').hidden=$('label[for="mail"]').hidden=code;
  b.disabled=busy||(!code&&espera>0);
  b.textContent=busy?(code?'Entrando…':'Enviando…'):code?'Entrar':espera>0?`Reenviar em ${espera}s`:'Enviar código';
}
function cooldown(){clearInterval(cool);espera=60;cool=setInterval(()=>{if(--espera<=0)clearInterval(cool);paint()},1000)}
function codeStep(email){
  st.sent=email;step='code';$('#code').value='';
  say(`Digite o código que enviamos para<br><b>${esc(email)}</b>`);
  $('#again').textContent='Reenviar ou trocar e-mail';$('#again').classList.add('on');paint();
}
function mailStep(){
  step='mail';store(PEND,null);say(SUB0);$('#again').classList.remove('on');paint();$('#mail').focus();
}
$('#account').addEventListener('submit',async e=>{
  e.preventDefault();
  if(busy||$('#send').disabled)return;
  const inp=$(step==='code'?'#code':'#mail'),v=inp.value.trim();
  if(step==='code'){
    const code=v.replace(/\D/g,'');
    if(!/^\d{6,10}$/.test(code))return shake(inp);
    busy=true;paint();
    const r=await request({type:'compasso-inicio:verificar',email:st.sent,code});
    busy=false;
    if(r.ok){store(PEND,null);if(!APP)say('Prévia: código aceito.<br>No app, o Compasso abriria aqui.')}
    else{say(esc(r.message||'Não foi possível entrar.').replace(/\n/g,'<br>'));shake(inp)}
    paint();return;
  }
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))return shake(inp);
  inp.removeAttribute('aria-invalid');
  store(DONE,'1');
  // Sem escolhas na memória (página recarregada), as já guardadas neste aparelho são preservadas.
  if(chosen().length)store(KEEP,JSON.stringify(escolhas()));else if(st.sel.size)store(KEEP,null);
  busy=true;paint();
  const r=await request({type:'compasso-inicio:enviar',email:v});
  busy=false;
  if(r.ok){store(PEND,JSON.stringify({email:v,at:Date.now()}));cooldown();codeStep(v);$('#code').focus()}
  else{paint();say(esc(r.message||'Não foi possível enviar o código.').replace(/\n/g,'<br>'))}
});
['#mail','#code'].forEach(s=>$(s).addEventListener('input',e=>e.target.removeAttribute('aria-invalid')));
$('#again').addEventListener('click',mailStep);
// Ao ir ao app de e-mail o celular pode recarregar a página: voltar direto ao campo do código.
try{const p=JSON.parse(localStorage.getItem(PEND)||'null');
  if(p&&p.email&&Date.now()-p.at<3600000){$('#mail').value=p.email;codeStep(p.email)}}catch{}
function result(){
  return{categorias:orderedSel().map(a=>({nome:a.name,cor:palOf(a).ink,icone:palOf(a).icon})),
    habitos:chosen().map(h=>({nome:h.name,area:areaOf(h.area).name,frequencia:h.freq,
      dias:h.freq==='weekly'?[...h.days].sort().map(i=>DAYN[i]):h.freq==='monthly'?[...h.mdays].sort((a,b)=>a-b):'todos',
      meses:h.freq==='monthly'?[...h.months].sort((a,b)=>a-b).map(i=>MESN[i]):undefined,
      horario:h.time,lembrete:h.remind,resumo:freqSummary(h)}))};
}

/* ---------- início, atalhos da prévia e comparação com o Figma ---------- */
const REF={w0:'welcome',w1:'welcome_1',w2:'welcome_2',w3:'welcome_3',w5:'welcome_5',a:'Onboarding',a1:'Onboarding_1',b:'Onboarding_2',c:'Onboarding_3',d:'Onboarding_4',d6:'Onboarding_6',e:'Onboarding_8',f:'Onboarding_9'};
function demo(){
  st.sel=new Set(['saude','vida']);habitsFor('saude');habitsFor('vida');
  st.habits.forEach(h=>{h.on=['Beber 4L de água','Sessão de Alongamento','Leitura 20 minutos'].includes(h.name)});
  const a=st.habits.find(h=>h.name==='Sessão de Alongamento');a.freq='weekly';a.days=new Set([0,2,4]);a.remind=true;
  const l=st.habits.find(h=>h.name==='Leitura 20 minutos');l.freq='weekly';l.days=new Set([0,1,2,4,5,6]);l.time='20:00';l.remind=true;
}
const startAt=APP?null:Q.get('go');
if(!APP&&Q.has('demo')||(startAt&&!/^w|^a$/.test(startAt)))demo();
if(startAt&&Q.has('ref')){const r=$('#refimg');r.src='ref/'+(REF[startAt]||'')+'.png';r.classList.add('on')}
if(!startAt)go(APP&&Q.get('etapa')==='conta'?'f':'w');
else if(/^w\d$/.test(startAt)){st.cur='w';SCR.w.classList.add('on');const id=++run;
  if(+startAt[1]>=2){logoAt(true);showWord(false)}
  if(startAt==='w2'&&STILL){chrome('w');setWText('Entenda sua rotina <br>melhor.',430)}
  else wSeq(id,+startAt[1]);}
else if(startAt==='a1'){st.sel=new Set(['saude','vida']);go('a')}
else if(startAt==='d6'){go('d');setTimeout(()=>openPop($$('#d-list .hp').find(p=>p.textContent==='Leitura 20 minutos')),STILL?50:1600)}
else if(startAt==='d'){go('d');setTimeout(()=>openPop($$('#d-list .hp').find(p=>p.textContent==='Sessão de Alongamento')),STILL?50:1600)}
else go(startAt);
})();

// iPhone: ao tocar no e-mail o Safari rola a página para cima do teclado e, ao fechar o teclado, ela ficava
// rolada (o título sumia). A trilha nunca rola inteira: ao sair do campo ela volta ao lugar.
const unscroll=()=>{if(document.activeElement?.matches?.('input'))return;if(scrollY||document.scrollingElement.scrollTop)scrollTo(0,0)};
document.addEventListener('focusout',()=>setTimeout(unscroll,60));
addEventListener('scroll',()=>requestAnimationFrame(unscroll),{passive:true});
visualViewport?.addEventListener('resize',()=>setTimeout(unscroll,60));
