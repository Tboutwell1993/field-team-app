// Field Team Director: Derek's side of the ambassador program.
// Same Supabase project as the phone app. Only emails in the admins table get in; the database enforces it.
{
const C=window.AMB_CONFIG||{};
const $=s=>document.querySelector(s), main=$('main');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtN=v=>(Number(v)||0).toLocaleString();
const fmt$=v=>'$'+(Number(v)||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const fmt$0=v=>'$'+Math.round(Number(v)||0).toLocaleString();
const fmtD=s=>{if(!s)return'';const d=new Date(String(s).length===10?s+'T12:00':s);return isNaN(d)?esc(s):d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:d.getFullYear()===new Date().getFullYear()?undefined:'numeric'})};
const TEAMS={backwoods:'Backwoods',legends:'Legends'};
const LIM={'':'No limit',once:'Once',week:'Once a week',month:'Once a month'};const hdl=id=>$(id).value.trim().replace(/^@+/,'').toLowerCase()||null;
const limTxt=m=>(m.limit_rule==='week'||m.limit_rule==='month')&&(m.limit_count||1)>1?m.limit_count+' times a '+m.limit_rule:LIM[m.limit_rule||''];
const TYPES=['Social post','Video / reel','Product review','Event / store visit','Content / photo','Referral','Other'];
let sb, myEmail='', S={amb:[],mis:[],subs:[],pay:[],deal:[],set:{rebate_points:4500,rebate_rate:30},admins:[],kits:[],hats:[]}, tab='todo', team=localStorage.getItem('dir_team')||'', q='';

function toast(t,bad){const d=document.createElement('div');d.className='toast';if(bad)d.style.background='#b3261e';d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),bad?6000:2600)}
const errMsg=e=>e?.message||e?.error_description||String(e);
async function run(p){const r=await p;if(r.error)throw r.error;return r.data}

function hideSplash(){const s=document.getElementById('splash');if(s&&!s.classList.contains('gone')){s.classList.add('gone');setTimeout(()=>s.remove(),500)}}
setTimeout(hideSplash,5000);
// ---------- sign in ----------
function signIn(step,msg){$('#tabs').hidden=true;$('#pick').hidden=true;$('#out').hidden=true;
 hideSplash();main.innerHTML=`<div class="dir-photos" aria-hidden="true"><i class="bw"></i><i class="lg"></i></div><div class="dir-logos"><img src="../icons/backwoods-logo-white.png" alt="Backwoods"><img src="../icons/legends-logo-light.png" alt="Legends" class="lgd"></div><div class="hero center" style="max-width:420px;margin:0 auto;padding-top:0"><h1>Director sign in</h1><p class="dtag big">Time to Move the Needle</p><p class="mute">For the Field Team director and J&amp;J staff.</p>
 <form id="f" class="card" style="text-align:left">${step==='code'?`<p>We emailed a 6-digit code to <b>${esc(myEmail)}</b>.</p><label for="code">Code</label><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required><p></p><button class="pri">Sign in</button><p></p><button type="button" id="back">Use a different email</button>`:`<label for="em">Email</label><input id="em" type="email" autocomplete="email" required value="${esc(myEmail)}"><p></p><button class="pri">Email me a sign-in code</button>`}<p class="err">${esc(msg||'')}</p></form></div>`;
 $('#back')&&($('#back').onclick=()=>signIn('email'));
 $('#f').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('.pri');b.disabled=true;
  try{if(step==='code'){const r=await sb.auth.verifyOtp({email:myEmail,token:$('#code').value.trim(),type:'email'});if(r.error)throw r.error;localStorage.setItem(SIGNED,Date.now());await start()}
   else{myEmail=$('#em').value.trim().toLowerCase();const r=await sb.auth.signInWithOtp({email:myEmail,options:{shouldCreateUser:true}});if(r.error)throw r.error;signIn('code')}}
  catch(err){b.disabled=false;signIn(step,errMsg(err))}}}
async function signOut(){await sb.auth.signOut();localStorage.removeItem(SIGNED);signIn('email')}
const SIGNED='ft_dir_signed_in',MAX_AGE=30*864e5;

// ---------- data ----------
async function loadAll(){
 const since=new Date(Date.now()-120*864e5).toISOString();
 const [amb,mis,subs,pend,pay,deal,set,adm,kits,hats]=await Promise.all([
  run(sb.from('ambassadors').select('*').order('name')),
  run(sb.from('missions').select('*').order('created_at',{ascending:false})),
  run(sb.from('submissions').select('*').gte('created_at',since).order('created_at',{ascending:false}).limit(1000)),
  run(sb.from('submissions').select('*').eq('status','pending').order('created_at')),
  run(sb.from('payouts').select('*').order('created_at',{ascending:false})),
  run(sb.from('dealer_sales').select('*')),
  run(sb.from('settings').select('*').maybeSingle()),
  run(sb.from('admins').select('*').order('name')),
  sb.from('welcome_kits').select('*').then(r=>r.data||[]),
  sb.from('welcome_hats').select('*').order('sort').order('name').then(r=>r.data||[])]);
 const byId=new Map(subs.map(s=>[s.id,s]));pend.forEach(s=>byId.set(s.id,s));
 S={amb,mis,subs:[...byId.values()].sort((a,b)=>b.created_at.localeCompare(a.created_at)),pay,deal,set:set||S.set,admins:adm,kits,hats}}
const amb=id=>S.amb.find(a=>a.id===id)||{name:'(removed)',teams:[]};
const inTeam=a=>!team||(a.teams||[]).includes(team);
const misName=s=>s.kind==='receipt'?'Rebate receipt':(S.mis.find(m=>m.id===s.mission_id)?.title||'Task');
const dealerOf=a=>team==='legends'&&a.leg_dealer?a.leg_dealer:a.dealer;

// ---------- shell ----------
const TABS=[['todo','To-Do'],['review','Review'],['payouts','Payouts'],['tasks','Tasks'],['ambassadors','Team Members'],['dealers','Dealers'],['social','Social'],['kits','Welcome Kits'],['settings','Settings']];
function shell(){const nav=$('#tabs');nav.hidden=false;$('#pick').hidden=false;$('#out').hidden=false;$('#team').value=team;
 const pend=S.subs.filter(s=>s.status==='pending'&&inTeam(amb(s.ambassador_id))).length, owed=S.pay.filter(p=>p.status==='owed'&&inTeam(amb(p.ambassador_id))).length, toShip=S.kits.filter(k=>k.status==='chosen'&&(!team||k.team===team)).length;
 nav.innerHTML=TABS.map(([k,l])=>`<button data-tab="${k}" aria-current="${tab===k}">${l}${k==='review'&&pend?`<span class="n">${pend}</span>`:''}${k==='payouts'&&owed?`<span class="n">${owed}</span>`:''}${k==='kits'&&toShip?`<span class="n">${toShip}</span>`:''}</button>`).join('')}
// Phone layout: give each table cell its column name so rows can show as cards.
const labelTables=()=>main.querySelectorAll('.tblwrap table').forEach(t=>{const h=[...t.querySelectorAll('thead th')].map(th=>th.textContent.trim());t.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>{if(!td.hasAttribute('data-label'))td.setAttribute('data-label',h[i]||'')}))});
new MutationObserver(labelTables).observe(main,{childList:true,subtree:true});
function render(){hideSplash();shell();({todo,review,payouts,tasks,ambassadors,dealers,social,kits,settings})[tab]();scrollTo(0,0)}
document.addEventListener('click',e=>{const t=e.target.closest('[data-tab]');if(t){tab=t.dataset.tab;q='';render()}});
const theme=()=>{document.body.className='director '+(team||'both')};theme();
$('#team').onchange=e=>{team=e.target.value;localStorage.setItem('dir_team',team);theme();render()};
$('#out').onclick=signOut;

// ---------- Review ----------
const signed=new Map();
async function proofUrl(p){if(!p)return null;if(signed.has(p))return signed.get(p);const r=await sb.storage.from('proofs').createSignedUrl(p,3600);const u=r.data?.signedUrl||null;signed.set(p,u);return u}
// ---------- To-Do (same list as the 1st/15th reminder email: rpc director_todo) ----------
const TABNAME=Object.fromEntries(TABS);
async function todo(){main.innerHTML='<h1>To-Do</h1><p class="mute">Loading…</p>';let T;
 try{T=await run(sb.rpc('director_todo'))}catch(err){main.innerHTML=`<h1>To-Do</h1><div class="card">${esc(errMsg(err))}</div>`;return}
 if(tab!=='todo')return;const d=T.digest,pend=T.pending,ago=x=>x==null?'':`${x} day${x===1?'':'s'}`;
 const drops=(T.dealer_drops||[]).map(x=>`<li><span><b>${esc(x.dealer)}</b><br><small class="mute">${esc(x.amb||'')}</small></span><span style="text-align:right">${fmt$0(x.cur)}<br><small style="color:#e07a6a">${Math.round((x.cur/x.prior-1)*100)}% vs ${fmt$0(x.prior)}</small></span></li>`).join('');
 const gaps=(T.dealer_gaps||[]).map(x=>`<li><span><b>${esc(x.dealer)}</b></span><span>${fmt$0(x.cur)} / 12 mo</span></li>`).join('');
 main.innerHTML=`<h1>To-Do</h1><p class="mute">Live. It's the same list as your reminder email on the 1st and 15th, and it covers both teams. Tap an item to jump to its tab.</p>
 <div class="kpis"><button class="kpi" data-tab="review"><b>${fmtN(pend)}</b><span>waiting for review${pend&&T.old_days?` · oldest ${ago(T.old_days)}`:''}</span></button><button class="kpi" data-tab="payouts"><b>${fmt$(d.owed_total)}</b><span>owed${d.owed_unsent?` · ${d.owed_unsent} not sent to Nathan`:''}</span></button><button class="kpi" data-tab="ambassadors"><b>${fmtN(d.active_30)} of ${fmtN(d.ambassadors)}</b><span>active in 30 days</span></button><button class="kpi" data-tab="tasks"><b>${fmtN(d.active_missions)}</b><span>open tasks${T.since_new!=null?` · newest ${ago(T.since_new)} old`:''}</span></button></div>
 <ol class="todo">${T.items.map(i=>`<li class="card${i.urgent?' urgent':''}"${i.tab?` data-tab="${esc(i.tab)}" role="button" tabindex="0"`:''}><div>${i.lead?`<b>${esc(i.lead)}</b> `:''}${esc(i.text)}${i.list==='dealer_drops'?`<ul class="feed" style="margin-top:8px">${drops}</ul>`:''}${i.list==='dealer_gaps'?`<ul class="feed" style="margin-top:8px">${gaps}</ul>`:''}</div>${i.tab?`<small class="mute go">${esc(TABNAME[i.tab]||'')} ›</small>`:''}</li>`).join('')}</ol>
 <p class="mute" style="font-size:13px">Last 15 days: ${fmtN(d.approved_15)} submissions approved, ${fmtN(d.points_15)} points earned, ${fmt$(d.paid_15)} paid out.</p>`}

function review(){const pend=S.subs.filter(s=>s.status==='pending'&&inTeam(amb(s.ambassador_id)));
 const done=S.subs.filter(s=>s.status!=='pending'&&inTeam(amb(s.ambassador_id))).slice(0,25);
 main.innerHTML=`<h1>Review</h1><p class="mute">${pend.length?`${pend.length} waiting. Oldest first.`:'Nothing waiting. Nice.'}</p>
 ${pend.map(s=>{const a=amb(s.ambassador_id),m=S.mis.find(x=>x.id===s.mission_id),isR=s.kind==='receipt',amt=isR?Math.round((s.branded_total||0)*(a.rebate_rate||30))/100:0;
  return`<div class="card rev" data-s="${s.id}"><div>${s.proof_path?`<a target="_blank" rel="noopener" data-proof="${esc(s.proof_path)}"><img alt="Proof photo" data-proofimg="${esc(s.proof_path)}"></a>`:'<div class="noimg">No photo</div>'}</div>
  <div><p><b>${esc(a.name)}</b> <small class="mute">${(a.teams||[]).map(t=>TEAMS[t]).join(' + ')}${dealerOf(a)?' · '+esc(dealerOf(a)):''} · ${fmtN(a.points_balance)} pts</small></p>
  <p><b>${esc(misName(s))}</b>${m?` <small class="mute">+${fmtN(m.points)} · ${esc(limTxt(m))}</small>`:''}<br><small class="mute">Sent ${fmtD(s.created_at)}</small></p>
  ${isR?`<p>${esc(s.dealer||'')} · receipt ${fmtD(s.receipt_date)} · branded total <b>${fmt$(s.branded_total)}</b></p>${a.points_balance<a.rebate_points?`<p class="err">Only ${fmtN(a.points_balance)} points; needs ${fmtN(a.rebate_points)}.</p>`:''}${a.staff?`<p class="err">Staff account: no rebates.</p>`:''}`:''}
  ${s.link?`<p><a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.link)}</a></p>`:''}${s.note?`<p class="mute">“${esc(s.note)}”</p>`:''}
  <div class="row">${isR?`<div><label>Rebate to pay, $ (${a.rebate_rate||30}%)</label><input type="number" step="0.01" min="0" class="amt" value="${amt.toFixed(2)}"></div>`:`<div><label>Points</label><input type="number" step="1" class="pts" value="${m?.points??0}"></div>`}<div><label>Note to ambassador (optional)</label><input class="note"></div></div><p></p>
  <div class="btns"><button class="pri" data-act="ok">Approve</button><button class="bad" data-act="no">Reject</button></div><p class="err"></p></div></div>`}).join('')}
 ${done.length?`<h2>Recently reviewed</h2><div class="tblwrap"><table><thead><tr><th>Ambassador</th><th>What</th><th>Result</th><th>When</th></tr></thead><tbody>${done.map(s=>`<tr><td>${esc(amb(s.ambassador_id).name)}</td><td>${esc(misName(s))}${s.review_note?`<br><small class="mute">${esc(s.review_note)}</small>`:''}</td><td><span class="pill ${esc(s.status)}">${s.status==='approved'?(s.kind==='receipt'?fmt$(s.rebate_amount):'+'+fmtN(s.points)):esc(s.status)}</span>${s.reviewed_by==='auto'?' <small class="mute">auto</small>':''}</td><td>${fmtD(s.reviewed_at||s.created_at)}</td></tr>`).join('')}</tbody></table></div>`:''}`;
 main.querySelectorAll('[data-proofimg]').forEach(async im=>{const u=await proofUrl(im.dataset.proofimg);if(u){im.src=u;im.parentElement.href=u}else im.alt='Photo unavailable'});
 main.querySelectorAll('.rev [data-act]').forEach(b=>b.onclick=async()=>{const c=b.closest('.rev'),sid=c.dataset.s,ok=b.dataset.act==='ok',note=c.querySelector('.note').value.trim()||null;
  if(!ok&&!note&&!confirm('Reject without a note? The ambassador will just see "rejected".'))return;
  c.querySelectorAll('button').forEach(x=>x.disabled=true);
  try{const args={sid,approve:ok,note};const p=c.querySelector('.pts'),a=c.querySelector('.amt');if(p)args.pts=parseInt(p.value,10)||0;if(a)args.amount=Number(a.value);
   await run(sb.rpc('review_submission',args));toast(ok?'Approved':'Rejected');await loadAll();render()}
  catch(e){c.querySelectorAll('button').forEach(x=>x.disabled=false);c.querySelector('.err').textContent=errMsg(e)}})}

// ---------- Payouts ----------
function payouts(){const P=S.pay.filter(p=>inTeam(amb(p.ambassador_id))),owed=P.filter(p=>p.status==='owed'),hist=P.filter(p=>p.status!=='owed').slice(0,60);
 const tot=owed.reduce((t,p)=>t+Number(p.amount),0),noPP=owed.filter(p=>!amb(p.ambassador_id).paypal);
 main.innerHTML=`<h1>Payouts</h1><div class="kpis"><div class="kpi"><b>${fmt$(tot)}</b><span>owed to ${new Set(owed.map(p=>p.ambassador_id)).size} ambassadors</span></div><div class="kpi"><b>${fmt$(P.filter(p=>p.status==='paid'&&new Date(p.paid_at).getFullYear()===new Date().getFullYear()).reduce((t,p)=>t+Number(p.amount),0))}</b><span>paid this year</span></div></div>
 ${noPP.length?`<p class="err">${noPP.length} owed ${noPP.length===1?'payout has':'payouts have'} no PayPal email. Add it on the ambassador's profile first.</p>`:''}
 <p class="mute">Pick who to pay and send the PayPal file to Nathan. He uploads it in PayPal (Pay &amp; Get Paid → Payouts). When he's paid them he clicks Mark these paid in that email, and they're marked paid here automatically. You can still mark them paid yourself.</p>
 ${owed.length?`<div class="tblwrap"><table><thead><tr><th><input type="checkbox" id="all" aria-label="Select all" checked style="width:20px;min-height:20px"></th><th>Ambassador</th><th>PayPal</th><th>For</th><th class="num">Amount</th><th>Since</th></tr></thead><tbody>${owed.map(p=>{const a=amb(p.ambassador_id);return`<tr><td><input type="checkbox" class="pk" value="${p.id}" ${a.paypal?'checked':''} style="width:20px;min-height:20px" aria-label="Select ${esc(a.name)}"></td><td>${esc(a.name)}</td><td>${a.paypal?esc(a.paypal):'<span class="err">missing</span>'}</td><td>${esc(p.source||'')}${p.batch_id?'<br><small class="mute">Sent to Nathan, waiting on him</small>':''}</td><td class="num">${fmt$(p.amount)}</td><td>${fmtD(p.created_at)}</td></tr>`}).join('')}</tbody></table></div><p></p>
 <div class="btns"><button class="pri" id="send">Send PayPal File To Nathan</button><button id="csv">Download a copy</button><button id="paid">Mark selected paid</button><button class="bad" id="cancel">Cancel selected</button></div>`:'<div class="card mute">Nobody is owed anything right now.</div>'}
 ${hist.length?`<h2>History</h2><div class="tblwrap"><table><thead><tr><th>Ambassador</th><th>For</th><th class="num">Amount</th><th>Status</th><th>Date</th><th>By</th></tr></thead><tbody>${hist.map(p=>`<tr><td>${esc(amb(p.ambassador_id).name)}</td><td>${esc(p.source||'')}${p.note?`<br><small class="mute">${esc(p.note)}</small>`:''}</td><td class="num">${fmt$(p.amount)}</td><td><span class="pill ${p.status==='paid'?'approved':'rejected'}">${esc(p.status)}</span></td><td>${fmtD(p.paid_at||p.created_at)}</td><td>${p.paid_by?esc(p.paid_by===(S.payEmail||'nathan@jandjbagging.com')?'Nathan (email button)':p.paid_by):''}</td></tr>`).join('')}</tbody></table></div>`:''}`;
 const sel=()=>[...main.querySelectorAll('.pk:checked')].map(x=>x.value);
 $('#send')&&($('#send').onclick=async e=>{const ids=sel(),rows=owed.filter(p=>ids.includes(p.id));if(!rows.length)return toast('Select at least one.',true);if(rows.some(p=>!amb(p.ambassador_id).paypal))return toast('Unselect the ones with no PayPal email first.',true);
  const t=rows.reduce((x,p)=>x+Number(p.amount),0);if(!confirm(`Email Nathan the PayPal file for ${rows.length} payout${rows.length>1?'s':''}, ${fmt$(t)} total?`))return;
  const b=e.currentTarget;b.disabled=true;b.textContent='Sending…';
  try{const {data,error}=await sb.functions.invoke('send-payout-file',{body:{ids}});if(error){let m=error.message;try{m=(await error.context.json()).error||m}catch(_){}throw new Error(m)}if(data?.error)throw new Error(data.error);toast(`Sent to ${data.to}. When he clicks Mark these paid in the email, they'll show as paid here.`);await loadAll();render()}
  catch(err){if(!/not set up yet|Email failed/.test(errMsg(err)))return toast(errMsg(err),true);
   // Email service not ready: download the file and open an email to Nathan instead.
   const day=new Date().toISOString().slice(0,10),fn='paypal-payouts-'+day+'.csv';
   const csv=rows.map(p=>[amb(p.ambassador_id).paypal,Number(p.amount).toFixed(2),'USD',p.id.slice(0,30),(p.source||'J&J Field Team payout').replace(/[,"\n]/g,' ')].join(',')).join('\n');
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=fn;a.click();
   const body=`Hi Nathan,\n\nAttached is the PayPal payout file for the Field Team: ${rows.length} payout${rows.length>1?'s':''}, ${fmt$(t)} total.\n\n${rows.map(p=>`${amb(p.ambassador_id).name} (${amb(p.ambassador_id).paypal}): ${fmt$(p.amount)}`).join('\n')}\n\nTo pay: in PayPal go to Pay & Get Paid, then Payouts, and upload the attached file.\n\nThanks`;
   setTimeout(()=>{location.href='mailto:nathan@jandjbagging.com?subject='+encodeURIComponent(`PayPal payouts to send: ${rows.length} for ${fmt$(t)} (${day})`)+'&body='+encodeURIComponent(body)},400);
   toast(`Email to Nathan opened. Attach ${fn} from your Downloads, then send.`)}finally{b.disabled=false;b.textContent='Send PayPal File To Nathan'}});
 $('#all')&&($('#all').onchange=e=>main.querySelectorAll('.pk').forEach(x=>x.checked=e.target.checked));
 $('#csv')&&($('#csv').onclick=()=>{const ids=sel(),rows=owed.filter(p=>ids.includes(p.id));const miss=rows.filter(p=>!amb(p.ambassador_id).paypal);if(miss.length)return toast('Unselect the ones with no PayPal email first.',true);if(!rows.length)return toast('Select at least one.',true);
  const csv=rows.map(p=>[amb(p.ambassador_id).paypal,Number(p.amount).toFixed(2),'USD',p.id.slice(0,30),(p.source||'J&J Field Team payout').replace(/[,"\n]/g,' ')].join(',')).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='paypal-payouts-'+new Date().toISOString().slice(0,10)+'.csv';a.click()});
 const setSt=async st=>{const ids=sel();if(!ids.length)return toast('Select at least one.',true);if(!confirm(`${st==='paid'?'Mark':'Cancel'} ${ids.length} payout${ids.length>1?'s':''}${st==='paid'?' as paid':''}?`))return;
  try{await run(sb.rpc('set_payout_status',{ids,new_status:st}));toast('Saved');await loadAll();render()}catch(e){toast(errMsg(e),true)}};
 $('#paid')&&($('#paid').onclick=()=>setSt('paid'));$('#cancel')&&($('#cancel').onclick=()=>setSt('cancelled'))}

// ---------- Tasks ----------
function tasks(){const M=S.mis.filter(m=>!team||!m.teams?.length||m.teams.includes(team));const cnt={};S.subs.forEach(s=>{if(s.mission_id&&s.status!=='rejected')cnt[s.mission_id]=(cnt[s.mission_id]||0)+1});
 main.innerHTML=`<div class="row"><h1>Tasks</h1><button class="pri auto" id="new">New task</button></div><p class="mute">What ambassadors can do for points. Routine ones (likes, comments) can approve themselves.</p>
 ${M.length?`<div class="tblwrap"><table><thead><tr><th>Task</th><th>Team</th><th class="num">Points</th><th>How often</th><th>Approval</th><th class="num">Done (120 days)</th><th>Status</th></tr></thead><tbody>${M.map(m=>`<tr class="click" data-m="${esc(m.id)}"><td><b>${esc(m.title)}</b><br><small class="mute">${esc(m.type||'')}${m.due?' · due '+fmtD(m.due):''}</small></td><td>${m.teams?.length?m.teams.map(t=>TEAMS[t]).join(', '):'Both'}</td><td class="num">${fmtN(m.points)}</td><td>${esc(limTxt(m))}</td><td>${m.auto_approve?'Automatic':'Derek reviews'}</td><td class="num">${fmtN(cnt[m.id]||0)}</td><td>${m.active?'<span class="pill approved">open</span>':'<span class="pill">closed</span>'}</td></tr>`).join('')}</tbody></table></div>`:'<div class="card">No tasks yet. Add the first one so ambassadors have something to do.</div>'}`;
 $('#new').onclick=()=>taskForm();main.querySelectorAll('[data-m]').forEach(r=>r.onclick=()=>taskForm(S.mis.find(m=>m.id===r.dataset.m)))}
function taskForm(m){m=m||{active:true,teams:[],points:100,limit_rule:'week'};const used=m.id&&S.subs.some(s=>s.mission_id===m.id);
 dialogOpen(`<h2>${m.id?'Edit task':'New task'}</h2>
 <label for="t_title">Task</label><input id="t_title" required value="${esc(m.title||'')}" placeholder="Share a Backwoods post on Facebook">
 <div class="row"><div><label for="t_type">Type</label><select id="t_type">${TYPES.map(t=>`<option ${t===m.type?'selected':''}>${t}</option>`).join('')}</select></div><div><label for="t_pts">Points</label><input id="t_pts" type="number" min="0" step="1" required value="${m.points??0}"></div></div>
 <div class="row"><div><label for="t_lim">How often</label><select id="t_lim">${Object.entries(LIM).map(([k,v])=>`<option value="${k}" ${k===(m.limit_rule||'')?'selected':''}>${v}</option>`).join('')}</select></div><div><label for="t_cnt">Times allowed</label><input id="t_cnt" type="number" min="1" step="1" value="${m.limit_count||1}"></div><div><label for="t_team">Team</label><select id="t_team"><option value="">Both teams</option>${Object.entries(TEAMS).map(([k,v])=>`<option value="${k}" ${m.teams?.length===1&&m.teams[0]===k?'selected':''}>${v} only</option>`).join('')}</select></div></div>
 <label for="t_due">Due date (optional)</label><input id="t_due" type="date" value="${esc(m.due||'')}">
 <label for="t_desc">Instructions for ambassadors</label><textarea id="t_desc">${esc(m.description||'')}</textarea>
 <label class="chk"><input type="checkbox" id="t_auto" ${m.auto_approve?'checked':''}> Approve automatically (for routine tasks like likes and comments)</label>
 <label class="chk"><input type="checkbox" id="t_act" ${m.active?'checked':''}> Open for submissions</label><p class="err" id="derr"></p>
 <div class="btns"><button class="pri" value="save">Save</button><button value="close" formnovalidate>Cancel</button>${m.id&&!used?'<button class="bad" value="del" formnovalidate>Delete</button>':''}</div>`,
 async v=>{if(v==='del'){if(!confirm('Delete this task?'))return false;await run(sb.from('missions').delete().eq('id',m.id));return true}
  const o={title:$('#t_title').value.trim(),type:$('#t_type').value,points:parseInt($('#t_pts').value,10)||0,limit_rule:$('#t_lim').value||null,limit_count:Math.max(1,parseInt($('#t_cnt').value,10)||1),teams:$('#t_team').value?[$('#t_team').value]:[],due:$('#t_due').value||null,description:$('#t_desc').value.trim()||null,auto_approve:$('#t_auto').checked,active:$('#t_act').checked};
  if(!o.title)throw new Error('Give the task a name.');
  if(m.id)await run(sb.from('missions').update(o).eq('id',m.id));else await run(sb.from('missions').insert({id:'m'+Date.now().toString(36),...o}));return true})}

// ---------- Ambassadors ----------
function ambassadors(){const A=S.amb.filter(inTeam).filter(a=>!q||(a.name+' '+a.email+' '+(a.dealer||'')+' '+(a.location||'')).toLowerCase().includes(q.toLowerCase()));
 const last={};S.subs.forEach(s=>{if(!last[s.ambassador_id]||s.created_at>last[s.ambassador_id])last[s.ambassador_id]=s.created_at});
 const act=S.amb.filter(inTeam).filter(a=>last[a.id]&&Date.now()-new Date(last[a.id])<30*864e5).length;
 main.innerHTML=`<div class="row"><h1>Team Members</h1><button class="pri auto" id="new">Add team member</button></div>
 <div class="kpis"><div class="kpi"><b>${fmtN(S.amb.filter(inTeam).filter(a=>a.status==='active').length)}</b><span>on the roster</span></div><div class="kpi"><b>${fmtN(act)}</b><span>active in the last 30 days</span></div><div class="kpi"><b>${fmtN(S.amb.filter(inTeam).filter(a=>!a.staff&&a.points_balance>=a.rebate_points).length)}</b><span>have enough points for a rebate</span></div></div>
 <input type="search" id="q" placeholder="Search name, email, dealer or town" value="${esc(q)}" aria-label="Search ambassadors"><p></p>
 <div class="tblwrap"><table><thead><tr><th>Name</th><th>Team</th><th>Dealer</th><th class="num">Points</th><th class="num">Lifetime</th><th>Last activity</th></tr></thead><tbody>${A.map(a=>`<tr class="click" data-a="${esc(a.id)}"><td><b>${esc(a.name)}</b>${a.staff?` <span class="pill">${esc(a.staff)}</span>`:''}${a.status!=='active'?` <span class="pill rejected">${esc(a.status)}</span>`:''}<br><small class="mute">${esc(a.email)}</small></td><td>${(a.teams||[]).map(t=>TEAMS[t]).join(', ')||'<span class="err">none</span>'}</td><td>${esc(dealerOf(a)||(a.path==='online'?'Online':''))}</td><td class="num">${fmtN(a.points_balance)}</td><td class="num">${fmtN(a.lifetime_points)}</td><td>${last[a.id]?fmtD(last[a.id]):'<span class="mute">—</span>'}</td></tr>`).join('')}</tbody></table></div>`;
 const qi=$('#q');qi.oninput=()=>{q=qi.value;const p=qi.selectionStart;ambassadors();const n=$('#q');n.focus();n.setSelectionRange(p,p)};
 $('#new').onclick=()=>ambForm();main.querySelectorAll('[data-a]').forEach(r=>r.onclick=()=>ambDetail(r.dataset.a))}
async function ambDetail(id){const a=amb(id);
 const [hist]=await Promise.all([run(sb.from('history').select('*').eq('ambassador_id',id).order('date',{ascending:false}).limit(100))]);
 const L=[...S.subs.filter(s=>s.ambassador_id===id).map(s=>({d:s.created_at,t:misName(s),r:`<span class="pill ${esc(s.status)}">${s.status==='approved'?(s.kind==='receipt'?fmt$(s.rebate_amount):'+'+fmtN(s.points)):esc(s.status)}</span>`})),
  ...hist.map(h=>({d:h.date,t:h.label,r:h.points?`<b>${h.points>0?'+':''}${fmtN(h.points)}</b>`:''})),
  ...S.pay.filter(p=>p.ambassador_id===id).map(p=>({d:p.paid_at||p.created_at,t:'Payout: '+(p.source||''),r:`${fmt$(p.amount)} <span class="pill ${p.status==='paid'?'approved':p.status==='owed'?'pending':'rejected'}">${esc(p.status)}</span>`}))].sort((x,y)=>String(y.d).localeCompare(String(x.d)));
 dialogOpen(`<h2>${esc(a.name)}</h2><p class="mute">${esc(a.email)}${a.phone?' · '+esc(a.phone)+(a.sms_ok?' (OK to text)':''):''}${a.location?' · '+esc(a.location):''}</p>
 <div class="kpis"><div class="kpi"><b>${fmtN(a.points_balance)}</b><span>points</span></div><div class="kpi"><b>${fmtN(a.lifetime_points)}</b><span>lifetime</span></div></div>
 <p>${(a.teams||[]).map(t=>TEAMS[t]).join(' + ')||'No team'} · ${esc(a.dealer||'No dealer')}${a.leg_dealer?' · Legends: '+esc(a.leg_dealer):''}<br>${a.other_brands?.length?`<span>Also represents: <b>${a.other_brands.map(esc).join(', ')}</b></span><br>`:''}<small class="mute">PayPal: ${esc(a.paypal||'none')}${a.notes?' · '+esc(a.notes):''}</small></p>
 <div class="row"><div><label for="adj">Add or take away points</label><input id="adj" type="number" step="1" placeholder="e.g. 500 or -200"></div><div><label for="adjr">Reason</label><input id="adjr" placeholder="Bonus for the expo"></div></div><p></p>
 <div class="btns"><button class="pri" value="adj">Save points</button><button value="edit">Edit profile</button><button value="close" formnovalidate>Close</button></div><p class="err" id="derr"></p>
 <h2>Activity</h2><ul class="feed">${L.slice(0,60).map(h=>`<li><span>${esc(h.t)}<br><small class="mute">${fmtD(h.d)}</small></span><span>${h.r}</span></li>`).join('')||'<li class="mute">Nothing yet.</li>'}</ul>`,
 async v=>{if(v==='edit'){setTimeout(()=>ambForm(a),0);return true}
  const d=parseInt($('#adj').value,10);if(!d)throw new Error('Enter a number of points.');const r=$('#adjr').value.trim();if(!r)throw new Error('Add a reason; the ambassador sees it.');
  await run(sb.rpc('adjust_points',{amb:id,delta:d,reason:r}));toast('Points saved');return true})}
function ambForm(a){a=a||{teams:team?[team]:['backwoods'],status:'active',path:'dealer'};
 dialogOpen(`<h2>${a.id?'Edit '+esc(a.name):'Add ambassador'}</h2>
 <div class="row"><div><label for="f_name">Name</label><input id="f_name" required value="${esc(a.name||'')}"></div><div><label for="f_email">Email (they sign in with this)</label><input id="f_email" type="email" required value="${esc(a.email||'')}"></div></div>
 <label>Teams</label><div class="row">${Object.entries(TEAMS).map(([k,v])=>`<label class="chk auto"><input type="checkbox" class="f_team" value="${k}" ${(a.teams||[]).includes(k)?'checked':''}> ${v}</label>`).join('')}</div>
 <div class="row"><div><label for="f_path">Rebate path</label><select id="f_path"><option value="dealer">Buys at a dealer</option><option value="online" ${a.path==='online'?'selected':''}>No dealer nearby</option></select></div><div><label for="f_status">Status</label><select id="f_status">${['active','paused','removed'].map(s=>`<option ${s===a.status?'selected':''}>${s}</option>`).join('')}</select></div></div>
 <div class="row"><div><label for="f_dealer">Dealer</label><input id="f_dealer" list="dl" value="${esc(a.dealer||'')}"></div><div><label for="f_leg">Legends dealer, if different</label><input id="f_leg" list="dl" value="${esc(a.leg_dealer||'')}"></div></div>
 <datalist id="dl">${S.deal.map(d=>`<option value="${esc(d.name)}">`).join('')}</datalist>
 <div class="row"><div><label for="f_pp">PayPal email</label><input id="f_pp" type="email" value="${esc(a.paypal||'')}"></div><div><label for="f_phone">Phone</label><input id="f_phone" type="tel" value="${esc(a.phone||'')}"></div></div>
 <div class="row"><div><label for="f_loc">Town</label><input id="f_loc" value="${esc(a.location||'')}"></div><div><label for="f_staff">J&amp;J staff (no rebates or payouts)</label><select id="f_staff"><option value="">No, ambassador</option>${['director','rep','employee'].map(s=>`<option ${s===a.staff?'selected':''}>${s}</option>`).join('')}</select></div></div>
 <div class="row"><div><label for="f_ig">Instagram handle</label><input id="f_ig" autocapitalize="none" placeholder="@name" value="${esc(a.ig_handle?'@'+a.ig_handle:'')}"></div><div><label for="f_fb">Name on Facebook, if different</label><input id="f_fb" value="${esc(a.fb_name||'')}"></div></div>
 <div class="row"><div><label for="f_yt">YouTube handle</label><input id="f_yt" autocapitalize="none" placeholder="@channel" value="${esc(a.youtube_handle?'@'+a.youtube_handle:'')}"></div><div><label for="f_tt">TikTok handle</label><input id="f_tt" autocapitalize="none" placeholder="@name" value="${esc(a.tiktok_handle?'@'+a.tiktok_handle:'')}"></div></div>
 <label for="f_sz">Shirt size</label><select id="f_sz"><option value="">Not given yet</option>${((S.set.welcome||{}).sizes||['S','M','L','XL','2XL','3XL']).map(z=>`<option ${z===a.shirt_size?'selected':''}>${esc(z)}</option>`).join('')}</select>
 <label for="f_notes">Notes (only you see these)</label><textarea id="f_notes">${esc(a.notes||'')}</textarea><p class="err" id="derr"></p>
 <div class="btns"><button class="pri" value="save">Save</button><button value="close" formnovalidate>Cancel</button></div>`,
 async()=>{const dn=$('#f_dealer').value.trim(),ln=$('#f_leg').value.trim(),dm=n=>S.deal.find(d=>d.name===n)?.dealer_id||null;
  const o={name:$('#f_name').value.trim(),email:$('#f_email').value.trim().toLowerCase(),teams:[...document.querySelectorAll('.f_team:checked')].map(x=>x.value),path:$('#f_path').value,status:$('#f_status').value,
   dealer:dn||null,dealer_id:dn?(dm(dn)||(dn===a.dealer?a.dealer_id:null)):null,leg_dealer:ln||null,leg_dealer_id:ln?(dm(ln)||(ln===a.leg_dealer?a.leg_dealer_id:null)):null,
   paypal:$('#f_pp').value.trim()||null,phone:$('#f_phone').value.trim()||null,location:$('#f_loc').value.trim()||null,staff:$('#f_staff').value||null,ig_handle:hdl('#f_ig'),fb_name:$('#f_fb').value.trim()||null,youtube_handle:hdl('#f_yt'),tiktok_handle:hdl('#f_tt'),notes:$('#f_notes').value.trim()||null,shirt_size:$('#f_sz').value||null,updated_at:new Date().toISOString()};
  if(!o.name||!o.email)throw new Error('Name and email are required.');if(!o.teams.length)throw new Error('Pick at least one team.');
  if(a.id)await run(sb.from('ambassadors').update(o).eq('id',a.id));else await run(sb.from('ambassadors').insert({id:'a'+Date.now().toString(36),joined:new Date().toISOString().slice(0,10),rebate_points:S.set.rebate_points,rebate_rate:S.set.rebate_rate,...o}));
  toast('Saved');return true})}

// ---------- Dealers ----------
function dealers(){const by={};S.amb.filter(a=>a.status==='active').forEach(a=>{[[a.dealer_id,'backwoods'],[a.leg_dealer_id||a.dealer_id,'legends']].forEach(([d,t])=>{if(d&&(a.teams||[]).includes(t)){(by[d]=by[d]||new Set()).add(a.id)}})});
 const cur=d=>team==='backwoods'?d.bw_12:team==='legends'?d.lg_12:Number(d.bw_12)+Number(d.lg_12),pri=d=>team==='backwoods'?d.bw_prior:team==='legends'?d.lg_prior:Number(d.bw_prior)+Number(d.lg_prior);
 const D=S.deal.filter(d=>by[d.dealer_id]).sort((x,y)=>cur(y)-cur(x));const upd=S.deal.reduce((m,d)=>d.updated_at>m?d.updated_at:m,'');
 const tc=D.reduce((t,d)=>t+Number(cur(d)),0),tp=D.reduce((t,d)=>t+Number(pri(d)),0);
 const ch=(c,p)=>p>0?Math.round((c-p)/p*100):null,chS=v=>v==null?'<span class="mute">new</span>':`<span class="${v>=0?'up':'down'}">${v>=0?'+':''}${v}%</span>`;
 main.innerHTML=`<h1>Dealers</h1><p class="mute">${team?TEAMS[team]:'Backwoods + Legends'} sales at dealers with an ambassador, last 12 months vs the 12 before. From NetSuite${upd?', updated '+fmtD(upd):''}.</p>
 ${D.length?`<div class="kpis"><div class="kpi"><b>${fmt$0(tc)}</b><span>last 12 months</span></div><div class="kpi"><b>${chS(ch(tc,tp))}</b><span>vs prior 12 (${fmt$0(tp)})</span></div><div class="kpi"><b>${D.length}</b><span>dealers with ambassadors</span></div></div>
 <div class="tblwrap"><table><thead><tr><th>Dealer</th><th>Ambassadors</th><th class="num">Last 12 mo</th><th class="num">Prior 12</th><th class="num">Change</th></tr></thead><tbody>${D.map(d=>`<tr><td><b>${esc(d.name)}</b></td><td>${[...by[d.dealer_id]].map(id=>esc(amb(id).name)).join(', ')}</td><td class="num">${fmt$0(cur(d))}</td><td class="num">${fmt$0(pri(d))}</td><td class="num">${chS(ch(cur(d),pri(d)))}</td></tr>`).join('')}</tbody></table></div>`:'<div class="card mute">Dealer sales haven\'t been loaded yet. They copy over from NetSuite each night.</div>'}`}


// ---------- Social (auto-credit comments) ----------
const PLAT={instagram:'Instagram',facebook:'Facebook',youtube:'YouTube',tiktok:'TikTok'};
const ST={credited:['approved','credited'],unmatched:['pending','who is this?'],duplicate:['','2nd comment on post'],over_limit:['rejected','over task limit'],no_task:['rejected','no task for this'],ignored:['','ignored'],new:['pending','new']};
const redirectUri=()=>location.origin+location.pathname;
async function fn(name,body){const r=await sb.functions.invoke(name,{body});if(r.error){let m=r.error.message;try{m=(await r.error.context.json()).error||m}catch(_){}throw new Error(m)}if(r.data?.error)throw new Error(r.data.error);return r.data}
async function social(){main.innerHTML='<h1>Social</h1><p class="mute">Loading…</p>';
 let acc=[],E=[];try{[acc,E]=await Promise.all([run(sb.rpc('social_accounts_list')),run(sb.from('social_engagements').select('*').gte('at',new Date(Date.now()-14*864e5).toISOString()).order('at',{ascending:false}).limit(500))])}catch(err){main.innerHTML=`<h1>Social</h1><div class="card err">${esc(errMsg(err))}</div>`;return}
 const tm=x=>!team||x.brand===team;acc=acc.filter(tm);E=E.filter(tm);
 const owner=S.admins.find(d=>d.email===myEmail)?.role==='owner';
 const un=E.filter(e=>e.status==='unmatched'&&(e.author_handle||e.author_name)),hidden=E.filter(e=>e.status==='unmatched'&&!e.author_handle&&!e.author_name).length,cr=E.filter(e=>e.status==='credited');
 const pend=acc.filter(a=>a.pending_request),reqs=[...new Set(pend.map(a=>a.pending_request))];
 const appId=S.set.meta_app_id;
 const who=e=>e.platform==='facebook'?esc(e.author_name||'Facebook user'):'@'+esc(e.author_handle||'');
 const opts=S.amb.filter(a=>a.status==='active').filter(inTeam).map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
 const isOpen=k=>localStorage.getItem('soc_'+k)==='1';
 const asker=a=>esc(S.admins.find(d=>d.email===(a.requested_by||'').toLowerCase())?.name||a.requested_by||'a director');
 const accState=a=>a.pending_request?`<span class="pill pending">waiting for approval</span>`:a.active?`<button class="sm bad" data-off="${esc(a.id)}">Turn off</button>`:a.has_token?`<button class="sm" data-on="${esc(a.id)}">${owner?'Turn on':'Ask to turn on'}</button>`:'<small class="mute">Connect again to use</small>';
 const recent=E.filter(e=>e.status!=='unmatched').slice(0,80);
 main.innerHTML=`<div class="row"><h1>Social</h1><button class="auto" id="sync">Check for new comments now</button></div>
 <p class="mute">Comments ambassadors leave on ${team?TEAMS[team]:'Backwoods and Legends'} posts are checked every 15 minutes and credited to the matching comment task automatically. Likes aren't counted, because no platform shows who liked a post.</p>
 <div class="kpis"><div class="kpi"><b>${fmtN(cr.length)}</b><span>comments credited, last 14 days</span></div><div class="kpi"><b>${fmtN(cr.reduce((t,e)=>t+(S.subs.find(s=>s.id===e.submission_id)?.points||0),0))}</b><span>points from comments</span></div><div class="kpi"><b>${fmtN(un.length)}</b><span>commenters to identify</span></div></div>
 ${reqs.length?`<div class="card"><h2 style="margin-top:0">${owner?'Waiting for your approval':'Waiting for Trent'}</h2>${reqs.map(r=>{const l=pend.filter(a=>a.pending_request===r);return `<div class="row" style="align-items:center"><div>${asker(l[0])} asked to turn on ${l.map(a=>`<b>${PLAT[a.platform]} ${esc(a.name||'')}</b> (${TEAMS[a.brand]||esc(a.brand)})`).join(', ')}<br><small class="mute">${new Date(l[0].requested_at).toLocaleString()}</small></div>${owner?`<div class="auto"><button class="sm pri" data-appr="${esc(r)}">Approve</button> <button class="sm" data-decl="${esc(r)}">Decline</button></div>`:''}</div>`}).join('')}${owner?'':'<p class="mute">Trent got an email. These accounts stay off until he approves.</p>'}</div>`:''}
 <h2>Who is this?</h2><p class="mute">Comments from people we couldn't match. Pick the ambassador once and their future comments match on their own.${hidden?` ${hidden} more Facebook comment(s) came without a name, because Facebook hides commenters' names until our Meta app is approved.`:''}</p>
 ${un.length?`<ul class="feed card">${un.map(e=>`<li><span><b>${who(e)}</b> on ${PLAT[e.platform]} · ${fmtD(e.at)}<br><small class="mute">"${esc((e.text||'').slice(0,120))}"${e.post_url?` · <a href="${esc(e.post_url)}" target="_blank" rel="noopener">post</a>`:''}</small></span>
  <span><select data-link="${esc(e.id)}" aria-label="Ambassador"><option value="">Not an ambassador</option>${opts}</select> <button class="sm" data-ign="${esc(e.id)}">Ignore</button></span></li>`).join('')}</ul>`:'<div class="card mute">Nobody to identify.</div>'}
 <details class="fold" data-k="recent" ${isOpen('recent')?'open':''}><summary><h2>Recent comments <small class="mute">(${recent.length})</small></h2></summary><ul class="feed card">${recent.map(e=>`<li><span><b>${e.ambassador_id?esc(amb(e.ambassador_id).name):who(e)}</b> on ${PLAT[e.platform]} · ${fmtD(e.at)}<br><small class="mute">"${esc((e.text||'').slice(0,120))}"${e.status_note?' · '+esc(e.status_note):''}</small></span><span class="pill ${ST[e.status]?.[0]||''}">${ST[e.status]?.[1]||esc(e.status)}</span></li>`).join('')||'<li class="mute">No comments yet.</li>'}</ul></details>
 <details class="fold" data-k="acc" ${isOpen('acc')?'open':''}><summary><h2>Connected accounts <small class="mute">(${acc.filter(a=>a.active).length} on)</small></h2></summary><div class="card">
 ${owner?'':'<p class="mute" style="margin-top:0">Turning an account on needs Trent\'s approval. He gets an email and it stays off until he approves.</p>'}
 ${acc.length?`<ul class="feed">${acc.map(a=>`<li><span><b>${PLAT[a.platform]}</b> · ${esc(a.name||'')}<br><small class="mute">${a.active?(a.last_sync?'Checked '+new Date(a.last_sync).toLocaleString():'Not checked yet'):'Off'}${a.last_error?` · <span class="err">${esc(a.last_error)}</span>`:''}</small></span>
  <span><select data-brand="${esc(a.id)}" aria-label="Brand">${Object.entries(TEAMS).map(([k,v])=>`<option value="${k}" ${a.brand===k?'selected':''}>${v}</option>`).join('')}</select> ${accState(a)}</span></li>`).join('')}</ul>`:'<p class="mute">Nothing connected yet.</p>'}
 <div class="btns">${appId?'<button class="pri" id="fbc">Connect Facebook &amp; Instagram</button>':'<span class="mute">Facebook &amp; Instagram: waiting on the Meta app setup.</span>'}</div>
 <form id="ytf" class="row"><div><label for="yt_h">YouTube channel handle</label><input id="yt_h" placeholder="@backwoods" required></div><div><label for="yt_b">Brand</label><select id="yt_b">${Object.entries(TEAMS).map(([k,v])=>`<option value="${k}" ${team===k?'selected':''}>${v}</option>`).join('')}</select></div><div class="auto" style="align-self:end"><button>Add YouTube</button></div></form></div></details>`;
 const again=async()=>{await loadAll();render()};
 main.querySelectorAll('details.fold').forEach(d=>d.ontoggle=()=>localStorage.setItem('soc_'+d.dataset.k,d.open?'1':'0'));
 $('#sync').onclick=async e=>{e.target.disabled=true;e.target.textContent='Checking…';try{const r=await fn('social-sync',{});const bad=(r.accounts||[]).filter(a=>a.error);toast(bad.length?bad.length+' account(s) had a problem':`Done. ${r.credited||0} new credit(s).`,!!bad.length);await again()}catch(err){toast(errMsg(err),true);e.target.disabled=false}};
 $('#fbc')&&($('#fbc').onclick=()=>{const st=crypto.randomUUID();sessionStorage.setItem('fb_state',st);
  location.href='https://www.facebook.com/v24.0/dialog/oauth?'+new URLSearchParams({client_id:appId,redirect_uri:redirectUri(),state:st,response_type:'code',
   ...(S.set.meta_config_id?{config_id:S.set.meta_config_id,override_default_response_type:'true'}:{scope:'pages_show_list,pages_read_engagement,pages_read_user_content,business_management,instagram_basic,instagram_manage_comments'})})});
 $('#ytf').onsubmit=async e=>{e.preventDefault();try{const r=await fn('social-connect',{action:'add_youtube',handle:$('#yt_h').value,brand:$('#yt_b').value});toast(r.connected?.[0]?.pending?'YouTube channel added. It turns on once Trent approves.':'YouTube channel added');social()}catch(err){toast(errMsg(err),true)}};
 main.querySelectorAll('[data-brand]').forEach(x=>x.onchange=async()=>{try{await fn('social-connect',{action:'set_brand',id:x.dataset.brand,brand:x.value});toast('Saved')}catch(err){toast(errMsg(err),true)}});
 main.querySelectorAll('[data-off]').forEach(x=>x.onclick=async()=>{if(!confirm('Stop checking this account? You can reconnect it later.'))return;try{await fn('social-connect',{action:'disconnect',id:x.dataset.off});social()}catch(err){toast(errMsg(err),true)}});
 main.querySelectorAll('[data-on]').forEach(x=>x.onclick=async()=>{try{const r=await fn('social-connect',{action:'enable',id:x.dataset.on});toast(r.pending?'Sent to Trent for approval':'Turned on');social()}catch(err){toast(errMsg(err),true)}});
 main.querySelectorAll('[data-appr],[data-decl]').forEach(x=>x.onclick=async()=>{const ok=!!x.dataset.appr;try{const r=await run(sb.rpc('decide_social_request',{rid:x.dataset.appr||x.dataset.decl,ok}));toast(r.already?'Already decided':ok?'Approved and turned on':'Declined');social()}catch(err){toast(errMsg(err),true)}});
 main.querySelectorAll('[data-link]').forEach(x=>x.onchange=async()=>{if(!x.value)return;try{const n=await run(sb.rpc('link_social',{eid:x.dataset.link,amb:x.value}));toast(`Linked to ${amb(x.value).name}. ${n||0} comment(s) credited.`);await again()}catch(err){toast(errMsg(err),true)}});
 main.querySelectorAll('[data-ign]').forEach(x=>x.onclick=async()=>{try{await run(sb.rpc('ignore_social',{eid:x.dataset.ign}));social()}catch(err){toast(errMsg(err),true)}})}
// Back from Facebook's "Connect" screen
async function finishFacebook(){const u=new URL(location.href),code=u.searchParams.get('code'),st=u.searchParams.get('state'),er=u.searchParams.get('error_description');
 if(!code&&!er)return;history.replaceState(null,'',redirectUri());tab='social';
 if(er)return toast('Facebook: '+er,true);
 if(st!==sessionStorage.getItem('fb_state'))return toast('That Facebook sign-in expired. Try Connect again.',true);
 try{const r=await fn('social-connect',{action:'exchange',code,redirect_uri:redirectUri()});const on=r.connected.filter(c=>c.active),pe=r.connected.filter(c=>c.pending);
  toast(`Connected ${on.map(c=>PLAT[c.platform]+' '+c.name).join(', ')||'no new Backwoods or Legends pages'}${pe.length?`. Sent ${pe.length} to Trent for approval.`:''}`)}catch(err){toast(errMsg(err),true)}}

// ---------- Welcome Kits ----------
// Shirt + hat of their choice + window decal + koozie for members who finish probation.
const KST={eligible:['Needs to pick','pending'],chosen:['Ready to ship','pending'],shipped:['Shipped','approved'],received:['Received','approved'],skipped:['Skipped','rejected']};
let kitF='open';
const hatSrc=h=>h?.photo_path?/^https:\/\//.test(h.photo_path)?h.photo_path:C.supabaseUrl+'/storage/v1/object/public/kit/'+h.photo_path.split('/').map(encodeURIComponent).join('/'):'';
const shipTo=k=>[k.ship_name,k.ship_line1,k.ship_line2,[k.ship_city,k.ship_state].filter(Boolean).join(', ')+(k.ship_zip?' '+k.ship_zip:'')].filter(Boolean);
function kits(){const W=S.set.welcome||{},K=S.kits.filter(k=>!team||k.team===team),cnt=st=>K.filter(k=>k.status===st).length;
 const show=K.filter(k=>kitF==='all'||(kitF==='open'?['eligible','chosen','shipped'].includes(k.status):k.status===kitF)).sort((a,b)=>Object.keys(KST).indexOf(a.status)-Object.keys(KST).indexOf(b.status)||amb(a.ambassador_id).name.localeCompare(amb(b.ambassador_id).name));
 const H=S.hats.filter(h=>!team||!h.team||h.team===team),hatCount={};S.kits.forEach(k=>{if(k.hat_id&&k.status!=='skipped')hatCount[k.hat_id]=(hatCount[k.hat_id]||0)+1});
 main.innerHTML=`<div class="row"><h1>Welcome Kits</h1><button class="pri auto" id="kadd">Add members</button></div>
 <p class="mute">A ${team?TEAMS[team]+' ':''}Field Team shirt, a hat they pick, a window decal and a koozie. New members qualify after ${fmtN(W.days??90)} days on the team, ${fmtN(W.points??0)} lifetime points${W.intro?' and an approved intro post in the Facebook group':''}. They pick a hat and size in their app; you ship it and mark it here.</p>
 <div class="kpis">${[['eligible','need to pick'],['chosen','ready to ship'],['shipped','on the way'],['received','received']].map(([k,l])=>`<button class="kpi kf" data-kf="${k}" aria-pressed="${kitF===k}"><b>${fmtN(cnt(k))}</b><span>${l}</span></button>`).join('')}</div>
 <div class="row"><label class="auto" for="kfs" style="margin:0">Show</label><select id="kfs" style="max-width:220px">${[['open','Not received yet'],['all','Everyone'],...Object.entries(KST).map(([k,v])=>[k,v[0]])].map(([k,v])=>`<option value="${k}" ${kitF===k?'selected':''}>${v}</option>`).join('')}</select>${cnt('chosen')?'<button class="auto" id="kcsv">Download packing list</button>':''}</div><p></p>
 ${show.length?`<div class="tblwrap"><table><thead><tr><th>Member</th><th>Team</th><th>Status</th><th>Hat</th><th>Shirt</th><th>Ship to</th><th>Since</th></tr></thead><tbody>${show.map(k=>{const a=amb(k.ambassador_id),[l,c]=KST[k.status];return`<tr class="click" data-k="${esc(k.ambassador_id)}"><td><b>${esc(a.name)}</b>${k.source==='legacy'?' <small class="mute">· existing member</small>':''}<br><small class="mute">${esc(dealerOf(a)||'')}</small></td><td>${TEAMS[k.team]}</td><td><span class="pill ${c}">${l}</span></td><td>${esc(k.hat_name||'')}</td><td>${esc(k.shirt_size||'')}</td><td>${k.ship_city?esc(k.ship_city+', '+(k.ship_state||'')):''}</td><td>${fmtD(k.shipped_at&&k.status!=='chosen'?(k.received_at||k.shipped_at):(k.chosen_at||k.eligible_at))}</td></tr>`}).join('')}</tbody></table></div>`:`<div class="card mute">${S.kits.length?'Nobody in this list.':'No welcome kits yet. New members show up here on their own when they finish probation. Use Add members for the current roster.'}</div>`}
 ${shirtOrder(W)}
 <h2>Hat choices</h2><p class="mute">Members pick from these in their app. Add a clear photo of each hat. Hide one when it runs out.</p>
 <div class="hatgrid">${H.map(h=>`<button class="hatc ${h.active?'':'off'}" data-h="${esc(h.id)}">${hatSrc(h)?`<img src="${esc(hatSrc(h))}" alt="">`:'<span class="nohat">No photo</span>'}<b>${esc(h.name)}</b><small class="mute">${h.team?TEAMS[h.team]:'Both teams'}${h.active?'':' · hidden'} · ${fmtN(hatCount[h.id]||0)} picked</small></button>`).join('')}<button class="hatc add" id="hadd"><span class="nohat">+</span><b>Add a hat</b></button></div>
 <form class="card" id="wrf"><h2 style="margin-top:0">Probation rule</h2><p class="mute">New members get their package once they meet all of these. Set a number to 0 to skip it.</p>
 <div class="row"><div><label for="w_d">Days on the team</label><input id="w_d" type="number" min="0" step="1" value="${W.days??90}"></div><div><label for="w_p">Lifetime points</label><input id="w_p" type="number" min="0" step="100" value="${W.points??0}"></div><div><label for="w_s">Count members who joined on or after</label><input id="w_s" type="date" value="${esc(W.since||'')}"></div></div>
 <label for="w_z">Shirt sizes, in order</label><input id="w_z" value="${esc((W.sizes||['S','M','L','XL','2XL','3XL']).join(', '))}">
 <label class="chk"><input type="checkbox" id="w_in" ${W.intro?'checked':''}> Also require an approved intro post in the Facebook group (the task "Introduce yourself in the Field Staff Facebook group")</label><br>
 <label class="chk"><input type="checkbox" id="w_a" ${W.auto===false?'':'checked'}> Add members automatically when they finish probation</label><br>
 <label class="chk"><input type="checkbox" id="w_pre" ${W.show_prelaunch===false?'':'checked'}> Let members pick their hat while the app is still sign-up only</label><p></p>
 <button class="pri" style="width:auto">Save rule</button></form>`;
 $('#kfs').onchange=e=>{kitF=e.target.value;kits()};main.querySelectorAll('[data-kf]').forEach(b=>b.onclick=()=>{kitF=kitF===b.dataset.kf?'open':b.dataset.kf;kits()});
 main.querySelectorAll('[data-k]').forEach(r=>r.onclick=()=>kitDetail(r.dataset.k));
 main.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>hatForm(S.hats.find(h=>h.id===b.dataset.h)));$('#hadd').onclick=()=>hatForm();$('#kadd').onclick=kitAdd;
 bindShirtOrder(W);
 $('#kcsv')&&($('#kcsv').onclick=()=>{const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const rows=K.filter(k=>k.status==='chosen'),csv=[['Name','Team','Hat','Shirt size','Address 1','Address 2','City','State','ZIP','Phone','Email'],...rows.map(k=>[k.ship_name,TEAMS[k.team],k.hat_name,k.shirt_size,k.ship_line1,k.ship_line2,k.ship_city,k.ship_state,k.ship_zip,k.ship_phone,amb(k.ambassador_id).email])].map(r=>r.map(q).join(',')).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='welcome-kits-to-ship-'+new Date().toISOString().slice(0,10)+'.csv';a.click()});
 $('#wrf').onsubmit=async e=>{e.preventDefault();const sizes=$('#w_z').value.split(/[,\s]+/).map(x=>x.trim().toUpperCase()).filter(Boolean);if(!sizes.length)return toast('Add at least one shirt size.',true);
  const w={...W,days:Math.max(0,parseInt($('#w_d').value,10)||0),points:Math.max(0,parseInt($('#w_p').value,10)||0),since:$('#w_s').value||null,sizes,auto:$('#w_a').checked,intro:$('#w_in').checked,show_prelaunch:$('#w_pre').checked};
  try{await run(sb.from('settings').update({welcome:w}).eq('id',1));await run(sb.rpc('welcome_refresh'));toast('Rule saved');await loadAll();render()}catch(err){toast(errMsg(err),true)}}}
// Custom shirts are ordered in one run: count every active member's size (not only eligible ones), plus a cushion.
const shirtTeam=a=>(a.teams||[]).includes('backwoods')?'backwoods':'legends';
function shirtRows(W){const Z=W.sizes||['S','M','L','XL','2XL','3XL'],A=S.amb.filter(a=>a.status==='active'&&!a.staff&&(a.teams||[]).length&&(!team||shirtTeam(a)===team));
 const T=(team?[team]:['backwoods','legends']).map(t=>{const m=A.filter(a=>shirtTeam(a)===t),c=Z.map(z=>m.filter(a=>a.shirt_size===z).length);return{t,c,miss:m.filter(a=>!a.shirt_size)}});return{Z,T,A}}
const pad=n=>Math.ceil(n*1.1);
function shirtOrder(W){const {Z,T,A}=shirtRows(W),have=A.filter(a=>a.shirt_size).length;
 return`<div class="card"><h2 style="margin-top:0">Shirt order</h2><p class="mute">Members add their size in the app (it's on the sign-up screen now). ${fmtN(have)} of ${fmtN(A.length)} active members have sent one. Order the "with 10% extra" row so there are spares for new members.</p>
 <div class="tblwrap"><table><thead><tr><th>Team</th>${Z.map(z=>`<th class="num">${esc(z)}</th>`).join('')}<th class="num">Total</th><th class="num">No size yet</th></tr></thead><tbody>${T.map(r=>`<tr><td><b>${TEAMS[r.t]}</b></td>${r.c.map(n=>`<td class="num">${fmtN(n)}</td>`).join('')}<td class="num"><b>${fmtN(r.c.reduce((x,y)=>x+y,0))}</b></td><td class="num">${fmtN(r.miss.length)}</td></tr><tr><td><small class="mute">${TEAMS[r.t]} with 10% extra</small></td>${r.c.map(n=>`<td class="num"><small>${fmtN(pad(n))}</small></td>`).join('')}<td class="num"><small><b>${fmtN(r.c.reduce((x,y)=>x+pad(y),0))}</b></small></td><td></td></tr>`).join('')}</tbody></table></div><p></p>
 <div class="btns"><button id="socsv">Download shirt order</button>${T.some(r=>r.miss.length)?'<button id="somiss">Copy emails of members with no size</button>':''}</div></div>`}
function bindShirtOrder(W){const {Z,T}=shirtRows(W);
 $('#socsv').onclick=()=>{const csv=[['Team','Size','Members','Order (with 10% extra)'],...T.flatMap(r=>Z.map((z,i)=>[TEAMS[r.t]+' Field Team',z,r.c[i],pad(r.c[i])])),[],['Team','No size yet'],...T.map(r=>[TEAMS[r.t],r.miss.map(a=>a.name).join('; ')])].map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='field-team-shirt-order-'+new Date().toISOString().slice(0,10)+'.csv';a.click()};
 $('#somiss')&&($('#somiss').onclick=()=>navigator.clipboard.writeText(T.flatMap(r=>r.miss.map(a=>a.email)).join(', ')).then(()=>toast('Emails copied')))}
function kitDetail(id){const k=S.kits.find(x=>x.ambassador_id===id),a=amb(id),[l,c]=KST[k.status],addr=shipTo(k);
 dialogOpen(`<h2>${esc(a.name)}</h2><p class="mute">${TEAMS[k.team]} · ${esc(a.email)}${a.phone?' · '+esc(a.phone):''} · <span class="pill ${c}">${l}</span></p>
 ${k.hat_name||k.shirt_size?`<p><b>${esc(k.hat_name||'No hat yet')}</b> · shirt <b>${esc(k.shirt_size||'?')}</b></p>`:'<p class="mute">They haven\'t picked a hat and size yet. They see a "Claim your welcome package" card in their app.</p>'}
 ${addr.length?`<div class="card" style="margin:0 0 10px"><small class="mute">Ship to</small><br>${addr.map(esc).join('<br>')}${k.ship_phone?'<br>'+esc(k.ship_phone):''}<p></p><button type="button" class="sm" id="kcopy">Copy address</button></div>`:''}
 <div class="row"><div><label for="k_tr">Tracking number</label><input id="k_tr" value="${esc(k.tracking||'')}" placeholder="1Z… or USPS number"></div><div><label for="k_st">Status</label><select id="k_st">${Object.entries(KST).map(([v,[t]])=>`<option value="${v}" ${v===k.status?'selected':''}>${t}</option>`).join('')}</select></div></div>
 <label for="k_n">Notes (only you see these)</label><textarea id="k_n">${esc(k.notes||'')}</textarea>
 <p class="mute"><small>Added ${fmtD(k.eligible_at)}${k.source==='legacy'?' (existing member)':''}${k.chosen_at?' · picked '+fmtD(k.chosen_at):''}${k.shipped_at?' · shipped '+fmtD(k.shipped_at):''}${k.received_at?' · received '+fmtD(k.received_at):''}</small></p><p class="err" id="derr"></p>
 <div class="btns">${k.status==='chosen'?'<button class="pri" value="ship">Mark shipped</button>':''}${k.status==='shipped'?'<button class="pri" value="got">Mark received</button>':''}<button ${['chosen','shipped'].includes(k.status)?'':'class="pri"'} value="save">Save</button><button value="close" formnovalidate>Close</button>${k.status==='eligible'||k.status==='skipped'?'<button class="bad" value="del" formnovalidate>Remove from list</button>':''}</div>`,
 async v=>{if(v==='del'){if(!confirm('Take '+a.name+' off the welcome kit list?'))return false;await run(sb.from('welcome_kits').delete().eq('ambassador_id',id));return true}
  let st=v==='ship'?'shipped':v==='got'?'received':$('#k_st').value;const now=new Date().toISOString(),o={tracking:$('#k_tr').value.trim()||null,notes:$('#k_n').value.trim()||null,status:st,updated_at:now};
  if(st==='shipped'&&!k.shipped_at)o.shipped_at=now;if(st==='received'&&!k.received_at){o.received_at=now;if(!k.shipped_at)o.shipped_at=now}
  if(['chosen','shipped','received'].includes(st)&&!k.hat_name&&!confirm(a.name+" hasn't picked a hat and size yet. Save anyway?"))return false;
  await run(sb.from('welcome_kits').update(o).eq('ambassador_id',id));toast('Saved');return true});
 $('#kcopy')&&($('#kcopy').onclick=()=>{navigator.clipboard.writeText(addr.join('\n')).then(()=>toast('Address copied'))})}
function kitAdd(){const have=new Set(S.kits.map(k=>k.ambassador_id)),last={};S.subs.forEach(s=>{if(!last[s.ambassador_id]||s.created_at>last[s.ambassador_id])last[s.ambassador_id]=s.created_at});
 const A=S.amb.filter(a=>a.status==='active'&&!have.has(a.id)&&inTeam(a)).sort((x,y)=>(y.lifetime_points||0)-(x.lifetime_points||0));
 dialogOpen(`<h2>Add members</h2><p class="mute">For members who joined before the welcome package started. Tick who has earned one; they'll see a "Claim your welcome package" card in their app. Sorted by lifetime points.</p>
 ${A.length?`<div class="btns"><button type="button" class="sm" id="ka_act">Tick everyone active in the last 120 days</button><button type="button" class="sm" id="ka_none">Clear</button></div><p></p>
 <ul class="feed kalist">${A.map(a=>`<li><label class="chk" style="margin:0;flex:1"><input type="checkbox" class="ka" value="${esc(a.id)}" data-act="${last[a.id]?1:''}"> <span><b>${esc(a.name)}</b>${a.staff?` <span class="pill">${esc(a.staff)}</span>`:''}<br><small class="mute">${(a.teams||[]).map(t=>TEAMS[t]).join(' + ')} · ${fmtN(a.lifetime_points)} lifetime${a.joined?' · joined '+fmtD(a.joined):''}${last[a.id]?' · active '+fmtD(last[a.id]):''}</small></span></label></li>`).join('')}</ul>`:'<p>Everyone on the roster is already on the list.</p>'}
 <p class="err" id="derr"></p><div class="btns">${A.length?'<button class="pri" value="add">Add ticked members</button>':''}<button value="close" formnovalidate>Close</button></div>`,
 async()=>{const ids=[...document.querySelectorAll('.ka:checked')].map(x=>x.value);if(!ids.length)throw new Error('Tick at least one member.');
  const rows=ids.map(id=>{const a=amb(id);return{ambassador_id:id,team:team&&(a.teams||[]).includes(team)?team:(a.teams||[]).includes('backwoods')?'backwoods':'legends',source:'legacy'}});
  await run(sb.from('welcome_kits').insert(rows));toast(ids.length+' added');return true});
 $('#ka_act')&&($('#ka_act').onclick=()=>document.querySelectorAll('.ka').forEach(c=>{if(c.dataset.act)c.checked=true}));$('#ka_none')&&($('#ka_none').onclick=()=>document.querySelectorAll('.ka').forEach(c=>c.checked=false))}
function hatForm(h){h=h||{active:true,team:team||null,sort:(S.hats.length+1)*10};let file=null;
 dialogOpen(`<h2>${h.id?'Edit hat':'Add a hat'}</h2>
 <label for="h_nm">Hat name</label><input id="h_nm" required value="${esc(h.name||'')}" placeholder="Tan rope cap">
 <div class="row"><div><label for="h_tm">Team</label><select id="h_tm"><option value="">Both teams</option>${Object.entries(TEAMS).map(([k,v])=>`<option value="${k}" ${h.team===k?'selected':''}>${v} only</option>`).join('')}</select></div><div><label for="h_so">Order in the list</label><input id="h_so" type="number" step="1" value="${h.sort??0}"></div></div>
 <label for="h_ph">Photo${h.photo_path?' (pick one to replace it)':''}</label><input id="h_ph" type="file" accept="image/*"><img id="h_pv" class="thumb" ${hatSrc(h)?`src="${esc(hatSrc(h))}"`:'hidden'} alt="">
 <label class="chk"><input type="checkbox" id="h_ac" ${h.active?'checked':''}> Show this hat to members</label><p class="err" id="derr"></p>
 <div class="btns"><button class="pri" value="save">Save</button><button value="close" formnovalidate>Cancel</button>${h.id&&!S.kits.some(k=>k.hat_id===h.id)?'<button class="bad" value="del" formnovalidate>Delete</button>':''}</div>`,
 async v=>{if(v==='del'){if(!confirm('Delete this hat?'))return false;await run(sb.from('welcome_hats').delete().eq('id',h.id));return true}
  const o={name:$('#h_nm').value.trim(),team:$('#h_tm').value||null,sort:parseInt($('#h_so').value,10)||0,active:$('#h_ac').checked};if(!o.name)throw new Error('Give the hat a name.');
  if(file){const b=await squareJpeg(file,900),path='hats/'+Date.now()+'.jpg';await run(sb.storage.from('kit').upload(path,b,{contentType:'image/jpeg'}));o.photo_path=path}
  if(h.id)await run(sb.from('welcome_hats').update(o).eq('id',h.id));else await run(sb.from('welcome_hats').insert(o));toast('Hat saved');return true});
 $('#h_ph').onchange=e=>{file=e.target.files[0]||null;const im=$('#h_pv');if(file){im.src=URL.createObjectURL(file);im.hidden=false}}}
// Hat photos: center-crop to a square and shrink so the picker loads fast on phones.
async function squareJpeg(f,n){try{const bmp=await createImageBitmap(f),s=Math.min(bmp.width,bmp.height),z=Math.min(n,s),c=document.createElement('canvas');c.width=c.height=z;
 c.getContext('2d').drawImage(bmp,(bmp.width-s)/2,(bmp.height-s)/2,s,s,0,0,z,z);return await new Promise(r=>c.toBlob(r,'image/jpeg',.86))}catch(e){throw new Error('Could not use that photo. Try a JPG or PNG.')}}

// ---------- Settings ----------
function settings(){main.innerHTML=`<h1>Settings</h1>
 <form class="card" id="rr"><h2 style="margin-top:0">Rebate rule</h2><p class="mute">Ambassadors who reach the points can send a receipt from their dealer. You approve a percentage of the branded items and pay it by PayPal.</p>
 <div class="row"><div><label for="r_p">Points needed</label><input id="r_p" type="number" min="0" step="100" value="${S.set.rebate_points}"></div><div><label for="r_r">Rebate %</label><input id="r_r" type="number" min="0" max="100" step="1" value="${S.set.rebate_rate}"></div></div><p></p><button class="pri" style="width:auto">Save rule</button></form>
 <form class="card" id="tierf"><h2 style="margin-top:0">Ranks</h2><p class="mute">Ambassadors earn a rank badge from their lifetime points. It shows on their app and membership card once sign-up-only mode is off. Rename a rank or change its points. Leave a name blank to drop it.</p>
 ${[0,1,2,3,4,5].map(i=>{const t=(S.set.tiers||[])[i]||{};return`<div class="row"><div><label for="tn${i}">Rank ${i+1}</label><input id="tn${i}" value="${esc(t.name||'')}" ${i?'':'required'}></div><div><label for="tm${i}">Lifetime points</label><input id="tm${i}" type="number" min="0" step="500" value="${i?esc(t.min??''):0}" ${i?'':'readonly'}></div></div>`}).join('')}
 <p></p><button class="pri" style="width:auto">Save ranks</button></form>
 <form class="card" id="vmf"><h2 style="margin-top:0">Key months for the Facebook group</h2><p class="mute">Your reminder email on the 1st and 15th always asks for a video or live in the Facebook field staff group. In the months checked here it pushes harder, because that team is in its busy season.</p>
 ${['backwoods','legends'].map(k=>`<p style="margin:10px 0 4px"><b>${k==='backwoods'?'Backwoods':'Legends'}</b></p><div class="mchk">${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m,i)=>`<label class="chk" style="display:inline-flex;margin:0 10px 6px 0"><input type="checkbox" data-vm="${k}" value="${i+1}" ${((S.set.video_months||{})[k]||[]).includes(i+1)?'checked':''}> ${m}</label>`).join('')}</div>`).join('')}
 <p></p><button class="pri" style="width:auto">Save months</button></form>
 <div class="card"><h2 style="margin-top:0">Ambassador app</h2><label class="chk"><input type="checkbox" id="pre" ${S.set.prelaunch?'checked':''}> Sign-up only (before the switch from BrandChamp)</label><p class="mute">While this is on, ambassadors who sign in only see a screen to add their social handles, with a note to keep using BrandChamp for now. Turn it off on switch-over day to open tasks, rebates and history.</p></div>
 <div class="card"><h2 style="margin-top:0">Director access</h2><p class="mute">These emails can open this page. Ambassadors use the team links instead.</p><ul class="feed">${S.admins.map(d=>`<li><span>${esc(d.name||'')}<br><small class="mute">${esc(d.email)} · ${esc(d.role)}</small></span>${d.email===myEmail?'<small class="mute">you</small>':`<button class="sm bad" data-rm="${esc(d.email)}">Remove</button>`}</li>`).join('')}</ul>
 <form id="na" class="row"><div><label for="na_n">Name</label><input id="na_n" required></div><div><label for="na_e">Email</label><input id="na_e" type="email" required></div><div class="auto" style="align-self:end"><button class="pri">Add</button></div></form></div>
 <div class="card"><h2 style="margin-top:0">Links</h2><p>Backwoods ambassadors: <a href="../backwoods/">${esc(new URL('../backwoods/',location.href).href)}</a><br>Legends ambassadors: <a href="../legends/">${esc(new URL('../legends/',location.href).href)}</a></p></div>`;
 $('#pre').onchange=async e=>{const v=e.target.checked;if(!confirm(v?'Put the ambassador app back in sign-up-only mode?':'Open the full ambassador app (tasks, rebates, history) to everyone now?')){e.target.checked=!v;return}try{await run(sb.from('settings').update({prelaunch:v}).eq('id',1));toast(v?'Sign-up only':'Ambassador app is open');await loadAll();render()}catch(err){e.target.checked=!v;toast(errMsg(err),true)}};
 $('#vmf').onsubmit=async e=>{e.preventDefault();const V={backwoods:[],legends:[]};document.querySelectorAll('[data-vm]').forEach(c=>{if(c.checked)V[c.dataset.vm].push(+c.value)});
  try{await run(sb.from('settings').update({video_months:V}).eq('id',1));toast('Months saved');await loadAll();render()}catch(err){toast(errMsg(err),true)}};
 $('#tierf').onsubmit=async e=>{e.preventDefault();const T=[];for(let i=0;i<6;i++){const n=$('#tn'+i).value.trim(),m=parseInt($('#tm'+i).value,10);if(!n)continue;if(i&&!(m>0))return toast('Give '+n+' a points number.',true);T.push({name:n,min:i?m:0})}
  T.sort((a,b)=>a.min-b.min);try{await run(sb.from('settings').update({tiers:T}).eq('id',1));toast('Ranks saved');await loadAll();render()}catch(err){toast(errMsg(err),true)}};
 $('#rr').onsubmit=async e=>{e.preventDefault();const p=parseInt($('#r_p').value,10),r=parseInt($('#r_r').value,10);if(!(p>=0&&r>=0&&r<=100))return toast('Check the numbers.',true);
  if(!confirm(`Set the rebate to ${r}% at ${fmtN(p)} points for everyone?`))return;try{await run(sb.rpc('set_rebate_rule',{pts:p,rate:r}));toast('Saved');await loadAll();render()}catch(err){toast(errMsg(err),true)}};
 $('#na').onsubmit=async e=>{e.preventDefault();try{await run(sb.from('admins').insert({name:$('#na_n').value.trim(),email:$('#na_e').value.trim().toLowerCase(),role:'director'}));toast('Added');await loadAll();render()}catch(err){toast(errMsg(err),true)}};
 main.querySelectorAll('[data-rm]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove director access for '+b.dataset.rm+'?'))return;try{await run(sb.from('admins').delete().eq('email',b.dataset.rm));await loadAll();render()}catch(err){toast(errMsg(err),true)}})}

// ---------- dialog helper ----------
function dialogOpen(html,onSave){const d=$('#dlg'),f=$('#dlgf');f.innerHTML=html;d.showModal();
 f.onsubmit=async e=>{const v=e.submitter?.value;if(v==='close'||!v){return}e.preventDefault();const btns=f.querySelectorAll('button');btns.forEach(b=>b.disabled=true);
  try{const ok=await onSave(v);if(ok!==false){d.close();await loadAll();render()}else btns.forEach(b=>b.disabled=false)}
  catch(err){btns.forEach(b=>b.disabled=false);const el=f.querySelector('#derr');if(el)el.textContent=errMsg(err);else toast(errMsg(err),true)}}}

// ---------- start ----------
async function start(){const {data:{user}}=await sb.auth.getUser();myEmail=user?.email||myEmail;
 let ok=false;try{ok=await run(sb.rpc('is_admin'))}catch(e){}
 if(!ok){hideSplash();main.innerHTML=`<div class="hero center"><h1>No director access</h1><p class="mute">${esc(myEmail)} isn't set up as a director. Ambassadors should use their team link instead.</p><p><a href="../backwoods/">Backwoods</a> · <a href="../legends/">Legends</a></p><button id="o2" style="max-width:260px">Sign out</button></div>`;$('#o2').onclick=signOut;$('#out').hidden=false;return}
 main.innerHTML='<p class="mute">Loading…</p>';try{await loadAll()}catch(e){hideSplash();main.innerHTML=`<div class="card err">Couldn't load: ${esc(errMsg(e))}</div>`;return}await finishFacebook();try{if(await run(sb.rpc('welcome_refresh')))await loadAll()}catch(e){}render()}
(async()=>{if(!C.supabaseUrl)return main.innerHTML='<div class="card err">Not configured.</div>';
 sb=window.supabase.createClient(C.supabaseUrl,C.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'fieldteam-director'}});
 const {data:{session}}=await sb.auth.getSession();myEmail=session?.user?.email||'';
 if(session){const t=+localStorage.getItem(SIGNED)||0;if(!t)localStorage.setItem(SIGNED,Date.now());else if(Date.now()-t>MAX_AGE){await sb.auth.signOut();localStorage.removeItem(SIGNED);return signIn('email','It has been 30 days, so please sign in again.')}}
 session?start():signIn('email')})();
}
