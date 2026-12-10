const vId=()=>crypto.randomUUID(),vNow=()=>new Date().toISOString();
const decodeHtml=t=>String(t).replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#39;/gi,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)));
function stripHtml(t){return decodeHtml(String(t).replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'')).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim()}
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve as resolvePath} from 'node:path';
const runFile=promisify(execFile);
async function fetchFeishuDoc(url){
 const bin=process.env.LARK_CLI||'lark-cli';
 const {stdout}=await runFile(bin,['docs','+fetch','--doc',url,'--doc-format','markdown'],{timeout:25000,maxBuffer:4*1024*1024,windowsHide:true});
 const raw=String(stdout||'').trim(),start=raw.indexOf('{'),end=raw.lastIndexOf('}');
 if(start<0||end<start)throw new Error('飞书文档返回格式异常');
 const json=JSON.parse(raw.slice(start,end+1));
 const content=json?.data?.document?.content;
 if(!json.ok||!content)throw new Error(json?.error?.message||json?.msg||'无法读取飞书文档');
 return content;
}
export function feishuBlocks(content){
 const src=String(content||'').replace(/<\/?(fragment|excerpt)\b[^>]*>/gi,'');
 if(!src.trim())return [];
 const blocks=[];
 if(/<(h[1-6]|p|blockquote|li|div|section|img)\b/i.test(src)){
  const re=/<(h[1-6]|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while((m=re.exec(src))&&blocks.length<100){
   const tag=m[1].toLowerCase(),text=stripHtml(m[2]);
   if(!text)continue;
   if(/^h[1-6]$/.test(tag))blocks.push({type:'heading',text,level:Math.min(Number(tag[1])+1,4)});
   else if(tag==='blockquote')blocks.push({type:'quote',text});
   else blocks.push({type:'text',text});
  }
  if(blocks.length)return blocks;
  const text=stripHtml(src.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi,''));
  return text?text.split(/\n{2,}/).map(x=>x.trim()).filter(Boolean).slice(0,100).map(text=>({type:'text',text})):[];
 }
 let para=[];
 const flush=()=>{if(para.length){blocks.push({type:'text',text:para.join(' ')});para=[]}};
 for(const raw of src.split(/\r?\n/)){
  const line=raw.trim();
  if(!line){flush();continue}
  if(/^#{1,4}\s+/.test(line)){flush();const text=line.replace(/^#{1,4}\s+/,'').trim();if(text)blocks.push({type:'heading',text,level:Math.min(line.match(/^#+/)[0].length+1,4)});continue}
  if(/^>\s?/.test(line)){flush();const text=line.replace(/^>\s?/,'').trim();if(text)blocks.push({type:'quote',text});continue}
  if(/^---+$/.test(line)){flush();continue}
  if(/^([-*+]|\d+\.)\s+/.test(line)){flush();const text=line.replace(/^([-*+]|\d+\.)\s+/,'').trim();if(text)blocks.push({type:'text',text});continue}
  if(/^!\[[^\]]*\]\([^)]+\)/.test(line))continue;
  para.push(line.replace(/!\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[*_`]/g,''));
  if(blocks.length>=100)break;
 }
 flush();
 return blocks.slice(0,100);
}
const feishuHost=/(^|\.)(feishu\.cn|larksuite\.com|doubao\.com)$/i;
const vText=(v,n=200)=>typeof v==='string'?v.trim().slice(0,n):'';
function vFail(message,status=400){throw Object.assign(new Error(message),{status})}
function vLog(s,u,action,target){s.audit.unshift({id:vId(),actorId:u.id,actor:u.name,action,target,createdAt:vNow()})}
async function larkCli(args){const bin=process.env.LARK_CLI||'lark-cli';const {stdout}=await runFile(bin,args,{timeout:45000,maxBuffer:8*1024*1024,windowsHide:true});return String(stdout||'')}
function larkJson(out){const raw=out.trim(),start=raw.indexOf('{'),end=raw.lastIndexOf('}');if(start<0||end<start)vFail('飞书返回格式异常');return JSON.parse(raw.slice(start,end+1))}
async function fetchBaseRecordsCli(url){
 if(!/^https?:\/\//i.test(String(url||'')))vFail('请填写飞书多维表格链接');
 let link;try{link=new URL(url)}catch{vFail('链接格式不正确')}
 if(!feishuHost.test(link.hostname))vFail('仅支持飞书 / Lark 多维表格链接');
 let resolved;try{resolved=larkJson(await larkCli(['base','+url-resolve','--url',String(url),'--as','user']))}catch{vFail('无法解析该链接，请确认本机 lark-cli 已登录且有表格权限')}
 const d=resolved.data||resolved.result||resolved;
 if(d.block_type&&d.block_type!=='table')vFail('该链接不是数据表，请打开具体数据表后再复制链接');
 const baseToken=d.base_token,tableId=d.table_id;
 if(!baseToken||!tableId)vFail('无法识别数据表，请打开具体数据表后再复制链接');
 const file=resolvePath(tmpdir(),'weiai-base-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.ndjson');
 try{
  await larkCli(['base','+record-list','--base-token',String(baseToken),'--table-id',String(tableId),'--limit','200','--format','ndjson','--output',file,'--as','user']);
  const text=await readFile(file,'utf8');
  return text.split(/\r?\n/).filter(Boolean).map(x=>{try{return JSON.parse(x)}catch{return null}}).filter(Boolean);
 }catch(e){vFail('无法读取表格记录：'+(e.message||'请确认 lark-cli 登录状态'))}
 finally{await unlink(file).catch(()=>{})}
}
const baseCell=v=>{if(v==null)return'';if(Array.isArray(v)){if(v.length&&v.every(x=>x&&typeof x==='object'&&typeof x.text==='string'))return v.map(x=>x.text).join('');return v.map(baseCell).filter(Boolean).join('、')}if(typeof v==='object')return String(v.text??v.name??v.link??v.full_address??'');return String(v)};
const baseField=(row,names)=>{for(const n of names)if(row[n]!==undefined&&row[n]!==null&&row[n]!=='')return row[n];return undefined};
const baseDate=v=>{const m=baseCell(v).trim().match(/^(\d{4}-\d{2}-\d{2})/);return m?m[1]:''};
const baseConfig={
 schools:{label:'学校档案',fields:{name:['学校名称','学校','名称'],region:['所在地区','地区','省份'],children:['学生人数','人数','孩子人数'],project:['所属项目','项目名称','项目'],feedbackDays:['反馈周期（天）','反馈周期','反馈天数']}},
 classrooms:{label:'教室档案',fields:{school:['学校名称','学校'],name:['教室名称','教室'],type:['教室类型','类型'],namingUnit:['命名单位','捐赠方'],donatedAt:['捐赠日期','落成日期']}},
 sponsors:{label:'合作方档案',fields:{name:['合作方名称','合作方','捐赠方','名称'],contact:['联系人','联系人姓名'],email:['邮箱','电子邮箱'],phone:['电话','手机号','联系电话'],schools:['关联学校','学校','支持学校']}}
};
function baseUrlCoords(url){
 let u;try{u=new URL(url)}catch{vFail('链接格式不正确')}
 if(!feishuHost.test(u.hostname))vFail('仅支持飞书 / Lark 多维表格链接');
 const m=u.pathname.match(/\/base\/([A-Za-z0-9]+)/);if(!m)vFail('请使用多维表格的数据表链接（/base/...）');
 const tableId=u.searchParams.get('table');if(!tableId)vFail('链接缺少 table 参数，请打开具体数据表后复制链接');
 return {baseToken:m[1],tableId};
}
async function feishuAppToken(s){
 const appId=process.env.FEISHU_APP_ID||s.settings?.feishuAppId||'',appSecret=process.env.FEISHU_APP_SECRET||s.settings?.feishuAppSecret||'';
 if(!appId||!appSecret)return null;
 let res,j;try{res=await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({app_id:appId,app_secret:appSecret})});j=await res.json()}catch{vFail('无法连接飞书开放平台，请检查服务器网络')}
 if(!res.ok||!j?.tenant_access_token)vFail('飞书应用鉴权失败：'+(j?.msg||'请检查 App ID / Secret'));
 return j.tenant_access_token;
}
async function fetchBaseRecordsApp(url,token){
 const {baseToken,tableId}=baseUrlCoords(url),out=[];let pageToken='';
 do{
  const q=new URLSearchParams({page_size:'500'});if(pageToken)q.set('page_token',pageToken);
  let res,j;try{res=await fetch(`https://open.feishu.cn/open-apis/bitable/v1/apps/${baseToken}/tables/${tableId}/records?${q}`,{headers:{Authorization:'Bearer '+token}});j=await res.json()}catch{vFail('无法连接飞书开放平台，请检查服务器网络')}
  if(!res.ok||!j?.data?.items)vFail('无法读取多维表格：'+(j?.msg||'请确认应用已被添加为该表格的协作者'));
  for(const it of j.data.items){const row={record_id:it.record_id};for(const [k,v] of Object.entries(it.fields||{}))row[k]=baseCell(v);out.push(row)}
  pageToken=j.data.has_more?j.data.page_token:'';
  if(out.length>=1000)break;
 }while(pageToken);
 return out;
}
async function fetchBaseRecords(s,url){
 const token=await feishuAppToken(s);
 return token?fetchBaseRecordsApp(url,token):fetchBaseRecordsCli(url);
}
function parseCsv(text){
 const rows=[],src=String(text||'').replace(/^\uFEFF/,'');let row=[],cell='',q=false;
 for(let i=0;i<src.length;i++){
  const c=src[i];
  if(q){if(c==='"'){if(src[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
  else if(c==='"')q=true;
  else if(c===','){row.push(cell);cell=''}
  else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}
  else if(c!=='\r')cell+=c;
 }
 if(cell!==''||row.length){row.push(cell);rows.push(row)}
 return rows;
}
async function resolveWikiNode(token,nodeToken){
 if(token){
  let res,j;try{res=await fetch(`https://open.feishu.cn/open-apis/wiki/v2/spaces/get_node?token=${nodeToken}`,{headers:{Authorization:'Bearer '+token}});j=await res.json()}catch{vFail('无法连接飞书开放平台，请检查服务器网络')}
  if(!res.ok||!j?.data?.node)vFail('无法解析知识库链接：'+(j?.msg||'请确认应用已被添加为知识库成员'));
  return j.data.node;
 }
 const d=larkJson(await larkCli(['wiki','+node-get','--node-token',nodeToken,'--as','user'])).data||{};
 if(!d.obj_type)vFail('无法解析知识库链接');
 return d;
}
async function fetchSheetValues(s,url){
 let u;try{u=new URL(url)}catch{vFail('链接格式不正确')}
 if(!feishuHost.test(u.hostname))vFail('仅支持飞书 / Lark 链接');
 const nodeToken=(u.pathname.match(/\/wiki\/([A-Za-z0-9]+)/)||[])[1],sheetId=u.searchParams.get('sheet')||'';
 if(!nodeToken)vFail('请使用知识库文档链接');
 if(!sheetId)vFail('链接缺少 sheet 参数，请打开具体工作表后复制链接');
 const token=await feishuAppToken(s),node=await resolveWikiNode(token,nodeToken);
 if(node.obj_type!=='sheet')vFail('该链接不是电子表格，请改用多维表格同步');
 const objToken=node.obj_token;
 if(token){
  let res,j;try{res=await fetch(`https://open.feishu.cn/open-apis/sheets/v2/spreadsheets/${objToken}/values/${sheetId}!A1:CC600`,{headers:{Authorization:'Bearer '+token}});j=await res.json()}catch{vFail('无法连接飞书开放平台，请检查服务器网络')}
  if(!res.ok||!j?.data?.valueRange?.values)vFail('无法读取电子表格：'+(j?.msg||'请确认应用已被添加为表格协作者'));
  return j.data.valueRange.values;
 }
 const file=resolvePath(tmpdir(),'weiai-sheet-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.json');
 try{
  await larkCli(['sheets','+csv-get','--spreadsheet-token',objToken,'--sheet-id',sheetId,'--range','A1:CC600','--include-row-prefix=false','--output-path',file,'--as','user']);
  const parsed=JSON.parse(await readFile(file,'utf8')),csv=parsed.annotated_csv||parsed.data?.annotated_csv||'';
  if(!csv)vFail('未能读取电子表格内容');
  return parseCsv(csv);
 }catch(e){if(e.status)throw e;vFail('无法读取电子表格：'+(e.message||'请确认 lark-cli 登录状态'))}
 finally{await unlink(file).catch(()=>{})}
}
export function sheetSchoolRecords(values){
 const rows=Array.isArray(values)?values:[],seen=new Set(),out=[];
 for(const row of rows){
  const first=baseCell(row?.[0]).trim(),name=baseCell(row?.[4]).trim(),total=baseCell(row?.[5]).trim();
  if(!first||!name||name==='学校'||/合计|总计/.test(name)||seen.has(name))continue;
  seen.add(name);
  const region=[0,1,2,3].map(i=>baseCell(row[i]).trim()).filter(Boolean).join(' ');
  out.push({'学校名称':name,'所在地区':region||'未填写','学生人数':Number(total.replace(/[^\d]/g,''))||0});
 }
 return out;
}
async function fetchSyncRecords(s,url,type){
 let u;try{u=new URL(url)}catch{vFail('链接格式不正确')}
 if(u.searchParams.get('sheet')){if(type!=='schools')vFail('电子表格目前仅支持导入学校档案');return sheetSchoolRecords(await fetchSheetValues(s,url))}
 return fetchBaseRecords(s,url);
}
export function baseImportRows(s,type,records){
 const cfg=baseConfig[type];if(!cfg)vFail('数据类型不正确');
 const seen=new Map(),out=[];
 records.slice(0,200).forEach((row,i)=>{
  const pick=k=>baseField(row,cfg.fields[k]),name=baseCell(pick('name')).trim();
  const err=m=>({index:i+1,status:'error',label:name,message:m});
  if(!name)return out.push(err('缺少名称'));
  if(type==='schools'){
   const region=baseCell(pick('region')).trim();if(!region)return out.push(err('缺少所在地区'));
   const raw=pick('children'),children=raw==null?0:Number(baseCell(raw).replace(/[^\d]/g,''));if(!Number.isInteger(children)||children<0||children>100000)return out.push(err('学生人数应为 0–100000 的整数'));
   const dRaw=pick('feedbackDays'),feedbackDays=dRaw==null?30:Number(baseCell(dRaw).replace(/[^\d]/g,''));if(!Number.isInteger(feedbackDays)||feedbackDays<1||feedbackDays>365)return out.push(err('反馈周期应为 1–365 天'));
   const pname=baseCell(pick('project')).trim();let projectId='';
   if(pname){const p=s.projects.find(x=>x.name.trim().toLowerCase()===pname.toLowerCase());if(!p)return out.push(err('项目「'+pname+'」不存在'));projectId=p.id}
   const key=(projectId||'*')+'|'+name.toLowerCase();if(seen.has(key))return out.push(err('与第 '+seen.get(key)+' 行重复'));seen.set(key,i+1);
   const exists=s.schools.some(x=>x.name.trim().toLowerCase()===name.toLowerCase()&&(!projectId||x.projectId===projectId));
   return out.push({index:i+1,status:exists?'exists':'new',key,label:name,summary:[region,children+' 人',pname?'项目：'+pname:''].filter(Boolean).join(' · '),data:{name,region,children,projectId,feedbackDays}});
  }
  if(type==='classrooms'){
   const sname=baseCell(pick('school')).trim();if(!sname)return out.push(err('缺少学校名称'));
   const sch=s.schools.find(x=>x.name.trim().toLowerCase()===sname.toLowerCase());if(!sch)return out.push(err('学校「'+sname+'」不存在'));
   const roomType=baseCell(pick('type')).trim()||'标准音乐教室',donatedAt=baseDate(pick('donatedAt'));
   const key=sch.id+'|'+name.toLowerCase();if(seen.has(key))return out.push(err('与第 '+seen.get(key)+' 行重复'));seen.set(key,i+1);
   const exists=s.classrooms.some(c=>c.schoolId===sch.id&&c.name.trim().toLowerCase()===name.toLowerCase());
   return out.push({index:i+1,status:exists?'exists':'new',key,label:sch.name+' · '+name,summary:[roomType,donatedAt?'捐赠 '+donatedAt:''].filter(Boolean).join(' · '),data:{schoolId:sch.id,name,type:roomType,namingUnit:baseCell(pick('namingUnit')).trim(),donatedAt,projectId:sch.projectId||''}});
  }
  const email=baseCell(pick('email')).trim(),phone=baseCell(pick('phone')).trim();if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return out.push(err('邮箱格式不正确'));
  const rawSchools=baseCell(pick('schools')).trim(),names=rawSchools?rawSchools.split(/[、,，;；\s]+/).filter(Boolean):[],ids=[];
  for(const n of names){const sch=s.schools.find(x=>x.name.trim().toLowerCase()===n.toLowerCase());if(!sch)return out.push(err('学校「'+n+'」不存在'));if(!ids.includes(sch.id))ids.push(sch.id)}
  const key=name.toLowerCase();if(seen.has(key))return out.push(err('与第 '+seen.get(key)+' 行重复'));seen.set(key,i+1);
  const exists=s.sponsors.some(x=>x.name.trim().toLowerCase()===name.toLowerCase());
  return out.push({index:i+1,status:exists?'exists':'new',key,label:name,summary:[baseCell(pick('contact')).trim()||'无联系人',email||phone||'无联系方式',ids.length+' 所学校'].join(' · '),data:{name,contact:baseCell(pick('contact')).trim(),email,phone,schoolIds:ids}});
 });
 return out;
}
function applyBaseImport(s,type,rows){
 const created=[];
 for(const r of rows){
  if(r.status!=='new')continue;
  const d=r.data;
  if(type==='schools'){
   const id=vId(),pname=s.projects.find(p=>p.id===d.projectId)?.name||'';
   s.schools.push({id,name:d.name,region:d.region,children:d.children,photo:'music',createdAt:vNow(),projectId:d.projectId,feedbackDays:d.feedbackDays,nextFeedbackAt:new Date(Date.now()+d.feedbackDays*86400000).toISOString().slice(0,10),paused:false});
   s.teams.push({id,name:d.name,school:d.name,location:d.region,children:d.children,photo:'music',project:pname,createdAt:vNow()});
  }else if(type==='classrooms'){
   s.classrooms.push({id:vId(),schoolId:d.schoolId,name:d.name,type:d.type,namingUnit:d.namingUnit||'待补充',donatedAt:d.donatedAt||'',projectId:d.projectId||''});
  }else{
   const sp={id:vId(),name:d.name,userIds:[]};s.sponsors.push(sp);
   if(d.contact||d.email||d.phone)s.contacts.push({id:vId(),sponsorId:sp.id,name:d.contact||d.name,role:'primary',email:d.email||'',phone:d.phone||'',userId:''});
   for(const sid of d.schoolIds)for(const c of s.classrooms.filter(x=>x.schoolId===sid))if(!s.sponsorships.some(x=>x.sponsorId===sp.id&&x.classroomId===c.id))s.sponsorships.push({id:vId(),sponsorId:sp.id,classroomId:c.id,startAt:'',endAt:'',historyFrom:'',active:true});
  }
  created.push(r.label);
 }
 return created;
}
export function upgrade(s){
 const previous=s.schemaVersion||0;
 if(!s.schemaVersion||s.schemaVersion<2){
 s.projects=[{id:'music',name:'大山里的音乐课堂'}];
 s.schools=s.teams.map(t=>({id:t.id,name:t.school,region:t.location,projectId:'music',children:t.children,photo:t.photo,createdAt:t.createdAt,feedbackDays:30,nextFeedbackAt:new Date(Date.now()+30*86400000).toISOString().slice(0,10),paused:false}));
 s.classrooms=s.teams.map(t=>({id:'room-'+t.id,schoolId:t.id,name:'音乐教室',type:'标准音乐教室',namingUnit:'待补充',donatedAt:'',projectId:'music'}));
 s.assignments=s.users.filter(u=>u.role==='teacher').map(u=>({userId:u.id,classroomId:'room-'+u.teamId}));
 s.sponsors=s.users.filter(u=>u.role==='donor').map(u=>({id:'sponsor-'+u.id,name:u.name,userIds:[u.id]}));
 s.sponsorships=s.sponsors.flatMap(x=>s.users.find(u=>u.id===x.userIds[0]).teamIds.map(id=>({id:vId(),sponsorId:x.id,classroomId:'room-'+id,startAt:'',endAt:'',historyFrom:'',active:true})));
 s.contacts=[];s.reviews=[];s.deliveries=[];
 s.posts.forEach(p=>{p.version=1;p.blocks=p.blocks.map(b=>({...b,schoolIds:b.schoolIds||[]}));if(p.status==='published')s.reviews.push({id:vId(),postId:p.id,version:1,actor:p.author,createdAt:p.publishedAt,legacy:true,snapshot:structuredClone(p)})});
 s.checkins.forEach(c=>{c.classroomId='room-'+c.teamId;c.category='日常课堂';c.activityAt=c.createdAt.slice(0,10)});s.schemaVersion=2;}
 if(s.schemaVersion<3){s.settings=s.settings||{};s.schemaVersion=3}
 if(s.schemaVersion<4){s.checkins.forEach(c=>{c.libraryAt=c.libraryAt??(previous>=3?c.createdAt:null)});s.schemaVersion=4}
 if(s.schemaVersion<5){
  s.users.forEach(u=>{if(u.role==='staff'&&typeof u.isReviewer!=='boolean')u.isReviewer=true});
  s.projects=(s.projects||[]).map((p,i)=>({...p,status:p.status==='paused'?'paused':'active',order:Number.isInteger(p.order)?p.order:i}));
  s.settings=s.settings||{};
  s.checkins.forEach(c=>{c.deleteRequestedAt=c.deleteRequestedAt||null;c.deleteRequestedBy=c.deleteRequestedBy||null});
  s.schemaVersion=5}
 if(s.schemaVersion<6){s.checkins.forEach(c=>{delete c.reviewed;delete c.reviewedAt});s.schemaVersion=6}
 if(s.schemaVersion<7){s.claims=s.claims||[];s.greetings=s.greetings||[];s.uploads=s.uploads||[];s.checkins.forEach(c=>{c.videos=c.videos||[];c.comments=c.comments||[];c.reflection=c.reflection||''});s.users.forEach(u=>{if(u.role==='teacher'&&typeof u.needsProfile!=='boolean')u.needsProfile=false});s.schemaVersion=7}
 if(s.schemaVersion<8){s.checkins.forEach(c=>{delete c.archivedAt});s.settings=s.settings||{};delete s.settings.autoArchive;delete s.settings.archiveRetentionDays;s.schemaVersion=8}
 if(s.schemaVersion<9){s.checkins.forEach(c=>(c.comments||[]).forEach(x=>{x.likes=x.likes||[]}));s.schemaVersion=9}
 if(s.schemaVersion<10){s.users.forEach(u=>{if(typeof u.avatar!=='string')u.avatar='';if(typeof u.gender!=='string')u.gender='';if(!Number.isInteger(u.age))u.age=null});s.schemaVersion=10}
 if(s.schemaVersion<11){s.users.forEach(u=>{if(typeof u.jobTitle!=='string')u.jobTitle='';if(typeof u.department!=='string')u.department='';if(typeof u.phone!=='string')u.phone='';if(typeof u.email!=='string')u.email='';if(typeof u.active!=='boolean')u.active=true});s.schemaVersion=11}
 if(previous===0){
  s.audit=s.audit||[];s.invites=s.invites||[];s.deliveries=s.deliveries||[];s.contacts=s.contacts||[];
  s.checkins.forEach((c,i)=>{if(i<2)c.libraryAt=c.libraryAt||c.createdAt});
  if(s.sponsors[0]&&s.sponsors[1]&&!s.contacts.length){
   const c1={id:vId(),sponsorId:s.sponsors[0].id,name:'周老师',role:'primary',email:'partner@example.com',phone:'13800000001',userId:''};
   const c2={id:vId(),sponsorId:s.sponsors[1].id,name:'李老师',role:'primary',email:'partner2@example.com',phone:'13800000002',userId:''};
   s.contacts.push(c1,c2);
   s.deliveries.push({id:vId(),postId:'p1',version:s.posts.find(p=>p.id==='p1')?.version||1,sponsorId:c1.sponsorId,contactId:c1.id,recipient:c1.email,channel:'email',status:'manual',createdAt:new Date(Date.now()-86400000).toISOString(),note:'已电话确认，伙伴已收到反馈'},{id:vId(),postId:'p2',version:s.posts.find(p=>p.id==='p2')?.version||1,sponsorId:c2.sponsorId,contactId:c2.id,recipient:c2.email,channel:'email',status:'pending',createdAt:new Date().toISOString(),note:'待人工通知，尚未接入自动发送'});
  }
  if(!s.invites.length)s.invites.push({id:vId(),code:'WELCOME2026',role:'donor',teamIds:['t1','t2'],sponsorId:'',contactId:'',createdAt:new Date(Date.now()-86400000).toISOString(),expiresAt:new Date(Date.now()+5*86400000).toISOString(),usedAt:null});
  if(!s.audit.length)s.audit.push({id:vId(),actor:'工作人员',action:'审核发布并定向通知',target:'山间有回响，每一份热爱都被听见 v1',createdAt:new Date(Date.now()-2*86400000).toISOString()},{id:vId(),actor:'工作人员',action:'选择素材到素材库',target:'2 条',createdAt:new Date(Date.now()-3*86400000).toISOString()},{id:vId(),actor:'项目助理',action:'保存反馈版本',target:'让孩子们的歌声，走得更远 v1',createdAt:new Date(Date.now()-4*86400000).toISOString()});
 }
 return s;
}
function teacherGroupRooms(s,u){const rooms=s.assignments.filter(a=>a.userId===u.id).map(a=>a.classroomId),groups=new Set();for(const id of rooms){const c=s.classrooms.find(x=>x.id===id);if(!c)continue;for(const x of s.classrooms.filter(x=>x.schoolId===c.schoolId&&(x.projectId||'')===(c.projectId||'')))groups.add(x.id)}return [...groups]}
export function teacherCheckins(s,u){const groups=new Set(teacherGroupRooms(s,u));return s.checkins.filter(c=>groups.has(c.classroomId))}
function activeRelations(s,u,at=vNow()){
 const sponsors=s.sponsors.filter(x=>x.userIds.includes(u.id)).map(x=>x.id);
 return s.sponsorships.filter(x=>sponsors.includes(x.sponsorId)&&x.active&&(!x.startAt||x.startAt<=at.slice(0,10))&&(!x.endAt||x.endAt>=at.slice(0,10)));
}
function vRooms(s,u){return activeRelations(s,u).map(x=>x.classroomId)}
export function visiblePost(s,u,p){
 if(u.role==='staff')return structuredClone(p);
 if(u.role!=='donor'||p.status!=='published')return null;
 if(p.audience==='public'){const blocks=p.blocks.map(b=>({...b,schoolIds:[],classroomIds:[]}));return {id:p.id,title:p.title,summary:p.summary,audience:'public',teamIds:[],blocks,cover:blocks.find(b=>b.type==='image')?.src||'/assets/music.jpg',status:p.status,createdAt:p.createdAt,publishedAt:p.publishedAt,version:p.version,views:[]}}
 const rooms=vRooms(s,u),schoolIds=s.classrooms.filter(c=>rooms.includes(c.id)).map(c=>c.schoolId);
 const allowed=p.teamIds.filter(id=>schoolIds.includes(id)&&activeRelations(s,u).some(x=>rooms.includes(x.classroomId)&&s.classrooms.some(c=>c.id===x.classroomId&&c.schoolId===id)&&(!x.historyFrom||p.publishedAt?.slice(0,10)>=x.historyFrom)));
 if(!allowed.length)return null;
 const blocks=p.blocks.filter(b=>(!b.schoolIds?.length||b.schoolIds.some(id=>allowed.includes(id)))&&(!b.classroomIds?.length||b.classroomIds.some(id=>rooms.includes(id)))).map(b=>({...b,schoolIds:(b.schoolIds||[]).filter(id=>allowed.includes(id)),classroomIds:(b.classroomIds||[]).filter(id=>rooms.includes(id))}));
 const sponsorIds=s.sponsors.filter(x=>x.userIds.includes(u.id)).map(x=>x.id);
 const ack=s.deliveries.find(d=>d.postId===p.id&&(d.version||1)===p.version&&d.status==='acknowledged'&&sponsorIds.includes(d.sponsorId));
 return {id:p.id,title:p.title,summary:p.summary,audience:'schools',teamIds:allowed,blocks,cover:blocks.find(b=>b.type==='image')?.src||'/assets/music.jpg',status:p.status,createdAt:p.createdAt,publishedAt:p.publishedAt,version:p.version,views:[],acknowledgedAt:ack?.acknowledgedAt||null};
}
export function schoolStats(s,school){const cs=s.checkins.filter(c=>c.teamId===school.id),posts=s.posts.filter(p=>p.status==='published'&&p.teamIds.includes(school.id));return {...school,checkinCount:cs.length,lastCheckinAt:cs.map(c=>c.createdAt).sort().at(-1),feedbackCount:posts.length,lastFeedbackAt:posts.map(p=>p.publishedAt).sort().at(-1),libraryCount:cs.filter(c=>c.libraryAt).length,overdue:!school.paused&&school.nextFeedbackAt<=vNow().slice(0,10)}}
export function teacherReminders(s){return s.assignments.map(a=>{const u=s.users.find(x=>x.id===a.userId),c=s.classrooms.find(x=>x.id===a.classroomId),school=s.schools.find(x=>x.id===c?.schoolId);if(!u||u.active===false||!c||school?.paused)return null;const last=s.checkins.filter(x=>x.userId===u.id&&x.classroomId===c.id).map(x=>x.createdAt).sort().at(-1),days=Math.floor((Date.now()-Date.parse(last||u.createdAt))/86400000);return {id:u.id,name:u.name,teamId:c.schoolId,classroomId:c.id,classroomName:c.name,lastAt:last,days,followups:s.followups.filter(f=>f.teacherId===u.id)}}).filter(x=>x&&x.days>=s.settings.reminderDays)}
const importMaxRows=500;
const importTruthy=v=>['是','y','yes','true','1','入库'].includes(String(v??'').trim().toLowerCase());
const importNorm=v=>String(v??'').toLowerCase().replace(/[\s，,。.、；;：:！!？?（）()【】\[\]"'“”‘’]/g,'');
const importNumber=(v,min,max)=>{const n=Number(String(v??'').replace(/[^\d]/g,''));return Number.isInteger(n)&&n>=min&&n<=max?n:null};
const importToday=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'});
function importDate(v){const raw=String(v??'').trim();if(!raw)return '';const m=raw.replace(/[年月.]/g,'-').replace(/日/g,'').replace(/\//g,'-').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(!m)return '';const d=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;return Number.isFinite(Date.parse(d))?d:''}
function importCheckins(s,rows){
 const exactSeen=new Map(),titleSeen=new Map(),out=[],summary={total:rows.length,ok:0,duplicate:0,error:0},today=importToday();
 rows.forEach((row,i)=>{
  const schoolKey=vText(row.school,80),sch=s.schools.find(x=>x.name===schoolKey||x.id===schoolKey),rooms=sch?s.classrooms.filter(c=>c.schoolId===sch.id):[],roomKey=vText(row.classroom,80),room=sch?(roomKey?rooms.find(c=>c.name===roomKey||c.id===roomKey):rooms[0]):null;
  const teacherKey=vText(row.teacher,60);
  let teacher=teacherKey?s.users.find(x=>x.role==='teacher'&&(x.username===teacherKey||x.name===teacherKey)):null;
  if(!teacher&&!teacherKey){const a=sch&&s.assignments.find(x=>rooms.some(c=>c.id===x.classroomId));teacher=a?s.users.find(x=>x.id===a.userId&&x.role==='teacher'):null}
  const activityAt=importDate(row.activityAt),title=vText(row.title,100),text=vText(row.text,4000),students=importNumber(row.students,1,1000),minutes=importNumber(row.minutes,1,480),category=vText(row.category,50)||'日常课堂',library=importTruthy(row.library);
  const r={index:i+1,status:'ok',message:'',school:sch?.name||schoolKey,classroom:room?.name||roomKey,teacher:teacher?.name||teacherKey,schoolId:sch?.id||'',classroomId:room?.id||'',userId:teacher?.id||'',activityAt,title,students,minutes,category,library};
  if(!sch)r.message='学校未匹配，请先维护学校档案';
  else if(!room)r.message=roomKey?'该教室不属于此学校':'该学校还没有教室';
  else if(!teacher)r.message=teacherKey?'老师未匹配（可填登录账号或姓名）':'该学校还没有关联老师';
  else if(!title)r.message='缺少课堂名称';
  else if(!text)r.message='缺少课堂记录';
  else if(!activityAt)r.message='日期格式应为 2026-11-20';
  else if(activityAt>today)r.message='日期不能晚于今天';
  else if(students===null)r.message='参与人数应为 1–1000 的整数';
  else if(minutes===null)r.message='课堂时长应为 1–480 分钟的整数';
  else{
   const key=room.id+'|'+activityAt+'|'+importNorm(title),exact=key+'|'+importNorm(text);
   if(exactSeen.has(exact)){r.status='duplicate';r.message='与文件第 '+(exactSeen.get(exact)+1)+' 条重复'}
   else if(titleSeen.has(key)){r.status='duplicate';r.message='与文件第 '+(titleSeen.get(key)+1)+' 条同名课堂重复'}
   else if(s.checkins.some(c=>(c.classroomId||'room-'+c.teamId)===room.id&&(c.activityAt||c.createdAt.slice(0,10))===activityAt&&importNorm(c.title)===importNorm(title)&&importNorm(c.text)===importNorm(text))){r.status='duplicate';r.message='与已有素材重复'}
   else if(s.checkins.some(c=>(c.classroomId||'room-'+c.teamId)===room.id&&(c.activityAt||c.createdAt.slice(0,10))===activityAt&&importNorm(c.title)===importNorm(title))){r.status='duplicate';r.message='疑似重复：同教室同日已有同名课堂'}
   else{exactSeen.set(exact,i);titleSeen.set(key,i)}
  }
  if(r.status==='duplicate')summary.duplicate++;else if(r.message){r.status='error';summary.error++}else summary.ok++;
  out.push(r);
 });
 return {summary,rows:out};
}
export function domainSnapshot(s,u){
 const staff=u.role==='staff',teacher=u.role==='teacher',rooms=staff?s.classrooms:teacher?s.classrooms.filter(c=>teacherGroupRooms(s,u).includes(c.id)):s.classrooms.filter(c=>vRooms(s,u).includes(c.id)),schools=staff?s.schools:teacher?s.schools.filter(x=>rooms.some(c=>c.schoolId===x.id)):s.schools.filter(x=>rooms.some(c=>c.schoolId===x.id));
 return {schemaVersion:11,projects:(s.projects||[]).slice().sort((a,b)=>(a.order??0)-(b.order??0)),schools:schools.map(x=>staff?schoolStats(s,x):{id:x.id,name:x.name,region:x.region,projectId:x.projectId,children:x.children,photo:x.photo}),classrooms:rooms,assignments:teacher?s.assignments.filter(x=>x.userId===u.id):staff?s.assignments:[],sponsors:staff?s.sponsors:[],sponsorships:staff?s.sponsorships:[],contacts:staff?s.contacts:[],reviews:staff?s.reviews:[],deliveries:staff?s.deliveries:[],feedbackDue:staff?s.schools.map(x=>schoolStats(s,x)).filter(x=>x.overdue):[]};
}
export async function domainRoute(s,u,path,method,b,hashPassword){
 if(!u)return undefined;
 const staff=()=>{if(u.role!=='staff')vFail('没有操作权限',403)};
 const reviewer=()=>{staff();if(!u.isReviewer)vFail('仅审核责任人可执行该操作',403)};
 if(path==='/api/teams'&&method==='POST'){b={...b,name:b.school,region:b.location};path='/api/schools'}
 const school=id=>s.schools.find(x=>x.id===id),room=id=>s.classrooms.find(x=>x.id===id);
 if(path==='/api/teacher-profile'&&method==='POST'){
  const target=b.userId?s.users.find(x=>x.id===b.userId&&x.role==='teacher'):u,self=target?.id===u.id;
  if(!target)vFail('老师账号不存在',404);if(self&&u.role!=='teacher')vFail('没有操作权限',403);if(!self){staff()}
  if(self&&!u.needsProfile)vFail('登记信息已确认，请联系机构老师修改',403);
  const name=vText(b.name,30),schoolId=vText(b.schoolId,64),projectId=vText(b.projectId,64),classroomId=vText(b.classroomId,64),sc=school(schoolId),rm=room(classroomId);
  if(!name)vFail('请填写姓名');if(!sc)vFail('学校不存在',404);if(!rm||rm.schoolId!==schoolId)vFail('请选择该学校的任教教室');if(!s.projects.some(p=>p.id===projectId))vFail('项目不存在',404);if((rm.projectId||'')!==projectId)vFail('教室与所选项目不一致');
  target.name=name;target.teamId=schoolId;target.needsProfile=false;
  if(self){const current=s.assignments.filter(a=>a.userId===target.id);if(current.length<=1)s.assignments=s.assignments.filter(a=>a.userId!==target.id);if(!s.assignments.some(a=>a.userId===target.id&&a.classroomId===classroomId))s.assignments.push({userId:target.id,classroomId})}
  else{s.assignments=s.assignments.filter(a=>a.userId!==target.id);s.assignments.push({userId:target.id,classroomId})}
  vLog(s,u,self?'登记任教信息':'更正老师登记信息',sc.name+' · '+rm.name);return {ok:true};
 }
 if(path==='/api/profile'&&method==='POST'){
  if(u.role!=='staff'&&u.role!=='teacher')vFail('没有操作权限',403);
  const name=vText(b.name,30);if(!name)vFail('请填写姓名');
  const gender=['female','male','other',''].includes(b.gender)?b.gender:'';
  const age=b.age===null||b.age===undefined||b.age===''?null:Number(b.age);
  if(age!==null&&(!Number.isInteger(age)||age<1||age>120))vFail('年龄应为 1–120 的整数');
  const avatar=vText(b.avatar,300);
  if(avatar&&!/^\/(assets|media)\/[a-zA-Z0-9._-]+$/.test(avatar))vFail('头像地址不正确');
  const jobTitle=vText(b.jobTitle,40),department=vText(b.department,40),phone=vText(b.phone,30),email=vText(b.email,80);
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))vFail('邮箱格式不正确');
  if(phone&&!/^[0-9+\-\s()]{5,30}$/.test(phone))vFail('手机号格式不正确');
  u.name=name;u.gender=gender;u.age=age;u.avatar=avatar;u.jobTitle=jobTitle;u.department=department;u.phone=phone;u.email=email;
  vLog(s,u,'更新个人信息',name);return {ok:true};
 }
 if(path==='/api/checkins/select'&&method==='POST'){
  staff();const ids=Array.isArray(b.ids)?[...new Set(b.ids)]:[];if(!ids.length)vFail('请先勾选素材');
  const list=ids.map(id=>s.checkins.find(c=>c.id===id));if(list.some(c=>!c))vFail('素材不存在',404);
  const fresh=list.filter(c=>!c.libraryAt);fresh.forEach(c=>{c.libraryAt=vNow()});vLog(s,u,'选择素材到素材库',fresh.length+' 条');return {ok:true,count:fresh.length};
 }
 if(path==='/api/imports/precheck'&&method==='POST'){
  staff();const rows=Array.isArray(b.rows)?b.rows:[];
  if(!rows.length)vFail('请先选择要导入的文件');if(rows.length>importMaxRows)vFail('单次最多导入 '+importMaxRows+' 条');
  const result=importCheckins(s,rows);return {ok:true,...result};
 }
 if(path==='/api/imports/commit'&&method==='POST'){
  staff();const rows=Array.isArray(b.rows)?b.rows:[];
  if(!rows.length)vFail('请先选择要导入的文件');if(rows.length>importMaxRows)vFail('单次最多导入 '+importMaxRows+' 条');
  const result=importCheckins(s,rows);
  if(!result.summary.ok)vFail('没有可导入的记录，请根据预检结果修正文件');
  const created=result.rows.filter(x=>x.status==='ok').map(x=>({id:vId(),userId:x.userId,teamId:x.schoolId,classroomId:x.classroomId,category:x.category,activityAt:x.activityAt,title:x.title,text:x.text,images:[],students:x.students,minutes:x.minutes,consent:true,createdAt:new Date(x.activityAt+'T12:00:00+08:00').toISOString(),likes:[],libraryAt:x.library?vNow():null,deleteRequestedAt:null,deleteRequestedBy:null}));
  s.checkins.unshift(...created);
  vLog(s,u,'批量导入课堂素材','新增 '+created.length+' 条，跳过重复 '+result.summary.duplicate+' 条、错误 '+result.summary.error+' 条');
  return {ok:true,created:created.length,duplicate:result.summary.duplicate,error:result.summary.error};
 }
 if(path==='/api/imports/feishu'&&method==='POST'){
  staff();
  let content=vText(b.content,200000);
  if(!content&&b.url){
   let link;try{link=new URL(String(b.url))}catch{vFail('链接格式不正确')}
   if(!/^https?:$/.test(link.protocol)||!feishuHost.test(link.hostname))vFail('仅支持飞书 / Lark / 豆包文档链接');
   try{content=await fetchFeishuDoc(String(b.url))}
   catch{
    try{
     const response=await fetch(link,{redirect:'follow',signal:AbortSignal.timeout(10000),headers:{'user-agent':'WeiaiWorkspace/1.0'}});
     if(!response.ok)throw new Error('bad status');
     const raw=await response.text();if(raw.length>2_000_000)throw new Error('too large');content=raw;
    }catch{vFail('无法读取该飞书文档。请确认本机飞书已登录且有文档权限，或直接粘贴正文。')}
   }
  }
  if(!content)vFail('请粘贴飞书文档内容或提供链接');
  const blocks=feishuBlocks(content);
  if(!blocks.length)vFail('没有识别到可导入的正文，请粘贴文字内容');
  vLog(s,u,'导入飞书文档','识别 '+blocks.length+' 个段落');
  return {ok:true,blocks,count:blocks.length};
 }
 const editCheckin=path.match(/^\/api\/checkins\/([^/]+)$/);
 if(editCheckin&&method==='POST'){
  const c=s.checkins.find(x=>x.id===editCheckin[1]);if(!c)vFail('素材不存在',404);if(u.role==='teacher'){if(c.userId!==u.id)vFail('只能编辑自己的发布',403)}else staff();
  const title=vText(b.title,100),text=vText(b.text,4000),category=vText(b.category,50)||c.category;
  if(!title||!text)vFail('请填写课堂名称和记录');
  if(!Number.isInteger(b.students)||b.students<1||b.students>1000||!Number.isInteger(b.minutes)||b.minutes<1||b.minutes>480)vFail('请填写有效的参与人数和课堂时长');
  Object.assign(c,{title,text,category,students:b.students,minutes:b.minutes});if(b.reflection!==undefined)c.reflection=vText(b.reflection,1000);vLog(s,u,u.role==='teacher'?'编辑我的发布':'编辑课堂素材',title);return {ok:true};
 }
 const checkinAction=path.match(/^\/api\/checkins\/([^/]+)\/(delete|delete-approve|delete-reject)$/);
 if(checkinAction&&method==='POST'){
  const c=s.checkins.find(x=>x.id===checkinAction[1]);if(!c)vFail('素材不存在',404);const act=checkinAction[2];if(act==='delete'&&u.role==='teacher'){if(c.userId!==u.id)vFail('只能删除自己的发布',403);s.checkins=s.checkins.filter(x=>x.id!==c.id);s.posts.forEach(p=>{p.sourceIds=(p.sourceIds||[]).filter(id=>id!==c.id)});vLog(s,u,'删除我的发布',c.title);return {ok:true}}staff();
  if(act==='delete'){if(c.deleteRequestedAt)vFail('该素材已在删除审批中，请等待审核责任人处理');c.deleteRequestedAt=vNow();c.deleteRequestedBy=u.id;vLog(s,u,'申请删除课堂素材',c.title);return {ok:true}}
  if(act==='delete-reject'){reviewer();if(!c.deleteRequestedAt)vFail('该素材没有待审批的删除申请');c.deleteRequestedAt=null;c.deleteRequestedBy=null;vLog(s,u,'驳回删除申请',c.title);return {ok:true}}
  reviewer();if(!c.deleteRequestedAt)vFail('该素材没有待审批的删除申请');s.checkins=s.checkins.filter(x=>x.id!==c.id);s.posts.forEach(p=>{p.sourceIds=(p.sourceIds||[]).filter(id=>id!==c.id)});vLog(s,u,'批准删除课堂素材',c.title);return {ok:true};
 }
 if(path==='/api/projects'&&method==='POST'){
  staff();const existing=b.id?s.projects.find(p=>p.id===b.id):null;if(b.id&&!existing)vFail('项目不存在',404);
  const name=vText(b.name,80)||existing?.name;if(!name)vFail('请填写项目名称');if(s.projects.some(p=>p.id!==existing?.id&&p.name.trim().toLowerCase()===name.trim().toLowerCase()))vFail('项目名称已存在');
  const x=existing||{id:vId(),order:s.projects.length};
  const status=['paused','completed'].includes(b.status)?b.status:'active',order=Number.isInteger(b.order)&&b.order>=0?b.order:(Number.isInteger(x.order)?x.order:0);
  const description=b.description!==undefined?vText(b.description,2000):existing?.description||'';
  const content=b.content!==undefined?vText(b.content,8000):existing?.content||'';
  const startAt=b.startAt!==undefined?vText(b.startAt,10):existing?.startAt||'';
  const endAt=b.endAt!==undefined?vText(b.endAt,10):existing?.endAt||'';
  const timeline=Array.isArray(b.timeline)?b.timeline.map(t=>({date:vText(t?.date,10),title:vText(t?.title,120),description:vText(t?.description,500)})).filter(t=>t.date||t.title||t.description).slice(0,40):existing?.timeline||[];
  const feishuUrl=b.feishuUrl!==undefined?vText(b.feishuUrl,500):existing?.feishuUrl||'';if(feishuUrl&&!(/^https?:\/\//i).test(feishuUrl))vFail('飞书文档链接需以 http:// 或 https:// 开头');
  Object.assign(x,{name,status,order,description,content,startAt,endAt,timeline,feishuUrl});if(!b.id)s.projects.push(x);
  if(Array.isArray(b.schoolIds)){const ids=[...new Set(b.schoolIds)];if(ids.some(id=>!school(id)))vFail('学校不存在',404);s.schools.forEach(sc=>{if(ids.includes(sc.id)){sc.projectId=x.id;s.classrooms.filter(c=>c.schoolId===sc.id).forEach(c=>c.projectId=x.id)}else if(sc.projectId===x.id){sc.projectId='';s.classrooms.filter(c=>c.schoolId===sc.id&&c.projectId===x.id).forEach(c=>c.projectId='')}})}
  vLog(s,u,'维护项目',name);return {ok:true,id:x.id};
 }
 const projectDelete=path.match(/^\/api\/projects\/([^/]+)\/delete$/);
 if(projectDelete&&method==='POST'){
  staff();const p=s.projects.find(x=>x.id===projectDelete[1]);if(!p)vFail('项目不存在',404);
  if(s.schools.some(x=>x.projectId===p.id))vFail('项目下还有学校，请先移除或删除学校');
  if(s.classrooms.some(c=>c.projectId===p.id))vFail('项目下还有教室，无法删除');
  s.projects=s.projects.filter(x=>x.id!==p.id);vLog(s,u,'删除项目',p.name);return {ok:true};
 }
 const reviewerSet=path.match(/^\/api\/members\/([^/]+)\/reviewer$/);
 if(reviewerSet&&method==='POST'){
  staff();const target=s.users.find(x=>x.id===reviewerSet[1]&&x.role==='staff');if(!target)vFail('只有工作人员可设为审核责任人');
  if(typeof b.isReviewer!=='boolean')vFail('参数不正确');
  if(!b.isReviewer&&s.users.filter(x=>x.role==='staff'&&x.isReviewer).length<=1)vFail('至少保留一名审核责任人');
  target.isReviewer=b.isReviewer;vLog(s,u,b.isReviewer?'指定审核责任人':'取消审核责任人',target.name);return {ok:true};
 }
 if(path==='/api/schools'&&method==='POST'){
  staff();const name=vText(b.name,80),region=vText(b.region,100);if(!name||!region)vFail('请填写学校名称和地区');if(b.id&&!school(b.id))vFail('学校不存在',404);
  const x=b.id?school(b.id):{id:vId(),children:0,photo:'music',createdAt:vNow(),projectId:'',feedbackDays:30,nextFeedbackAt:new Date(Date.now()+30*86400000).toISOString().slice(0,10),paused:false};const previousProject=x.projectId;
  Object.assign(x,{name,region});if(b.children!==undefined){const n=Number(b.children);if(!Number.isInteger(n)||n<0||n>100000)vFail('学生人数应为 0–100000 的整数');x.children=n}const projectId=b.projectId!==undefined?vText(b.projectId,64):x.projectId||'';if(projectId&&!s.projects.some(p=>p.id===projectId))vFail('项目不存在',404);x.projectId=projectId;if(s.schools.some(o=>o.id!==x.id&&o.projectId===projectId&&o.name.trim().toLowerCase()===name.trim().toLowerCase()))vFail('该项目下已有同名学校');if(b.feedbackDays!==undefined){if(!Number.isInteger(b.feedbackDays)||b.feedbackDays<1||b.feedbackDays>365)vFail('反馈周期应为 1–365 天');x.feedbackDays=b.feedbackDays}
  if(b.nextFeedbackAt!==undefined){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.nextFeedbackAt)||!Number.isFinite(Date.parse(b.nextFeedbackAt)))vFail('反馈日期无效');x.nextFeedbackAt=b.nextFeedbackAt}
  if(typeof b.paused==='boolean')x.paused=b.paused;
  if(!b.id)s.schools.push(x);if(x.projectId!==previousProject)s.classrooms.filter(c=>c.schoolId===x.id).forEach(c=>c.projectId=x.projectId);const projectName=s.projects.find(p=>p.id===x.projectId)?.name||'',legacy=s.teams.find(t=>t.id===x.id);if(legacy)Object.assign(legacy,{school:name,location:region,children:x.children||0,project:projectName});else s.teams.push({id:x.id,name,school:name,location:region,children:x.children||0,photo:'music',project:projectName,createdAt:x.createdAt});vLog(s,u,'维护学校档案',name);return {ok:true,id:x.id};
 }
 if(path==='/api/schools/feedback-done'&&method==='POST'){
  staff();const sc=school(vText(b.id,64));if(!sc)vFail('学校不存在',404);
  const days=Number.isInteger(b.days)&&b.days>0&&b.days<=365?b.days:sc.feedbackDays||30;
  sc.nextFeedbackAt=new Date(Date.now()+days*86400000).toISOString().slice(0,10);
  vLog(s,u,'人工确认反馈文档已完成',sc.name);return {ok:true,nextFeedbackAt:sc.nextFeedbackAt};
 }
 const schoolDelete=path.match(/^\/api\/schools\/([^/]+)\/delete$/);
 if(schoolDelete&&method==='POST'){
  staff();const sc=s.schools.find(x=>x.id===schoolDelete[1]);if(!sc)vFail('学校不存在',404);
  if(s.classrooms.some(c=>c.schoolId===sc.id))vFail('学校下还有教室，请先处理教室与老师');
  if(s.checkins.some(c=>c.teamId===sc.id))vFail('学校已有课堂记录，无法删除');
  if(s.posts.some(p=>(p.teamIds||[]).includes(sc.id)))vFail('学校已有图文动态，无法删除');
  s.schools=s.schools.filter(x=>x.id!==sc.id);s.teams=s.teams.filter(t=>t.id!==sc.id);
  s.invites=s.invites.filter(i=>!(i.teamIds||[]).includes(sc.id));
  s.users.forEach(u=>{if(Array.isArray(u.teamIds))u.teamIds=u.teamIds.filter(id=>id!==sc.id)});
  vLog(s,u,'删除学校',sc.name);return {ok:true};
 }
 if(path==='/api/classrooms'&&method==='POST'){
  staff();if(!school(b.schoolId)||!vText(b.name)||!vText(b.type))vFail('请填写学校、教室名称和类型');const x=b.id?room(b.id):{id:vId()};if(!x)vFail('教室不存在',404);if(b.id&&x.schoolId!==b.schoolId)vFail('教室不能跨学校移动');if(b.donatedAt&&!/^\d{4}-\d{2}-\d{2}$/.test(b.donatedAt))vFail('捐赠日期无效');const sc=school(b.schoolId),requested=vText(b.projectId,64),projectId=sc.projectId||requested||x.projectId||s.projects[0]?.id||'music';if(!s.projects.some(p=>p.id===projectId))vFail('项目不存在',404);if(requested&&requested!==projectId)vFail('教室项目需与学校所属项目一致');Object.assign(x,{schoolId:b.schoolId,name:vText(b.name),type:vText(b.type),namingUnit:vText(b.namingUnit),donatedAt:vText(b.donatedAt),projectId});if(!b.id)s.classrooms.push(x);vLog(s,u,'维护教室档案',x.name);return {ok:true,id:x.id};
 }
 if(path==='/api/assignments'&&method==='POST'){
  staff();const teacher=s.users.find(x=>x.id===b.userId&&x.role==='teacher');if(!teacher||!Array.isArray(b.classroomIds)||!b.classroomIds.length||b.classroomIds.some(id=>!room(id)))vFail('请选择老师和任教教室');const schoolId=vText(b.schoolId,64);if(schoolId&&!s.schools.some(x=>x.id===schoolId))vFail('学校不存在',404);if(schoolId&&b.classroomIds.some(id=>room(id).schoolId!==schoolId))vFail('只能选择该学校的教室');s.assignments=schoolId?s.assignments.filter(a=>a.userId!==b.userId||room(a.classroomId)?.schoolId!==schoolId):s.assignments.filter(a=>a.userId!==b.userId);s.assignments.push(...[...new Set(b.classroomIds)].map(classroomId=>({userId:b.userId,classroomId})));teacher.teamId=room(b.classroomIds[0]).schoolId;vLog(s,u,'调整老师教室关系',teacher.name);return {ok:true};
 }
 if(path==='/api/sponsors'&&method==='POST'){
  staff();if(!vText(b.name))vFail('请填写捐赠方名称');const userIds=Array.isArray(b.userIds)?[...new Set(b.userIds)]:[];if(userIds.some(id=>!s.users.some(x=>x.id===id&&x.role==='donor')))vFail('请选择资助人账号');const classroomIds=Array.isArray(b.classroomIds)?[...new Set(b.classroomIds)]:[];if(classroomIds.some(id=>!room(id)))vFail('教室不存在',404);const x=b.id?s.sponsors.find(x=>x.id===b.id):{id:vId()};if(!x)vFail('捐赠方不存在',404);const projectIds=b.projectIds!==undefined?(Array.isArray(b.projectIds)?[...new Set(b.projectIds)]:[]):null;if(projectIds&&projectIds.some(id=>!s.projects.some(p=>p.id===id)))vFail('项目不存在',404);if(!b.id&&b.accountUsername!==undefined){const username=String(b.accountUsername||'').trim(),password=String(b.accountPassword||'');if(!/^[a-zA-Z0-9_-]{3,32}$/.test(username))vFail('登录账号需为 3–32 位字母、数字、下划线或短横线');if(s.users.some(x=>x.username===username))vFail('登录账号已存在');if(password.length<8||password.length>128)vFail('初始密码需为 8–128 位');const account={id:vId(),username,name:vText(b.name),role:'donor',teamId:null,teamIds:[...new Set(classroomIds.map(id=>room(id).schoolId).filter(Boolean))],active:true,avatar:'',gender:'',age:null,jobTitle:'',department:'',phone:'',email:'',password:await hashPassword(password),createdAt:vNow()};s.users.push(account);userIds.push(account.id);vLog(s,u,'创建资助人账号',username)}const previousUserIds=Array.isArray(x.userIds)?[...x.userIds]:[];Object.assign(x,{name:vText(b.name),userIds:[...new Set(userIds)]});const removedUserIds=previousUserIds.filter(id=>!x.userIds.includes(id));if(removedUserIds.length)s.contacts.forEach(c=>{if(c.sponsorId===x.id&&removedUserIds.includes(c.userId))c.userId=''});if(projectIds){x.projectIds=projectIds;delete x.projectId}if(!b.id)s.sponsors.push(x);if(!b.id)for(const cid of classroomIds)if(!s.sponsorships.some(r=>r.sponsorId===x.id&&r.classroomId===cid))s.sponsorships.push({id:vId(),sponsorId:x.id,classroomId:cid,startAt:'',endAt:'',historyFrom:'',active:true});vLog(s,u,'维护捐赠方',x.name);return {ok:true,id:x.id};
 }
 if(path==='/api/sponsorships'&&method==='POST'){
  staff();if(!s.sponsors.some(x=>x.id===b.sponsorId)||!room(b.classroomId))vFail('请选择捐赠方和教室');for(const key of ['startAt','endAt','historyFrom'])if(b[key]&&!/^\d{4}-\d{2}-\d{2}$/.test(b[key]))vFail('日期格式无效');if(b.startAt&&b.endAt&&b.startAt>b.endAt)vFail('合作结束日期不能早于开始日期');
  const x=b.id?s.sponsorships.find(x=>x.id===b.id):{id:vId()};if(!x)vFail('合作关系不存在',404);Object.assign(x,{sponsorId:b.sponsorId,classroomId:b.classroomId,startAt:vText(b.startAt),endAt:vText(b.endAt),historyFrom:vText(b.historyFrom),active:b.active!==false});if(!b.id)s.sponsorships.push(x);vLog(s,u,'维护捐赠支持范围',x.id);return {ok:true};
 }
 if(path==='/api/contacts'&&method==='POST'){
  staff();if(!s.sponsors.some(x=>x.id===b.sponsorId)||!vText(b.name))vFail('请选择捐赠方并填写联系人姓名');const email=vText(b.email),phone=vText(b.phone);if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))vFail('邮箱格式不正确');if(!email&&!phone)vFail('请至少填写电话或邮箱');const x=b.id?s.contacts.find(x=>x.id===b.id):{id:vId()};if(!x)vFail('联系人不存在',404);const userId=b.userId!==undefined?vText(b.userId,64):(x.userId||'');if(userId&&!s.users.some(z=>z.id===userId&&z.role==='donor'))vFail('请选择有效的捐赠人账号');Object.assign(x,{sponsorId:b.sponsorId,name:vText(b.name),email,phone,role:b.role==='primary'?'primary':'cc',userId});if(!b.id)s.contacts.push(x);vLog(s,u,'维护通知联系人',x.name);return {ok:true};
 }
 if(path==='/api/posts'&&method==='POST'){
  staff();const audience=b.audience==='public'?'public':'schools',teamIds=audience==='public'?[]:[...new Set(Array.isArray(b.teamIds)?b.teamIds:[])];
  if(audience!=='public'&&(!teamIds.length||teamIds.some(id=>!school(id))))vFail('请选择关联学校');
  const old=b.id?s.posts.find(p=>p.id===b.id):null;if(b.id&&!old)vFail('图文不存在',404);if(old?.status==='published')vFail('请先撤回已发布图文');
  if(!Array.isArray(b.blocks)||b.blocks.length>100)vFail('正文格式不正确');
  const blocks=b.blocks.map(x=>{const classroomIds=Array.isArray(x.classroomIds)?[...new Set(x.classroomIds)]:[],groupId=typeof x.groupId==='string'?x.groupId.slice(0,64):'',style={};if(['s','m','l'].includes(x.size))style.size=x.size;if(['default','orange','green','blue','gray'].includes(x.color))style.color=x.color;if(['left','center','right'].includes(x.align))style.align=x.align;if(x.bold===true)style.bold=true;const level=Number(x.level);if(x.type==='heading'&&[2,3,4].includes(level))style.level=level;if(x.type==='claim'){if(audience!=='public')vFail('仅公共图文可插入待认领项目');const cid=vText(x.classroomId,64);if(!room(cid))vFail('待认领项目不存在');return {type:'claim',classroomId:cid,text:vText(x.text,500),schoolIds:[],classroomIds:[],groupId}}if(classroomIds.some(id=>!room(id)||!teamIds.includes(room(id).schoolId)))vFail('教室专属段落必须属于关联学校');const schoolIds=Array.isArray(x.schoolIds)?[...new Set(x.schoolIds)]:[];if(schoolIds.some(id=>!teamIds.includes(id)))vFail('专属段落必须属于关联学校');if(x.type==='image'){if(!/^\/(assets|media)\/[\w.-]+$/.test(x.src))vFail('图片地址无效');return {type:'image',src:x.src,schoolIds,classroomIds,groupId}}if(!['text','heading','quote'].includes(x.type))vFail('段落类型不正确');return {type:x.type,text:vText(x.text,15000),schoolIds,classroomIds,groupId,...style}});
  const sourceIds=Array.isArray(b.sourceIds)?[...new Set(b.sourceIds)]:[];if(sourceIds.some(id=>!s.checkins.some(c=>c.id===id&&teamIds.includes(c.teamId))))vFail('素材与关联学校不一致');if(sourceIds.some(id=>!s.checkins.some(c=>c.id===id&&c.libraryAt)))vFail('存在未加入素材库的素材，请先在项目广场选择素材');if(!vText(b.title)||!blocks.some(x=>x.text||x.src||x.type==='claim'))vFail('请填写标题和正文');
  const p={id:old?.id||vId(),title:vText(b.title,100),summary:vText(b.summary,300),audience,teamIds,blocks,sourceIds,status:'draft',version:old?old.version+1:1,createdAt:old?.createdAt||vNow(),author:old?old.author:u.id,lastEditedBy:old?u.id:'',lastEditedAt:old?vNow():'',cover:blocks.find(x=>x.type==='image')?.src||'/assets/music.jpg',views:[]};if(old)Object.assign(old,p);else s.posts.unshift(p);vLog(s,u,audience==='public'?'保存公共图文版本':'保存反馈版本',p.title+' v'+p.version);return {ok:true,id:p.id};
 }
 const match=path.match(/^\/api\/posts\/([^/]+)\/(publish|withdraw|view|submit|reject|comments)$/);
 if(match&&method==='POST'){
  const p=s.posts.find(x=>x.id===match[1]);if(!p)vFail('图文不存在',404);const act=match[2];
  if(act==='view'){if(!visiblePost(s,u,p))vFail('没有查看权限',403);if(u.role==='donor'&&!p.views.includes(u.id))p.views.push(u.id);return {ok:true}}
  staff();if(act==='comments'){if(p.status!=='pending')vFail('只有待审核的图文可以评论');const text=vText(b.text,500);if(!text)vFail('请填写评论内容');p.comments=p.comments||[];const c={id:vId(),postId:p.id,authorId:u.id,authorName:u.name,text,createdAt:vNow()};p.comments.push(c);if(p.author&&p.author!==u.id&&s.users.some(x=>x.id===p.author))s.notifications.unshift({id:vId(),userId:p.author,title:'审核评论：'+p.title,text:u.name+'：'+text,postId:p.id,kind:'comment',createdAt:vNow(),read:false});vLog(s,u,'评论图文',p.title);return {ok:true,comment:c}}if(act==='submit'){if(p.status==='published')vFail('已发布的反馈不能重复送审');p.status='pending';p.reviewNote='';vLog(s,u,'提交审核',p.title);return {ok:true}}
  reviewer();if(act==='withdraw'){p.status='draft';p.reviewNote='';vLog(s,u,'撤回反馈',p.title);return {ok:true}}
  if(act==='reject'){if(p.status!=='pending')vFail('只有待审核图文可以驳回');const note=vText(b.note,500);if(!note)vFail('请填写驳回原因');p.status='draft';p.reviewNote=note;p.reviewedBy=u.id;p.reviewedAt=vNow();vLog(s,u,'驳回图文修改',p.title+'：'+note);return {ok:true}}
  if(p.status==='published')return {ok:true};if(b.reviewed!==true)vFail('请确认已完成人工审核');p.status='published';p.publishedAt=vNow();p.reviewNote=vText(b.note,500);p.reviewedBy=u.id;p.reviewedAt=p.publishedAt;
  const review={id:vId(),postId:p.id,version:p.version,actor:u.id,actorName:u.name,createdAt:vNow(),snapshot:structuredClone(p)};s.reviews.push(review);
  for(const d of s.users.filter(x=>x.role==='donor'))if(visiblePost(s,d,p)&&!s.notifications.some(n=>n.userId===d.id&&n.postId===p.id&&(n.version||1)===p.version))s.notifications.unshift({id:vId(),userId:d.id,title:p.audience==='public'?'有一条新的公共图文':'你支持的学校有新反馈',text:p.title,postId:p.id,version:p.version,createdAt:vNow(),read:false});
  if(p.audience!=='public'){
   const eligibleSponsors=s.sponsors.filter(sp=>s.sponsorships.some(r=>r.sponsorId===sp.id&&r.active&&(!r.startAt||r.startAt<=p.publishedAt.slice(0,10))&&(!r.endAt||r.endAt>=p.publishedAt.slice(0,10))&&s.classrooms.some(c=>c.id===r.classroomId&&p.teamIds.includes(c.schoolId))));
   for(const sp of eligibleSponsors)for(const c of s.contacts.filter(c=>c.sponsorId===sp.id))for(const channel of ['email','phone'].filter(k=>c[k]))if(!s.deliveries.some(d=>d.postId===p.id&&d.contactId===c.id&&d.channel===channel&&d.version===p.version))s.deliveries.push({id:vId(),postId:p.id,version:p.version,sponsorId:sp.id,contactId:c.id,recipient:c[channel],channel,status:'pending',createdAt:vNow(),note:'待人工通知，尚未接入自动发送'});
   for(const id of p.teamIds){const x=school(id);x.nextFeedbackAt=new Date(Date.now()+x.feedbackDays*86400000).toISOString().slice(0,10)}
  }
  vLog(s,u,p.audience==='public'?'发布公共图文':'审核发布反馈版本',p.title+' v'+p.version);return {ok:true};
 }
 if(path==='/api/membership'&&method==='POST'){
  staff();const target=s.users.find(x=>x.id===b.userId&&x.role!=='staff');if(!target||!Array.isArray(b.teamIds)||!b.teamIds.length||b.teamIds.some(id=>!school(id)))vFail('请选择成员和学校');
  if(target.role==='teacher'){target.teamId=b.teamIds[0];s.assignments=s.assignments.filter(a=>a.userId!==target.id);s.assignments.push(...s.classrooms.filter(c=>b.teamIds.includes(c.schoolId)).map(c=>({userId:target.id,classroomId:c.id})))}else {target.teamIds=b.teamIds;let sp=s.sponsors.find(sp=>sp.userIds.includes(target.id));if(!sp){sp={id:vId(),name:target.name,userIds:[target.id]};s.sponsors.push(sp)}s.sponsorships=s.sponsorships.filter(r=>r.sponsorId!==sp.id);s.sponsorships.push(...s.classrooms.filter(c=>b.teamIds.includes(c.schoolId)).map(c=>({id:vId(),sponsorId:sp.id,classroomId:c.id,active:true,startAt:'',endAt:'',historyFrom:''})));}vLog(s,u,'调整成员访问范围',target.name);return {ok:true};
 }
 if(path==='/api/teachers'&&method==='POST'){
  staff();const name=vText(b.name,30),username=vText(b.username,32);if(!name||!(/^[a-zA-Z0-9_-]{3,32}$/).test(username)||s.users.some(x=>x.username===username))vFail('姓名或账号无效，或账号已存在');if(typeof b.password!=='string'||b.password.length<12||b.password.length>128)vFail('初始密码需为 12–128 位');if(!Array.isArray(b.classroomIds)||!b.classroomIds.length||b.classroomIds.some(id=>!room(id)))vFail('请选择任教教室');const schoolId=vText(b.schoolId,64);if(schoolId&&!s.schools.some(x=>x.id===schoolId))vFail('学校不存在',404);if(schoolId&&b.classroomIds.some(id=>room(id).schoolId!==schoolId))vFail('只能选择该学校的教室');const x={id:vId(),username,name,role:'teacher',teamId:schoolId||room(b.classroomIds[0]).schoolId,teamIds:[],createdAt:vNow(),password:await hashPassword(b.password)};s.users.push(x);s.assignments.push(...[...new Set(b.classroomIds)].map(classroomId=>({userId:x.id,classroomId})));vLog(s,u,'添加老师账号',name);return {ok:true};
 }
 if(path==='/api/deliveries'&&method==='POST'){staff();const d=s.deliveries.find(x=>x.id===b.id);if(!d)vFail('通知记录不存在',404);if(!['manual','failed','pending'].includes(b.status)||!vText(b.note))vFail('请选择状态并填写通知记录');d.status=b.status;d.note=vText(b.note,1000);d.updatedAt=vNow();d.actor=u.name;vLog(s,u,'登记通知跟进',d.recipient);return {ok:true}}
 const ackMatch=path.match(/^\/api\/posts\/([^/]+)\/ack$/);
 if(ackMatch&&method==='POST'){
  if(u.role!=='donor')vFail('仅资助伙伴可确认收到',403);
  const p=s.posts.find(x=>x.id===ackMatch[1]);if(!p)vFail('图文不存在',404);
  if(!visiblePost(s,u,p))vFail('没有查看权限',403);
  const sponsorIds=s.sponsors.filter(x=>x.userIds.includes(u.id)).map(x=>x.id);
  const list=s.deliveries.filter(d=>d.postId===p.id&&(d.version||1)===p.version&&sponsorIds.includes(d.sponsorId));
  if(!list.length)vFail('这条反馈暂无需确认的回执');
  const at=vNow();
  list.forEach(d=>{d.status='acknowledged';d.acknowledgedAt=at;d.acknowledgedBy=u.id;d.updatedAt=at});
  vLog(s,u,'确认收到反馈',p.title+' v'+p.version);
  return {ok:true,acknowledgedAt:at};
 }
 if(path==='/api/feishu/base/preview'&&method==='POST'){
  staff();const type=vText(b.type,20);if(!baseConfig[type])vFail('数据类型不正确');
  const records=await fetchSyncRecords(s,b.url,type),rows=baseImportRows(s,type,records);
  return {ok:true,type,label:baseConfig[type].label,total:records.length,rows,summary:{new:rows.filter(r=>r.status==='new').length,exists:rows.filter(r=>r.status==='exists').length,error:rows.filter(r=>r.status==='error').length}};
 }
 if(path==='/api/feishu/base/import'&&method==='POST'){
  staff();const type=vText(b.type,20);if(!baseConfig[type])vFail('数据类型不正确');
  const records=await fetchSyncRecords(s,b.url,type),rows=baseImportRows(s,type,records),created=applyBaseImport(s,type,rows);
  if(created.length)vLog(s,u,'从飞书同步'+baseConfig[type].label,created.length+' 条');
  return {ok:true,type,created:created.length,skipped:rows.filter(r=>r.status==='exists').length,failed:rows.filter(r=>r.status==='error').length,total:records.length};
 }
 return undefined;
}
