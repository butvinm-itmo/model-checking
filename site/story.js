'use strict';
const $ = s => document.querySelector(s);
const names = ['North','West','South','East'];
const colors = ['#ff9876','#f5c559','#72c7f5','#be9afa'];
const roadNames = names.map(name=>name.toLowerCase());
const steps = ['Modeling','Models inequality','Verify','Resolve deadlock','Ensure fairness'];
const rules = ['right','counterexample','right','fixed','fair'];
const titles = ['Three queue models','Starvation inequality under occupancy-based priority','Right-hand priority',
                'North–South priority','Alternating priority'];
// The first North car that waits arrives at tick 2. Only W, S, E recur.
const prefix = ['NW','N','NWSE'];
const cycle = ['', 'W', 'S', 'W', '', 'WSE'];
const zero = () => [0,0,0,0];
let step = 0, tick = 0, maps = [], trace = null;
let running = true, elapsed = 0, last = performance.now(), revision = 0;
const duration = 1320;

function lane(name,i,cap){
  // The slip lane starts just behind the last waiting position.
  const exit = -103 - 55*cap;
  // Continue the centre line around the bend, up to the edge of the grass.
  const marking = 'fill="none" stroke="#f7dc95" stroke-width="3" stroke-dasharray="17 13"';
  const branch = cap===Infinity ? `<path d="M0 -400 V-88" ${marking}/>` :
    `<path d="M-410 ${exit-31} H-69 Q-62.5 ${exit-31} -62.5 ${exit-38}
               M-410 ${exit+31} H-66" fill="none" stroke="#efead8" stroke-width="7"/>
     <path d="M-410 ${exit-27.5} H-69 Q-59 ${exit-27.5} -59 ${exit-38}
               H-50 V${exit+27.5} H-410 Z" fill="#515e69"/>
     <path d="M0 -400 V${exit-38} A69 69 0 0 1 -69 ${exit+31}" ${marking}/>
     <path d="M0 ${exit+46} V-88" ${marking}/>
     <path d="M-145 ${exit} h-30 l10 -10 m-10 10 10 10" fill="none" stroke="#ffffff99" stroke-width="4"/>`;
  return `<g transform="rotate(${-90*i})">
    <use href="#corner"/>${branch}
    <use href="#lane-arrow" y="${cap===1?-92:0}"/>
    <text transform="translate(-30 -336) rotate(${90*i})" text-anchor="middle" y="8"
      fill="${colors[i]}" font-size="24" font-weight="700">${name[0]}</text>
    <g class="cars" color="${colors[i]}"></g></g>`;
}

function intersection(host, cap){
  host.innerHTML = `<svg class="map" viewBox="-375 -375 750 750" role="img" aria-label="Crossroad">
    ${names.map((name,i)=>lane(name,i,cap[i])).join('')}
    <rect class="warning" visibility="hidden" x="-60" y="-60" width="120" height="120"
      rx="20" fill="#ff786620" stroke="#ff9685" stroke-width="5"/>
  </svg>`;
  return {cap,host,queue:zero(),lanes:[...host.querySelectorAll('.cars')]};
}

function crossings(total){
  if(rules[step]==='counterexample'){
    // Same memoryless policy as starvation-counterexample.smv.
    const [n,w,s,e]=total;
    let served=total.findIndex(Boolean);
    if(n && s && (w || e)) served=w ? (e ? 1 : 2) : 3;
    return total.map((_,i)=>i===served);
  }
  const ns = total[0] || total[2], we = total[1] || total[3];
  const serveNS = ns && (!we || rules[step]==='fixed' || tick%2===0);
  return total.map((n,i)=> n>0 && (rules[step]==='right'
    ? !total[(i+1)%4] : i%2===0 ? !!serveNS : !serveNS));
}

function prepare(map, incoming, record){
  const q = map.queue = record?.queue ?? map.queue;
  const total = q.map((n,i)=>n+incoming[i]);
  const go = record?.go ?? crossings(total);
  map.lock = total.some(Boolean) && !go.some(Boolean);
  map.go = go;
  map.next = total.map((n,i)=>Math.min(map.cap[i],n-Number(go[i])));
  map.spill = total.map((n,i)=>n-Number(go[i])>map.cap[i]);
  map.lanes.forEach((lane,i)=>{
    lane.innerHTML = '<use href="#car"/>'.repeat(Math.min(7,total[i]));
  });
}

function paint(map,t){
  const enter = Math.min(1,t/.42), leave = Math.max(0,(t-.42)/.58);
  map.lanes.forEach((lane,i)=>{
    for(let j=0;j<lane.children.length;j++){
      let x=-30,y=-103-55*j, angle=0;
      if(j===map.queue[i] && map.spill[i]){
        const bend = Math.max(0,Math.min(1,(t-.2)/.23));
        angle = 90*bend;
        x -= 38*(1-Math.cos(bend*Math.PI/2))+350*Math.max(0,(t-.43)/.57);
        const exit = -103-55*map.cap[i];
        y = exit-38+38*Math.sin(bend*Math.PI/2)-(366+exit)*Math.max(0,1-t/.2);
      }else{
        if(j===map.queue[i]) y -= Math.max(0,404+y)*(1-enter)**2;
        if(map.go[i]) y += j===0 ? 510*leave**1.3 : 55*leave**2;
      }
      lane.children[j].setAttribute('transform',`translate(${x} ${y}) rotate(${angle})`);
    }
  });
  const locked = map.lock && enter===1;
  map.host.querySelector('.warning').setAttribute('visibility',locked?'visible':'hidden');
  if(step>1){
    $('#signal').textContent = locked ? 'Deadlock' : trace ? 'Replay' : 'Live';
    $('#signal').classList.toggle('bad',locked);
  }
}

const controls = names.map((name,i)=>{
  const panel=document.createElement('section');
  panel.innerHTML=`<div class="row"><b style="--color:${colors[i]}">${name}</b></div>
    <label title="Minimum ticks between arrivals">N<input type="range" min="1" max="20" value="1" aria-label="${name} minimum gap in ticks"><output></output></label>
    <small hidden></small>`;
  $('#settings').append(panel);
  const gap=panel.querySelector('input');
  function sync(){
    gap.parentElement.hidden=!!trace;
    gap.nextElementSibling.value=gap.value;
    panel.querySelector('small').hidden=!trace;
  }
  panel.oninput=()=>{
    reset();
    loadModel();
  };
  sync();
  return {
    sync, summary:panel.querySelector('small'),
    gap:()=>+gap.value,
    lastArrival:-Infinity,
    arrives(){
      if(tick-this.lastArrival<this.gap() || Math.random()>=0.5) return 0;
      this.lastArrival=tick;
      return 1;
    }
  };
});

// West has priority for five ticks while the North queues fill.
const overviewArrivals=Array(5).fill('NW');
function modelOverview(){
  $('#models').replaceChildren();
  $('#models').after($('footer'));
  maps=[Infinity,3,1].map((cap,i)=>{
    const card=document.createElement('article');
    card.className='card';
    card.innerHTML=`<div class="row"><b>${['Unbounded','Three cars','One car'][i]}</b>
      <span class="tag" title="Queue configurations">${cap===Infinity?'∞':(cap+1)**4} states</span></div>
      <div></div><div class="row readout"><b></b><span></span></div>`;
    $('#models').append(card);
    return intersection(card.children[1],Array(4).fill(cap));
  });
}
function showOverview(){
  for(const map of maps){
    const row=map.host.nextElementSibling;
    const empty=!map.go.some(Boolean) && !map.next.some(Boolean);
    row.firstChild.textContent=map.lock?'Deadlock':empty?'Clear':map.spill.some(Boolean)?'Diverting':'Crossing';
    row.firstChild.className=map.lock?'bad':empty?'pass':'';
    row.lastChild.textContent='North · '+map.next[0];
  }
}
function demoIndex(){
  return tick<prefix.length ? tick : prefix.length+(tick-prefix.length)%cycle.length;
}

function comparison(){
  document.querySelectorAll('#compare article').forEach(card=>card.remove());
  maps=[1,2].map(capacity=>{
    const card=document.createElement('article');
    card.className='card';
    card.innerHTML=`<div class="row"><b>South · ${capacity} ${capacity===1?'car':'cars'}</b>
      <span class="tag">(1, 1, ${capacity}, 1)</span></div>
      <div></div><div class="row readout"><b></b><span></span></div>`;
    $('#compare').append(card);
    return intersection(card.children[1],[1,1,capacity,1]);
  });
  $('#compare').prepend($('#editor'));
  $('#compare').append($('footer'),$('#checks'));
}

function showComparison(){
  for(const map of maps){
    const row=map.host.nextElementSibling;
    if(map.go[0]) map.served=true;
    else if(map.next[0]) map.served=false;
    const starving=trace ? map.cap[2]===trace.capacity && tick>=trace.loop : tick>=8;
    row.firstChild.textContent=map.go[0]?'North crosses':map.served?'North served':
      !map.next[0]?'North empty':starving?'North starves':'North waits';
    row.firstChild.className=map.served?'pass':starving && map.next[0]?'bad':'';
    row.lastChild.textContent=map.spill[2]?'South diverts':'South queue · '+map.next[2];
  }
}

function begin(){
  const record=trace?.frames[tick];
  let incoming;
  if(step===0){
    const set=overviewArrivals[tick]??'';
    incoming=names.map(n=>Number(set.includes(n[0])));
  }else if(step===1){
    const set=[...prefix,...cycle][demoIndex()];
    incoming=record?.arrivals??names.map(n=>Number(set.includes(n[0])));
  }else incoming=record?.arrivals??controls.map(c=>c.arrives());
  // Only the failing model owns the recorded queues. The other model keeps
  // its own state even when the input sequence loops.
  for(const map of maps){
    prepare(map,incoming,step===1 && map.cap[2]!==trace?.capacity ? null : record);
  }
  if(step===0) showOverview();
  else if(step===1) showComparison();
  else if(record) controls.forEach((c,i)=>{
    c.summary.textContent=`Queue ${record.queue[i]} · In ${incoming[i]} · Out ${+record.go[i]}`;
  });
  $('#tick').textContent=record ? 'State '+record.id+(tick>=trace.loop?' · Loop':'') : 'Tick '+tick;
  maps.forEach(m=>paint(m,0));
}
function play(value){
  running=value;
  $('#play').textContent=value?'Pause':elapsed>=duration*.98 && finished()?'Restart':'Resume';
}
function reset(){
  tick=elapsed=0;
  maps.forEach(m=>{m.queue=zero();m.served=false});
  controls.forEach(c=>{ c.lastArrival=-Infinity; c.sync(); });
  $('#live').hidden=!trace;
  $('#gapHint').hidden=!!trace;
  $('#mode').textContent=trace?'Replay':'Traffic';
  $('#reset').textContent=trace?'Replay':'Reset';
  play(true);
  begin();
}
function advance(){
  maps.forEach(m=>m.queue=m.next);
  tick++;
  if(trace && tick===trace.frames.length) tick=trace.loop;
  begin();
}
function finished(){
  if(trace) return false;
  if(maps.every(m=>m.lock)) return true;
  return step===0 && tick>=overviewArrivals.length &&
    maps.every(m=>m.lock || (!m.next.some(Boolean) && !m.go.some(Boolean)));
}
function frame(now){
  if(running){
    elapsed+=Math.min(now-last,100);
    if(elapsed>=duration*.98 && finished()){
      elapsed=duration*.99;
      play(false);
    }else if(elapsed>=duration){
      elapsed-=duration;
      advance();
    }
    maps.forEach(m=>paint(m,elapsed/duration));

  }
  last=now;
  requestAnimationFrame(frame);
}
$('#play').onclick=()=>{
  if(!running && elapsed>=duration*.98 && finished()) reset();
  else play(!running);
};
$('#reset').onclick=reset;
$('#nextTick').onclick=()=>{
  if(elapsed>=duration*.98) advance();
  elapsed=duration*.99;
  play(false);
  maps.forEach(m=>paint(m,.99));
};

// State and input blocks are sparse. Read the actual crossing flags since a
// full queue can stay full after either a departure or a diversion.
function parse(text){
  const frames=[], queue=zero(), arrivals=zero(), go=zero().map(Boolean);
  let id, loop=Infinity, marker=false;
  for(const line of text.split('\n').map(l=>l.trim())){
    if(line==='-- Loop starts here') marker=true;
    const state=line.match(/^-> State: ([\d.]+)/);
    if(state){
      if(id) frames.push({id,queue:[...queue],arrivals:[...arrivals],go:[...go]});
      id=state[1];
      if(marker) loop=frames.length;
      marker=false;
    }
    const field=line.match(/^(queue|arrives)\[([0-3])\] = (\d+)$/);
    if(field) (field[1]==='queue'?queue:arrivals)[+field[2]]=Number(field[3]);
    const crossing=line.match(/^(north|west|south|east)\.crosses = (TRUE|FALSE)$/);
    if(crossing) go[roadNames.indexOf(crossing[1])]=crossing[2]==='TRUE';
  }
  if(loop>=frames.length) throw Error('Missing loop in nuXmv output.');
  return {frames,loop,text};
}
// Keep the source selectable as plain text, including whitespace and comments.
const tokenPattern = /--.*|\b[A-Za-z_]\w*\b|\d+|:=|->|<-|[!&|=><+\-]/g;
const keywords = new Set('MODULE VAR IVAR DEFINE ASSIGN TRANS LTLSPEC TRUE FALSE G F boolean array of mod init next case esac State Input'.split(' '));
function highlight(text){
  const fragment=document.createDocumentFragment();
  let end=0;
  for(const match of text.matchAll(tokenPattern)){
    const word=match[0];
    const road=roadNames.indexOf(word);
    let kind;
    if(road!==-1) kind='road';
    else if(word.startsWith('--')) kind='comment';
    else if(keywords.has(word)) kind='keyword';
    else if(/^\d/.test(word)) kind='number';
    else if(/^\W/.test(word)) kind='operator';
    else continue;
    fragment.append(text.slice(end,match.index));
    const span=document.createElement('span');
    span.className=kind;
    span.textContent=word;
    if(road!==-1) span.style.setProperty('--color',colors[road]);
    fragment.append(span);
    end=match.index+word.length;
  }
  fragment.append(text.slice(end));
  $('#code').replaceChildren(fragment);
}
let source='', sources=[];
$('#capacity').onchange=()=>{
  source=sources[$('#capacity').selectedIndex];
  showModel();
};
function showModel(){
  const code=$('#code');
  const top=$('#model').textContent==='Show model'?0:code.scrollTop;
  $('#capacity').hidden=step!==1;
  highlight(source);
  code.scrollTop=top;
  $('#code').setAttribute('aria-label','Generated nuXmv model');
  $('#model').hidden=!trace;
  $('#model').textContent='Show trace';
}
function live(){
  trace=null;
  showModel();
  $('#checks .active')?.classList.remove('active');
  reset();
}
$('#live').onclick=live;
function showTrace(){
  $('#capacity').hidden=true;
  highlight(trace.text);
  $('#code').setAttribute('aria-label','nuXmv counterexample');
  $('#code').scrollTop=0;
  $('#model').hidden=false;
  $('#model').textContent='Show model';
}
$('#model').onclick=()=>$('#model').textContent==='Show trace'?showTrace():showModel();

function results(checks){
  $('#checks').replaceChildren();
  for(const key of step===1?['1','2']:['deadlock',...roadNames]){
    const label=step===1?'North always served?':key==='deadlock'?'Deadlock freedom':
      key[0].toUpperCase()+key.slice(1)+' served';
    const button=document.createElement('button');
    if(step===1) button.setAttribute('aria-description','South capacity '+key);
    const text=checks[key];
    button.innerHTML=`${label}<span class="${text?'bad':'pass'}">${text?'▶ Counterexample':'✓ Verified'}</span>`;
    button.disabled=!text;
    button.onclick=()=>{
      try{
        trace=parse(text);
        if(step===1){
          trace.capacity=Number(key);
          $('#capacity').value=key;
          source=sources[trace.capacity-1];
        }
        $('#checks .active')?.classList.remove('active');
        button.classList.add('active');
        showTrace();
        reset();
      }catch(error){$('#notice').textContent=error.message}
    };
    $('#checks').append(button);
  }
  $('#checks').hidden=false;
}
async function loadModel(verify=false){
  const request=++revision;
  $('#checks').hidden=true;
  $('#verify').disabled=true;
  $('#capacity').disabled=true;
  $('#notice').textContent=verify?'Checking…':'';
  if(trace) live();
  if(!verify){source='';showModel()}
  try{
    if(location.protocol==='file:')throw Error('Run python3 site/story.py from the repository root and open the local URL to verify.');
    const response=await fetch(verify?'/verify':'/model',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({rule:rules[step],gaps:step===1?undefined:controls.map(c=>c.gap())})
    });
    const data=await response.json();
    if(request!==revision)return;
    if(data.error)throw Error(data.error);
    sources=data.sources || [];
    source=step===1?sources[$('#capacity').selectedIndex]:data.source;
    showModel();
    $('#notice').textContent='';
    if(verify){
      results(data.checks);
      if(step===1) $('#checks button:enabled')?.click();
    }
  }catch(e){
    if(request===revision)$('#notice').textContent=e.message;
  }finally{
    if(request===revision)$('#verify').disabled=$('#capacity').disabled=false;
  }
}
$('#verify').onclick=()=>loadModel(true);

function openStep(index){
  step=index;
  revision++;
  trace=null;
  $('#checks').hidden=true;
  $('#notice').textContent='';
  if(step>1){
    $('#lab').prepend($('#editor'));
    $('#player').append($('footer'));
    $('#notice').after($('#checks'));
  }
  $('#verify').textContent=step===1?'Verify both':'Verify';
  $('#code').scrollTop=0;
  $('#models').hidden=step!==0;
  $('#policy').hidden=step===0;
  $('#lab').hidden=step<2;
  $('#compare').hidden=step!==1;
  $('#policy').textContent=step===1?'Same arrivals · Same rule':'Capacity · 3 cars';
  $('h1').textContent=titles[step];
  document.querySelectorAll('nav button').forEach((btn,i)=>{
    btn.classList.toggle('active',step===i);
    if(step===i)btn.setAttribute('aria-current','step');
    else btn.removeAttribute('aria-current');
  });
  if(step===0){
    modelOverview();
    reset();
    return;
  }
  if(step===1){
    comparison();
  }else{
    maps=[intersection($('#stage'),[3,3,3,3])];
    $('#stage').insertAdjacentHTML('beforeend','<span id="signal" class="tag"></span>');
  }
  loadModel();
  reset();
}

steps.forEach((name,i)=>{
  const button=document.createElement('button');
  button.innerHTML=`<b>${i+1}</b>${name}`;
  if(i)$('nav').append(document.createElement('i'));
  $('nav').append(button);
  button.onclick=()=>openStep(i);
});
openStep(0);
requestAnimationFrame(frame);
