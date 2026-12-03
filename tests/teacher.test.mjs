import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api,authorizeMedia,seed} from '../src/core.mjs';

async function fixture(){
 const password=crypto.randomUUID();
 let state=await seed(password);
 const store={
  read:async()=>structuredClone(state),
  update:async fn=>{
   const next=structuredClone(state),result=await fn(next);
   state=next;
   return result;
  }
 };
 async function call(cookie,path,body){
  const request=new Request('http://localhost/api/'+path,{
   method:body?'POST':'GET',headers:{cookie},body:body?JSON.stringify(body):undefined
  });
  const response=await api(request,store,{put:async()=>{}});
  return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async username=>(await call('','login',{username,password})).cookie;
 const get=async cookie=>(await call(cookie,'state')).body;
 const canRead=(cookie,url)=>authorizeMedia(new Request('http://localhost',{headers:{cookie}}),store,url.split('/').at(-1));
 return {password,call,login,get,canRead};
}

const profile={name:'刘老师',schoolId:'t1',projectId:'music',classroomId:'room-t1'};
const record={title:'节拍训练',text:'小组合作练习',reflection:'同伴示范很有效',students:12,minutes:35,consent:true};

test('首次登记前不显示已有课堂，登记后再次登录进入选定学校，机构可更正',async()=>{
 const {call,login,get}=await fixture(),staff=await login('staff'),teacher=await login('teacher5');
 const initial=await get(teacher);
 assert.equal(initial.user.needsProfile,true);
 assert.deepEqual(initial.checkins,[]);
 assert.deepEqual(initial.users,[]);
 assert.equal((await call(teacher,'checkins',record)).status,403);
 for(const change of [{name:' '},{schoolId:'t2'},{projectId:'dance'}]){
  assert.equal((await call(teacher,'teacher-profile',{...profile,...change})).status,400);
 }
 assert.equal((await call(teacher,'teacher-profile',profile)).status,200);
 const again=await get(await login('teacher5'));
 assert.equal(again.user.name,profile.name);
 assert.equal(again.user.needsProfile,false);
 assert.deepEqual(again.checkins.map(c=>c.id),['c1']);
 assert.deepEqual(again.users.find(x=>x.id==='teacher').classroomIds,['room-t1']);
 assert.equal((await call(teacher,'teacher-profile',profile)).status,403);
 const corrected={...profile,userId:'teacher5',name:'刘芳',schoolId:'t3',classroomId:'room-t3'};
 assert.equal((await call(staff,'teacher-profile',corrected)).status,200);
 for(const session of [teacher,await login('teacher5')]){
  const s=await get(session);
  assert.equal(s.user.name,corrected.name);
  assert.equal(s.user.teamId,'t3');
  assert.deepEqual(s.assignments,[{userId:'teacher5',classroomId:'room-t3'}]);
  assert.deepEqual(s.checkins.map(c=>c.id),['c3']);
 }
 assert.equal((await call(teacher,'checkins',{...record,classroomId:'room-t1'})).status,403);
 assert.ok((await get(staff)).audit.some(x=>x.action==='更正老师登记信息'&&x.target.includes('星河小学')));
});

test('邀请注册限定学校，机构新建的多教室账号保留任教范围和首选教室',async()=>{
 const {password,call,login,get}=await fixture(),staff=await login('staff');
 const {code}=(await call(staff,'invites',{role:'teacher',teamIds:['t2']})).body;
 assert.equal((await call('','register',{username:'invited',name:'李老师',password,code})).status,200);
 const invited=await login('invited');
 assert.deepEqual((await get(invited)).schools.map(s=>s.id),['t2']);
 assert.equal((await call(invited,'teacher-profile',profile)).status,403);
 assert.equal((await call(invited,'teacher-profile',{...profile,schoolId:'t2',classroomId:'room-t2'})).status,200);
 assert.equal((await call(staff,'teachers',{username:'multischool',password,name:'徐老师',classroomIds:['room-t2','room-t1']})).status,200);
 const multi=await login('multischool');
 assert.equal((await get(multi)).user.needsProfile,true);
 assert.equal((await call(multi,'teacher-profile',profile)).status,200);
 assert.deepEqual((await get(multi)).assignments.map(a=>a.classroomId),['room-t1','room-t2']);
});

test('同校同项目跨教室可交流，不同项目分开，心得、评论、鼓励和媒体随任教范围生效',async()=>{
 const {call,login,get,canRead}=await fixture(),staff=await login('staff'),peer=await login('teacher'),me=await login('teacher5'),other=await login('teacher2');
 const addRoom=projectId=>call(staff,'classrooms',{schoolId:'t1',name:projectId+'教室',type:'普通教室',projectId});
 assert.equal((await addRoom('unknown')).status,400);
 const music=(await addRoom('music')).body.id,dance=(await addRoom('dance')).body.id;
 assert.equal((await call(me,'teacher-profile',{...profile,classroomId:music})).status,200);
 assert.deepEqual((await get(me)).classrooms.map(r=>r.id),['room-t1',music]);
 assert.equal((await call(me,'checkins/c1/comments',{text:'  '})).status,400);
 assert.equal((await call(me,'checkins/c1/comments',{text:'赞'.repeat(501)})).status,400);
 assert.equal((await call(me,'checkins/c1/comments',{text:'下次一起练节拍吧'})).status,200);
 assert.equal((await call(me,'checkins/c1/like',{})).status,200);
 const shared=(await get(peer)).checkins[0];
 assert.deepEqual(shared.likes,['teacher5']);
 assert.equal(shared.comments[0].name,profile.name);
 assert.equal(shared.comments[0].text,'下次一起练节拍吧');
 assert.equal((await call(me,'checkins/c1/like',{})).status,200);
 assert.deepEqual((await get(peer)).checkins[0].likes,[]);
 const data='data:video/mp4;base64,'+btoa('\x00\x00\x00\x10ftypisom\x00\x00\x00\x01');
 assert.equal((await call(me,'upload',{data:'data:video/mp4;base64,aGVsbG8='})).status,400);
 const video=(await call(me,'upload',{data})).body.url;
 assert.ok(video.endsWith('.mp4'));
 assert.equal(await canRead(me,video),true);
 assert.equal(await canRead(peer,video),false);
 assert.equal((await call(other,'checkins',{...record,videos:[video]})).status,403);
 assert.equal((await call(me,'checkins',{...record,videos:[video]})).status,200);
 const latest=(await get(peer)).checkins[0];
 assert.equal(latest.reflection,record.reflection);
 assert.deepEqual(latest.videos,[video]);
 assert.equal(await canRead(peer,video),true);
 assert.equal(await canRead(staff,video),true);
 assert.equal(await canRead(other,video),false);
 assert.equal((await call(staff,'teacher-profile',{...profile,userId:'teacher',projectId:'dance',classroomId:dance})).status,200);
 assert.deepEqual((await get(peer)).checkins,[]);
 assert.equal(await canRead(peer,video),false);
 for(const session of [peer,other]){
  for(const action of ['comments','like'])assert.equal((await call(session,'checkins/'+latest.id+'/'+action,{text:'跨组'})).status,404);
 }
});
