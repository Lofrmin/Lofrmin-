import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api,seed} from '../src/core.mjs';

async function app(){
 const password=crypto.randomUUID();
 let data=await seed(password);
 const store={read:async()=>structuredClone(data),update:async fn=>{
  const next=structuredClone(data),value=await fn(next);data=next;return value;
 }};
 async function call(cookie,path,body){
  const r=await api(new Request('http://localhost/api/'+path,{headers:{cookie},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),store,{});
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async username=>(await call('','login',{username,password})).cookie;
 const state=async cookie=>(await call(cookie,'state')).data;
 return {call,login,state,password,staff:await login('staff'),donor:await login('donor'),other:await login('donor2')};
}
test('机构预览与实际账号一致，无浏览或消息已读记录，未绑定时按合作范围预览',async()=>{
 const {call,state,staff,donor}=await app();
 const url='donor-preview?sponsorId=sponsor-donor&userId=donor';
 const actual=await state(donor),preview=await call(staff,url);
 assert.equal(preview.status,200);
 assert.deepEqual(preview.data,{...actual,preview:true});
 assert.deepEqual(await state(donor),actual);
 assert.equal((await state(staff)).posts[0].views.length,0);
 assert.equal((await call(donor,url)).status,403);
 assert.equal((await call(staff,url+'2')).status,400);
 await call(staff,'sponsors',{id:'sponsor-donor',name:'演示单位',userIds:[]});
 const guest=(await call(staff,'donor-preview?sponsorId=sponsor-donor')).data;
 assert.deepEqual(guest.posts,actual.posts);
 assert.deepEqual(guest.notifications,[]);
});
test('无合作邀请可注册并浏览项目，申请不开放动态，机构确认后生效',async()=>{
 const {call,login,state,password,staff,donor}=await app();
 const {data:{code}}=await call(staff,'invites',{role:'donor',teamIds:[]});
 assert.ok(code);
 assert.equal((await call('','register',{code,name:'新伙伴',username:'visitor',password})).status,200);
 const guest=await login('visitor'),before=await state(guest);
 assert.equal(before.opportunities.length,4);
 assert.equal(before.opportunities.filter(x=>x.available).length,1);
 assert.deepEqual(before.posts,[]);assert.deepEqual(before.schools,[]);
 assert.equal((await state(donor)).opportunities.length,2);
 const claim={classroomId:'room-t4',kind:'冠名',contact:'意向联系人',note:'希望合作'};
 assert.equal((await call(guest,'claims',{...claim,contact:'  '})).status,400);
 assert.equal((await call(guest,'claims',{...claim,classroomId:'room-t1'})).status,409);
 const {data:{id}}=await call(guest,'claims',claim);
 assert.ok(id);assert.equal((await call(guest,'claims',claim)).status,409);
 assert.equal((await state(guest)).schools.length,0);
 assert.equal((await state(staff)).claims[0].contact,claim.contact);
 assert.ok(!JSON.stringify(await state(donor)).includes(claim.contact));
 const review={id,status:'approved'};
 assert.equal((await call(guest,'claims/review',review)).status,403);
 await call(donor,'claims',{...claim,kind:'认领'});
 assert.equal((await call(staff,'claims/review',review)).status,200);
 assert.equal((await call(staff,'claims/review',review)).status,409);
 const after=await state(guest);
 assert.deepEqual(after.schools.map(x=>x.id),['t4']);
 assert.equal(after.classrooms[0].namingUnit,'新伙伴');
 assert.equal(after.opportunities.length,3);
 assert.equal((await state(donor)).opportunities.find(x=>x.classroomId==='room-t4').claim.status,'declined');
 const {data:p}=await call(staff,'posts',{title:'新反馈',teamIds:['t4'],blocks:[{type:'text',text:'课堂进展'}]});
 await call(staff,'posts/'+p.id+'/publish',{reviewed:true});
 assert.equal((await state(guest)).posts[0].id,p.id);
});
test('站内寄语按绑定账号定向送达，退回意向可再次申请',async()=>{
 const {call,state,staff,donor,other}=await app();
 const msg={sponsorId:'sponsor-donor',title:'节日问候',text:'感谢一路相伴。'};
 assert.equal((await call(other,'greetings',msg)).status,403);
 assert.equal((await call(staff,'greetings',{...msg,text:'  '})).status,400);
 assert.equal((await call(staff,'greetings',msg)).data.count,1);
 assert.equal((await state(donor)).notifications[0].text,msg.text);
 assert.ok(!JSON.stringify(await state(other)).includes(msg.text));
 const input={kind:'认领',contact:'新伙伴',classroomId:'room-t4'};
 const {data:{id}}=await call(donor,'claims',input);
 assert.equal((await call(staff,'claims/review',{id,status:'declined'})).status,200);
 assert.equal((await call(donor,'claims',input)).status,200);
});

test('同校两间教室按各自的合作历史区间返回反馈段落',async()=>{
 const {call,state,staff,donor}=await app();
 const room=(await call(staff,'classrooms',{schoolId:'t1',name:'第二音乐教室',type:'合唱'})).data.id;
 await call(staff,'sponsorships',{sponsorId:'sponsor-donor',classroomId:room,historyFrom:'2099-01-01'});
 const post=(await call(staff,'posts',{title:'联合活动',teamIds:['t1'],blocks:[
  {type:'text',text:'共同段落'},{type:'text',text:'第二教室',classroomIds:[room]}]})).data;
 await call(staff,'posts/'+post.id+'/publish',{reviewed:true});
 const actual=(await state(donor)).posts.find(x=>x.id===post.id);
 assert.deepEqual(actual.blocks.map(b=>b.text),['共同段落']);
});
