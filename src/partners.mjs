// Discoverable project information never includes classroom records or private contacts.
const partnerDate=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'});
const cleanPartnerText=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
function partnerError(message,status=400){throw Object.assign(new Error(message),{status})}
function discoverProjects(s,user){
 const today=partnerDate();
 const partnerIds=s.sponsors.filter(p=>p.userIds.includes(user.id)).map(p=>p.id);
 const active=s.sponsorships.filter(r=>r.active&&(!r.startAt||r.startAt<=today)&&(!r.endAt||r.endAt>=today));
 const own=new Set(active.filter(r=>partnerIds.includes(r.sponsorId)).map(r=>r.classroomId));
 return s.classrooms.filter(c=>!own.has(c.id)).map(c=>{
  const school=s.schools.find(x=>x.id===c.schoolId),project=s.projects.find(x=>x.id===c.projectId);
  const claim=s.claims?.find(x=>x.userId===user.id&&x.classroomId===c.id);
  return {classroomId:c.id,schoolName:school.name,region:school.region,children:school.children,photo:school.photo,
   projectName:project?.name||c.type,roomName:c.name,type:c.type,
   available:!s.sponsorships.some(r=>r.classroomId===c.id&&r.active&&(!r.endAt||r.endAt>=today)),
   claim:claim?{status:claim.status,kind:claim.kind,createdAt:claim.createdAt}:null};
 });
}
export function partnerData(s,u){
 if(u.role==='staff')return {claims:s.claims||[],greetings:s.greetings||[]};
 if(u.role==='donor')return {opportunities:discoverProjects(s,u)};
 return {};
}
export function partnerRoute(s,u,url,method,b,snapshot,log){
 const path=url.pathname,staff=()=>{if(u.role!=='staff')partnerError('仅工作人员可操作',403)};
 const notice=(userId,title,text)=>s.notifications.unshift({id:crypto.randomUUID(),userId,title,text,createdAt:new Date().toISOString(),read:false});
 if(path==='/api/donor-preview'&&method==='GET'){
  staff();
  const sp=s.sponsors.find(p=>p.id===url.searchParams.get('sponsorId'));
  if(!sp)partnerError('合作方不存在',404);
  const userId=url.searchParams.get('userId');
  if(!sp.userIds.length&&!userId){
   const guest={id:'preview-'+sp.id,name:sp.name,role:'donor',teamIds:[]};
   const copy={...s,sponsors:s.sponsors.map(p=>p===sp?{...p,userIds:[guest.id]}:p)};
   return {...snapshot(copy,guest),preview:true};
  }
  const donor=s.users.find(d=>d.id===userId&&d.role==='donor'&&sp.userIds.includes(d.id));
  if(!donor)partnerError('请先绑定对应的捐赠人账号');
  return {...snapshot(s,donor),preview:true};
 }
 if(method!=='POST')return;
 if(path==='/api/greetings'){
  staff();
  const sp=s.sponsors.find(p=>p.id===b.sponsorId);
  if(!sp?.userIds.length)partnerError('请先绑定捐赠人账号');
  const title=cleanPartnerText(b.title,60),text=cleanPartnerText(b.text,1500);
  if(!title||!text)partnerError('请填写标题和正文');
  const recipients=[...new Set(sp.userIds)];
  for(const id of recipients)notice(id,title,text);
  (s.greetings??=[]).unshift({id:crypto.randomUUID(),sponsorId:sp.id,title,text,recipients,createdAt:new Date().toISOString(),actor:u.name});
  log(s,u,'发送站内寄语',sp.name+' · '+title);
  return {ok:true,count:recipients.length};
 }
 if(path==='/api/claims'){
  if(u.role!=='donor')partnerError('请通过捐赠人账号申请',403);
  const item=discoverProjects(s,u).find(x=>x.classroomId===b.classroomId);
  if(!item?.available)partnerError('当前项目暂不可申请',409);
  if(item.claim?.status==='pending')partnerError('该申请正在跟进中',409);
  const contact=cleanPartnerText(b.contact,100),note=cleanPartnerText(b.note,500);
  if(!contact||!['认领','冠名'].includes(b.kind))partnerError('请填写合作方式及联系方式');
  const claim={id:crypto.randomUUID(),userId:u.id,classroomId:item.classroomId,kind:b.kind,contact,note,createdAt:new Date().toISOString(),status:'pending'};
  (s.claims??=[]).unshift(claim);
  log(s,u,'提交'+claim.kind+'意向',item.schoolName+' · '+item.roomName);
  for(const x of s.users.filter(x=>x.role==='staff'))notice(x.id,'收到新的合作意向',u.name+' 申请'+claim.kind+item.schoolName+'的'+item.roomName+'，请到合作方管理跟进。');
  return {ok:true,id:claim.id};
 }
 if(path==='/api/claims/review'){
  staff();
  const claim=s.claims?.find(c=>c.id===b.id),result=b.status;
  if(!claim||claim.status!=='pending')partnerError('意向已处理或不存在',409);
  if(!['approved','declined'].includes(result))partnerError('请选择处理结果');
  const donor=s.users.find(d=>d.id===claim.userId&&d.role==='donor'),room=s.classrooms.find(c=>c.id===claim.classroomId);
  if(!donor||!room)partnerError('账号或教室不存在');
  const label=s.schools.find(x=>x.id===room.schoolId).name+' · '+room.name;
  const resolveClaim=(c,status,text)=>{
   Object.assign(c,{status,reviewedAt:new Date().toISOString(),actor:u.name});
   notice(c.userId,c.kind+'意向进展',label+'，'+text);
  };
  if(result==='approved'){
   if(!discoverProjects(s,donor).find(x=>x.classroomId===room.id)?.available)partnerError('该项目已有合作安排，请重新核对',409);
   // Grant access to the applicant only, even when a sponsor has several accounts.
   let sp=s.sponsors.find(p=>p.userIds.length===1&&p.userIds[0]===donor.id);
   if(!sp){sp={id:crypto.randomUUID(),name:donor.name,userIds:[donor.id]};s.sponsors.push(sp)}
   const date=partnerDate();
   s.sponsorships.push({id:crypto.randomUUID(),sponsorId:sp.id,classroomId:room.id,startAt:date,endAt:'',historyFrom:date,active:true});
   if(!donor.teamIds.includes(room.schoolId))donor.teamIds.push(room.schoolId);
   if(claim.kind==='冠名'){room.namingUnit=sp.name;room.donatedAt=date}
   resolveClaim(claim,result,'合作已确认。您可以在专属动态中查看合作期间发布的反馈。');
   for(const other of s.claims.filter(x=>x.status==='pending'&&x.classroomId===room.id))resolveClaim(other,'declined','已有合作安排，感谢您的关注。');
  }else resolveClaim(claim,result,'本次暂未达成合作，感谢您的关注。');
  log(s,u,result==='approved'?'确认合作':'暂不合作',donor.name+' · '+label);
  return {ok:true};
 }
}
