const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={home:'M3 10 12 3l9 7M5 9v12h14V9M9 21v-8h6v8',heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',camera:'M14 4h-4L8 7H3v14h18V7h-5ZM16 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0',users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',file:'M14 2H4v20h16V8ZM14 2v6h6M8 12h8M8 16h6',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',plus:'M12 5v14M5 12h14',check:'m5 12 4 4L19 6',clock:'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',edit:'m16 3 5 5-12 12-6 1 1-6ZM14 5l5 5',image:'M3 3h18v18H3ZM3 17l6-6 4 4 3-3 5 5M8 7h.01',search:'M21 21l-6-6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',out:'M9 3H3v18h6M9 12h12m-4-4 4 4-4 4',key:'M14 7a5 5 0 1 1-4-4 5 5 0 0 1 4 4ZM13 11l8 8v3h-4v-3h-3v-3',settings:'M4 7h16M4 17h16M8 4v6M16 14v6',close:'m6 6 12 12M6 18 18 6',sun:'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',school:'M3 21V8l9-6 9 6v13ZM9 21v-7h6v7M7 9h.01M17 9h.01',upload:'M12 16V3m-5 5 5-5 5 5M3 16v5h18v-5',leaf:'M20 3C9 1 2 9 7 16s17 1 13-13ZM4 21 16 9'};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]||paths.file}"/></svg>`;
const roleNames={staff:'工作人员',teacher:'乡村老师',donor:'公益伙伴'};
let uploadBusy=false,checkinVideo="",currentRoomId=null,teacherPreview=false;
const roomDrafts=new Map();
let materialCategory='all',schoolOrder='name',selectedSchool=null,materialSelection=new Set(),schoolRegion='',schoolStatus='all',timelineSchool='all',timelineMonth='';
let state,view='home',filter='all',query='',draft=null,uploads=[],loginRole='staff';
const dt=t=>new Date(t).toLocaleDateString('zh-CN',{month:'long',day:'numeric',timeZone:'Asia/Shanghai'});
const day=t=>new Date(t).toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'});
const team=id=>state.teams.find(t=>t.id===id),person=id=>state.users.find(u=>u.id===id);
const teamNames=ids=>ids.map(id=>team(id)?.school||team(id)?.name||'关联学校').join('、');
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200)}
async function api(path,data){const r=await fetch('/api/'+path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});const b=await r.json();if(!r.ok)throw Error(b.error||'请求失败');return b}
async function refresh(){
 const query=new URLSearchParams(location.search);
 if(query.get('preview')==='1'){
  try{state=await api('donor-preview?'+query)}
  catch(err){$('#app').innerHTML='<div class="loading">'+esc(err.message)+'　<a href="/">返回工作台</a></div>';return}
 }else state=await api('state');
 render()
}
const btn=(text,act,ic='plus',secondary=false)=>`<button class="btn ${secondary?'secondary':''}" data-action="${act}">${icon(ic)}${text}</button>`;
const empty=t=>`<div class="empty">${icon('leaf')}<p>${t}</p></div>`;
const tag=(text,type='')=>`<span class="tag ${type}">${esc(text)}</span>`;
function brand(){return `<div class="brand"><span class="brand-mark">${icon('heart')}</span><div><strong>为爱黔行</strong><small>WEIAI QIANXING</small></div></div>`}
function login(register=false){roomDrafts.clear();teacherPreview=false;currentRoomId=null;checkinVideo="";uploads=[];document.body.classList.remove('teacher-mode');state=null;$('#app').innerHTML=`<div class="login-page"><section class="login-visual"><img src="/assets/hero.jpg" alt="为爱黔行公益项目">${brand()}<div class="login-quote"><h1>让每一份善意，<br>都有温暖的回响。</h1><p>连接乡村课堂与远方的你<br>一起记录成长，让爱持续发生。</p></div><small>官网公开素材 · 为爱黔行公益</small></section><section class="login-form-wrap"><div class="login-form"><span class="tag orange">同行工作台 · 第三版</span><h1 style="margin-top:22px">${register?'开启你的同行之旅':'欢迎回来，一起黔行'}</h1><p>${register?'通过工作人员发放的邀请码加入对应团队。':'在这里，看见每一次陪伴的力量。'}</p><form id="${register?'register':'login'}">${register?`<div class="field"><label>邀请码</label><input name="code" required placeholder="请输入工作人员发放的邀请码"></div><div class="field"><label>你的姓名</label><input name="name" maxlength="30" required placeholder="用于团队内展示"></div>`:''}<div class="field"><label>账号</label><input name="username" autocomplete="username" required value="${register?'':loginRole}" placeholder="请输入账号"></div><div class="field"><label>密码</label><input type="password" name="password" autocomplete="${register?'new-password':'current-password'}" required minlength="8" value="" placeholder="至少 8 位"></div><p class="form-error" id="form-error"></p><button class="btn" type="submit">${register?'验证邀请码并注册':'登录工作台'}</button></form>${register?'':`<div class="demo-accounts"><p>试用演示账号 · 所有业务数据均为示例</p><div class="demo-roles">${['staff','teacher','donor'].map(r=>`<button data-action="demo:${r}" class="${loginRole===r?'active':''}">${roleNames[r]}</button>`).join('')}</div><p>账号：${loginRole}　密码由部署人员设置<br>请勿上传未经授权的儿童影像。</p></div>`}<div class="login-foot"><button data-action="${register?'login':'register'}">${register?'已有账号？返回登录':'收到邀请码？加入团队'}</button><a href="https://www.weiaiqianxing.cn/" target="_blank" rel="noopener">机构官网</a></div></div></section></div>`}
const navFor=()=>state.user.role==='staff'?[['home','home','工作概览'],['checkins','camera','素材库'],['posts','file','图文动态'],['schools','school','学校档案'],['sponsors','heart','合作方管理'],['delivery','bell','通知跟进'],['invites','key','邀请与成员'],['reminders','bell','打卡提醒'],['audit','clock','操作记录']]:state.user.role==='teacher'?[['home','home','首页'],['mine','file','我的记录'],['teams','users','老师团队']]:donorNav();
function render(){document.body.classList.toggle('teacher-mode',state.user.role==='teacher');if(state.user.role==='teacher'&&state.user.needsProfile)return teacherProfile();const nav=navFor();if(!nav.some(n=>n[0]===view)&&view!=='editor')view='home';const title=view==='editor'?'图文编辑':nav.find(n=>n[0]===view)?.[2];const navHtml=nav.map(([v,i,t])=>`<button data-action="nav:${v}" class="${view===v?'active':''}">${icon(i)}<span>${t}</span>${v==='reminders'&&state.reminders.length?`<span class="nav-count">${state.reminders.length}</span>`:''}</button>`).join('');$('#app').innerHTML=`<aside class="sidebar">${brand()}<div class="workspace-label">${state.user.role==='donor'?'公益伙伴空间':'公益同行工作台'}</div><nav class="nav">${state.user.role==='teacher'?btn('拍照打卡','new-checkin','camera'):''}${navHtml}</nav><div class="sidebar-bottom"><div class="side-story"><div class="row">${icon('leaf')}每一份陪伴，都有回响</div><p>用音乐点亮梦想<br>用行动温暖大山里的童年</p></div><div class="profile"><span class="avatar">${esc(state.user.name.slice(0,1))}</span><div><strong>${esc(state.user.name)}</strong><small>${roleNames[state.user.role]}</small></div><button title="退出登录" class="icon-button" data-action="logout">${icon('out')}</button></div></div></aside><main class="main"><header class="topbar"><div class="breadcrumb">同行工作台 <b>/　${title}</b></div><div class="top-actions"><span class="date">${new Date().toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}</span><button class="icon-button notification" title="消息通知" data-action="notifications">${icon('bell')}${state.user.role==='teacher'?'<span>消息</span>':''}${state.notifications.some(n=>!n.read)?'<span class="dot"></span>':''}</button><div class="top-role">${roleNames[state.user.role]}空间</div><button class="icon-button" title="退出登录" data-action="logout">${icon('out')}</button></div></header><div class="content">${state.preview?`<div class="preview-strip"><strong>只读预览 · ${esc(state.user.name)}</strong><button class="link" data-action="exit-preview">返回合作方管理</button></div>`:''}${content()}<footer class="footer"><span>© ${new Date().getFullYear()} 为爱黔行公益 · 用心做公益</span><span class="demo-label">演示数据 · 第三版试用</span><a href="https://www.weiaiqianxing.cn/" target="_blank" rel="noopener">关于为爱黔行</a></footer></div></main><nav class="mobile-nav">${state.user.role==='teacher'?`<button data-action="nav:home" class="${view==='home'?'active':''}">${icon('home')}<span>首页</span></button><button class="teacher-nav-checkin" data-action="new-checkin">${icon('camera')}<span>拍照打卡</span></button><button data-action="nav:mine" class="${view==='mine'?'active':''}">${icon('file')}<span>我的记录</span></button>`:navHtml}</nav>`}
function heading(title,subtitle,action=''){return `<div class="page-head between"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`}
function hero(donor=false){return `<section class="hero"><img src="/assets/hero.jpg" alt="官网公益项目图片"><div class="hero-copy"><div class="hero-eyebrow">WITH LOVE, WE GO FURTHER</div><h2>${donor?'因为有你，山间有了回响':'让山里的热爱，被更多人听见'}</h2><p>${donor?'你关注的每一次成长，都在这里留下温暖的印记。':'记录每一堂课，连接每一份善意，让陪伴持续发生。'}</p><div class="row">${btn(donor?'查看团队':'查看课堂记录',donor?'nav:teams':'nav:checkins',donor?'heart':'camera')}<span class="hero-caption">大山里的音乐课堂 · 一起向阳生长</span></div></div><span class="hero-pill">为爱黔行 · 同行每一步</span></section>`}
function stat(title,value,unit,note,ic){return `<div class="stat"><div class="stat-top">${title}<span class="stat-icon">${icon(ic)}</span></div><div class="stat-number">${value}<small>${unit}</small></div><div class="stat-note">${note}</div></div>`}
function content(){if(view==='schools')return schoolPage();if(view==='sponsors')return sponsorPage();if(view==='delivery')return deliveryPage();if(view==='editor')return editor();if(view==='teams'&&state.user.role==='teacher')return teacherTeam();if(view==='teams')return teams();if(view==='invites')return invites();if(view==='reminders')return reminders();if(view==='audit')return audit();if(view==='posts')return posts();if(state.user.role==='donor')return donor();if(view==='mine')return myCheckins();if(view==='checkins')return checkins();if(state.user.role==='teacher')return teacherHome();return dashboard()}
function activity(c){if(state.user.role==='teacher')return teacherActivity(c);const u=person(c.userId),t=team(c.teamId);return `<article class="activity-item"><span class="avatar ${c.teamId==='t2'?'green':''}">${esc((u?.name||'老师').slice(0,1))}</span><div><div class="activity-meta">${state.user.role==='staff'?`<label class="material-pick"><input type="checkbox" data-material="${c.id}" ${materialSelection.has(c.id)?'checked':''}>选择素材</label>`:''}<strong>${esc(u?.name||'老师')}</strong>${tag('课堂打卡','orange')}<time>${dt(c.createdAt)}</time></div><div class="activity-school">${esc(roomLabel(state.classrooms.find(r=>r.id===c.classroomId)))}</div><h3 class="activity-title">${esc(c.title)}</h3><p class="activity-text">${esc(c.text)}</p><div class="activity-images">${c.images.slice(0,3).map(src=>`<img src="${esc(src)}" alt="${esc(c.title)}" data-action="photo:${esc(src)}" loading="lazy">`).join('')}</div>${c.reflection?`<p class="activity-text"><strong>教学心得</strong> ${esc(c.reflection)}</p>`:''}${staffMedia(c)}<div class="activity-foot"><span>${c.students} 位学生 · ${c.minutes} 分钟</span>${tag(state.user.role==='teacher'?(c.reviewed?'工作人员已整理':'已提交'):(c.reviewed?'已整理反馈':'待整理'),c.reviewed?'green':'')}<button data-action="like:${c.id}" style="color:${c.likes.includes(state.user.id)?'var(--orange)':'inherit'}">${icon('heart')} ${c.likes.length||'鼓励一下'}</button>${state.user.role==='staff'?`<button class="link" data-action="use:${c.id}">整理图文</button>`:''}</div></div></article>`}
function activities(list){return list.length?list.map(activity).join(''):empty('还没有课堂记录，期待第一份分享。')}
function reminderCards(){return state.reminders.slice(0,3).map(u=>`<div class="reminder-card"><div class="row"><span class="avatar">${esc(u.name.slice(0,1))}</span><div><strong>${esc(u.name)}</strong><p>${esc(team(u.teamId)?.school)}</p></div></div><div class="between">${tag(`${u.days} 天未打卡`,'red')}<button class="link" data-action="follow:${u.id}">跟进提醒</button></div></div>`).join('')||empty('老师们都在按时记录，真好。')}
function dashboard(){const today=state.checkins.filter(c=>day(c.createdAt)===day(Date.now()));return `${heading('每一份善意，都在生长 '+`<span class="sun">☀</span>`,'欢迎回来，今天也一起为乡村孩子的成长添一份力量。',btn('新建图文','new-post','edit'))}${hero()}<div class="stats">${stat('服务团队',state.teams.length,'个','连接学校与公益伙伴','users')}${stat('今日老师打卡',today.length,'条','记录课堂里的美好瞬间','camera')}${stat('待整理素材',state.checkins.filter(c=>!c.reviewed).length,'份','每一份反馈都值得被看见','file')}${stat('已发布动态',state.posts.filter(p=>p.status==='published').length,'篇','持续向伙伴传递项目进展','heart')}</div><div class="dashboard-grid"><section class="panel"><div class="panel-head between"><div><h2>课堂里的新鲜事</h2><p>看见真实的课堂，看见一点一滴的成长</p></div><button class="link" data-action="nav:checkins">全部打卡</button></div><div class="tabs"><button data-action="filter:all" class="${filter==='all'?'active':''}">最新打卡</button><button data-action="filter:pending" class="${filter==='pending'?'active':''}">待整理素材</button></div>${activities(state.checkins.filter(c=>filter!=='pending'||!c.reviewed).slice(0,3))}</section><aside class="stack"><section class="panel"><div class="panel-head between"><h2 class="reminder-head">${icon('bell')}温馨提醒 ${tag(state.reminders.length,'orange')}</h2><button class="link" data-action="nav:reminders">查看全部</button></div>${reminderCards()}<div class="reminder-footer">超过 ${state.settings.reminderDays} 天未打卡的老师会自动出现在这里。多一份关心，多一份同行。</div></section><section class="panel"><div class="panel-head"><h2>常用工作</h2></div><div class="quick-grid">${[['新建图文','编辑项目的温暖故事','edit','new-post'],['邀请伙伴','连接新的同行力量','key','new-invite'],['团队管理','查看学校与合作关系','users','nav:schools'],['操作记录','每一次反馈都有迹可循','clock','nav:audit']].map(([t,s,i,a])=>`<button class="quick-item" data-action="${a}">${icon(i)}<strong>${t}</strong><small>${s}</small></button>`).join('')}</div></section></aside></div>`}
function checkins(){const list=state.checkins.filter(c=>(materialCategory==='all'||c.category===materialCategory)&&(filter==='all'||filter==='pending'&&!c.reviewed||c.teamId===filter)&&(!query||[c.title,c.text,team(c.teamId)?.name,person(c.userId)?.name].join('').includes(query)));return `${heading('课堂打卡','一张照片，一段记录，让每一堂课都被看见。',state.user.role==='teacher'?btn('记录今天的课堂','new-checkin','camera'):'')}<div class="list-toolbar">${state.user.role==='staff'?btn('整理已选素材（'+materialSelection.size+'）','batch-materials','edit'):''}<div class="search">${icon('search')}<input id="search" placeholder="搜索老师、团队或课堂内容" value="${esc(query)}"></div><select id="material-category"><option value="all">全部打卡类目</option>${[...new Set(state.checkins.map(c=>c.category||'日常课堂'))].map(cat=>`<option ${materialCategory===cat?'selected':''}>${esc(cat)}</option>`).join('')}</select><select id="team-filter" style="width:auto"><option value="all">全部团队</option>${state.teams.map(t=>`<option value="${t.id}" ${filter===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select></div><section class="panel">${activities(list)}</section>`}
function assignedRooms(){
  return state.assignments.filter(a=>a.userId===state.user.id).map(a=>state.classrooms.find(c=>c.id===a.classroomId)).filter(Boolean);
}
function teacherRoom(){
  const rooms=assignedRooms();
  return rooms.find(c=>c.id===currentRoomId)||rooms[0];
}
function roomLabel(room){
  if(!room)return '未关联教室';
  return [state.schools.find(s=>s.id===room.schoolId)?.name,state.projects.find(p=>p.id===room.projectId)?.name,room.name].filter(Boolean).join(' · ');
}
function checkedToday(room,userId=state.user.id){
  return state.checkins.some(c=>c.userId===userId&&c.classroomId===room.id&&day(c.createdAt)===day(Date.now()));
}
function teacherGroup(room){
  return state.classrooms.filter(c=>c.schoolId===room.schoolId&&c.projectId===room.projectId).map(c=>c.id);
}
function profileOptions(items,placeholder){
  return (items.length===1?'':`<option value="">${placeholder}</option>`)+items.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
}
function profileChoices(resetProject){
  const form=$('#teacher-profile'),{schoolId,projectId,classroomId}=form.elements;
  const rooms=state.classrooms.filter(c=>c.schoolId===schoolId.value);
  if(resetProject){
    projectId.innerHTML=profileOptions(state.projects.filter(p=>rooms.some(c=>c.projectId===p.id)),'请选择参与的项目');
    projectId.disabled=!schoolId.value;
  }
  const choices=rooms.filter(c=>c.projectId===projectId.value);
  classroomId.innerHTML=profileOptions(choices,'请选择任教教室');
  classroomId.disabled=!choices.length;
  classroomId.closest('.field').hidden=choices.length<2;
  form.querySelector('[type=submit]').disabled=!choices.length;
}
function teacherProfile(){
  const schools=state.schools.filter(s=>state.classrooms.some(c=>c.schoolId===s.id));
  $('#app').innerHTML=`<main class="teacher-registration"><header class="between">${brand()}<button class="link" data-action="logout">退出登录</button></header>
  <section class="panel">${heading('登记任教信息','首次登录请确认姓名、学校和项目。以后登录将直接进入课堂。')}
  ${schools.length?`<form id="teacher-profile">
  <div class="field"><label for="teacher-name">您的姓名</label><input type="text" id="teacher-name" name="name" required maxlength="30" autocomplete="name" value="${esc(state.user.id==="teacher5"&&state.user.name==="新老师"?"":state.user.name)}" placeholder="请输入真实姓名"></div>
  <div class="field"><label for="teacher-school">参与的学校</label><select id="teacher-school" name="schoolId" required>${profileOptions(schools,'请选择参与的学校')}</select></div>
  <div class="field"><label for="teacher-project">参与的项目</label><select id="teacher-project" name="projectId" required></select></div>
  <div class="field"><label for="teacher-room">任教教室</label><select id="teacher-room" name="classroomId" required></select></div>
  <p class="teacher-feed-note">如果找不到您的学校或项目，请联系机构老师调整任教信息。</p>
  <p class="form-error" id="form-error" role="alert" tabindex="-1"></p>
  <button class="btn" type="submit">保存并进入课堂</button></form>`:empty('尚未关联可选教室，请联系机构老师。')}</section></main>`;
  if(schools.length)profileChoices(true);
}
function teacherHome(){
  const room=teacherRoom(),rooms=assignedRooms();
  if(!room)return empty('还没有关联任教教室，请联系机构老师。');
  const group=teacherGroup(room),checked=checkedToday(room)&&!teacherPreview;
  const list=state.checkins.filter(c=>group.includes(c.classroomId)&&!(teacherPreview&&c.userId===state.user.id&&c.classroomId===room.id&&day(c.createdAt)===day(Date.now())));
  const others=new Set(list.filter(c=>c.userId!==state.user.id&&day(c.createdAt)===day(Date.now())).map(c=>c.userId));
  return `${teacherPreview?`<div class="teacher-preview between" role="status">未打卡预览，不会修改今天的记录。<button class="link" data-action="end-preview">退出预览</button></div>`:''}
  ${heading(esc(state.user.name)+'，您好！',esc(roomLabel(room)))}
  ${rooms.length>1?`<div class="field"><label for="teacher-scope">切换任教教室</label><select id="teacher-scope">${rooms.map(r=>`<option value="${esc(r.id)}" ${r.id===room.id?'selected':''}>${esc(roomLabel(r))}（${checkedToday(r)&&!(r.id===room.id&&teacherPreview)?'已打卡':'未打卡'}）</option>`).join('')}</select></div>`:''}
  <section class="teacher-checkin-card ${checked?'is-checked':''}">
  <div class="teacher-today">${icon(checked?'check':'sun')} ${dt(Date.now())} · ${checked?'今天已打卡':'今天还没有打卡'}</div>
  <h2>${checked?'今天的课堂已经记下了':'记录今天的课堂'}</h2>
  <p>${checked?'谢谢您的分享。也可以在记录下方补充心得。':'上传课堂照片或视频，写下今天的课堂记录。'}</p>
  ${btn(checked?'查看今天的记录':'拍照打卡',checked?'nav:mine':'new-checkin',checked?'file':'camera')}
  ${checked?'<button class="teacher-record-link" data-action="preview-unchecked">预览未打卡页面</button>':'<button class="teacher-record-link" data-action="nav:mine">查看以前的打卡</button>'}
  </section><div class="between teacher-section-title"><h2>同校老师的课堂</h2><button class="link" data-action="nav:teams">查看团队</button></div>
  <p class="teacher-feed-note">同一项目今天已有 ${others.size} 位其他老师打卡。给他们一点鼓励，或留言交流教学心得。</p>
  <section class="panel">${activities(list)}</section>`;
}
function teacherActivity(c){
  const mine=c.userId===state.user.id,author=person(c.userId)?.name||'老师',liked=c.likes.includes(state.user.id),comments=c.comments||[];
  const stamp=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return `<article class="activity-item"><span class="avatar">${esc(author.slice(0,1))}</span><div>
  <div class="activity-meta"><strong>${esc(author)}${mine?'（我）':''}</strong>${tag(c.category||'课堂打卡','orange')}<time>${stamp(c.createdAt)}</time></div>
  <div class="activity-school">${esc(roomLabel(state.classrooms.find(r=>r.id===c.classroomId)))}</div>
  <h3 class="activity-title">${esc(c.title)}</h3><p class="activity-text">${esc(c.text)}</p>
  ${c.images.length?`<div class="activity-images">${c.images.map(src=>`<img src="${esc(src)}" alt="${esc(c.title)}" data-action="photo:${esc(src)}" loading="lazy">`).join('')}</div>`:''}
  ${(c.videos||[]).map(src=>`<video class="lesson-video" src="${esc(src)}" controls playsinline preload="metadata" controlslist="nodownload"></video>`).join('')}
  ${c.reflection?`<div class="lesson-reflection"><strong>教学心得</strong><p>${esc(c.reflection)}</p></div>`:''}
  <div class="activity-foot"><span>${c.students} 位学生 · ${c.minutes} 分钟</span>${mine?tag(c.reviewed?'工作人员已整理':'已提交',c.reviewed?'green':''):''}
  <button data-action="like:${esc(c.id)}" aria-pressed="${liked}">${icon('heart')} ${liked?'已鼓励':'鼓励一下'}${c.likes.length?' '+c.likes.length:''}</button>
  <button data-action="lesson-comment:${esc(c.id)}">${icon('edit')}${mine?'补充心得':'评论'}${comments.length?' '+comments.length:''}</button></div>
  ${comments.length?`<div class="lesson-comments">${comments.map(m=>`<div><div class="between"><strong>${esc(m.name||person(m.userId)?.name||'老师')}${m.userId===c.userId?'（作者）':''}</strong><time>${stamp(m.createdAt)}</time></div><p>${esc(m.text)}</p></div>`).join('')}</div>`:''}
  </div></article>`;
}
function commentForm(id){
  const c=state.checkins.find(x=>x.id===id);
  if(!c)return;
  const mine=c.userId===state.user.id;
  modal(mine?'补充心得':'写评论',`<form id="lesson-comment-form" data-id="${esc(c.id)}"><div class="field"><label for="lesson-comment">${esc(c.title)}</label><textarea required id="lesson-comment" name="text" maxlength="500" placeholder="${mine?'分享这次上课的感受…':'和老师交流一下吧…'}"></textarea></div><p class="teacher-feed-note">最多 500 字。同校同项目的老师可以看到您的留言。</p>${submit(mine?'发布心得':'发表评论')}</form>`);
  $('#lesson-comment').focus();
}
function teacherTeam(){
  const room=teacherRoom();
  if(!room)return empty('还没有关联任教教室，请联系机构老师。');
  const group=teacherGroup(room);
  const peers=state.users.filter(u=>u.classroomIds?.some(id=>group.includes(id)));
  return `${heading('老师团队',esc(roomLabel(room)),btn('返回课堂','nav:home','home',true))}
  <section class="panel"><div class="panel-head"><h2>今日打卡情况</h2><p>仅显示同校、同项目的老师。</p></div>
  ${peers.map(u=>{
    const done=state.checkins.some(c=>group.includes(c.classroomId)&&c.userId===u.id&&day(c.createdAt)===day(Date.now()));
    return `<div class="between teacher-peer"><strong>${esc(u.name)}${u.id===state.user.id?'（我）':''}</strong>${tag(done?'今天已打卡':'今天未打卡',done?'green':'')}</div>`;
  }).join('')||empty('暂时没有其他老师。')}</section>`;
}
function startCheckin(){
  const room=teacherRoom();
  if(!room)return toast('请联系机构老师关联教室。');
  if(checkedToday(room)&&!teacherPreview){
    const next=assignedRooms().find(r=>!checkedToday(r));
    if(!next){view='mine';render();return toast('今天已经打卡成功，下面是您的课堂记录。')}
    currentRoomId=next.id;
    view='home';render();
  }
  checkinForm();
}
function updatePhotos(){
  const thumbs=$('#upload-thumbs');
  if(thumbs)thumbs.innerHTML=uploads.map((src,i)=>`<div class="upload-thumb"><img src="${esc(src)}" alt="第 ${i+1} 张课堂照片"><button type="button" data-action="remove-photo:${i}" aria-label="删除第 ${i+1} 张照片">删除</button></div>`).join('')+(checkinVideo?`<div class="upload-thumb"><video class="lesson-video" src="${esc(checkinVideo)}" controls playsinline preload="metadata"></video><button type="button" data-action="remove-video">删除视频</button></div>`:'');
  const status=$('#upload-status');
  if(status)status.textContent=uploadBusy?'正在上传，请稍等…':uploads.length||checkinVideo?`已上传 ${[uploads.length?uploads.length+' 张照片':'',checkinVideo?'1 个视频':''].filter(Boolean).join('、')}。`:'还没有选择照片或视频';
  document.querySelectorAll('.photo-action').forEach(x=>x.classList.toggle('busy',uploadBusy));
  const submit=$('#checkin-form [type=submit]');
  if(submit)submit.disabled=uploadBusy||teacherPreview;
}
function myCheckins(){const list=state.checkins.filter(c=>c.userId===state.user.id);return `${heading('我的课堂记录','把陪伴写进日常，把成长留在这里。',btn('课堂打卡','new-checkin','camera'))}<div class="panel progress-summary"><div><strong>${list.length}</strong><p>累计打卡</p></div><div><strong>${list.reduce((s,c)=>s+c.students,0)}</strong><p>参与学生人次</p></div><div><strong>${list.reduce((s,c)=>s+c.minutes,0)}</strong><p>课堂分钟</p></div></div><section class="panel" style="margin-top:22px">${activities(list)}</section>`}
function postCards(list){return list.length?`<div class="post-cards">${list.map(p=>`<article class="panel post-card" data-action="post:${p.id}" tabindex="0" role="button"><img src="${esc(p.cover)}" alt="${esc(p.title)}"><div class="post-card-body">${tag(p.status==='published'?'已发布':p.status==='pending'?'待审核':'草稿',p.status==='published'?'green':'orange')} <span class="small muted">${esc(teamNames(p.teamIds))}</span><h3>${esc(p.title)}</h3><p>${esc(p.summary||'打开查看完整项目故事')}</p><div class="between"><span>${dt(p.publishedAt||p.createdAt)} · 为爱黔行公益</span><span>${state.user.role==='staff'?p.views.length+' 位伙伴已查看':'专属反馈'}</span></div></div></article>`).join('')}</div>`:empty('暂时没有动态，新的项目故事正在路上。')}
function posts(){return `${heading('图文动态','整理真实故事，审核后定向分享给关联的公益伙伴。',btn('新建图文','new-post','edit'))}<div class="tabs" style="margin:0 0 23px">${[['all','全部动态'],['published','已发布'],['pending','待审核'],['draft','草稿箱']].map(([v,t])=>`<button data-action="filter:${v}" class="${filter===v?'active':''}">${t}</button>`).join('')}</div>${postCards(state.posts.filter(p=>filter==='all'||p.status===filter))}`}
function donorNav(){
  const joined=state.schools.length>0;
  return [[joined?'home':'updates','home','专属动态'],[joined?'discover':'home','heart','项目广场']];
}
let donorAccount;
function donor(){
  if(donorAccount!==state.user.id){
    donorAccount=state.user.id;
    timelineSchool='all';timelineMonth='';
  }
  if(!state.schools.some(s=>s.id===timelineSchool))timelineSchool='all';
  return '<section class="donor-space">'+(view===donorNav()[1][0]?projectGallery():donorTimeline())+'</section>';
}
function donorTimeline(){
  const items=state.posts.filter(p=>timelineSchool==='all'||p.teamIds.includes(timelineSchool))
    .map(p=>({at:p.publishedAt||p.createdAt,post:p}));
  if(timelineSchool==='all')for(const n of state.notifications){
    if(!n.postId)items.push({at:n.createdAt,message:n});
  }
  const visible=items.filter(x=>!timelineMonth||day(x.at).slice(0,7)===timelineMonth)
    .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  let previous='';
  const feed=visible.map(({at,post:p,message:n})=>{
    const date=day(at),separator=date!==previous?`<li class="letter-date"><time datetime="${date}">${new Date(at).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric'})}</time></li>`:'';
    previous=date;
    const sender=p?teamNames(p.teamIds):'为爱黔行公益';
    const image=p?.blocks.find(b=>b.type==='image')?.src;
    const text=p?p.summary||p.blocks.find(b=>b.type==='text')?.text:n.text;
    return `${separator}<li class="letter-row"><span class="avatar" aria-hidden="true">${icon(p?'school':'leaf')}</span>
      <article><div class="letter-from"><strong>${esc(sender)}</strong><time datetime="${esc(at)}">${new Date(at).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false})}</time></div>
      <div class="letter-bubble"><h3>${esc(p?p.title:n.title)}</h3>
      ${text?`<p>${esc(text)}</p>`:''}
      ${image?`<img loading="lazy" draggable="false" alt="${esc(p.title)}" src="${esc(image)}">`:''}
      ${p?`<button class="link" data-action="post:${esc(p.id)}">查看完整反馈 ${icon('file')}</button>`:''}</div></article></li>`;
  }).join('');
  const joined=state.schools.length>0;
  return `${heading('专属动态',joined?`你支持了 ${state.schools.length} 所学校，已收到 ${state.posts.length} 篇项目反馈。`:'合作确认后，学校的最新反馈会显示在这里。',joined?btn('我关注的团队','donor-teams','users',true):'')}
    <section class="panel letter-panel"><div class="letter-heading between"><h2>项目进展与来信</h2><span>最新消息在前</span></div>
    ${joined?timelineControls():''}
    ${feed?`<ol class="letter-feed">${feed}</ol>`:empty(timelineSchool!=='all'||timelineMonth?'当前筛选范围内暂无反馈。':'还没有收到来信。')}
    </section><div class="donor-more">${btn('浏览待认领 / 待冠名项目','nav:'+donorNav()[1][0],'heart',true)}</div>`;
}
function projectGallery(){
  const items=[...state.opportunities].sort((a,b)=>Number(b.available)-Number(a.available));
  const open=items.filter(x=>x.available).length;
  return `${heading('待认领 / 待冠名项目',`${state.schools.length?'这里展示你尚未合作的项目。':'欢迎了解各地的公益项目。'}共有 ${items.length} 个项目，其中 ${open} 个开放申请。`)}
    <div class="project-grid">${items.map(x=>{
      const pending=x.claim?.status==='pending';
      const photo=['dance','music','hero'].includes(x.photo)?x.photo:'hero';
      return `<article class="panel opportunity"><img src="/assets/${photo}.jpg" alt="公益项目示意图" loading="lazy">
        <div class="opportunity-body"><div>${tag(pending?'已申请'+x.claim.kind:x.available?'待认领 / 待冠名':'已有合作安排',pending?'green':x.available?'orange':'')}</div>
        <h2>${esc(x.schoolName)}</h2><p>${esc(x.projectName)}<br>${esc(x.roomName)}</p>
        <p class="project-area">${esc([x.region,x.children?`全校 ${x.children} 名学生`:''].filter(Boolean).join(' · '))}</p>
        <div class="opportunity-action">${pending?`<span>${dt(x.claim.createdAt)} 已提交，等待机构确认</span>`:
          !x.available?'<span>暂不开放申请</span>':state.preview?'<button class="btn" disabled>申请合作（只读预览）</button>':
          btn(x.claim?.status==='declined'?'重新申请合作':'申请认领或冠名','apply-project:'+esc(x.classroomId),'heart')}</div></div></article>`;
    }).join('')}</div>${items.length?'':empty('暂时没有其他项目，感谢你的支持。')}`;
}
function applicationForm(id){
  const x=state.opportunities.find(o=>o.classroomId===id);
  if(state.preview||!x?.available||x.claim?.status==='pending')return;
  modal('申请项目合作',`<form id="donor-application" data-id="${esc(id)}">
    <p class="notice">${esc(x.schoolName)} · ${esc(x.projectName)} · ${esc(x.roomName)}<br>机构会通过你留下的联系方式跟进，合作结果将在站内通知。</p>
    <div class="field"><label for="claim-kind">合作方式</label><select name="kind" id="claim-kind"><option>认领</option><option>冠名</option></select></div>
    <div class="field"><label for="claim-contact">联系方式</label><input id="claim-contact" name="contact" required maxlength="100" placeholder="手机号、微信或邮箱"></div>
    <div class="field"><label for="claim-note">合作意向（选填）</label><textarea id="claim-note" name="note" maxlength="500" placeholder="可以写下希望了解的内容或冠名想法"></textarea></div>
    ${submit('提交合作意向')}</form>`);
}
function teamProjects(team){
  const ids=new Set(state.classrooms.filter(c=>c.schoolId===team.id).map(c=>c.projectId));
  return state.projects.filter(p=>ids.has(p.id)).map(p=>tag(p.name,'orange')).join(' ')||tag(team.project,'orange');
}
function teams(inDialog=false){return `${inDialog?'':heading(state.user.role==='donor'?'我关注的团队':'同行团队',state.user.role==='donor'?'每一次陪伴，都连接着一个真实的课堂。':'学校、老师与公益伙伴，在这里连接。',state.user.role==='staff'?btn('新建团队','new-team','plus'):'')}<div class="team-cards">${state.teams.map(t=>`<section class="panel team-card"><img src="/assets/${t.photo}.jpg" alt="官网项目示意图"><div class="team-card-body">${teamProjects(t)}<h2 style="margin-top:14px">${esc(t.name)}</h2><p>${esc(t.school)}<br>${esc(t.location)}</p><div class="team-card-stats"><span><b>${t.children}</b>位学生</span>${state.user.role!=='donor'?`<span><b>${state.checkins.filter(c=>c.teamId===t.id).length}</b>次打卡</span>`:`<span><b>${state.posts.filter(p=>p.teamIds.includes(t.id)).length}</b>篇动态</span>`}</div></div></section>`).join('')}</div>${state.teams.length?'':empty('还没有关联团队，请联系工作人员。')}`}
function invites(){return `${heading('邀请与成员','工作人员发放邀请码，精准绑定角色与团队；邀请码 7 天内有效且仅可使用一次。',btn('创建邀请码','new-invite','key'))}<section class="panel"><div class="panel-head"><h2>邀请码记录</h2></div><div class="table-wrap"><table><thead><tr><th>邀请码</th><th>身份 / 团队</th><th>有效期</th><th>状态</th><th>操作</th></tr></thead><tbody>${state.invites.map(i=>`<tr><td><strong>${esc(i.code)}</strong></td><td>${roleNames[i.role]}<br><span class="small muted">${esc(teamNames(i.teamIds))}</span></td><td>${dt(i.expiresAt)}</td><td>${tag(i.revoked?'已撤销':i.usedAt?'已使用':Date.parse(i.expiresAt)<Date.now()?'已过期':'待使用',i.usedAt?'green':'orange')}</td><td>${!i.usedAt&&!i.revoked?`<button class="link" data-action="revoke:${i.id}">撤销</button>`:'—'}</td></tr>`).join('')}</tbody></table>${state.invites.length?'':empty('尚未创建邀请码。')}</div></section><section class="panel" style="margin-top:24px"><div class="panel-head"><h2>成员与团队关系</h2></div><div class="table-wrap"><table><thead><tr><th>成员</th><th>身份</th><th>关联团队</th><th>操作</th></tr></thead><tbody>${state.users.map(u=>`<tr><td><strong>${esc(u.name)}</strong><br><span class="small muted">${esc(u.username)}</span></td><td>${roleNames[u.role]}</td><td>${u.role==='staff'?'全部团队':u.role==='teacher'?assignmentLabel(u):esc(teamNames(u.teamIds)||'暂无合作')}</td><td>${u.role==='staff'?'最高权限':u.role==='teacher'?`<button class="link" data-action="correct-profile:${u.id}">更正登记</button>`:`<button class="link" data-action="membership:${u.id}">调整关系</button>`}</td></tr>`).join('')}</tbody></table></div></section>`}
function reminders(){return `${feedbackReminders()}${heading('打卡提醒','持续关心一线老师，让每一份陪伴都有回应。',btn('设置提醒周期','settings','settings',true))}<div class="notice">当前提醒周期：${state.settings.reminderDays} 天。按最近一次打卡自动计算；无打卡记录时按加入时间计算。提醒展示在本站，工作人员跟进后会给老师发送站内消息。</div><section class="panel"><div class="table-wrap"><table><thead><tr><th>老师 / 学校</th><th>最近打卡</th><th>状态</th><th>最近跟进</th><th>操作</th></tr></thead><tbody>${state.reminders.map(u=>`<tr><td><strong>${esc(u.name)}</strong><br><span class="small muted">${esc(team(u.teamId)?.school)}</span></td><td>${u.lastAt?dt(u.lastAt):'尚未打卡'}</td><td>${tag(u.days+' 天未打卡','red')}</td><td>${u.followups[0]?esc(u.followups[0].note.slice(0,25)):'待跟进'}</td><td><button class="link" data-action="follow:${u.id}">记录跟进</button></td></tr>`).join('')}</tbody></table>${state.reminders.length?'':empty('暂无超过周期未打卡的老师。')}</div></section>`}
function audit(){return `${heading('操作记录','从素材到反馈，每一次重要操作都有迹可循。')}<section class="panel"><div class="table-wrap"><table><thead><tr><th>时间</th><th>操作人</th><th>操作</th><th>关联内容</th></tr></thead><tbody>${state.audit.map(a=>`<tr><td>${esc(new Date(a.createdAt).toLocaleString('zh-CN'))}</td><td>${esc(a.actor)}</td><td>${esc(a.action)}</td><td>${esc(a.target)}</td></tr>`).join('')}</tbody></table>${state.audit.length?'':empty('开始使用后，关键操作将记录在这里。')}</div></section>`}
function modal(title,body,wide=false){$('#overlay').innerHTML=`<div class="modal-shade"><section role="dialog" aria-modal="true" aria-label="${esc(title)}" class="modal ${wide?'wide':''}"><div class="modal-header"><h2>${title}</h2><button class="icon-button modal-close" data-action="close" title="关闭">${icon('close')}${state?.user.role==='teacher'?'<span>返回</span>':''}</button></div><div class="modal-body">${body}</div></section></div>`;if(state?.user.role!=='teacher')$('.modal input, .modal textarea, .modal button')?.focus()}
function close(){if(uploadBusy){toast('素材正在上传，请稍等再返回');return}const form=$('#checkin-form');if(form&&!teacherPreview)roomDrafts.set(form.elements.classroomId.value,{values:Object.fromEntries(new FormData(form)),images:[...uploads],video:checkinVideo});$('#overlay').innerHTML=''}
function teamChecks(selected=[],radio=false){return `<div class="team-checks">${state.teams.map(t=>`<label><input type="${radio?'radio':'checkbox'}" name="teamIds" value="${t.id}" ${selected.includes(t.id)?'checked':''}>${esc(t.school||t.name)}</label>`).join('')}</div>`}
const field=(label,name,placeholder='',type='text',value='')=>`<div class="field"><label>${label}</label><input type="${type}" name="${name}" placeholder="${placeholder}" value="${esc(value)}" required></div>`;
const submit=text=>`<p class="form-error" id="form-error"></p><div class="modal-footer"><button class="btn secondary" type="button" data-action="close">取消</button><button class="btn" type="submit">${text}</button></div>`;
function checkinForm(){
  const room=teacherRoom(),checkinDraft=teacherPreview?null:roomDrafts.get(room.id);
  uploads=checkinDraft?[...checkinDraft.images]:[];
  checkinVideo=checkinDraft?.video||'';
  uploadBusy=false;
  const last=state.checkins.find(c=>c.userId===state.user.id&&c.classroomId===room.id);
  modal(teacherPreview?'打卡表单预览':'课堂打卡',`<form id="checkin-form">
  ${teacherPreview?'<p class="teacher-preview">仅供预览，无法上传或提交。请返回后退出预览。</p>':''}
  <fieldset ${teacherPreview?'disabled':''}><input name="classroomId" type="hidden" value="${esc(room.id)}">
  <p class="teacher-scope-label">${esc(roomLabel(room))}</p><section class="checkin-step"><h3><span>1</span>上传课堂照片或视频</h3><p>至少选择一张照片或一个视频。</p><div class="photo-actions"><label class="photo-action primary">${icon('camera')}打开相机<input id="checkin-camera" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden></label><label class="photo-action">${icon('image')}从相册选择<input id="checkin-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></label></div><label class="photo-action lesson-clip">${icon('upload')}选择 MP4 视频<input id="checkin-video" type="file" accept="video/mp4" hidden></label><div id="upload-status" class="upload-status" role="status" aria-live="polite">还没有选择照片</div><div id="upload-thumbs" class="upload-thumbs"></div><p class="photo-help">最多 9 张照片和 1 个 MP4 视频，每个文件不超过 5 MB。</p></section><section class="checkin-step"><h3><span>2</span>写一句课堂记录</h3><div class="field"><label for="category-choice">这是什么课堂？</label><select id="category-choice" name="category"><option>日常课堂</option><option>器乐练习</option><option>合唱排练</option><option>教师培训</option><option>活动反馈</option></select></div><label for="lesson-text" class="sr-only">今天的课堂记录</label><textarea id="lesson-text" name="text" required maxlength="4000" placeholder="例如：今天练习了合唱，孩子们唱得很认真。"></textarea><div class="field"><label for="lesson-reflection">教学心得 <span class="optional">（选填）</span></label><textarea id="lesson-reflection" name="reflection" maxlength="1000" placeholder="今天有什么收获？下次想试试什么方法？"></textarea></div><div class="field"><label for="lesson-title">课堂名称 <span class="optional">（可以不填）</span></label><input id="lesson-title" type="text" name="title" maxlength="100" placeholder="例如：合唱课"></div><div class="form-row"><div class="field"><label for="lesson-students">学生人数</label><input id="lesson-students" type="number" inputmode="numeric" name="students" min="1" max="1000" required value="${last?.students||''}" placeholder="多少人"></div><div class="field"><label for="lesson-minutes">上课分钟</label><input id="lesson-minutes" type="number" inputmode="numeric" name="minutes" min="1" max="480" required value="${last?.minutes||40}"></div></div><p class="photo-help">${last?'人数和时长已填入上次记录，有变化可以修改。':'请填写今天的人数和上课时长。'}</p></section><section class="checkin-step"><h3><span>3</span>确认后提交</h3><label class="checkbox consent-label"><input type="checkbox" name="consent" required><span>课堂影像已获授权，孩子的隐私已处理好。</span></label><p class="photo-help">同校同项目的老师可以看到您的分享。捐赠人看到的内容由工作人员审核。</p></section><p class="form-error" id="form-error" role="alert" tabindex="-1"></p><div class="modal-footer checkin-submit"><button class="btn" type="submit">${icon('check')}提交打卡</button></div></fieldset></form>`);if(checkinDraft){Object.entries(checkinDraft.values).forEach(([name,value])=>{const input=$('#checkin-form').elements.namedItem(name);if(input&&input.type!=='file'){if(input.type==='checkbox')input.checked=value==='on';else input.value=value}})}updatePhotos()}
function newDraft(source){draft=source?{title:source.title,summary:'',teamIds:[source.teamId],blocks:[{type:'text',text:source.text,schoolIds:[source.teamId],classroomIds:source.classroomId?[source.classroomId]:[]},...source.images.map(src=>({type:'image',src,schoolIds:[source.teamId],classroomIds:source.classroomId?[source.classroomId]:[]}))],sourceIds:[source.id]}:{title:'',summary:'',teamIds:[],blocks:[{type:'text',text:''}],sourceIds:[]};view='editor';render()}
function editor(){return `${heading(draft.id?'编辑图文草稿':'写一封来自大山的回信','用真实的图文，向同行伙伴讲述项目的成长。',btn('保存草稿','save-draft','check'))}<div class="editor-layout"><section class="panel editor-main"><input class="editor-title" id="post-title" maxlength="100" placeholder="在这里输入图文标题" value="${esc(draft.title)}"><div class="editor-toolbar"><button data-action="block:text">正文</button><button data-action="block:heading">小标题</button><button data-action="block:quote">引用</button><button data-action="block:image">插入图片</button><span class="muted small">分段图文编辑</span></div><div id="blocks">${draft.blocks.map((b,i)=>`<div class="editor-block ${b.type}">${b.type==='image'?`<img src="${esc(b.src)}" alt="正文图片">`:`<textarea data-block="${i}" placeholder="${b.type==='heading'?'小标题':b.type==='quote'?'输入引用内容':'在这里写下课堂的故事…'}">${esc(b.text)}</textarea>`}<label class="scope-label">可见范围 <select data-scope="${i}"><option value="">共同内容 · 所有关联学校</option>${state.classrooms.filter(c=>draft.teamIds.includes(c.schoolId)).map(c=>`<option value="room:${c.id}" ${b.classroomIds?.includes(c.id)?'selected':''}>${esc(roomLabel(c))}专属</option>`).join('')}${draft.teamIds.map(id=>`<option value="${id}" ${!b.classroomIds?.length&&b.schoolIds?.includes(id)?'selected':''}>${esc(team(id)?.school)} · 专属</option>`).join('')}</select></label><button title="删除该段" class="block-remove" data-action="remove-block:${i}">×</button></div>`).join('')}</div><input id="editor-photo" type="file" accept="image/jpeg,image/png,image/webp" hidden></section><aside class="panel editor-settings"><h2 style="margin-bottom:22px">反馈设置</h2><div class="field"><label>内容摘要</label><textarea id="post-summary" maxlength="300" placeholder="用于动态列表展示">${esc(draft.summary)}</textarea></div><div class="notice">标题、摘要及标为“共同内容”的段落会向所有获授权的收件人展示；学校个别情况请放入对应的专属段落。</div><div class="field"><label>关联学校</label>${teamChecks(draft.teamIds)}<small>可关联多所学校，专属段落仅对应资助人可见。</small></div><div class="notice">发布前需人工确认内容适宜、素材授权与团队关系。保存为草稿后，可预览并审核发布。</div><button class="btn secondary" style="width:100%" data-action="preview-draft">预览图文</button></aside></div>`}
function captureDraft(){document.querySelectorAll('[data-scope]').forEach(x=>{const b=draft.blocks[Number(x.dataset.scope)];if(x.value.startsWith('room:')){const id=x.value.slice(5);b.classroomIds=[id];b.schoolIds=[state.classrooms.find(c=>c.id===id).schoolId]}else {b.classroomIds=[];b.schoolIds=x.value?[x.value]:[]}});draft.title=$('#post-title').value;draft.summary=$('#post-summary').value;draft.teamIds=[...document.querySelectorAll('input[name=teamIds]:checked')].map(x=>x.value);document.querySelectorAll('[data-block]').forEach(x=>draft.blocks[Number(x.dataset.block)].text=x.value)}
function articleBody(p,preview=false){return `<article class="article"><h1>${esc(p.title||'未命名图文')}</h1><div class="article-meta">为爱黔行公益　${dt(p.publishedAt||Date.now())}<br><br>${esc(teamNames(p.teamIds))}${preview?' · 预览':''}</div>${p.blocks.map(b=>b.type==='image'?`<img src="${esc(b.src)}" alt="项目反馈图片" draggable="false"><div class="watermark">为爱黔行 · 专属项目反馈 · 仅供查看</div>`:b.type==='heading'?`<h2>${esc(b.text)}</h2>`:b.type==='quote'?`<blockquote>${esc(b.text)}</blockquote>`:`<p>${esc(b.text)}</p>`).join('')}<div class="read-note">专属反馈仅供查看，请勿转发涉及儿童隐私的影像。</div></article>`}
async function openPost(id){const p=state.posts.find(x=>x.id===id);if(!p)return;modal(p.status!=='published'?'草稿预览':'团队专属动态',articleBody(p)+(state.user.role==='staff'?`<div class="modal-footer">${p.status!=='published'?`<button class="btn secondary" data-action="edit-post:${id}">继续编辑</button><button class="btn secondary" data-action="submit-review:${id}">提交审核</button><button class="btn" data-action="review:${id}">审核并发布</button>`:`<button class="btn secondary" data-action="withdraw:${id}">撤回为草稿</button>`}</div>`:''),true);if(!state.preview&&p.status==='published')await api('posts/'+id+'/view',{})}
async function uploadFiles(files){let urls=[];for(const f of files){if(f.size>5*1024*1024)throw Error('每个文件不能超过 5 MB');const data=await new Promise((resolve,reject)=>{const r=new FileReader;r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f)});urls.push((await api('upload',{data})).url)}return urls}
async function action(a){
 if(state?.preview&&(a==='logout'||a==='exit-preview')){
  history.replaceState(null,'',location.pathname);view='sponsors';await refresh();return
 }
 if(await workspaceAction(a))return;const [act,...parts]=a.split(':'),id=parts.join(':');if(act==='preview-unchecked'||act==='end-preview'){teacherPreview=act==='preview-unchecked';return render()}if(teacherPreview&&['like','lesson-comment'].includes(act))return toast('请先退出预览，再与其他老师互动。');if(act==='lesson-comment')return commentForm(id);if(act==='remove-video'){if(uploadBusy)return;checkinVideo='';return updatePhotos()}if(act==='checkin-done'){close();view='mine';render();return}if(act==='remove-photo'){if(uploadBusy)return;uploads.splice(Number(id),1);return updatePhotos()}if(act==='close')return close();if(act==='login'||act==='register')return login(act==='register');if(act==='demo'){loginRole=id;return login()};if(act==='nav'){teacherPreview=false;selectedSchool=null;materialSelection.clear();view=id;filter='all';query='';return render()};if(act==='logout'){await api('logout',{});return login()};if(act==='filter'){filter=id;return render()};if(act==='new-checkin')return startCheckin();if(act==='new-post')return newDraft();if(act==='use')return newDraft(state.checkins.find(c=>c.id===id));if(act==='like'){await api('checkins/'+id+'/like',{});return refresh()};if(act==='photo')return modal('课堂瞬间',`<img class="photo-view" src="${esc(id)}" alt="课堂照片">`);if(act==='post')return openPost(id);if(act==='edit-post'){draft=structuredClone(state.posts.find(p=>p.id===id));close();view='editor';return render()};if(act==='block'){captureDraft();if(id==='image')return $('#editor-photo').click();draft.blocks.push({type:id,text:''});return render()};if(act==='remove-block'){captureDraft();draft.blocks.splice(Number(id),1);return render()};if(act==='preview-draft'){captureDraft();return modal('图文预览',articleBody(draft,true),true)};if(act==='save-draft'){captureDraft();await api('posts',draft);view='posts';filter='draft';toast('草稿已保存，可预览审核后发布');return refresh()};if(act==='review'){const p=state.posts.find(p=>p.id===id);return modal('发布前审核',`<form id="publish-form" data-id="${id}"><div class="notice">发布后，${esc(teamNames(p.teamIds))} 对应的资助人将收到站内通知。其他团队的资助人无法查看。</div><label class="checkbox"><input name="reviewed" type="checkbox" required>我已核对学校与资助团队的对应关系，确认文字、照片及儿童隐私处理符合发布要求。</label>${submit('确认审核并发布')}</form>`)};if(act==='withdraw'){await api('posts/'+id+'/withdraw',{});close();await refresh();return toast('已撤回，资助人将无法继续查看该动态')};if(act==='new-invite')return modal('创建专属邀请码',`<form id="invite-form"><div class="field"><label>邀请身份</label><select name="role" id="invite-role"><option value="donor">达人 / 资助伙伴</option><option value="teacher">乡村老师</option></select></div><div class="notice">邀请尚未合作的捐赠人时，学校可留空。注册后可浏览项目、提交意向，确认合作后才可查看专属反馈。</div><div class="field"><label>关联学校</label><div id="invite-teams">${teamChecks()}</div><small>捐赠人可选零所或多所学校，老师须选一所。</small></div>${submit('生成邀请码')}</form>`);if(act==='revoke'){await api('invites/'+id+'/revoke',{});await refresh();return toast('邀请码已撤销')};if(act==='new-team')return modal('添加同行团队',`<form id="team-form">${field('团队名称','name','例如 山间回响团队')}${field('学校名称','school','请输入学校全称')}${field('学校所在地','location','例如 贵州 · 黔东南')}${submit('创建团队')}</form>`);if(act==='settings')return modal('打卡提醒设置',`<form id="settings-form">${field('连续多少天未打卡时提醒','reminderDays','1–90 天','number',state.settings.reminderDays)}<div class="notice">系统在工作人员打开工作台时刷新提醒，页面打开期间每分钟更新。当前为站内提醒，尚未接入短信、邮件或飞书。</div>${submit('保存设置')}</form>`);if(act==='follow'){const u=state.users.find(u=>u.id===id);return modal('跟进 '+esc(u.name),`<form id="follow-form" data-id="${id}"><div class="field"><label>跟进记录 / 发给老师的提醒</label><textarea name="note" required placeholder="例如：老师您好，最近课堂开展得还顺利吗？方便时记得分享课堂记录。"></textarea></div>${state.reminders.find(u=>u.id===id)?.followups.map(f=>`<div class="notice">${dt(f.createdAt)} · ${esc(f.actor)}<br>${esc(f.note)}</div>`).join('')||''}${submit('记录并发送站内提醒')}</form>`)};if(act==='membership'){const u=state.users.find(u=>u.id===id);return modal('调整 '+esc(u.name)+' 的团队',`<form id="membership-form" data-id="${id}">${teamChecks(u.role==='teacher'?[u.teamId]:u.teamIds,u.role==='teacher')}${submit('保存关系')}</form>`)};if(act==='notifications'){modal('消息通知',state.notifications.length?state.notifications.map(n=>`<div class="notification-item"><div class="between"><strong>${esc(n.title)}</strong>${!n.read?tag('未读','orange'):''}</div><p>${esc(n.text)}</p><div class="between"><span class="small muted">${dt(n.createdAt)}</span>${n.postId&&state.posts.some(p=>p.id===n.postId)?`<button class="link" data-action="post:${n.postId}">查看动态</button>`:''}</div></div>`).join(''):empty('暂时没有新消息'));if(state.preview)return;await api('notifications/read',{});state.notifications.forEach(n=>n.read=true);return}}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-action]');if(!el||el.disabled)return;el.disabled=true;try{await action(el.dataset.action)}catch(err){toast(err.message)}finally{el.disabled=false}});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='Enter'&&e.target.matches('[role=button]'))e.target.click()});
document.addEventListener('contextmenu',e=>{if(e.target.closest('.article img, .letter-bubble img'))e.preventDefault()});
document.addEventListener('change',async e=>{try{if(e.target.id==='teacher-school'||e.target.id==='teacher-project')return profileChoices(e.target.id==='teacher-school');if(e.target.id==='teacher-scope'){teacherPreview=false;currentRoomId=e.target.value;return render()}if(e.target.id==='team-filter'){filter=e.target.value;render()}if(e.target.id==='invite-role')$('#invite-teams').innerHTML=teamChecks([],e.target.value==='teacher');if(['checkin-photos','checkin-camera','checkin-video'].includes(e.target.id)){
  const files=[...e.target.files],video=e.target.id==='checkin-video';
  e.target.value='';
  if(!files.length||teacherPreview)return;
  if(uploadBusy)throw Error('素材还在上传，请稍等');
  if(video&&files[0].type!=='video/mp4')throw Error('请选择 MP4 格式的视频');
  if(video&&checkinVideo)throw Error('最多上传 1 个视频，请先删除已有视频');
  if(!video&&uploads.length+files.length>9)throw Error('最多上传 9 张照片，可以先删除不需要的照片');
  uploadBusy=true;updatePhotos();
  try{
    for(const f of files){
      const [url]=await uploadFiles([f]);
      if(video)checkinVideo=url;else uploads.push(url);
      updatePhotos();
    }
    $('#checkin-form #form-error').textContent='';
  }finally{uploadBusy=false;updatePhotos()}
}if(e.target.id==='editor-photo'){captureDraft();toast('正在上传图片…');const urls=await uploadFiles(e.target.files);draft.blocks.push(...urls.map(src=>({type:'image',src})));render();toast('图片已插入正文')}}catch(err){toast(err.message);const error=$('#checkin-form #form-error');if(error){error.textContent=err.message;error.focus()}}});
let searchTimer;document.addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{const pos=e.target.selectionStart;render();$('#search')?.focus();$('#search')?.setSelectionRange(pos,pos)},300)}});
document.addEventListener('submit',async e=>{e.preventDefault();const form=e.target,b=Object.fromEntries(new FormData(form)),button=form.querySelector('[type=submit]');if(!button)return;if(form.id==='checkin-form'&&teacherPreview)return;if(form.id==='checkin-form'&&uploadBusy){toast('素材还在上传，请稍等');return}if(form.id==='checkin-form'&&!uploads.length&&!checkinVideo){const error=form.querySelector('#form-error');error.textContent='请先上传一张照片或一个视频。';error.focus();return}button.disabled=true;const error=form.querySelector('#form-error');if(error)error.textContent='';try{if(await workspaceSubmit(form,b)){return}else if(form.id==='login'){state=await api('login',b);view='home';filter='all';render()}else if(form.id==='register'){await api('register',b);login();toast('注册成功，请使用新账号登录')}else if(form.id==='teacher-profile'){
  if(!b.name.trim())throw Error('请填写您的姓名');
  await api('teacher-profile',b);
  currentRoomId=b.classroomId;
  view='home';await refresh();toast('已保存任教信息');
}else if(form.id==='lesson-comment-form'){
  if(!b.text.trim())throw Error('请先写下留言内容');
  await api('checkins/'+form.dataset.id+'/comments',{text:b.text.trim()});
  close();await refresh();toast('留言已发布');
}else if(form.id==='checkin-form'){await api('checkins',{...b,title:b.title.trim()||dt(Date.now())+'课堂记录',images:uploads,videos:checkinVideo?[checkinVideo]:[],students:Number(b.students),minutes:Number(b.minutes),consent:b.consent==='on'});close();roomDrafts.delete(b.classroomId);await refresh();modal('打卡成功',`<div class="teacher-success"><div>${icon('check')}</div><h2>今天已经打卡成功</h2><p>课堂素材和记录都保存好了，<br>不用重复提交。</p><button class="btn" data-action="checkin-done">查看我的记录</button></div>`)}else if(form.id==='invite-form'){const r=await api('invites',{role:b.role,teamIds:new FormData(form).getAll('teamIds')});await refresh();modal('邀请码已创建',`<div class="notice">请将邀请码交给对应成员。成员通过登录页“收到邀请码？加入团队”注册。7 天内有效，仅限使用一次。</div><div class="code">${esc(r.code)}</div><p class="small muted" style="margin-top:18px;line-height:1.9">访问地址：${esc(location.origin)}<br>身份：${roleNames[b.role]}<br>请复制上方邀请码发送给受邀成员。</p>`)}else if(form.id==='publish-form'){await api('posts/'+form.dataset.id+'/publish',{reviewed:b.reviewed==='on'});close();await refresh();toast('已发布，对应资助人已收到站内通知')}else{const routes={'team-form':['teams',b],'settings-form':['settings',{reminderDays:Number(b.reminderDays)}],'follow-form':['followups',{teacherId:form.dataset.id,note:b.note}],'membership-form':['membership',{userId:form.dataset.id,teamIds:new FormData(form).getAll('teamIds')}]};const [path,data]=routes[form.id];await api(path,data);close();await refresh();toast('已保存')}}catch(err){if(error){error.textContent=err.message;error.focus()}else toast(err.message)}finally{button.disabled=false}});
function schoolRows(){return state.schools.filter(x=>(!query||[x.name,x.region].join('').includes(query))&&(!schoolRegion||x.region===schoolRegion)&&(schoolStatus==='all'||schoolStatus==='due'&&x.overdue||schoolStatus==='pending'&&x.pendingCount>0)).sort((a,b)=>schoolOrder==='due'?a.nextFeedbackAt.localeCompare(b.nextFeedbackAt):schoolOrder==='last'?(a.lastCheckinAt||'').localeCompare(b.lastCheckinAt||''):a.name.localeCompare(b.name,'zh-CN'))}
function schoolPage(){const x=state.schools.find(x=>x.id===selectedSchool);if(x)return schoolDetail(x);return `${heading('学校档案','按学校管理教室、老师、打卡和合作反馈。',btn('新增学校','school-new','plus'))}<div class="list-toolbar"><div class="search">${icon('search')}<input id="search" value="${esc(query)}" placeholder="搜索学校或地区"></div><select id="region-filter"><option value="">全部地区</option>${[...new Set(state.schools.map(x=>x.region))].map(r=>`<option ${r===schoolRegion?'selected':''}>${esc(r)}</option>`).join('')}</select><select id="school-status"><option value="all">全部学校</option><option value="due" ${schoolStatus==='due'?'selected':''}>反馈已到期</option><option value="pending" ${schoolStatus==='pending'?'selected':''}>有待整理素材</option></select><select id="school-order"><option value="name">按学校名称</option><option value="due" ${schoolOrder==='due'?'selected':''}>按反馈日期</option><option value="last" ${schoolOrder==='last'?'selected':''}>最久未打卡优先</option></select>${btn('导出筛选结果','export-schools','file',true)}</div><section class="panel table-wrap"><table><thead><tr><th>学校 / 地区</th><th>教室 / 老师</th><th>打卡次数 / 最近打卡</th><th>对外反馈</th><th>下次反馈</th><th>操作</th></tr></thead><tbody>${schoolRows().map(x=>`<tr><td><strong>${esc(x.name)}</strong><br>${esc(x.region)}</td><td>${state.classrooms.filter(c=>c.schoolId===x.id).length} 间教室<br>${new Set(state.assignments.filter(a=>state.classrooms.some(c=>c.id===a.classroomId&&c.schoolId===x.id)).map(a=>a.userId)).size} 位老师</td><td>${x.checkinCount} 次<br>${x.lastCheckinAt?dt(x.lastCheckinAt):'尚未打卡'}</td><td>${x.feedbackCount} 篇<br>${x.pendingCount} 份待整理</td><td>${esc(x.nextFeedbackAt)}<br>${tag(x.paused?'已暂停提醒':x.overdue?'反馈到期':'计划中',x.overdue?'red':'green')}</td><td><button class="link" data-action="school-open:${x.id}">查看档案</button></td></tr>`).join('')}</tbody></table>${schoolRows().length?'':empty('没有符合条件的学校。')}</section>`}
function schoolDetail(x){const rooms=state.classrooms.filter(c=>c.schoolId===x.id),roomIds=rooms.map(c=>c.id);return `${heading(esc(x.name),esc(x.region)+' · 学校档案',btn('返回学校列表','school-list','school',true))}<div class="detail-actions">${btn('修改档案','school-edit:'+x.id,'edit',true)}${btn('添加教室','room-new:'+x.id,'plus')}${btn('关联老师','assign:'+x.id,'users',true)}${btn('新增老师账号','teacher-new','users',true)}${btn('整理学校素材','school-materials:'+x.id,'camera',true)}</div><div class="notice">下次反馈：${esc(x.nextFeedbackAt)}　·　每 ${x.feedbackDays} 天反馈　·　${x.paused?'提醒已暂停':'提醒启用'}</div><div class="team-cards">${rooms.map(c=>`<section class="panel archive-room"><h2>${esc(c.name)}</h2><p>${esc(state.projects.find(p=>p.id===c.projectId)?.name)} · ${esc(c.type)}</p><p>冠名单位：${esc(c.namingUnit||'待补充')}</p><p>捐赠冠名时间：${esc(c.donatedAt||'待补充')}</p><p>任教老师：${esc(state.assignments.filter(a=>a.classroomId===c.id).map(a=>person(a.userId)?.name).join('、')||'尚未关联')}</p><button class="link" data-action="room-edit:${c.id}">修改教室资料</button></section>`).join('')}</div><section class="panel" style="margin-top:24px"><div class="panel-head"><h2>合作捐赠方</h2></div><div class="archive-relations">${state.sponsorships.filter(r=>roomIds.includes(r.classroomId)).map(r=>`<p>${esc(state.sponsors.find(sp=>sp.id===r.sponsorId)?.name)} · ${esc(rooms.find(c=>c.id===r.classroomId)?.name)} · ${r.active?'启用':'停用'}</p>`).join('')||'尚未关联，请在合作方管理中添加。'}</div></section><div class="panel-head"><h2>已发布反馈时间线</h2></div>${postCards(state.posts.filter(p=>p.status==='published'&&p.teamIds.includes(x.id)).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)))}`}
function schoolForm(x={}){modal(x.id?'修改学校档案':'新增学校',`<form id="school-form" data-id="${x.id||''}">${field('学校名称','name','','text',x.name||'')}${field('所在地区','region','例如 贵州 · 黔东南','text',x.region||'')}<div class="form-row">${field('反馈周期（天）','feedbackDays','','number',x.feedbackDays||30)}${field('下次反馈日期','nextFeedbackAt','','date',x.nextFeedbackAt||new Date(Date.now()+30*86400000).toISOString().slice(0,10))}</div><label class="checkbox"><input name="paused" type="checkbox" ${x.paused?'checked':''}>寒暑假 / 停课期间暂停该学校的内部预警</label>${submit('保存学校')}</form>`)}
function roomForm(schoolId,x={}){modal(x.id?'修改教室资料':'新增教室',`<form id="room-form" data-id="${x.id||''}" data-school="${schoolId}"><div class="field"><label>参与项目</label><select name="projectId" required>${state.projects.map(p=>`<option value="${p.id}" ${p.id===x.projectId?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div>${field('教室名称','name','例如 第二音乐教室','text',x.name||'')}${field('教室类型','type','例如 标准音乐教室','text',x.type||'')}<div class="field"><label>冠名单位</label><input name="namingUnit" value="${esc(x.namingUnit||'')}"></div><div class="field"><label>捐赠冠名时间</label><input type="date" name="donatedAt" value="${esc(x.donatedAt||'')}"></div>${submit('保存教室')}</form>`)}
function sponsorPage(){return `${heading('合作方与联系人','维护捐赠支持范围，预览伙伴收到的反馈，跟进合作意向。',btn('新增合作方','sponsor-new','plus'))}${claimList()}<div class="stack">${state.sponsors.map(sp=>`<section class="panel"><div class="panel-head between"><div><h2>${esc(sp.name)}</h2><p>访问账号：${esc(sp.userIds.map(id=>person(id)?.username).join('、')||'尚未绑定账号')}</p></div><button class="link" data-action="sponsor-edit:${sp.id}">修改 / 绑定账号</button></div>${sponsorTools(sp)}<div class="archive-relations"><div class="between"><h3>支持范围</h3><button class="link" data-action="relation-new:${sp.id}">添加合作关系</button></div>${state.sponsorships.filter(r=>r.sponsorId===sp.id).map(r=>{const c=state.classrooms.find(c=>c.id===r.classroomId);return `<p>${esc(roomLabel(c))}　${r.active?'启用':'停用'}<br><span class="muted">合作期 ${esc(r.startAt||'不限')} 至 ${esc(r.endAt||'不限')} · 可见历史从 ${esc(r.historyFrom||'最早')}</span> <button class="link" data-action="relation-edit:${r.id}">调整</button></p>`}).join('')||'<p>尚未关联教室</p>'}<div class="between" style="margin-top:22px"><h3>通知联系人</h3><button class="link" data-action="contact-new:${sp.id}">添加联系人</button></div>${state.contacts.filter(c=>c.sponsorId===sp.id).map(c=>`<p>${tag(c.role==='primary'?'主要对接人':'知会人','orange')} ${esc(c.name)} · ${esc(c.email||'无邮箱')} · ${esc(c.phone||'无电话')} <button class="link" data-action="contact-edit:${c.id}">修改</button></p>`).join('')||'<p>尚无联系人，发布后仍会发送站内消息。</p>'}</div></section>`).join('')}</div>`}
function sponsorForm(x={}){modal('捐赠方资料',`<form id="sponsor-form" data-id="${x.id||''}">${field('合作方名称','name','','text',x.name||'')}<div class="field"><label>可访问该合作方反馈的资助人账号</label><div class="team-checks">${state.users.filter(u=>u.role==='donor').map(u=>`<label><input name="userIds" type="checkbox" value="${u.id}" ${x.userIds?.includes(u.id)?'checked':''}>${esc(u.name)}（${esc(u.username)}）</label>`).join('')}</div></div>${submit('保存合作方')}</form>`)}
function contactForm(sponsorId,x={}){modal('通知联系人',`<form id="contact-form" data-id="${x.id||''}" data-sponsor="${sponsorId}">${field('姓名','name','','text',x.name||'')}<div class="field"><label>联系人身份</label><select name="role"><option value="primary">主要对接人</option><option value="cc" ${x.role==='cc'?'selected':''}>知会人</option></select></div><div class="field"><label>邮箱（与电话至少填写一项）</label><input name="email" type="email" value="${esc(x.email||'')}"></div><div class="field"><label>电话</label><input name="phone" type="tel" value="${esc(x.phone||'')}"></div>${submit('保存联系人')}</form>`)}
function relationForm(sponsorId,x={}){modal('捐赠支持范围',`<form id="relation-form" data-id="${x.id||''}" data-sponsor="${sponsorId}"><div class="field"><label>支持的教室</label><select name="classroomId">${state.classrooms.map(c=>`<option value="${c.id}" ${c.id===x.classroomId?'selected':''}>${esc(roomLabel(c))}</option>`).join('')}</select></div><div class="form-row"><div class="field"><label>合作开始日期（可不填）</label><input name="startAt" type="date" value="${esc(x.startAt||'')}"></div><div class="field"><label>合作结束日期（可不填）</label><input name="endAt" type="date" value="${esc(x.endAt||'')}"></div></div><div class="field"><label>允许查看哪一天起发布的反馈（可不填）</label><input name="historyFrom" type="date" value="${esc(x.historyFrom||'')}"></div><label class="checkbox"><input type="checkbox" name="active" ${x.active!==false?'checked':''}>启用此合作关系</label>${submit('保存支持范围')}</form>`)}
function deliveryPage(){return `${heading('通知跟进','反馈发布与通知分开记录，不把“已发送”当作“已阅读”。')}<div class="notice">邮件、短信尚未接入自动发送。这里是待办与人工登记台账；状态只有人工确认后才会改变。站内消息在发布时发送。</div><section class="panel table-wrap"><table><thead><tr><th>反馈内容</th><th>收件人 / 渠道</th><th>状态</th><th>最近记录</th><th>操作</th></tr></thead><tbody>${state.deliveries.map(d=>`<tr><td>${esc(state.posts.find(p=>p.id===d.postId)?.title)}</td><td>${esc(d.recipient)}<br>${d.channel==='email'?'邮件':'电话 / 短信'}</td><td>${tag(({pending:'待人工通知',manual:'人工已通知',failed:'失败待跟进'})[d.status],d.status==='failed'?'red':'orange')}</td><td>${esc(d.note)}</td><td><button class="link" data-action="delivery-edit:${d.id}">登记结果</button></td></tr>`).join('')}</tbody></table>${state.deliveries.length?'':empty('添加联系人后，发布反馈会生成通知待办。')}</section>`}
function feedbackReminders(){return `<section class="panel" style="margin-bottom:24px"><div class="panel-head"><h2>对外反馈到期提醒</h2><p>与老师未打卡预警分开计算；发布反馈后自动更新下一次反馈日期。</p></div>${state.feedbackDue.length?`<div class="archive-relations">${state.feedbackDue.map(x=>`<p>${esc(x.name)} · 应反馈日期 ${esc(x.nextFeedbackAt)} · ${x.pendingCount} 份素材待整理 <button class="link" data-action="school-open:${x.id}">查看学校</button></p>`).join('')}</div>`:empty('暂无到期的学校反馈任务。')}</section>`}
function timelineControls(){return `<div class="timeline-controls"><label>学校 <select id="timeline-school"><option value="all">我支持的全部学校</option>${state.schools.map(x=>`<option value="${x.id}" ${x.id===timelineSchool?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><label>发布月份 <input type="month" id="timeline-month" value="${esc(timelineMonth)}"></label><button class="link" data-action="timeline-reset">清除筛选</button></div>`}
async function workspaceAction(a){const [act,id]=a.split(':');switch(act){
 case 'greeting':greetingForm(state.sponsors.find(sp=>sp.id===id));return true;
 case 'claim-review':reviewClaim(state.claims.find(c=>c.id===id));return true;
 case 'correct-profile':staffTeacherForm(person(id));return true;
 case 'school-open':selectedSchool=id;view='schools';render();return true;
 case 'school-list':selectedSchool=null;view='schools';render();return true;
 case 'teacher-new':modal('新增老师账号',`<form id="teacher-form">${field('老师姓名','name')}${field('登录账号','username','3–32 位字母数字')}${field('初始密码','password','至少 12 位','password')}<div class="team-checks">${state.classrooms.map(c=>`<label><input name="classroomIds" type="checkbox" value="${c.id}">${esc(roomLabel(c))}</label>`).join('')}</div>${submit('创建老师账号')}</form>`);return true;
 case 'school-new':schoolForm();return true;
 case 'school-edit':schoolForm(state.schools.find(x=>x.id===id));return true;
 case 'room-new':roomForm(id);return true;
 case 'room-edit':{const x=state.classrooms.find(x=>x.id===id);roomForm(x.schoolId,x);return true}
 case 'school-materials':view='checkins';filter=id;query='';render();return true;
 case 'assign':modal('关联老师和教室',`<form id="assign-form"><div class="field"><label>老师</label><select name="userId">${state.users.filter(u=>u.role==='teacher').map(u=>`<option value="${u.id}">${esc(u.name)}（${esc(u.username)}）</option>`).join('')}</select></div><div class="notice">保存会替换该老师原有的任教教室，请勾选其全部任教教室。</div><div class="team-checks">${state.classrooms.map(c=>`<label><input name="classroomIds" type="checkbox" value="${c.id}">${esc(roomLabel(c))}</label>`).join('')}</div>${submit('保存任教关系')}</form>`);return true;
 case 'sponsor-new':sponsorForm();return true;
 case 'sponsor-edit':sponsorForm(state.sponsors.find(x=>x.id===id));return true;
 case 'contact-new':contactForm(id);return true;
 case 'contact-edit':{const x=state.contacts.find(x=>x.id===id);contactForm(x.sponsorId,x);return true}
 case 'relation-new':relationForm(id);return true;
 case 'relation-edit':{const x=state.sponsorships.find(x=>x.id===id);relationForm(x.sponsorId,x);return true}
 case 'batch-materials':{const cs=state.checkins.filter(c=>materialSelection.has(c.id));if(!cs.length)throw Error('请先勾选要整理的课堂素材');draft={title:'',summary:'',teamIds:[...new Set(cs.map(c=>c.teamId))],sourceIds:cs.map(c=>c.id),blocks:cs.flatMap(c=>[{type:'heading',text:team(c.teamId)?.school,schoolIds:[c.teamId],classroomIds:c.classroomId?[c.classroomId]:[]},{type:'text',text:c.text,schoolIds:[c.teamId],classroomIds:c.classroomId?[c.classroomId]:[]},...c.images.map(src=>({type:'image',src,schoolIds:[c.teamId],classroomIds:c.classroomId?[c.classroomId]:[]}))])};view='editor';render();return true}
 case 'export-schools':{const rows=[['地区','学校','教室数','打卡次数','最近打卡','反馈篇数','下次反馈'],...schoolRows().map(x=>[x.region,x.name,state.classrooms.filter(c=>c.schoolId===x.id).length,x.checkinCount,x.lastCheckinAt||'',x.feedbackCount,x.nextFeedbackAt])];const csv='\uFEFF'+rows.map(r=>r.map(v=>{let t=String(v);if(/^[=+@\-\t\r]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'}).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download='学校反馈台账.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return true}
 case 'submit-review':await api('posts/'+id+'/submit',{});close();await refresh();toast('已提交审核');return true;
 case 'delivery-edit':modal('登记通知结果',`<form id="delivery-form" data-id="${id}"><div class="field"><label>通知状态</label><select name="status"><option value="manual">人工已通知</option><option value="failed">通知失败</option><option value="pending">待人工通知</option></select></div><div class="field"><label>跟进说明</label><textarea name="note" required placeholder="请记录实际联系结果，不要仅登记准备发送。"></textarea></div>${submit('保存记录')}</form>`);return true;
 case 'donor-teams':modal('我关注的团队',teams(true),true);return true;
 case 'apply-project':applicationForm(id);return true;
 case 'timeline-reset':timelineSchool='all';timelineMonth='';render();return true;
 }return false}
async function workspaceSubmit(form,b){
 if(['login','register'].includes(form.id))return false;
 if(form.id==='donor-application'){
   if(state.preview)return true;
   await api('claims',{...b,classroomId:form.dataset.id});
   close();await refresh();toast('合作意向已提交，请等待机构确认');return true;
 }
 const fd=new FormData(form),routes={
 'correct-profile':['teacher-profile',{...b,userId:form.dataset.id,schoolId:state?.classrooms.find(c=>c.id===b.classroomId)?.schoolId,projectId:state?.classrooms.find(c=>c.id===b.classroomId)?.projectId}],
 'greeting-form':['greetings',{...b,sponsorId:form.dataset.id}],
 'claim-review':['claims/review',{...b,id:form.dataset.id}],
 'teacher-form':['teachers',{...b,classroomIds:fd.getAll('classroomIds')}],
 'school-form':['schools',{...b,id:form.dataset.id||undefined,feedbackDays:Number(b.feedbackDays),paused:b.paused==='on'}],
 'room-form':['classrooms',{...b,id:form.dataset.id||undefined,schoolId:form.dataset.school}],
 'assign-form':['assignments',{userId:b.userId,classroomIds:fd.getAll('classroomIds')}],
 'sponsor-form':['sponsors',{...b,id:form.dataset.id||undefined,userIds:fd.getAll('userIds')}],
 'contact-form':['contacts',{...b,id:form.dataset.id||undefined,sponsorId:form.dataset.sponsor}],
 'relation-form':['sponsorships',{...b,id:form.dataset.id||undefined,sponsorId:form.dataset.sponsor,active:b.active==='on'}],
 'delivery-form':['deliveries',{...b,id:form.dataset.id}]};if(!routes[form.id])return false;await api(...routes[form.id]);close();await refresh();toast(form.id==='greeting-form'?'寄语已发送至绑定账号':form.id==='claim-review'?'处理结果已通过站内消息通知申请人':'已保存');return true}
document.addEventListener('change',e=>{if(e.target.id==='material-category'){materialCategory=e.target.value;render()}if(e.target.id==='school-order'){schoolOrder=e.target.value;render()}if(e.target.dataset.material){if(e.target.checked)materialSelection.add(e.target.dataset.material);else materialSelection.delete(e.target.dataset.material);const b=document.querySelector('[data-action="batch-materials"]');if(b)b.innerHTML=icon('edit')+'整理已选素材（'+materialSelection.size+'）'}if(e.target.id==='region-filter'){schoolRegion=e.target.value;render()}if(e.target.id==='school-status'){schoolStatus=e.target.value;render()}if(e.target.id==='timeline-school'){timelineSchool=e.target.value;render()}if(e.target.id==='timeline-month'){timelineMonth=e.target.value;render()}if(view==='editor'&&e.target.name==='teamIds'){captureDraft();render()}});

try{await refresh()}catch{login()}
setInterval(async()=>{if(state&&state.user.role!=='teacher'&&view!=='editor'&&!$('#overlay').children.length&&!$('#search')?.matches(':focus'))try{await refresh()}catch{}},60000);

// Staff views use the same room and project names as teacher registration.
function assignmentLabel(u){
 const labels=state.assignments.filter(a=>a.userId===u.id).map(a=>roomLabel(state.classrooms.find(c=>c.id===a.classroomId)));
 return (u.needsProfile?tag('待首次登记','orange')+' ':'')+esc(labels.join('、')||'待登记');
}
function staffTeacherForm(u){
 const assignments=state.assignments.filter(a=>a.userId===u.id);
 modal('更正老师登记信息',`<form id="correct-profile" data-id="${u.id}">
  ${field('老师姓名','name','','text',u.name)}
  <div class="field"><label>学校、项目与教室</label><select name="classroomId" required>
   ${state.classrooms.map(c=>`<option value="${c.id}" ${c.id===assignments[0]?.classroomId?'selected':''}>${esc(roomLabel(c))}</option>`).join('')}
  </select></div><div class="notice">保存后，老师下次登录会直接进入所选教室。历史打卡保留在原教室。${assignments.length>1?'当前有多个任教教室，本次更正会替换全部任教关系。如需保留多个教室，请在学校档案中使用“关联老师”。':''}</div>
  ${submit('保存更正')}</form>`);
}
function staffMedia(c){
 if(state.user.role!=='staff')return '';
 const files=[...c.images,...(c.videos||[])];
 return files.length?`<details class="file-links"><summary>下载素材（${files.length}）</summary><div>${files.map((src,i)=>{
  const video=src.endsWith('.mp4');
  return `<a href="${esc(src)}" download="${esc(c.title)}-${i+1}.${esc(src.split('.').pop())}">${video?'下载视频':'下载照片 '+(i+1)}</a>`;
 }).join('')}</div></details>`:'';
}
function sponsorTools(sp){
 const links=(sp.userIds.length?sp.userIds:['']).map(id=>{
  const query=new URLSearchParams({sponsorId:sp.id,userId:id});
  return `<a class="link" href="?preview=1&amp;${esc(query)}" target="_blank" rel="noopener">${icon('eye')} 预览捐赠人页面${sp.userIds.length>1?' · '+esc(person(id)?.username):''}</a>`;
 }).join('');
 const sent=state.greetings.filter(g=>g.sponsorId===sp.id);
 return `<div class="partner-tools">${links}<button class="link" data-action="greeting:${sp.id}">${icon('edit')} 写站内寄语</button>
 ${sent.length?`<details><summary>已发寄语（${sent.length}）</summary>${sent.map(g=>`<p>${dt(g.createdAt)}　${esc(g.title)}<br>${esc(g.text)}</p>`).join('')}</details>`:''}</div>`;
}
function greetingForm(sp){
 if(!sp.userIds.length)throw Error('请先绑定捐赠人账号，再发送站内寄语');
 modal('写站内寄语',`<form id="greeting-form" data-id="${sp.id}">
 <div class="notice">将发给 ${esc(sp.name)} 的 ${sp.userIds.length} 个站内账号（${esc(sp.userIds.map(id=>person(id)?.username).join('、'))}）。不会发送短信或邮件。</div>
 <div class="field"><label>标题</label><input required maxlength="60" name="title" placeholder="例如，来自课堂的新年问候"></div>
 <div class="field"><label>寄语正文</label><textarea name="text" required maxlength="1500" rows="6" placeholder="写下想对合作伙伴说的话"></textarea></div>
 ${submit('确认发送站内寄语')}</form>`);
}
function claimList(){
 if(!state.claims.length)return '';
 const pending=state.claims.filter(c=>c.status==='pending');
 const row=c=>`<div class="claim-row"><div><strong>${esc(person(c.userId)?.name)} · ${esc(c.kind)}</strong>　${esc(roomLabel(state.classrooms.find(r=>r.id===c.classroomId)))}
  <p>${dt(c.createdAt)}　${esc(c.contact)}${c.note?'　'+esc(c.note):''}</p></div>
  ${c.status==='pending'?`<button class="link" data-action="claim-review:${c.id}">处理意向</button>`:tag(c.status==='approved'?'已确认合作':'暂未合作',c.status==='approved'?'green':'')}</div>`;
 const done=state.claims.filter(c=>c.status!=='pending');
 return `<section class="panel claim-list"><h2>认领与冠名意向　${tag(pending.length+' 待处理','orange')}</h2>${pending.map(row).join('')}
 ${done.length?`<details><summary>处理记录（${done.length}）</summary>${done.map(row).join('')}</details>`:''}</section>`;
}
function reviewClaim(c){
 const d=person(c.userId);
 modal('处理'+esc(c.kind)+'意向',`<form id="claim-review" data-id="${c.id}"><h3>${esc(roomLabel(state.classrooms.find(r=>r.id===c.classroomId)))}</h3>
 <p class="claim-info">${esc(d.name)}（${esc(d.username)}）<br>${esc(c.contact)}<br>${esc(c.note)}</p>
 <div class="field"><label>沟通结果</label><select name="status" required><option value="">请选择处理结果</option><option value="approved">已核实，确认合作</option><option value="declined">暂不合作</option></select></div>
 <div class="notice">请先与申请人核实。确认合作后将为该账号开放从今天起的项目反馈，其他待处理申请会自动结束。${c.kind==='冠名'?'系统将登记合作方为冠名单位，可在学校档案内修改。':''}处理结果会通过站内消息通知申请人。</div>${submit('确认处理')}</form>`);
}
