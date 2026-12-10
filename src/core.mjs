import {upgrade,visiblePost,domainSnapshot,domainRoute,teacherReminders,teacherCheckins} from './domain.mjs';
import {partnerData,partnerRoute} from './partners.mjs';
const uid=()=>crypto.randomUUID();
const now=()=>new Date().toISOString();
const ago=d=>new Date(Date.now()-d*86400000).toISOString();
export const day=t=>new Date(t).toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
export async function passwordHash(password,salt=uid()){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},key,256);
 return salt+':'+Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function seed(initialPassword){
 if(typeof initialPassword!=='string'||initialPassword.length<12)throw new Error('首次启动前请设置至少 12 位的 WEIAI_DEMO_PASSWORD 环境变量');
 const hash=await passwordHash(initialPassword);
 const users=[['staff','工作人员','staff',null],['staff2','项目助理','staff',null],['teacher','林老师','teacher','t1'],['teacher2','陈老师','teacher','t2'],['teacher3','杨老师','teacher','t3'],['teacher4','吴老师','teacher','t4'],['donor','星光公益伙伴','donor',null],['donor2','暖阳公益伙伴','donor',null]].map(([id,name,role,teamId])=>({id,name,role,teamId,username:id,password:hash,createdAt:ago(30),teamIds:role==='donor'?(id==='donor'?['t1','t2']:['t3']):[],...(role==='staff'?{isReviewer:id==='staff'}:{})}));
 const teams=[['t1','山间回响团队','贵州 · 黔东南','青禾小学',128,'music'],['t2','向阳花开团队','贵州 · 毕节','向阳小学',96,'dance'],['t3','星河童声团队','贵州 · 铜仁','星河小学',86,'music'],['t4','追光少年团队','贵州 · 黔南','云山小学',112,'hero']].map(([id,name,location,school,children,photo])=>({id,name,location,school,children,photo,project:'大山里的音乐课堂',createdAt:ago(30)}));
 const checkins=[['c1','teacher','t1',0,'第一次合奏，小小的节拍也有大大的力量','今天和孩子们一起练习了节奏合奏。从不敢举手，到主动上台，看到大家的变化很开心。',28,'music'],['c2','teacher2','t2',1,'把歌声唱给大山听','和孩子们完成了一次完整的合唱排练，记录这份认真与热爱。',32,'dance'],['c3','teacher3','t3',9,'音乐课上的一束光','本周学习基础节拍，孩子们用拍手为彼此伴奏。',24,'music'],['c4','teacher4','t4',12,'在音乐里，一起向阳生长','今天开展了乐器体验课，孩子们尝试了手鼓和口风琴。',30,'hero']].map(([id,userId,teamId,d,title,text,students,photo])=>({id,userId,teamId,title,text,students,minutes:40,images:['/assets/'+photo+'.jpg'],createdAt:ago(d),consent:true,likes:[]}));
 return {users,teams,checkins,posts:[{id:'p1',title:'山间有回响，每一份热爱都被听见',summary:'从第一次触碰乐器，到一起完成合奏，孩子们的音乐故事正在慢慢生长。',blocks:[{type:'text',text:'这个秋天，音乐教室又热闹了起来。老师带着孩子们从认识节拍开始，一点点找到属于自己的旋律。'},{type:'image',src:'/assets/music.jpg'},{type:'text',text:'每一次认真练习，每一个勇敢举手的瞬间，都是陪伴的意义。谢谢每一位公益伙伴，让这样的课堂持续发生。'}],teamIds:['t1','t2'],cover:'/assets/music.jpg',status:'published',createdAt:ago(2),publishedAt:ago(2),author:'staff',views:[],sourceIds:['c2']},{id:'p2',title:'让孩子们的歌声，走得更远',summary:'星河团队本月课堂回顾。',blocks:[{type:'text',text:'这是一篇仅对星河团队资助伙伴开放的演示动态。'},{type:'image',src:'/assets/dance.jpg'}],teamIds:['t3'],cover:'/assets/dance.jpg',status:'published',createdAt:ago(3),publishedAt:ago(3),author:'staff',views:[],sourceIds:[]}],invites:[],sessions:[],notifications:[{id:uid(),userId:'donor',title:'你关注的学校有新动态',text:'山间有回响，每一份热爱都被听见',postId:'p1',createdAt:ago(2),read:false}],audit:[],followups:[],settings:{reminderDays:7}};
}
function safeUser(u){const {password,...v}=u;return v}
function log(s,u,action,target){s.audit.unshift({id:uid(),actorId:u.id,actor:u.name,action,target,createdAt:now()});s.audit=s.audit.slice(0,1000)}
function canPost(u,p){return u.role==='staff'||u.role==='donor'&&p.status==='published'&&p.teamIds.some(id=>u.teamIds.includes(id))}
function reminderList(s){return s.users.filter(u=>u.role==='teacher').map(u=>{const last=s.checkins.filter(c=>c.userId===u.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];const days=Math.floor((Date.now()-Date.parse(last?.createdAt||u.createdAt))/86400000);return {...safeUser(u),lastAt:last?.createdAt,days,followups:s.followups.filter(f=>f.teacherId===u.id)}}).filter(u=>u.days>=s.settings.reminderDays)}
function snapshot(s,u){
 const domain={...domainSnapshot(s,u),...partnerData(s,u)};
 const staff=u.role==='staff',teacher=u.role==='teacher';
 const teams=s.teams.filter(t=>domain.schools.some(x=>x.id===t.id));
 const checkins=staff?s.checkins:teacher?teacherCheckins(s,u):[];
 let users=staff?s.users.map(({password,gender,age,...v})=>v):[];
 if(teacher&&!u.needsProfile){const visible=new Set(domain.classrooms.map(c=>c.id)),authors=new Set(checkins.map(c=>c.userId));users=s.users.filter(x=>x.role==='teacher'&&!x.needsProfile).map(({id,name,role})=>({id,name,role,classroomIds:s.assignments.filter(a=>a.userId===id&&visible.has(a.classroomId)).map(a=>a.classroomId)})).filter(x=>x.classroomIds.length||authors.has(x.id))}
 const feishuEnv=!!(process.env.FEISHU_APP_ID&&process.env.FEISHU_APP_SECRET);
 const settings=staff?{...s.settings,feishuAppSecret:'',feishuAppSecretConfigured:!!(process.env.FEISHU_APP_SECRET||s.settings?.feishuAppSecret),feishuAppSource:feishuEnv?'env':(s.settings?.feishuAppId&&s.settings?.feishuAppSecret)?'settings':''}:{};
 return {user:safeUser(u),teams,users,checkins,posts:s.posts.map(p=>visiblePost(s,u,p)).filter(Boolean),invites:staff?s.invites:[],notifications:s.notifications.filter(n=>n.userId===u.id&&(!n.postId||s.posts.some(p=>p.id===n.postId&&visiblePost(s,u,p)))),reminders:staff?teacherReminders(s):[],audit:staff?s.audit:[],settings,demo:true,...domain};
}
const string=(x,max=500)=>typeof x==='string'?x.trim().slice(0,max):'';
function idsValid(s,ids){return Array.isArray(ids)&&ids.length>0&&ids.every(id=>s.teams.some(t=>t.id===id))}
function cleanBlocks(blocks){
 if(!Array.isArray(blocks)||blocks.length>100)fail('正文格式不正确');
 return blocks.map(b=>{
  if(b.type==='image'&&/^\/(assets|media)\/[a-zA-Z0-9._-]+$/.test(b.src))return {type:'image',src:b.src};
  if(!['text','heading','quote'].includes(b.type))return null;
  const out={type:b.type,text:string(b.text,15000)};
  if(['s','m','l'].includes(b.size))out.size=b.size;
  if(['default','orange','green','blue','gray'].includes(b.color))out.color=b.color;
  if(['left','center','right'].includes(b.align))out.align=b.align;
  if(b.bold===true)out.bold=true;
  const level=Number(b.level);if(b.type==='heading'&&[2,3,4].includes(level))out.level=level;
  return out;
 }).filter(Boolean);
}
export async function api(request,store,media){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if(!path.startsWith('/api/'))return null;
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
 try{
  if(!['GET','HEAD'].includes(method)){const origin=request.headers.get('origin');if(origin){let host='';try{host=new URL(origin).host}catch{}if(!host||host!==url.host)fail('请求来源不受信任',403)}}
  if(Number(request.headers.get('content-length'))>6*1024*1024)fail('文件不能超过 5MB',413);
  let body={};if(!['GET','HEAD'].includes(method)){const raw=await request.text();if(raw.length>7*1024*1024)fail('请求过大',413);try{body=raw?JSON.parse(raw):{}}catch{fail('请求格式不正确')}}
  let extraHeaders={};
  const result=await store.update(async s=>{
   upgrade(s);s.sessions=s.sessions.filter(x=>x.expires>Date.now());
   const token=(request.headers.get('cookie')||'').match(/(?:^|;\s*)weiai_session=([^;]+)/)?.[1];
   const session=s.sessions.find(x=>x.token===token);let u=s.users.find(x=>x.id===session?.userId);
   if(u&&u.active===false){s.sessions=s.sessions.filter(x=>x.userId!==u.id);u=null}
   const requireRole=(...roles)=>{if(!u)fail('请先登录',401);if(!roles.includes(u.role))fail('没有操作权限',403)};
   if(path==='/api/login'&&method==='POST'){
    const user=s.users.find(x=>x.username===body.username);
    if(!user||await passwordHash(String(body.password),user.password.split(':')[0])!==user.password)fail('账号或密码不正确',401);
    if(user.active===false)fail('账号已停用，请联系机构管理员',403);
    const t=uid()+uid();s.sessions.push({token:t,userId:user.id,expires:Date.now()+86400000});
    extraHeaders['Set-Cookie']=`weiai_session=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${url.protocol==='https:'?'; Secure':''}`;
    return snapshot(s,user);
   }
   if(path==='/api/register'&&method==='POST'){
    const invite=s.invites.find(i=>i.code===string(body.code).toUpperCase()&&!i.usedAt&&Date.parse(i.expiresAt)>Date.now()&&!i.revoked);
    if(!invite)fail('邀请码无效、已使用或已过期');
    const username=string(body.username,32),name=string(body.name,30);
    if(!/^[a-zA-Z0-9_-]{3,32}$/.test(username)||!name)fail('请填写姓名及 3–32 位字母数字账号');
    if(s.users.some(x=>x.username===username))fail('账号已存在');
    if(typeof body.password!=='string'||body.password.length<8||body.password.length>128)fail('密码需为 8–128 位');
    const user={id:uid(),username,name,role:invite.role,teamId:invite.role==='teacher'?invite.teamIds[0]:null,teamIds:invite.role==='donor'?invite.teamIds:[],active:true,avatar:'',gender:'',age:null,jobTitle:'',department:'',phone:'',email:'',password:await passwordHash(body.password),createdAt:now()};
    if(user.role==='teacher')Object.assign(user,{needsProfile:true,profileScope:'school'});
    if(user.role==='staff')user.isReviewer=false;
    s.users.push(user);if(user.role==='teacher')s.assignments.push(...s.classrooms.filter(c=>c.schoolId===user.teamId).slice(0,1).map(c=>({userId:user.id,classroomId:c.id})));else if(user.role==='donor'){const sponsor=invite.sponsorId?s.sponsors.find(x=>x.id===invite.sponsorId):null,sp=sponsor||{id:'sponsor-'+user.id,name:user.name,userIds:[]};if(!sponsor)s.sponsors.push(sp);sp.userIds=sp.userIds||[];if(!sp.userIds.includes(user.id))sp.userIds.push(user.id);s.sponsorships.push(...s.classrooms.filter(c=>user.teamIds.includes(c.schoolId)&&!s.sponsorships.some(r=>r.sponsorId===sp.id&&r.classroomId===c.id)).map(c=>({id:crypto.randomUUID(),sponsorId:sp.id,classroomId:c.id,active:true,startAt:'',endAt:'',historyFrom:''})));if(invite.contactId){const contact=s.contacts.find(x=>x.id===invite.contactId&&x.sponsorId===sp.id);if(contact)contact.userId=user.id}}invite.usedAt=now();invite.usedBy=user.id;log(s,user,'使用邀请码加入',invite.code);return {ok:true};
   }
   if(!u)fail('请先登录',401);
   if(path==='/api/password'&&method==='POST'){
    const current=String(body.currentPassword||''),next=String(body.newPassword||'');
    if(!next||next.length<8||next.length>128)fail('新密码需为 8–128 位');
    if(!u.password||await passwordHash(current,u.password.split(':')[0])!==u.password)fail('当前密码不正确');
    u.password=await passwordHash(next);log(s,u,'修改登录密码',u.name);return {ok:true};
   }
   const partnerResult=partnerRoute(s,u,url,method,body,snapshot,log);if(partnerResult!==undefined)return partnerResult;
   const domainResult=await domainRoute(s,u,path,method,body,passwordHash);if(domainResult!==undefined)return domainResult;
   if(path==='/api/state'&&method==='GET')return snapshot(s,u);
   if(path==='/api/logout'&&method==='POST'){s.sessions=s.sessions.filter(x=>x.token!==token);extraHeaders['Set-Cookie']='weiai_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0';return {ok:true}}
   if(path==='/api/users/status'&&method==='POST'){
    requireRole('staff');const target=s.users.find(x=>x.id===body.id);if(!target)fail('成员不存在',404);if(target.id===u.id)fail('不能停用自己的账号');
    const active=body.active===true;if(!active&&target.role==='staff'&&target.isReviewer&&s.users.filter(x=>x.role==='staff'&&x.isReviewer&&x.active!==false).length<=1)fail('至少保留一位启用中的审核责任人');
    target.active=active;if(!active)s.sessions=s.sessions.filter(x=>x.userId!==target.id);log(s,u,active?'启用成员账号':'停用成员账号',target.name);return {ok:true};
   }
   if(path==='/api/checkins'&&method==='POST'){
    requireRole('teacher');
    if(u.needsProfile)fail('请先完成首次登记',403);
    const roomId=body.classroomId||s.assignments.find(a=>a.userId===u.id)?.classroomId;const classroom=s.classrooms.find(c=>c.id===roomId);if(!classroom||!s.assignments.some(a=>a.userId===u.id&&a.classroomId===roomId))fail('请选择您任教的教室',403);
    if(s.checkins.some(c=>c.userId===u.id&&(c.classroomId||'room-'+c.teamId)===roomId&&day(c.createdAt)===day(now())))fail('今天已经打卡，明天继续记录吧');
    const title=string(body.title,100),text=string(body.text,4000),images=Array.isArray(body.images)?body.images:[],videos=Array.isArray(body.videos)?body.videos:[],reflection=string(body.reflection,1001);
    if(!title||!text)fail('请填写标题和课堂记录');
    if(reflection.length>1000)fail('心得请控制在 1000 字内');
    if((!images.length&&!videos.length)||images.length>9||videos.length>1||images.some(x=>!/^\/media\/[\w.-]+$/.test(x))||videos.some(x=>!/^\/media\/[\w.-]+\.mp4$/.test(x)))fail('请上传照片或视频，最多 9 张照片和 1 个 MP4 视频');
    if(body.consent!==true)fail('请确认素材已获得使用授权');
    if(!Number.isInteger(body.students)||body.students<1||body.students>1000||!Number.isInteger(body.minutes)||body.minutes<1||body.minutes>480)fail('请填写有效的参与人数和课堂时长');
    s.checkins.unshift({id:uid(),userId:u.id,teamId:classroom.schoolId,classroomId:roomId,category:string(body.category,50)||'日常课堂',activityAt:day(now()),title,text,reflection,images,videos,comments:[],students:body.students,minutes:body.minutes,consent:true,createdAt:now(),likes:[],libraryAt:null});log(s,u,'提交课堂打卡',classroom.name);return {ok:true};
   }
   const interaction=path.match(/^\/api\/checkins\/([^/]+)\/(like|comments)$/);
   if(interaction&&method==='POST'){
    requireRole('teacher','staff');const c=(u.role==='staff'?s.checkins:teacherCheckins(s,u)).find(c=>c.id===interaction[1]);if(!c)fail('打卡不存在或不可见',404);
    if(interaction[2]==='comments'){requireRole('teacher','staff');const text=string(body.text,501);if(!text||text.length>500)fail('请输入 1–500 字的评论');(c.comments??=[]).push({id:uid(),userId:u.id,name:u.name,text,likes:[],createdAt:now()})}
    else c.likes=c.likes.includes(u.id)?c.likes.filter(id=>id!==u.id):[...c.likes,u.id];
    return {ok:true};
   }
   const commentLike=path.match(/^\/api\/checkins\/([^/]+)\/comments\/([^/]+)\/like$/);
   if(commentLike&&method==='POST'){
    requireRole('teacher','staff');const c=(u.role==='staff'?s.checkins:teacherCheckins(s,u)).find(c=>c.id===commentLike[1]);if(!c)fail('打卡不存在或不可见',404);
    const cm=(c.comments||[]).find(x=>x.id===commentLike[2]);if(!cm)fail('评论不存在',404);cm.likes=cm.likes||[];cm.likes=cm.likes.includes(u.id)?cm.likes.filter(id=>id!==u.id):[...cm.likes,u.id];return {ok:true,likes:cm.likes};
   }
   if(path==='/api/posts'&&method==='POST'){
    requireRole('staff');if(!idsValid(s,body.teamIds))fail('请选择关联学校');
    const title=string(body.title,100),blocks=cleanBlocks(body.blocks);if(!title||!blocks.some(b=>b.text||b.src))fail('请填写标题和正文');
    const existing=body.id?s.posts.find(x=>x.id===body.id):null;if(body.id&&!existing)fail('动态不存在',404);if(existing?.status==='published')fail('请先撤回已发布动态再修改');
    const post={id:existing?.id||uid(),title,summary:string(body.summary,300),blocks,teamIds:[...new Set(body.teamIds)],cover:blocks.find(b=>b.type==='image')?.src||'/assets/music.jpg',status:'draft',createdAt:existing?.createdAt||now(),author:u.id,views:[],sourceIds:Array.isArray(body.sourceIds)?body.sourceIds.filter(id=>s.checkins.some(c=>c.id===id)):[]};
    if(existing)Object.assign(existing,post);else s.posts.unshift(post);log(s,u,'保存图文草稿',post.title);return {ok:true,id:post.id};
   }
   if(path.match(/^\/api\/posts\/[^/]+\/(publish|withdraw|view)$/)&&method==='POST'){
    const [, , ,id,action]=path.split('/'),p=s.posts.find(x=>x.id===id);if(!p)fail('动态不存在',404);
    if(action==='view'){if(!canPost(u,p))fail('没有查看权限',403);if(u.role==='donor'&&!p.views.includes(u.id))p.views.push(u.id);return {ok:true}}
    requireRole('staff');
    if(action==='withdraw'){p.status='draft';log(s,u,'撤回动态',p.title);return {ok:true}}
    if(p.status==='published')return {ok:true};
    if(body.reviewed!==true)fail('请确认已完成人工审核');
    p.status='published';p.publishedAt=now();p.teamIds.forEach(team=>s.users.filter(x=>x.role==='donor'&&x.teamIds.includes(team)).forEach(d=>{if(!s.notifications.some(n=>n.postId===p.id&&n.userId===d.id))s.notifications.unshift({id:uid(),userId:d.id,title:'你关注的学校有新动态',text:p.title,postId:p.id,createdAt:now(),read:false})}));log(s,u,'审核发布并定向通知',p.title);return {ok:true};
   }
   if(path==='/api/invites'&&method==='POST'){
    requireRole('staff');const role=body.role;if(!['teacher','donor','staff'].includes(role))fail('请选择邀请身份');
    const teamIds=role==='staff'?[]:[...new Set(Array.isArray(body.teamIds)?body.teamIds:[])];
    if(role==='teacher'&&teamIds.length!==1)fail('老师邀请需关联一所学校');
    if(teamIds.some(id=>!s.teams.some(t=>t.id===id)))fail('请选择有效学校');
    if(role==='teacher'&&!s.classrooms.some(c=>c.schoolId===teamIds[0]))fail('请先为该学校添加教室，再邀请老师');
    const sponsorId=string(body.sponsorId,64),contactId=string(body.contactId,64);
    if(sponsorId&&!s.sponsors.some(x=>x.id===sponsorId))fail('合作方不存在',404);
    if(contactId&&!s.contacts.some(x=>x.id===contactId&&x.sponsorId===sponsorId))fail('联系人不存在',404);
    const code=uid().replaceAll('-','').slice(0,12).toUpperCase();s.invites.unshift({id:uid(),code,role,teamIds,sponsorId,contactId,createdAt:now(),expiresAt:new Date(Date.now()+7*86400000).toISOString(),usedAt:null});log(s,u,'创建邀请码',code);return {ok:true,code};
   }
   if(path.match(/^\/api\/invites\/[^/]+\/revoke$/)&&method==='POST'){requireRole('staff');const i=s.invites.find(x=>x.id===path.split('/')[3]);if(!i)fail('邀请码不存在',404);i.revoked=true;log(s,u,'撤销邀请码',i.code);return {ok:true}}
   if(path==='/api/settings'&&method==='POST'){requireRole('staff');if(!Number.isInteger(body.reminderDays)||body.reminderDays<1||body.reminderDays>90)fail('提醒周期应为 1–90 天');s.settings.reminderDays=body.reminderDays;if(body.feishuAppId!==undefined)s.settings.feishuAppId=string(body.feishuAppId,64);if(body.feishuAppSecret)s.settings.feishuAppSecret=string(body.feishuAppSecret,128);log(s,u,'更新工作台设置',body.reminderDays+' 天');return {ok:true}}
   if(path==='/api/followups'&&method==='POST'){
    requireRole('staff');const teacher=s.users.find(x=>x.id===body.teacherId&&x.role==='teacher');const note=string(body.note,1000);if(!teacher||!note)fail('请填写跟进记录');
    s.followups.unshift({id:uid(),teacherId:teacher.id,note,createdAt:now(),actor:u.name});s.notifications.unshift({id:uid(),userId:teacher.id,title:'课堂记录温馨提醒',text:note,createdAt:now(),read:false});log(s,u,'记录打卡跟进并发送站内提醒',teacher.name);return {ok:true};
   }
   if(path==='/api/notifications/read'&&method==='POST'){s.notifications.filter(n=>n.userId===u.id).forEach(n=>n.read=true);return {ok:true}}
   if(path==='/api/teams'&&method==='POST'){
    requireRole('staff');const name=string(body.name,40),school=string(body.school,60),location=string(body.location,60);if(!name||!school||!location)fail('请完整填写学校资料');const t={id:uid(),name,school,location,children:0,photo:'music',project:'大山里的音乐课堂',createdAt:now()};s.teams.push(t);log(s,u,'新建学校',name);return {ok:true};
   }
   if(path==='/api/membership'&&method==='POST'){
    requireRole('staff');const target=s.users.find(x=>x.id===body.userId&&x.role!=='staff');if(!target||!idsValid(s,body.teamIds))fail('成员或学校无效');if(target.role==='teacher'&&body.teamIds.length!==1)fail('老师需关联一所学校');if(target.role==='teacher')target.teamId=body.teamIds[0];else target.teamIds=body.teamIds;log(s,u,'更新成员学校关系',target.name);return {ok:true};
   }
   if(path==='/api/upload'&&method==='POST'){
    requireRole('teacher','staff');if(u.role==='teacher'&&u.needsProfile)fail('请先完成首次登记',403);const data=body.data;if(typeof data!=='string'||data.length>12*1024*1024)fail('文件不能超过 10MB');
    const match=data.match(/^data:(image\/(?:jpeg|png|webp)|video\/mp4);base64,([A-Za-z0-9+/=]+)$/);if(!match)fail('仅支持 JPG、PNG、WebP 图片或 MP4 视频');
    const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));if(bytes.length>10*1024*1024)fail('文件不能超过 10MB');
    const video=match[1]==='video/mp4',ext=video?'mp4':match[1].split('/')[1],valid=video?String.fromCharCode(...bytes.slice(4,8))==='ftyp':ext==='jpeg'?bytes[0]===255&&bytes[1]===216:ext==='png'?bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71:String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';if(!valid)fail('文件内容不正确');
    const id=uid()+'.'+ext;await media.put(id,bytes,video?'video/mp4':'image/'+ext);(s.uploads??=[]).push({id,ownerId:u.id,checkinId:string(body.checkinId,64)||'',contentType:video?'video/mp4':'image/'+ext,createdAt:now()});return {url:'/media/'+id};
   }
   fail('接口不存在',404);
  });
  return new Response(JSON.stringify(result),{headers:{...headers,...extraHeaders}});
 }catch(e){return new Response(JSON.stringify({error:e.status?e.message:'服务暂时不可用，请稍后重试'}),{status:e.status||500,headers})}
}
export async function authorizeMedia(request,store,id){
 const s=upgrade(await store.read()),token=(request.headers.get('cookie')||'').match(/(?:^|;\s*)weiai_session=([^;]+)/)?.[1];
 const session=s.sessions.find(x=>x.token===token&&x.expires>Date.now()),u=s.users.find(x=>x.id===session?.userId);if(!u)return false;
 if(u.role==='staff')return true;
 if(u.role==='teacher'){if((s.uploads||[]).some(x=>x.id===id&&x.ownerId===u.id))return true;return teacherCheckins(s,u).some(c=>[...(c.images||[]),...(c.videos||[])].includes('/media/'+id))}
 return s.posts.map(p=>visiblePost(s,u,p)).filter(Boolean).some(p=>p.blocks.some(b=>b.src==='/media/'+id));
}
