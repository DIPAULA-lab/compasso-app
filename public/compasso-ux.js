/* Behavior and content organization only. No design tokens or style overrides. */
let compassoMapWeeks=53;
const compassoTemplate=html=>{const t=document.createElement('template');t.innerHTML=html;return t;};
// The current task view already groups nonempty categories. Reuse its creation shortcuts.
const compassoTasksOriginal=vTarefas;
vTarefas=()=>{
 const t=compassoTemplate(compassoTasksOriginal()),root=t.content,empty=root.querySelector('.task-empty-cats');
 if(empty){const details=document.createElement('details');details.className='tbl';details.dataset.key='empty-categories';const summary=document.createElement('summary');summary.textContent=empty.querySelector('span')?.textContent||'Áreas sem tarefas';details.append(summary);const actions=document.createElement('div');actions.className='actions';empty.querySelectorAll('button').forEach(button=>{button.className='btn';actions.append(button);});details.append(actions);empty.replaceWith(details);}
 return t.innerHTML;
};
const compassoHabitsOriginal=vHabitos;
vHabitos=()=>{
 const t=compassoTemplate(compassoHabitsOriginal()),root=t.content;
 const header=root.querySelector('.vh'),metas=[...root.querySelectorAll('h2')].find(x=>x.textContent==='Metas')?.parentElement,habitos=[...root.querySelectorAll('section.card')].find(x=>x.querySelector('h2')?.textContent==='Hábitos');
 if(metas)metas.id='compasso-goals';if(habitos)habitos.id='compasso-habits';
 const links=document.createElement('div');links.className='filters';
 links.innerHTML='<button class="btn" data-act="compasso-section" data-section="compasso-habits">Ver hábitos</button><button class="btn" data-act="compasso-section" data-section="compasso-goals">Ver metas</button>';
 return t.innerHTML;
};
A['compasso-section']=d=>{
 const section=document.getElementById(d.section);if(!section)return;
 // Leave the original component geometry untouched while accounting for the sticky navigation.
 const top=section.getBoundingClientRect().top+scrollY-document.querySelector('.side').getBoundingClientRect().height-16;
 scrollTo({top,behavior:motionOK()?'smooth':'auto'});
 const heading=section.querySelector('h2');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
};
const compassoPlansOriginal=plansCard;
plansCard=()=>{
 if(S.plans.length)return compassoPlansOriginal();
 const t=compassoTemplate(compassoPlansOriginal());t.content.querySelector('.empty')?.remove();
 // Keep the original card, header, helper text and button, removing the redundant empty panel.
 return t.innerHTML;
};
const compassoStatsOriginal=vStats;
vStats=()=>{
 const t=compassoTemplate(compassoStatsOriginal()),root=t.content,kpis=root.querySelector('.kpis');
 if(kpis){const labels=kpis.querySelectorAll('.l');labels[0].textContent='consistência média dos hábitos · últimos 30 dias';labels[2].textContent='tarefas concluídas · últimos 7 dias';labels[3].textContent='treinos · últimos 30 dias';}
 const card=root.querySelector('[data-heat-weeks]')?.closest('section');
 if(card){const controls=document.createElement('div');controls.className='card-h';controls.innerHTML=`<div class="seg nav-seg" role="group" aria-label="Período dos mapas de hábitos"><button data-act="compasso-period" data-weeks="8" aria-pressed="${compassoMapWeeks===8}">8 semanas</button><button data-act="compasso-period" data-weeks="53" aria-pressed="${compassoMapWeeks===53}">Longo prazo</button></div>`;card.querySelector('.card-h').after(controls);}
 return t.innerHTML;
};
A['compasso-period']=d=>{compassoMapWeeks=+d.weeks;quietRender();};
// Existing incremental updates, motion, history and undo are retained from the current source.
const compassoOpenOriginal=openModal;
let compassoFocusOrigin=null,compassoSavedOverflow=null;
openModal=html=>{
 if($('#modal').hidden){compassoFocusOrigin=document.activeElement;compassoSavedOverflow=document.body.style.overflow;}
 compassoOpenOriginal(html);document.querySelector('.app').inert=true;document.body.style.overflow='hidden';
 const title=$('#sheet h2');if(title){title.id='compasso-dialog-title';$('#sheet').setAttribute('aria-labelledby',title.id);}
};
const compassoModalObserver=new MutationObserver(()=>{
 if(!$('#modal').hidden)return;
 document.querySelector('.app').inert=false;document.body.style.overflow=compassoSavedOverflow??'';
 if(compassoFocusOrigin?.isConnected)compassoFocusOrigin.focus({preventScroll:true});compassoFocusOrigin=null;
});
compassoModalObserver.observe($('#modal'),{attributes:true,attributeFilter:['hidden']});
document.addEventListener('keydown',e=>{
 if(e.key!=='Tab'||$('#modal').hidden)return;
 const controls=[...$('#sheet').querySelectorAll('button,input,textarea,select,a[href]')].filter(x=>!x.disabled&&x.getClientRects().length),first=controls[0],last=controls.at(-1);
 if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
});

/* Áreas criadas pela pessoa: nome livre, qualquer ícone Lucide e uma das 16 cores da paleta v4.
   Reaproveita os componentes de formulário (.field, .sheet, foot()); o registro guarda o id da cor e o nome do ícone. */
let compassoCatIconPicked=false,compassoCatIconTouched=false;
function categoryIconGrid(selected){
  const q=document.getElementById('f-category-icon-q')?.value||'',found=lucideSearch(q);
  const it=(name,label)=>`<button type="button" class="ic-it" role="radio" aria-checked="${name===selected}" aria-label="${esc(label||name)}" data-act="cat-icon" data-v="${name}">${lucide(name)}</button>`;
  if(found)return found.length?`<div class="ic-grid">${found.map(n=>it(n,(LUCIDE_WORDS[n]||[])[0]||n)).join('')}</div>`:'<p class="ic-none">Nenhum ícone encontrado.</p>';
  return AREA_CATALOG.map(g=>`<div class="ic-group"><span class="lbl">${esc(g.nome)}</span><div class="ic-grid">${g.itens.map(([nome,icone])=>it(icone,nome)).join('')}</div></div>`).join('');
}
// c: a categoria a editar (ou nada, para criar); from: 'settings' quando vem de Ajustes, para voltar para lá
function categoryModal(c,from){
  const edit=!!c;UI.catFrom=from||'';
  const used=catList().filter(x=>!edit||x.id!==c.id).map(category=>areaColorId(category));
  const color=edit?(areaColorId(c)||'azul'):(AREA_IDS.find(id=>!used.includes(id))||'azul'),icon=edit?areaIconOf(c):'layers';
  // ao editar, o ícone não acompanha mais o nome; ao criar, acompanha até a pessoa escolher
  compassoCatIconPicked=edit;compassoCatIconTouched=false;
  const foot=`<div class="sheet-foot">${edit?`<button type="button" class="btn danger" data-act="cat-arm" data-id="${esc(c.id)}">Excluir</button>`:''}<div class="r">${UI.catFrom==='settings'?'<button type="button" class="btn" data-act="settings-back">Voltar</button>':'<button type="button" class="btn" data-act="close">Cancelar</button>'}<button type="submit" class="btn primary">Salvar</button></div></div>`;
  openModal(`<h2>${edit?'Editar área':'Nova área'}</h2><form class="form" data-form="category" data-id="${edit?esc(c.id):''}">
  <div class="field"><label for="f-category-name">Nome da área</label><input type="text" id="f-category-name" required maxlength="100" autocomplete="off" value="${edit?esc(c.name):''}"></div>
  <div class="field"><span class="lbl" id="f-category-color-l">Cor</span><div class="sw-grid" role="radiogroup" aria-labelledby="f-category-color-l">${AREA_COLORS.map(([id,nome])=>`<button type="button" class="sw" role="radio" aria-checked="${id===color}" aria-label="${nome}" data-act="cat-color" data-v="${id}" style="--sw:var(--area-${id}-base)"></button>`).join('')}</div><input type="hidden" id="f-category-color" value="${color}"></div>
  <div class="field"><label for="f-category-icon-q">Ícone</label><input type="search" id="f-category-icon-q" placeholder="Buscar ícone" autocomplete="off" enterkeyhint="search" data-keep="no">
   <div class="ic-pick" id="f-category-icons" role="radiogroup" aria-label="Ícone da área" style="--ap:var(--area-${color}-pill);--ai:var(--area-${color}-ink)">${categoryIconGrid(icon)}</div><input type="hidden" id="f-category-icon" value="${icon}"></div>
  ${foot}</form>`);
}
function categoryPickIcon(name){
  const box=document.getElementById('f-category-icons');if(!box)return;document.getElementById('f-category-icon').value=name;
  box.querySelectorAll('[data-act="cat-icon"]').forEach(b=>b.setAttribute('aria-checked',b.dataset.v===name));
}
A['cat-color']=d=>{
  const input=document.getElementById('f-category-color');if(!input)return;input.value=d.v;
  document.querySelectorAll('#sheet [data-act="cat-color"]').forEach(b=>b.setAttribute('aria-checked',b.dataset.v===d.v));
  const box=document.getElementById('f-category-icons');box.style.setProperty('--ap',`var(--area-${d.v}-pill)`);box.style.setProperty('--ai',`var(--area-${d.v}-ink)`);
};
A['cat-icon']=d=>{compassoCatIconPicked=true;compassoCatIconTouched=true;categoryPickIcon(d.v)};
function saveCategory(){
 const input=$('#f-category-name'),name=input.value.trim(),id=$('#sheet form[data-form="category"]')?.dataset.id||'';
 const existing=catList();
 const duplicate=existing.some(category=>category.id!==id&&category.name.trim().normalize('NFC').toLocaleLowerCase('pt-BR')===name.normalize('NFC').toLocaleLowerCase('pt-BR'));
 input.setCustomValidity(!name?'Informe o nome da área.':duplicate?'Já existe uma área com esse nome.':'');
 if(!input.reportValidity())return false;
 const color=fv('f-category-color');
 if(id){
  // edição: só grava o que mudou; a cor antiga (1..8) continua sendo lida pelo mapa até a pessoa trocar
  const old=existing.find(x=>x.id===id);if(!old)return false;const upd={...old,name};
  if(color!==areaColorId(old))upd.c=AREA_IDS.includes(color)?color:'azul';
  if(compassoCatIconTouched)upd.icon=fv('f-category-icon');
  putMeta('categories',{items:existing.map(x=>x.id===id?upd:x)});
 }else{
  const category={id:'c'+uid(),name,c:AREA_IDS.includes(color)?color:'azul',icon:fv('f-category-icon')||areaIconOf({name})};
  // Preserve the implicit Geral category as well as all explicit categories.
  putMeta('categories',{items:[...existing,category]});
  UI.taskCat=category.id;UI.lastCat=category.id;UI.taskShow='open';
 }
 const msg=id?'Área salva.':'Área criada.';
 if(UI.catFrom==='settings'){UI.catFrom='';renderSettings();toast(msg);return true}
 closeModal();toast(msg);return true;
}
// Ajustes guarda o que ainda não foi salvo (conexões) antes de abrir o seletor
function settingsStash(){if($('#sheet form[data-form="settings"]'))readCatDraft()}
A['category-new']=d=>{const from=d&&d.from==='settings'?'settings':'';if(from)settingsStash();categoryModal(null,from)};
A['category-edit']=d=>{const c=catList().find(x=>x.id===d.id);if(!c)return;settingsStash();categoryModal(c,'settings')};
// Progresso › Áreas: escolher, criar e editar a área; criar meta, hábito ou tarefa já nela
A['area-pick']=d=>{UI.areaSel=d.v;quietRender();document.querySelector('.area-pick [aria-pressed="true"]')?.scrollIntoView({inline:'nearest',block:'nearest',behavior:motionOK()?'smooth':'auto'})};
A['area-new']=()=>categoryModal(null,'');
A['area-edit']=d=>{const c=catList().find(x=>x.id===d.id);if(c)categoryModal(c,'')};
A['area-add']=d=>{
 if(d.kind==='task')return taskModal(null,'',null,d.c);
 if(d.kind==='habit')return habitModal({name:'',freq:'daily',target:3,goalId:'',cat:d.c});
 if(d.kind==='goal')return goalModal({title:'',deadline:'',target:'',current:0,unit:'',notes:'',done:false,period:'none',mode:'manual',cat:d.c});
};
// Resumo › Consistência por área: troca a área mostrada
A['cons-area']=d=>{UI.consArea=d.v;quietRender()};
A['settings-back']=()=>{UI.catFrom='';renderSettings()};
// excluir: o mesmo "Confirmar exclusão" dos outros formulários; as tarefas da área ficam sem categoria, como antes
A['cat-arm']=(d,el)=>{
 if(!el.classList.contains('armed')){el.classList.add('armed');el.textContent='Confirmar exclusão';setTimeout(()=>{if(el.isConnected){el.classList.remove('armed');el.textContent='Excluir'}},4000);return}
 putMeta('categories',{items:catList().filter(x=>x.id!==d.id)});if(UI.taskCat===d.id)UI.taskCat='all';if(UI.lastCat===d.id)UI.lastCat='';
 if(UI.catFrom==='settings'){UI.catFrom='';renderSettings()}else closeModal();toast('Área excluída.');
};
document.addEventListener('input',event=>{
 if(event.target.id==='f-category-name'){event.target.setCustomValidity('');
  // enquanto a pessoa não escolhe, o ícone acompanha o nome (catálogo sugerido)
  if(!compassoCatIconPicked){const name=areaIconOf({name:event.target.value});if(name!=='layers'||!event.target.value.trim())categoryPickIcon(name)}}
 if(event.target.id==='f-category-icon-q'){const box=document.getElementById('f-category-icons');box.innerHTML=categoryIconGrid(fv('f-category-icon'))}
});

/* Salvar nunca trava sem aviso: um campo inválido escondido (opção fechada ou desligada) impede o envio
   e o navegador não mostra nada. Antes do envio, abre o "Mais opções" que tiver o campo; se o campo está
   escondido por uma opção desligada, ele deixa de contar (fica desabilitado). */
function compassoUnblockForm(form){
 if(!form)return;
 form.querySelectorAll('input,select,textarea').forEach(el=>{
  if(el.disabled||el.type==='hidden'||el.checkValidity())return;
  if(el.getClientRects().length)return;
  const closed=el.closest('details:not([open])');if(closed){closed.open=true;if(el.getClientRects().length)return}
  el.disabled=true;
 });
}
document.addEventListener('click',e=>{const b=e.target.closest?.('#sheet button[type="submit"]');if(b)compassoUnblockForm(b.form)},true);
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest?.('#sheet form')&&e.target.tagName==='INPUT')compassoUnblockForm(e.target.form)},true);

/* Adicionar rápido (o + de cada seção do plano do dia): a versão express — título, quando (datas prontas),
   área e, para compromissos, o horário. "Mais opções" leva o que já foi digitado para o formulário completo. */
const QUICK={task:['Tarefa','Nova tarefa','Ex.: Pagar a luz','Tarefa adicionada'],event:['Compromisso','Novo compromisso','Ex.: Dentista','Compromisso adicionado'],habit:['Hábito','Novo hábito','Ex.: Ler 20 minutos','Hábito adicionado']};
function quickSheet(kind,date){
 const q=QUICK[kind];if(!q)return;const day=date||today(),cats=catList(),cat=cats.find(c=>c.id===UI.lastCat)?.id||cats[0].id;
 const opts=whenOptions();if(!opts.some(([,v])=>v===day))opts.unshift([dayName(day),day]);
 const area=c=>`<button type="button" class="fchip area-chip" style="--ac-pill:${areaVar(c,'pill')};--ac-ink:${areaVar(c,'ink')}" aria-pressed="${c.id===cat}" data-act="q-area" data-v="${esc(c.id)}">${catIcon(c,14)}<span class="fc-n" style="color:${catTone(c)}">${esc(c.name)}</span></button>`;
 openModal(`<h2>${q[1]}</h2><form class="form" data-form="quick" data-kind="${kind}">
  <div class="field"><label for="q-title">${q[0]}</label><input type="text" id="q-title" required maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="${q[2]}"></div>
  ${kind==='habit'?'':`<div class="field"><span class="lbl" id="q-when-l">Quando</span><div class="q-when" role="group" aria-labelledby="q-when-l">${opts.map(([l,v])=>`<button type="button" class="fchip" aria-pressed="${v===day}" data-act="q-date" data-v="${v}">${esc(l)}</button>`).join('')}</div><input type="hidden" id="q-date" value="${day}"></div>`}
  ${kind==='event'?'<div class="field"><label for="q-time">Horário (opcional)</label><input type="time" id="q-time"></div>':''}
  <div class="field"><span class="lbl" id="q-area-l">Área</span><div class="q-areas" role="group" aria-labelledby="q-area-l">${cats.map(area).join('')}</div><input type="hidden" id="q-cat" value="${esc(cat)}"></div>
  <div class="sheet-foot"><div class="r"><button type="button" class="btn" data-act="q-more">Mais opções</button><button type="submit" class="btn primary">Adicionar</button></div></div></form>`);
}
const quickPick=(sel,input,v)=>{const i=document.getElementById(input);if(i)i.value=v;document.querySelectorAll(`#sheet [data-act="${sel}"]`).forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===v))};
A['quick-add']=d=>quickSheet(d.kind,d.date);
A['q-date']=d=>quickPick('q-date','q-date',d.v);
A['q-area']=d=>quickPick('q-area','q-cat',d.v);
function quickRead(){const f=$('#sheet form[data-form="quick"]');return f?{kind:f.dataset.kind,title:fv('q-title').trim(),date:fv('q-date'),time:fv('q-time'),cat:fv('q-cat')}:null}
A['q-more']=()=>{const q=quickRead();if(!q)return;
 if(q.kind==='task')return taskModal({title:q.title,cat:q.cat,due:q.date,prio:2,notes:'',goalId:''});
 if(q.kind==='event')return eventModal({title:q.title,cat:q.cat,date:q.date,start:q.time,end:'',notes:''},q.date);
 if(q.kind==='habit')return habitModal({name:q.title,freq:'daily',target:3,goalId:'',cat:q.cat});
};
function quickSave(form){
 const q=quickRead(),input=document.getElementById('q-title');if(!q)return;
 input.setCustomValidity(q.title?'':'Escreva um nome.');if(!input.reportValidity())return;
 const now=new Date().toISOString(),id=uid();UI.lastCat=q.cat;
 if(q.kind==='task')put('tasks',id,{title:q.title,cat:q.cat,due:q.date,startDate:'',dueTime:'',prio:2,done:false,doneAt:null,notes:'',reminderEnabled:true,goalId:'',goalW:1,rec:null,seriesId:null,createdAt:now});
 if(q.kind==='event')put('events',id,{title:q.title,cat:q.cat,date:q.date,endDate:'',start:q.time,end:'',notes:'',reminderEnabled:true,reminderMinutes:notificationPrefs().eventLeadMinutes,createdAt:now});
 if(q.kind==='habit')put('habits',id,{name:q.title,cat:q.cat,freq:'daily',rec:null,target:3,autoW:'',c:7,goalId:'',goalW:1,goalTarget:null,archived:false,order:S.habits.length,reminderEnabled:true,reminderTime:'',createdAt:now});
 closeModal();toast(QUICK[q.kind][3]);
}

/* Área nos formulários (meta, hábito, tarefa, compromisso): o campo continua no mesmo lugar e com o mesmo
   desenho de campo, mostrando a área escolhida (ícone + nome na cor dela). Ao tocar, as áreas aparecem
   logo abaixo da linha como chips com ícone e cor; escolher uma fecha a lista. O <select> fica escondido
   como fonte do valor salvo. */
function compassoAreaChip(c,id,pressed){return `<button type="button" class="fchip area-chip" style="--ac-pill:${areaVar(c,'pill')};--ac-ink:${areaVar(c,'ink')}" aria-pressed="${pressed}" data-act="form-area" data-for="${id}" data-v="${esc(c.id)}">${catIcon(c,14)}<span class="fc-n" style="color:${catTone(c)}">${esc(c.name)}</span></button>`}
function compassoAreaFace(sel){const c=catList().find(x=>x.id===sel.value)||catOf(sel.value);
 return `${catIcon(c,16)}<span class="as-n" style="color:${catTone(c)}">${esc(c.name||'Escolher área')}</span>${ic('down')}`}
function compassoAreaPicker(){
 document.querySelectorAll('#sheet select#f-cat,#sheet select#f-hcat').forEach(sel=>{
  if(sel.dataset.picker)return;sel.dataset.picker='1';
  const field=sel.closest('.field');if(!field)return;
  const label=field.querySelector('label');const lid=sel.id+'-l';if(label)label.id=lid;
  sel.hidden=true;sel.tabIndex=-1;sel.setAttribute('aria-hidden','true');
  const btn=document.createElement('button');btn.type='button';btn.className='area-select';btn.id=sel.id+'-btn';
  btn.dataset.act='form-area-open';btn.dataset.for=sel.id;btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls',sel.id+'-menu');
  btn.setAttribute('aria-labelledby',lid+' '+btn.id);btn.innerHTML=compassoAreaFace(sel);if(label)label.htmlFor=btn.id;
  sel.after(btn);
  // a lista abre embaixo da linha do formulário (largura toda), para caber em qualquer coluna
  const menu=document.createElement('div');menu.className='q-areas area-menu';menu.id=sel.id+'-menu';menu.hidden=true;
  menu.setAttribute('role','group');menu.setAttribute('aria-labelledby',lid);
  menu.innerHTML=[...sel.options].filter(o=>o.value).map(o=>compassoAreaChip(catList().find(x=>x.id===o.value)||{id:o.value,name:o.textContent},sel.id,o.value===sel.value)).join('');
  (field.parentElement.classList.contains('frow')?field.parentElement:field).after(menu);
 });
}
/* Movimento da troca de área, só com o padrão aprovado (COMPASSO_MOTION): a lista abre e fecha como as
   outras áreas que se expandem (altura + opacidade, collapse 280 ms, standard ao abrir e exit ao fechar);
   a seta gira em state 240 ms; a área escolhida dá o mesmo pulso da conclusão (check 360 ms), o nome
   novo entra no campo com fade (state) e a lista fecha depois do pulso. Movimento reduzido: tudo instantâneo. */
const compassoAreaAnim=new WeakMap();
function compassoAreaMenu(m,b,open){
 compassoAreaAnim.get(m)?.cancel();compassoAreaAnim.delete(m);b.setAttribute('aria-expanded',String(open));
 if(!motionOK()){m.hidden=!open;return}
 const M=COMPASSO_MOTION.duration,E=COMPASSO_MOTION.easing;
 if(open){m.hidden=false;const h=m.offsetHeight;
  const a=m.animate([{height:'0px',paddingTop:'0px',paddingBottom:'0px',marginTop:'0px',opacity:0,overflow:'hidden'},{height:h+'px',opacity:1,overflow:'hidden'}],{duration:M.collapse,easing:E.standard});
  compassoAreaAnim.set(m,a);a.finished.then(()=>compassoAreaAnim.delete(m),()=>{});
  m.querySelectorAll('.fchip').forEach((c,i)=>c.animate([{opacity:0,transform:'translateY(-4px)'},{opacity:1,transform:'none'}],{duration:M.state,delay:Math.min(i,8)*20,easing:E.standard,fill:'backwards'}));
 }else{const h=m.offsetHeight;
  const a=m.animate([{height:h+'px',opacity:1,overflow:'hidden'},{height:'0px',paddingTop:'0px',paddingBottom:'0px',marginTop:'0px',opacity:0,overflow:'hidden'}],{duration:M.collapse,easing:E.exit});
  compassoAreaAnim.set(m,a);a.finished.then(()=>{if(compassoAreaAnim.get(m)===a){m.hidden=true;compassoAreaAnim.delete(m)}},()=>{});
 }
}
A['form-area-open']=d=>{const m=document.getElementById(d.for+'-menu'),b=document.getElementById(d.for+'-btn');if(!m||!b)return;
 const open=b.getAttribute('aria-expanded')!=='true';compassoAreaMenu(m,b,open);if(open)m.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true})};
A['form-area']=(d,el)=>{const sel=document.getElementById(d.for);if(!sel)return;sel.value=d.v;sel.dispatchEvent(new Event('change',{bubbles:true}));
 document.querySelectorAll(`#sheet [data-act="form-area"][data-for="${d.for}"]`).forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===d.v));
 const b=document.getElementById(d.for+'-btn'),m=document.getElementById(d.for+'-menu');
 if(b){b.innerHTML=compassoAreaFace(sel);b.focus({preventScroll:true});
  if(motionOK())b.querySelectorAll('.chip-ic,.as-n').forEach(x=>x.animate([{opacity:0},{opacity:1}],{duration:COMPASSO_MOTION.duration.state,easing:COMPASSO_MOTION.easing.standard}))}
 if(el&&motionOK())pop(el);
 if(m&&b){const close=()=>{if(b.getAttribute('aria-expanded')==='true')compassoAreaMenu(m,b,false)};motionOK()?setTimeout(close,COMPASSO_MOTION.duration.check):close()}
};
{const open0=openModal;openModal=html=>{open0(html);compassoAreaPicker()}}

/* "Faz parte da meta" (hábito e tarefa): o mesmo seletor da área — o campo mostra a meta escolhida com o
   ícone e a cor da área dela; ao tocar, as metas aparecem como chips com ícone e cor. "Nenhuma" desliga. */
function compassoGoalFace(sel){const g=goalOf(sel.value);if(!g)return `<span class="as-n" style="color:var(--ink-3)">Nenhuma</span>${ic('down')}`;
 const c=catOf(g.cat);return `${catIcon(c,16)}<span class="as-n" style="color:${catTone(c)}">${esc(g.title)}</span>${ic('down')}`}
function compassoGoalPicker(){
 const sel=document.querySelector('#sheet select#f-goal');if(!sel||sel.dataset.picker)return;sel.dataset.picker='1';
 // só aparece se a pessoa tem metas (ativas, ou a já ligada); sem metas, o campo e o peso somem
 if(![...sel.options].some(o=>o.value&&goalOf(o.value))){const row=sel.closest('.frow')||sel.closest('.field');if(row)row.hidden=true;document.querySelectorAll('#sheet [data-needgoal]').forEach(x=>x.hidden=true);return}
 const field=sel.closest('.field');const label=field.querySelector('label');label.id='f-goal-l';
 sel.hidden=true;sel.tabIndex=-1;sel.setAttribute('aria-hidden','true');
 const btn=document.createElement('button');btn.type='button';btn.className='area-select';btn.id='f-goal-btn';btn.dataset.act='form-area-open';btn.dataset.for='f-goal';
 btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','f-goal-menu');btn.setAttribute('aria-labelledby','f-goal-l f-goal-btn');btn.innerHTML=compassoGoalFace(sel);label.htmlFor=btn.id;sel.after(btn);
 const menu=document.createElement('div');menu.className='q-areas area-menu';menu.id='f-goal-menu';menu.hidden=true;menu.setAttribute('role','group');menu.setAttribute('aria-labelledby','f-goal-l');
 menu.innerHTML=[...sel.options].map(o=>{const g=goalOf(o.value),c=g?catOf(g.cat):null,on=o.value===sel.value;
  return g?`<button type="button" class="fchip area-chip" style="--ac-pill:${areaVar(c,'pill')};--ac-ink:${areaVar(c,'ink')}" aria-pressed="${on}" data-act="form-area" data-for="f-goal" data-v="${esc(o.value)}">${catIcon(c,14)}<span class="fc-n" style="color:${catTone(c)}">${esc(g.title)}</span></button>`
   :`<button type="button" class="fchip" aria-pressed="${on}" data-act="form-area" data-for="f-goal" data-v="">Nenhuma</button>`}).join('');
 (field.parentElement.classList.contains('frow')?field.parentElement:field).after(menu);
}
{const face0=compassoAreaFace;compassoAreaFace=sel=>sel.id==='f-goal'?compassoGoalFace(sel):face0(sel)}
{const open1=openModal;openModal=html=>{open1(html);compassoGoalPicker()}}
/* + universal: escolher Tarefa/Hábito/Compromisso/Meta/Área e tocar no X volta ao menu Adicionar */
let compassoFromAdd=false;
document.addEventListener('click',e=>{const it=e.target.closest?.('#sheet .add-it');if(it)compassoFromAdd=true},true);
{const close0=A.close;A.close=d=>{if(compassoFromAdd&&!document.querySelector('#sheet .add-grid')){compassoFromAdd=false;return A['add-menu']()}compassoFromAdd=false;return close0(d)}}
{const cm=closeModal;closeModal=(...a)=>{compassoFromAdd=false;return cm(...a)}}
