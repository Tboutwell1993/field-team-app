{
const TEAM=document.body.dataset.team, BR={backwoods:'Backwoods',legends:'Legends'}[TEAM];
const C=window.AMB_CONFIG||{}, DEMO=!C.supabaseUrl||!C.anonKey;
const $=s=>document.querySelector(s), main=$('main');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtN=v=>(Number(v)||0).toLocaleString();
const fmtD=s=>{if(!s)return'';const d=new Date(String(s).length===10?s+'T12:00':s);return isNaN(d)?esc(s):d.toLocaleDateString(undefined,{month:'short',day:'numeric'})};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
let prelaunch=false, tiers=null, kit=null, hats=[], WK={}, sb=null, me=null, missions=[], subs=[], hist=[], pays=[], tab='tasks', email='';

// ---------- data layer (Supabase, or sample data when not set up yet) ----------
const demo={me:{id:'demo',name:'Sample Ambassador',teams:[TEAM],path:'dealer',dealer:'Sample Feed & Seed',points_balance:3200,lifetime_points:12400,rebate_points:4500,rebate_rate:30,member_no:24,joined:'2023-04-20'},
 missions:[{id:'m0',title:'Comment on our latest Instagram post',points:50,type:'Social post',limit_rule:'week',limit_count:12,social_platform:'instagram',description:'Leave a real comment on any of our recent Instagram posts. Points land automatically.'},{id:'m1',title:'Share a product post on Facebook',points:100,type:'Social post',limit_rule:'week',description:'Share any '+BR+' post and screenshot it.'},{id:'m2',title:'Shelf photo at your dealer',points:500,type:'Event / store visit',limit_rule:'month',description:'Snap the '+BR+' section at your dealer. Note anything out of stock.'},{id:'m3',title:'Field video using our product',points:1500,type:'Video / reel',limit_rule:'month',description:'Post a reel or video showing the product in use.'}],
 kit:{status:'eligible',team:TEAM},hats:[{id:'h1',name:'Classic mesh trucker',photo_path:''},{id:'h2',name:'Rope cap',photo_path:''},{id:'h3',name:'Flat bill snapback',photo_path:''}],
 subs:[{id:'s1',kind:'task',mission_id:'m1',status:'approved',points:100,created_at:new Date(Date.now()-864e5*3).toISOString()},{id:'s2',kind:'task',mission_id:'m2',status:'pending',created_at:new Date(Date.now()-864e5).toISOString()}],hist:[]};
async function load(){
 if(DEMO){me=demo.me;missions=demo.missions;subs=demo.subs;hist=demo.hist;kit=demo.kit;hats=demo.hats;WK={sizes:['S','M','L','XL','2XL','3XL'],show_prelaunch:true};return}
 const mid=await sb.rpc('my_ambassador_id');if(mid.error)throw mid.error;if(!mid.data){me=null;return}
 const a=await sb.from('ambassadors').select('*').eq('id',mid.data).maybeSingle();if(a.error)throw a.error;me=a.data;if(!me)return;
 const st=await sb.from('settings').select('*').limit(1).maybeSingle();prelaunch=!!st.data?.prelaunch;tiers=st.data?.tiers||null;WK=st.data?.welcome||{};
 const k=await sb.rpc('my_welcome_kit');kit=k.error||!k.data?.ambassador_id?null:k.data;
 hats=[];if(kit&&['eligible','chosen'].includes(kit.status)){const h=await sb.from('welcome_hats').select('*').eq('active',true).order('sort').order('name');hats=(h.data||[]).filter(x=>!x.team||x.team===kit.team)}
 const [m,s,h,p]=await Promise.all([sb.from('missions').select('*').order('points'),sb.from('submissions').select('*').eq('ambassador_id',me.id).order('created_at',{ascending:false}).limit(100),sb.from('history').select('*').eq('ambassador_id',me.id).order('date',{ascending:false}).limit(100),sb.from('payouts').select('*').eq('ambassador_id',me.id).order('created_at',{ascending:false}).limit(50)]);
 for(const r of [m,s,h])if(r.error)throw r.error;pays=p.error?[]:p.data;
 missions=m.data.filter(x=>(!x.teams?.length||x.teams.includes(TEAM))&&(x.id!=='welcome_gear'||kit?.status==='received'));subs=s.data;hist=h.data}
// Shrink photos before upload (long side 1600px, JPEG) so storage stays small. Falls back to the original file.
async function shrink(file){if(!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)||file.size<400e3)return file;
 try{const bmp=await createImageBitmap(file);const k=Math.min(1,1600/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));return b&&b.size<file.size?new File([b],'photo.jpg',{type:'image/jpeg'}):file}catch(e){return file}}
async function upload(file){if(DEMO)return'demo/'+file.name;file=await shrink(file);
 const {data:{user}}=await sb.auth.getUser();const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'');
 const path=user.id+'/'+Date.now()+'.'+ext;const r=await sb.storage.from('proofs').upload(path,file,{contentType:file.type||undefined});if(r.error)throw r.error;return path}
async function addSub(o){if(DEMO){subs.unshift({...o,id:'d'+Date.now(),status:'pending',created_at:new Date().toISOString()});return}
 const r=await sb.from('submissions').insert({...o,ambassador_id:me.id});if(r.error)throw r.error;await load()}

// ---------- personal + brand pieces ----------
// Hero photos: drop JPGs named <team>-<season>.jpg in /hero and list them here (see hero/README.md).
const TAGLINE={backwoods:'Settling Is Not An Option™',legends:'Fuel Your Legend™'}[TEAM];
const TAG=(c='')=>TEAM==='legends'?`<img class="tagmark ${c}" src="../icons/legends-tagline.png" alt="Fuel Your Legend™">`:`<p class="tagline ${c}">${TAGLINE}</p>`;
const HERO_PHOTOS=['backwoods-winter','backwoods-spring','backwoods-summer','backwoods-fall','legends-winter','legends-spring','legends-summer','legends-fall'];
const TIERS_DEFAULT=[{name:'Member',min:0},{name:'Bronze',min:2500},{name:'Silver',min:10000},{name:'Gold',min:25000},{name:'Black',min:75000}];
function tierOf(lp){const T=(Array.isArray(tiers)&&tiers.length?tiers:TIERS_DEFAULT).filter(t=>t&&t.name).slice().sort((a,b)=>a.min-b.min);let i=0;T.forEach((t,k)=>{if((lp||0)>=t.min)i=k});return{t:T[i],next:T[i+1],rank:i+1,of:T.length}}
const first=n=>String(n||'').trim().split(/\s+/)[0]||'there';
const initials=n=>String(n||'?').trim().split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join('').toUpperCase();
const photoUrl=()=>!me?'':DEMO?(me._photo||''):me.photo_path?C.supabaseUrl+'/storage/v1/object/public/avatars/'+me.photo_path.split('/').map(encodeURIComponent).join('/'):'';
const myDealer=()=>me&&(TEAM==='legends'&&me.leg_dealer?me.leg_dealer:me.dealer);
const memberNo=()=>(TEAM==='legends'?'LFT':'BFT')+'-'+String(me.member_no||0).padStart(4,'0');
const SEASONS={backwoods:{winter:['Late season','Keep the plots and feeders full.'],spring:['Planting season','Get the plots in the ground.'],summer:['Summer scouting','Feed them now. Hunt them this fall.'],fall:['Hunting season','Time to put in the work.']},
 legends:{winter:['Duck season','Fuel for long, cold retrieves.'],spring:['Training season','Build the dog you want this fall.'],summer:['Summer conditioning','Keep them lean and ready.'],fall:['Bird season','Fuel the work.']}};
const season=()=>{const m=new Date().getMonth();return m<2||m===11?'winter':m<5?'spring':m<8?'summer':'fall'};
const greet=()=>{const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening'};
function avatar(cls){const u=photoUrl();return`<button type="button" class="avatar ${cls||''}" aria-label="${u?'Change':'Add'} your photo">${u?`<img src="${esc(u)}" alt="">`:`<span>${esc(initials(me.name))}</span>`}<i aria-hidden="true">${u?'✎':'+'}</i></button>`}
function patch(rank){const ch=Array.from({length:Math.max(1,rank)},(_,k)=>`<path d="M30 ${58-k*9} l20 -9 l20 9" />`).join('');
 return`<svg viewBox="0 0 100 110" aria-hidden="true"><path class="pf" d="M14 8h72l8 10v46l-44 40l-44-40V18z"/><path class="ps" d="M19 14h62l6 7v41l-37 34l-37-34V21z"/><g class="pc">${ch}</g></svg>`}
function banner(){const s=season(),[title,line]=SEASONS[TEAM][s],tr=tierOf(me.lifetime_points),ph=HERO_PHOTOS.includes(TEAM+'-'+s);
 return`<section class="banner ${ph?'photo':''}" data-season="${s}" ${ph?`style="--hero:url('${new URL('../hero/'+TEAM+'-'+s+'.jpg',location.href).href}')"`:''}><div class="shade"></div>
  <p class="bn-top">${esc(title)}</p>
  <div class="bn-me">${avatar()}<div><p class="hi">${greet()}, ${esc(first(me.name))}</p><p class="sub">${BR} Field Team${myDealer()?' · '+esc(myDealer()):''}</p>
  ${prelaunch?'':`<span class="badge r${Math.min(tr.rank,5)}">${patch(tr.rank)}${esc(tr.t.name)}</span>`}</div></div><p class="bn-line">${esc(line)}</p></section>`}
function rebateCard(){if(me.staff)return'';const need=me.rebate_points||4500,bal=me.points_balance||0,p=Math.min(100,Math.round(bal/need*100)),rate=me.rebate_rate||30;
 return`<div class="card prog"><div class="prog-h"><span><b>${fmtN(bal)}</b> of ${fmtN(need)} points</span><span class="mute">${rate}% rebate</span></div>
 <div class="meter big" role="progressbar" aria-label="Progress to your rebate" aria-valuemin="0" aria-valuemax="${need}" aria-valuenow="${Math.min(bal,need)}"><i style="width:${p}%"></i></div>
 <small class="mute">${bal>=need?`You've earned your ${rate}% rebate. Send a receipt from the Rebate tab.`:`${fmtN(need-bal)} more points to your next rebate.`}</small></div>`}
function tierCard(){const tr=tierOf(me.lifetime_points),lp=me.lifetime_points||0,p=tr.next?Math.max(0,Math.min(100,Math.round((lp-tr.t.min)/(tr.next.min-tr.t.min)*100))):100;
 return`<div class="card tierc"><div class="patch r${Math.min(tr.rank,5)}">${patch(tr.rank)}</div><div class="grow"><b class="tn">${esc(tr.t.name)}</b> <small class="mute">rank ${tr.rank} of ${tr.of}</small>
 <div class="meter"><i style="width:${p}%"></i></div><small class="mute">${tr.next?fmtN(tr.next.min-lp)+' lifetime points to '+esc(tr.next.name):'Top rank. Thanks for all you do.'} · ${fmtN(lp)} lifetime</small></div></div>`}
function memberCard(){const tr=tierOf(me.lifetime_points),yr=me.joined?String(me.joined).slice(0,4):'';
 return`<div class="mcard"><div class="mc-top"><img src="../icons/${TEAM==='backwoods'?'backwoods-logo-white':'legends-logo-light'}.png" alt="${BR}"><div class="mc-r"><small>FIELD TEAM</small>${TAG('mc-tag')}</div></div>
 <div class="mc-mid">${avatar('lg')}<div><p class="mc-name">${esc(me.name)}</p><p class="mc-sub">${esc(myDealer()||'Online ambassador')}</p></div></div>
 <div class="mc-bot"><div><small>Member</small><b>${memberNo()}</b></div>${yr?`<div><small>Since</small><b>${yr}</b></div>`:''}${prelaunch?'':`<div><small>Rank</small><b>${esc(tr.t.name)}</b></div>`}</div></div>
 <p class="mute center">Show this card at ${esc(myDealer()||'your dealer')} so they know you're on the team.</p>`}
async function pickPhoto(){const i=document.createElement('input');i.type='file';i.accept='image/*';
 i.onchange=async()=>{const f=i.files[0];if(!f)return;try{const bmp=await createImageBitmap(f),s=Math.min(bmp.width,bmp.height),c=document.createElement('canvas');c.width=c.height=480;
   c.getContext('2d').drawImage(bmp,(bmp.width-s)/2,(bmp.height-s)/2,s,s,0,0,480,480);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
   if(DEMO)me._photo=URL.createObjectURL(b);else{const {data:{user}}=await sb.auth.getUser();const path=user.id+'/'+Date.now()+'.jpg';
    const r=await sb.storage.from('avatars').upload(path,b,{contentType:'image/jpeg'});if(r.error)throw r.error;const q=await sb.rpc('set_my_photo',{p:path});if(q.error)throw q.error;me.photo_path=path}
   document.querySelectorAll('.avatar').forEach(a=>{a.innerHTML=`<img src="${esc(photoUrl())}" alt=""><i aria-hidden="true">✎</i>`;a.setAttribute('aria-label','Change your photo')});document.querySelectorAll('.needphoto').forEach(x=>x.remove());$('#pherr')&&($('#pherr').textContent='')}catch(err){alert('Could not use that photo. Try a JPG or PNG. ('+(err.message||err)+')')}};i.click()}
const hasPhoto=()=>!!(DEMO?me._photo:me.photo_path);
const photoNudge=()=>hasPhoto()?'':`<div class="card needphoto"><div class="np">${avatar()}<div><b>Add your profile photo</b><p class="mute">Every Field Team member needs one. It shows on your card and in the member list. Tap the circle to add it.</p></div></div></div>`;
let dir=null,dirTeam=TEAM,dirQ='';
const pub=p=>p?C.supabaseUrl+'/storage/v1/object/public/avatars/'+p.split('/').map(encodeURIComponent).join('/'):'';
async function members(back){main.innerHTML=`<h1>Field Team</h1><p class="mute">Loading members…</p>`;
 if(!dir){if(DEMO)dir=[{id:'demo',name:me.name,teams:[TEAM],dealer:me.dealer,town:'Yazoo City',rank:'Silver',ig_handle:'sample'},{id:'x1',name:'Derek Eaves',teams:['backwoods','legends'],director:true,town:'Jackson'},{id:'x2',name:'Cole Harris',teams:['legends'],dealer:'Delta Outfitters',rank:'Bronze',tiktok_handle:'coleh'}];
  else{const r=await sb.rpc('member_directory');if(r.error){main.innerHTML=`<div class="card err">Couldn't load members: ${esc(r.error.message)}</div>`;return}dir=r.data}}
 const draw=()=>{const q=dirQ.toLowerCase();const L=dir.filter(m=>(!dirTeam||(m.teams||[]).includes(dirTeam))&&(!q||[m.name,m.dealer,m.leg_dealer,m.town].join(' ').toLowerCase().includes(q)));
  $('#mlist').innerHTML=L.map(m=>{const d=dirTeam==='legends'&&m.leg_dealer?m.leg_dealer:m.dealer,ph=m.id===me.id&&DEMO?me._photo:pub(m.photo_path);
   const so=[m.ig_handle&&`<a href="https://instagram.com/${encodeURIComponent(m.ig_handle)}" target="_blank" rel="noopener">IG @${esc(m.ig_handle)}</a>`,m.tiktok_handle&&`<a href="https://www.tiktok.com/@${encodeURIComponent(m.tiktok_handle)}" target="_blank" rel="noopener">TikTok @${esc(m.tiktok_handle)}</a>`,m.youtube_handle&&`<a href="https://www.youtube.com/@${encodeURIComponent(m.youtube_handle)}" target="_blank" rel="noopener">YouTube @${esc(m.youtube_handle)}</a>`,m.fb_name&&`<span>Facebook: ${esc(m.fb_name)}</span>`].filter(Boolean).join('');
   return`<li class="mem"><span class="mav">${ph?`<img src="${esc(ph)}" alt="" loading="lazy">`:esc(initials(m.name))}</span><div class="grow"><b>${esc(m.name)}</b>${m.director?' <span class="tagb dir">Director</span>':m.rank?` <span class="tagb">${esc(m.rank)}</span>`:''}${m.id===me.id?' <small class="mute">(you)</small>':''}
   <br><small class="mute">${(m.teams||[]).map(t=>({backwoods:'Backwoods',legends:'Legends'})[t]).join(' + ')}${d?' · '+esc(d):m.town?' · '+esc(m.town):''}</small>${so?`<div class="soc">${so}</div>`:''}</div></li>`}).join('')||'<li class="mute" style="padding:14px">No one matches that.</li>';
  $('#mcount').textContent=L.length+' member'+(L.length===1?'':'s')};
 main.innerHTML=`<h1>Field Team</h1><p class="mute">Find other members near you, follow them and swap tips.</p>
 <input id="mq" type="search" placeholder="Search by name, dealer or town" value="${esc(dirQ)}" aria-label="Search members">
 <div class="chips" role="group" aria-label="Team">${[['','All'],['backwoods','Backwoods'],['legends','Legends']].map(([k,l])=>`<button type="button" class="chip" data-dt="${k}" aria-pressed="${dirTeam===k}">${l}</button>`).join('')}</div>
 <p class="mute" id="mcount"></p><ul class="feed card mlist" id="mlist"></ul>${back?'<button type="button" id="mback">Back</button>':''}${TAG('foot')}`;
 $('#mq').oninput=e=>{dirQ=e.target.value;draw()};
 main.querySelectorAll('[data-dt]').forEach(b=>b.onclick=()=>{dirTeam=b.dataset.dt;main.querySelectorAll('[data-dt]').forEach(x=>x.setAttribute('aria-pressed',x===b));draw()});
 $('#mback')&&($('#mback').onclick=()=>{socialForm(true);scrollTo(0,0)});draw()}
const phDigits=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length===11&&d[0]==='1')d=d.slice(1);return d.length===10&&!/^[01]/.test(d)?d:''};
const fmtPh=v=>{const d=phDigits(v);return d?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:''};
function hideSplash(){const s=document.getElementById('splash');if(s&&!s.classList.contains('gone')){s.classList.add('gone');setTimeout(()=>s.remove(),500)}}
setTimeout(hideSplash,5000);

// ---------- welcome package ----------
// Members who finish probation get a Field Team shirt, a hat they pick, a window decal and a koozie.
const KIT_ITEMS=`a custom ${BR} Field Team shirt, a hat of your choice, a window decal and a koozie`;
const hatUrl=h=>h?.photo_path?/^https:\/\//.test(h.photo_path)?h.photo_path:C.supabaseUrl+'/storage/v1/object/public/kit/'+h.photo_path.split('/').map(encodeURIComponent).join('/'):'';
function trackUrl(t){t=String(t||'').replace(/\s+/g,'');if(!t)return'';if(/^https?:\/\//i.test(t))return t;
 if(/^1Z/i.test(t))return'https://www.ups.com/track?tracknum='+encodeURIComponent(t);if(/^\d{12}$|^\d{15}$/.test(t))return'https://www.fedex.com/fedextrack/?trknbr='+encodeURIComponent(t);
 return'https://tools.usps.com/go/TrackConfirmAction?tLabels='+encodeURIComponent(t)}
function kitProgress(){if(kit||prelaunch||me.staff||WK.auto===false||!me.joined||(WK.since&&me.joined<WK.since))return'';
 const days=Math.floor((Date.now()-new Date(me.joined+'T12:00'))/864e5),nd=WK.days??90,np=WK.points??0,intro=subs.some(x=>x.mission_id==='welcome_intro'&&x.status==='approved'),introP=subs.some(x=>x.mission_id==='welcome_intro'&&x.status==='pending');
 const L=[[days>=nd,`${fmtN(Math.min(days,nd))} of ${fmtN(nd)} days on the team`],...(np?[[(me.lifetime_points||0)>=np,`${fmtN(Math.min(me.lifetime_points||0,np))} of ${fmtN(np)} points`]]:[]),...(WK.intro?[[intro,intro?'Intro post in the Facebook group':introP?'Intro post sent, waiting on Derek':'Introduce yourself in the Facebook group']]:[])];
 return`<div class="card kitc"><p class="kit-k">Welcome package</p><b class="kit-h">Earn your welcome package.</b><p class="mute">Finish these and we'll send ${KIT_ITEMS}.</p><ul class="kitsteps">${L.map(([ok,t])=>`<li class="${ok?'ok':''}"><span aria-hidden="true">${ok?'✓':'○'}</span> ${t}</li>`).join('')}</ul>${WK.intro&&!intro&&!introP&&missions.some(m=>m.id==='welcome_intro')?'<button class="pri" data-m="welcome_intro">Post your intro</button>':''}</div>`}
function welcomeCard(){if(!kit)return kitProgress();if(kit.status==='received'||kit.status==='skipped')return'';
 if(kit.status==='eligible')return`<div class="card kitc"><p class="kit-k">Welcome package</p><b class="kit-h">You've earned your welcome package.</b><p>Thanks for proving yourself on the ${BR} Field Team. We're sending ${KIT_ITEMS}.</p><button class="pri" id="kitgo">Claim your welcome package</button></div>`;
 if(kit.status==='chosen')return`<div class="card kitc"><p class="kit-k">Welcome package</p><b class="kit-h">Your package is being packed.</b><p class="mute">${esc(kit.hat_name||'Hat')} · shirt ${esc(kit.shirt_size||'')} · to ${esc(kit.ship_city||'')}, ${esc(kit.ship_state||'')}. We'll let you know when it ships.</p><button id="kitgo">Change my choices</button></div>`;
 const u=trackUrl(kit.tracking);
 return`<div class="card kitc"><p class="kit-k">Welcome package</p><b class="kit-h">Your package is on the way.</b><p class="mute">${esc(kit.hat_name||'')}${kit.shirt_size?' · shirt '+esc(kit.shirt_size):''}${kit.tracking?` · tracking <a href="${esc(u)}" target="_blank" rel="noopener">${esc(kit.tracking)}</a>`:''}</p><button class="pri" id="kitgot">It came</button></div>`}
const sizeList=()=>Array.isArray(WK.sizes)&&WK.sizes.length?WK.sizes:['S','M','L','XL','2XL','3XL'];
function kitForm(){const sizes=sizeList(),mySize=kit.shirt_size||me.shirt_size;const back=()=>prelaunch?socialForm(true):render();
 main.innerHTML=`<h1>Your welcome package</h1><p class="mute">We're sending ${KIT_ITEMS}. Pick your hat and shirt size, then check where we should ship it.</p>
 <form id="kf">${hats.length?`<fieldset class="hats"><legend>Pick your hat</legend>${hats.map(h=>`<label class="hat"><input type="radio" name="hat" value="${esc(h.id)}" required ${kit.hat_id===h.id?'checked':''}>${hatUrl(h)?`<img src="${esc(hatUrl(h))}" alt="" loading="lazy">`:`<span class="nohat" aria-hidden="true">🧢</span>`}<span>${esc(h.name)}</span></label>`).join('')}</fieldset>`:'<div class="card">Hat choices are coming soon. Check back in a day or two.</div>'}
 <fieldset class="sizes"><legend>Shirt size</legend>${sizes.map(z=>`<label><input type="radio" name="size" value="${esc(z)}" required ${mySize===z?'checked':''}><span>${esc(z)}</span></label>`).join('')}</fieldset>
 <div class="card"><b>Ship to</b>
 <label for="k_nm">Name</label><input id="k_nm" autocomplete="name" required value="${esc(kit.ship_name||me.name||'')}">
 <label for="k_l1">Street address</label><input id="k_l1" autocomplete="address-line1" required value="${esc(kit.ship_line1||'')}">
 <label for="k_l2">Apt, suite, PO box (optional)</label><input id="k_l2" autocomplete="address-line2" value="${esc(kit.ship_line2||'')}">
 <div class="row3"><div><label for="k_city">City</label><input id="k_city" autocomplete="address-level2" required value="${esc(kit.ship_city||'')}"></div><div><label for="k_st">State</label><input id="k_st" autocomplete="address-level1" maxlength="2" required value="${esc(kit.ship_state||'')}" placeholder="TN"></div><div><label for="k_zip">ZIP</label><input id="k_zip" autocomplete="postal-code" inputmode="numeric" required value="${esc(kit.ship_zip||'')}"></div></div>
 <label for="k_ph">Phone, for the shipper (optional)</label><input id="k_ph" type="tel" autocomplete="tel" value="${esc(kit.ship_phone||me.phone||'')}"></div>
 <button class="pri" ${hats.length?'':'disabled'}>${kit.status==='chosen'?'Save changes':'Send my welcome package'}</button><p></p><button type="button" id="cancel">Back</button><p class="err" id="kerr"></p></form>`;
 scrollTo(0,0);$('#cancel').onclick=back;
 $('#kf').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('.pri'),hat=f.hat?.value,size=f.size.value;
  if(!hat)return $('#kerr').textContent='Pick a hat.';if(!size)return $('#kerr').textContent='Pick a shirt size.';b.disabled=true;
  const a={hat,size,nm:$('#k_nm').value,line1:$('#k_l1').value,line2:$('#k_l2').value,city:$('#k_city').value,state:$('#k_st').value,zip:$('#k_zip').value,phone:$('#k_ph').value};
  try{if(DEMO)Object.assign(kit,{status:'chosen',hat_id:hat,hat_name:hats.find(h=>h.id===hat)?.name,shirt_size:size,ship_name:a.nm,ship_line1:a.line1,ship_line2:a.line2,ship_city:a.city,ship_state:a.state.toUpperCase(),ship_zip:a.zip,ship_phone:a.phone});
   else{const r=await sb.rpc('claim_welcome_kit',a);if(r.error)throw r.error;kit=r.data}
   back();main.insertAdjacentHTML('afterbegin','<p class="ok" role="status">Got it. Your welcome package is in line to ship.</p>');scrollTo(0,0)}
  catch(err){b.disabled=false;$('#kerr').textContent=err.message||'Could not save. Try again.'}}}
async function kitReceived(){try{if(DEMO)kit.status='received';else{const r=await sb.rpc('welcome_kit_received');if(r.error)throw r.error;await load()}
 tab='tasks';prelaunch?socialForm(true):render();main.insertAdjacentHTML('afterbegin',`<p class="ok" role="status">Welcome to the team for real. ${prelaunch?'':'Post a photo in your new gear for bonus points.'}</p>`);scrollTo(0,0)}catch(err){alert(err.message||err)}}

// ---------- screens ----------
const header=()=>{$('header .pts').innerHTML=me?`<b>${fmtN(me.points_balance)}</b>points`:''};
function signIn(step,msg){header();hideSplash();$('nav').hidden=true;
 main.innerHTML=`<div class="signin-photo" aria-hidden="true"></div><div class="hero center"><img src="../icons/${TEAM==='backwoods'?'backwoods-logo-white':'legends-logo-light'}.png" alt="">${TAG()}<h1>${BR} Field Team</h1><p class="mute">Sign in to log tasks, send receipts and check your points.</p></div>
 <form id="f" class="card">${step==='code'?`<p>We emailed a 6-digit code to <b>${esc(email)}</b>.</p><label for="code">Code</label><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required><p></p><button class="pri">Sign in</button><p></p><button type="button" id="back">Use a different email</button>`:`<label for="em">Your email</label><input id="em" type="email" autocomplete="email" required value="${esc(email)}"><p></p><button class="pri">Email me a sign-in code</button>`}<p class="err" id="ferr">${esc(msg||'')}</p></form>`;
 $('#back')?.addEventListener('click',()=>signIn('email'));
 $('#f').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button.pri');b.disabled=true;$('#ferr').textContent='';
  try{if(step==='code'){const r=await sb.auth.verifyOtp({email,token:$('#code').value.trim(),type:'email'});if(r.error)throw r.error;localStorage.setItem(SIGNED,Date.now());await start()}
   else{email=$('#em').value.trim().toLowerCase();const r=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:true}});if(r.error)throw r.error;signIn('code')}}
  catch(err){b.disabled=false;$('#ferr').textContent=err.message||'Something went wrong. Try again.'}}}
function notOnRoster(){main.innerHTML=`<div class="hero center"><h1>Not on the roster yet</h1><p class="mute">${esc(email||'This email')} isn't set up as a ${BR} ambassador. Ask Derek to add this email to your profile, then sign in again.</p><button id="out">Sign out</button></div>`;$('#out').onclick=signOut}
async function signOut(){if(sb)await sb.auth.signOut();localStorage.removeItem(SIGNED);me=null;signIn('email')}
const SIGNED='ft_signed_in',MAX_AGE=30*864e5;
// iPhone Safari clears website sign-ins after 7 days without a visit. Saved Home Screen apps keep them, so suggest that once.
function homeTip(){const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const installed=navigator.standalone||matchMedia('(display-mode: standalone)').matches;if(!ios||installed||localStorage.getItem('ft_hometip'))return;
 const d=document.createElement('div');d.className='hometip';d.setAttribute('role','note');
 d.innerHTML=`<p><b>Keep this app one tap away.</b> Tap the Share button <span aria-hidden="true">⬆︎</span>, then <b>Add to Home Screen</b>. You'll stay signed in for 30 days.</p><button type="button" aria-label="Close tip">✕</button>`;
 d.querySelector('button').onclick=()=>{localStorage.setItem('ft_hometip','1');d.remove()};document.body.append(d)}
const mName=s=>s.kind==='receipt'?'Rebate receipt'+(s.branded_total?' · $'+Number(s.branded_total).toFixed(2):''):(missions.find(m=>m.id===s.mission_id)?.title||s.title||'Task');
const lim={once:'once',week:'once a week',month:'once a month'};const limTxt=m=>m.limit_rule==='once'?'once':(m.limit_rule==='week'||m.limit_rule==='month')?((m.limit_count||1)>1?m.limit_count+' times a '+m.limit_rule:lim[m.limit_rule]):'';
function render(){if(prelaunch)return socialForm(true);header();$('nav').hidden=false;
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===tab));
 if(tab==='tasks'){main.innerHTML=`${banner()}${photoNudge()}${welcomeCard()}${rebateCard()}<h2>Tasks</h2><p class="mute">Pick one, add your proof and send it. Derek reviews it and the points land here.</p>${missions.map(m=>`<button class="task" data-m="${esc(m.id)}"><span>${esc(m.title)}<br><small class="mute">${m.social_platform?'Automatic · no proof needed':esc(m.type||'')}${limTxt(m)?' · '+limTxt(m):''}</small></span><b>+${fmtN(m.points)}</b></button>`).join('')||'<div class="card mute">No open tasks right now.</div>'}${TAG('foot')}`}
 if(tab==='rebate')main.innerHTML=rebateView();
 if(tab==='card')main.innerHTML=`<h1>Your card</h1>${memberCard()}`;
 if(tab==='members')members();
 if(tab==='me'){const need=me.rebate_points||4500,p=Math.min(100,Math.round((me.points_balance||0)/need*100));
  const L=[...subs.map(s=>({d:s.created_at,t:mName(s),r:`<span class="pill ${esc(s.status)}">${s.status==='approved'&&s.points?(s.points>0?'+':'')+fmtN(s.points):esc(s.status)}</span>`,n:s.review_note})),...hist.map(h=>({d:h.date,t:h.label,r:h.points?`<b>${h.points>0?'+':''}${fmtN(h.points)}</b>`:h.amount?`<b>$${Number(h.amount).toFixed(2)}</b>`:esc(h.status||'')})),...pays.map(p=>({d:p.paid_at||p.created_at,t:'PayPal: '+(p.source||'payout'),r:`<b>$${Number(p.amount).toFixed(2)}</b> <span class="pill ${p.status==='paid'?'approved':p.status==='owed'?'pending':'rejected'}">${p.status==='owed'?'on the way':esc(p.status)}</span>`}))].sort((a,b)=>String(b.d).localeCompare(String(a.d)));
  main.innerHTML=`<h1>${esc(me.name)}</h1>${tierCard()}<div class="card"><b style="font:700 34px var(--hf)">${fmtN(me.points_balance)}</b> points available<div class="meter"><i style="width:${p}%"></i></div><small class="mute">${me.points_balance>=need?`You've earned your ${me.rebate_rate||30}% rebate.`:fmtN(need-me.points_balance)+' more points to your '+(me.rebate_rate||30)+'% rebate'}</small></div>
  <button id="socbtn">Your social accounts and shirt size${[me.ig_handle,me.youtube_handle,me.tiktok_handle].filter(Boolean).length?'':' (add them to earn comment points)'}</button><p></p>
  ${me.dealer?`<p class="mute">Your dealer: <b>${esc(TEAM==='legends'&&me.leg_dealer?me.leg_dealer:me.dealer)}</b></p>`:''}
  <h2>History</h2><ul class="feed card">${L.map(h=>`<li><span>${esc(h.t)}<br><small class="mute">${fmtD(h.d)}${h.n?' · '+esc(h.n):''}</small></span>${h.r}</li>`).join('')||'<li class="mute">Nothing yet. Pick a task to get started.</li>'}</ul>
  ${DEMO?'':'<button id="out">Sign out</button>'}${TAG('foot')}`;$('#out')&&($('#out').onclick=signOut);$('#socbtn').onclick=()=>socialForm()}}
function rebateView(){const need=me.rebate_points||4500,rate=me.rebate_rate||30;
 if(me.staff)return`<h1>Rebates</h1><div class="card">Staff accounts don't earn rebates.</div>`;
 if(me.path==='online')return`<h1>Your ${rate}% off</h1><div class="card"><p>You're set up for an online promo code, since there isn't a dealer near you.</p><p class="mute">${me.points_balance>=need?'You have enough points. Derek will send your code.':'At '+fmtN(need)+' points Derek sends you a code for '+rate+'% off. You need '+fmtN(need-me.points_balance)+' more.'}</p></div>`;
 const dealer=TEAM==='legends'&&me.leg_dealer?me.leg_dealer:me.dealer;
 return`<h1>Rebate receipt</h1><p class="mute">Buy ${BR} products at your dealer, then send the receipt. Derek approves ${rate}% of the ${BR} items and pays it to your PayPal. It uses ${fmtN(need)} points.</p>
 ${me.points_balance<need?`<div class="card">You have ${fmtN(me.points_balance)} points. You need ${fmtN(need-me.points_balance)} more before you can send a receipt.</div>`:`<form id="rf" class="card"><label for="r_photo">Receipt photo</label><input id="r_photo" type="file" accept="image/*,application/pdf" required><img id="r_prev" class="thumb" hidden alt="Receipt preview">
 <label for="r_dealer">Dealer</label><input id="r_dealer" value="${esc(dealer||'')}" required><label for="r_date">Receipt date</label><input id="r_date" type="date" value="${today()}" max="${today()}" required>
 <label for="r_total">${BR} items total on the receipt, $</label><input id="r_total" type="number" inputmode="decimal" step="0.01" min="0.01" required><label for="r_note">Note (optional)</label><textarea id="r_note"></textarea><p></p><button class="pri">Send receipt</button><p class="err" id="rerr"></p></form>`}`}
const SOC={instagram:['Instagram','ig_handle','your Instagram handle'],facebook:['Facebook','fb_name','the name on your Facebook account'],youtube:['YouTube','youtube_handle','your YouTube handle'],tiktok:['TikTok','tiktok_handle','your TikTok handle']};
function socialTask(m){const [P,f,what]=SOC[m.social_platform]||[m.social_platform,'',''];const have=f==='fb_name'?(me.fb_name||me.name):me[f];
 main.innerHTML=`<h1>${esc(m.title)}</h1><p class="mute">${esc(m.description||'')}</p><p><b>+${fmtN(m.points)} points</b> each post${limTxt(m)?', up to '+limTxt(m):''}</p>
 <div class="card">${m.social_kind==='tag'?`<p><b>How it works:</b> post on ${P} from your own account and tag ${BR} in the photo or video (Tag people), or invite us as a collaborator. The app checks ${P} every 15 minutes and adds your points on its own. There's nothing to send.</p>
 <p class="mute">A tag in the caption alone (@mention) isn't picked up yet. Tag us on the photo itself. One credit per post.</p>`:`<p><b>How it works:</b> comment on any of the ${BR} ${P} posts from the past week. The app checks ${P} every 15 minutes and adds your points on its own. There's nothing to send.</p>
 <p class="mute">Likes alone don't count, because ${P} doesn't show who liked a post. One credit per post.</p>`}
 ${have?`<p>We're matching ${m.social_kind==='tag'?'posts':'comments'} from <b>${esc(f==='fb_name'?have:'@'+have)}</b>.</p>`:`<p class="err">Add ${what} first, or we can't tell the ${m.social_kind==='tag'?'post':'comment'} is yours.</p>`}
 <button class="pri" id="gosoc">${have?'Change':'Add'} ${what}</button><p></p><button type="button" id="cancel">Back</button></div>`;
 $('#cancel').onclick=()=>render();$('#gosoc').onclick=()=>socialForm()}
function socialForm(pre){if(pre){$('header .pts').innerHTML='';$('nav').hidden=true}
 main.innerHTML=`${pre?`${banner()}${photoNudge()}${WK.show_prelaunch===false?'':welcomeCard()}<div class="card"><b>Welcome, ${esc(first(me.name))}. This is your new ${BR} Field Team app.</b><p>We're moving the program here soon. For now, keep logging your tasks in BrandChamp like always.</p><p>Two things to do today: add your social accounts below, so your comments on our Instagram, Facebook, TikTok and YouTube posts earn points automatically once we switch over, and tell us your shirt size for your ${BR} Field Team shirt.</p></div>`:''}<h1>Your social accounts and shirt size</h1><p class="mute">So the app can credit your comments automatically. Only Derek sees these.</p>
 <form id="sf" class="card"><div class="np req">${avatar()}<div><b>Your profile photo</b> <span class="mute">(required)</span><p class="mute">Tap the circle to add a clear photo of you. Hunting photos are great.</p><p class="err" id="pherr"></p></div></div>${[['ig','Instagram','Instagram handle','@yourname',me.ig_handle?'@'+me.ig_handle:''],['fb','Facebook','Name on your Facebook account','Your name as it shows on Facebook',me.fb_name||''],['yt','YouTube','YouTube handle','@yourchannel',me.youtube_handle?'@'+me.youtube_handle:''],['tt','TikTok','TikTok handle','@yourname',me.tiktok_handle?'@'+me.tiktok_handle:'']].map(([k,P,L,ph,val])=>`<fieldset class="has" data-k="${k}"><legend>Do you have ${P==='Instagram'?'an':'a'} ${P} account?</legend><label class="chk"><input type="radio" name="h_${k}" value="y" required ${val?'checked':''}> Yes</label> <label class="chk"><input type="radio" name="h_${k}" value="n"> No</label><div class="hv" ${val?'':'hidden'}><label for="s_${k}">${L}</label><input id="s_${k}" placeholder="${esc(ph)}" autocapitalize="none" value="${esc(val)}" ${val?'required':''}></div></fieldset>`).join('')}
 <fieldset class="sizes" style="margin-top:14px"><legend>Your shirt size, for your ${BR} Field Team shirt</legend>${sizeList().map(z=>`<label><input type="radio" name="ssz" value="${esc(z)}" ${pre?'required':''} ${me.shirt_size===z?'checked':''}><span>${esc(z)}</span></label>`).join('')}</fieldset>
 <div class="phonebox"><label for="s_ph">Cell phone number</label><input id="s_ph" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(601) 555-1234" required value="${esc(fmtPh(me.phone))}">
 <small class="mute">Only Derek and J&amp;J staff see this. It's never shown to other members.</small>
 <label class="chk"><input type="checkbox" id="s_sms" ${me.sms_ok?'checked':''}> OK to text me Field Team updates</label></div>
 <div class="phonebox"><label for="s_ob">Other brands you represent (optional)</label><small class="mute" style="margin:0 0 8px">Any other company you're on pro staff or a field team for. Only Derek sees this.</small>
 <div class="obrow"><input id="s_ob" placeholder="Brand name" autocapitalize="words" maxlength="60"><button type="button" id="s_obadd">Add</button></div><div class="obtags" id="obtags"></div></div>
 <p></p><button class="pri">Save</button>${pre?'':'<p></p><button type="button" id="cancel">Back</button>'}<p class="err" id="serr"></p></form>${pre?`<h2>Your Field Team card</h2>${memberCard()}<button type="button" id="meet" class="pri">Meet the Field Team</button>`:''}${pre&&!DEMO?'<p></p><button id="out">Sign out</button>':''}`;
 $('#cancel')&&($('#cancel').onclick=()=>render());$('#out')&&($('#out').onclick=signOut);$('#meet')&&($('#meet').onclick=()=>{members(true);scrollTo(0,0)});
 let ob=[...(me.other_brands||[])];const drawOb=()=>{$('#obtags').innerHTML=ob.map((b,i)=>`<span class="obtag">${esc(b)}<button type="button" data-obx="${i}" aria-label="Remove ${esc(b)}">✕</button></span>`).join('');$('#obtags').querySelectorAll('[data-obx]').forEach(x=>x.onclick=()=>{ob.splice(+x.dataset.obx,1);drawOb()})};
 const addOb=()=>{const v=$('#s_ob').value.trim();if(v&&!ob.some(b=>b.toLowerCase()===v.toLowerCase())&&ob.length<20)ob.push(v);$('#s_ob').value='';drawOb()};
 $('#s_obadd').onclick=addOb;$('#s_ob').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addOb()}};drawOb();
 document.querySelectorAll('#sf .has').forEach(f=>f.onchange=()=>{const y=f.querySelector('input[value=y]').checked,box=f.querySelector('.hv'),i=box.querySelector('input');box.hidden=!y;i.required=y;if(y&&!i.value)i.focus()});
 $('#sf').onsubmit=async e=>{e.preventDefault();if(!hasPhoto()){$('#pherr').textContent='Add your profile photo first.';$('#sf .np').scrollIntoView({behavior:'smooth',block:'center'});return}
  const ph=phDigits($('#s_ph').value),sms=$('#s_sms').checked;if(!ph){$('#serr').textContent='Enter a 10-digit US cell number.';$('#s_ph').focus();return}const b=e.target.querySelector('.pri');b.disabled=true;
  const v=id=>{const i=$(id);return i.closest('.hv').hidden?'':i.value.trim()};
  const ssz=e.target.ssz?.value||null;
  if($('#s_ob').value.trim())addOb();
  try{if(DEMO){me.other_brands=[...ob];me.phone='+1'+ph;me.sms_ok=sms;me.shirt_size=ssz||me.shirt_size;Object.assign(me,{ig_handle:v('#s_ig').replace(/^@/,'').toLowerCase()||null,fb_name:v('#s_fb')||null,youtube_handle:v('#s_yt').replace(/^@/,'').toLowerCase()||null,tiktok_handle:v('#s_tt').replace(/^@/,'').toLowerCase()||null})}
   else{const r=await sb.rpc('set_my_socials',{ig:v('#s_ig'),tiktok:v('#s_tt'),fb:v('#s_fb'),yt:v('#s_yt')});if(r.error)throw r.error;
    if(JSON.stringify(ob)!==JSON.stringify(me.other_brands||[])){const o=await sb.rpc('set_my_other_brands',{brands:ob});if(o.error)throw o.error}
    if('+1'+ph!==me.phone||sms!==!!me.sms_ok){const q=await sb.rpc('set_my_phone',{phone:ph,sms});if(q.error)throw q.error}
    if(ssz&&ssz!==me.shirt_size){const z=await sb.rpc('set_my_shirt_size',{size:ssz});if(z.error)throw z.error}await load()}
   if(pre){socialForm(true);main.insertAdjacentHTML('afterbegin','<p class="ok" role="status">Saved. Thanks! You\'re all set for the switch.</p>');scrollTo(0,0);return}
   done('Saved. Your comments will be credited automatically.')}
  catch(err){b.disabled=false;$('#serr').textContent=err.message||'Could not save. Try again.'}}}
function taskForm(m){if(m.social_platform)return socialTask(m);main.innerHTML=`<h1>${esc(m.title)}</h1><p class="mute">${esc(m.description||'')}</p><p><b>+${fmtN(m.points)} points</b></p>
 <form id="tf" class="card"><label for="t_photo">Screenshot or photo</label><input id="t_photo" type="file" accept="image/*"><img id="t_prev" class="thumb" hidden alt="Proof preview">
 <label for="t_link">Link to the post (optional)</label><input id="t_link" type="url" inputmode="url" placeholder="https://"><label for="t_note">Note (optional, e.g. which dealer)</label><textarea id="t_note"></textarea><p></p><button class="pri">Send for review</button><p></p><button type="button" id="cancel">Back</button><p class="err" id="terr"></p></form>`;
 $('#cancel').onclick=()=>render();preview('#t_photo','#t_prev');
 $('#tf').onsubmit=async e=>{e.preventDefault();const f=$('#t_photo').files[0],link=$('#t_link').value.trim();
  if(!f&&!link)return $('#terr').textContent='Add a screenshot or a link.';if(link&&!/^https:\/\//i.test(link))return $('#terr').textContent='Links start with https://';
  const b=e.target.querySelector('.pri');b.disabled=true;b.textContent='Sending…';
  try{const proof_path=f?await upload(f):null;await addSub({kind:'task',mission_id:m.id,link:link||null,note:$('#t_note').value.trim()||null,proof_path});done('Sent. Derek will review it soon.')}
  catch(err){b.disabled=false;b.textContent='Send for review';$('#terr').textContent=err.message||'Could not send. Try again.'}}}
function preview(i,p){$(i).onchange=()=>{const f=$(i).files[0],im=$(p);if(f&&/^image\//.test(f.type)){im.src=URL.createObjectURL(f);im.hidden=false}else im.hidden=true}}
function done(t){tab='me';render();main.insertAdjacentHTML('afterbegin',`<p class="ok" role="status">${esc(t)}</p>`);scrollTo(0,0)}
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
 if(t.classList.contains('avatar'))return pickPhoto();
 if(t.dataset.tab){tab=t.dataset.tab;render();scrollTo(0,0);if(tab==='rebate'&&$('#rf'))bindRebate()}
 if(t.dataset.m)taskForm(missions.find(m=>m.id===t.dataset.m));
 if(t.id==='kitgo')kitForm();if(t.id==='kitgot')kitReceived()});
function bindRebate(){preview('#r_photo','#r_prev');$('#rf').onsubmit=async e=>{e.preventDefault();const f=$('#r_photo').files[0],tot=Number($('#r_total').value);
 if(!f)return $('#rerr').textContent='Add a photo of the receipt.';if(!(tot>0))return $('#rerr').textContent='Enter the '+BR+' items total.';
 const b=e.target.querySelector('.pri');b.disabled=true;b.textContent='Sending…';
 try{const proof_path=await upload(f);await addSub({kind:'receipt',dealer:$('#r_dealer').value.trim(),receipt_date:$('#r_date').value,branded_total:tot,note:$('#r_note').value.trim()||null,proof_path});done('Receipt sent. Derek will review it and pay your rebate by PayPal.')}
 catch(err){b.disabled=false;b.textContent='Send receipt';$('#rerr').textContent=err.message||'Could not send. Try again.'}}}

async function start(){try{await load()}catch(err){hideSplash();main.innerHTML=`<div class="card err">Couldn't load your account: ${esc(err.message||err)}</div>`;return}
 hideSplash();if(!me)return notOnRoster();render()}
(async()=>{
 if(DEMO){document.body.insertAdjacentHTML('afterbegin','<div class="demo">Preview with sample data. Nothing you send is saved.</div>');return start()}
 sb=window.supabase.createClient(C.supabaseUrl,C.anonKey,{auth:{persistSession:true,autoRefreshToken:true}});
 const {data:{session}}=await sb.auth.getSession();email=session?.user?.email||'';
 // Stay signed in for 30 days after entering a code, then ask for a new one.
 if(session){const t=+localStorage.getItem(SIGNED)||0;if(!t)localStorage.setItem(SIGNED,Date.now());else if(Date.now()-t>MAX_AGE){await sb.auth.signOut();localStorage.removeItem(SIGNED);return signIn('email','It has been 30 days, so please sign in again.')}}
 session?start():signIn('email');homeTip()})();
if('serviceWorker'in navigator&&!DEMO)navigator.serviceWorker.register('../sw.js').catch(()=>{});
}
