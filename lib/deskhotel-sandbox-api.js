// Server-side only. An administrator's sandbox is selected from their verified profile in deskhotel-renewal.
const TEAM='team_eHqltxNTfANfZqsJsk1BHSTS', PROJECT='prj_DVkdH9oQHnleOzR1EuTrJAZL6cMF';
const DIR='/vercel/deskhotel/';
const err=(stage,status)=>Object.assign(Error(stage),{stage,response:{status}});
function client({fetcher=fetch,identity=()=>require('@vercel/oidc').getVercelOidcToken({team:TEAM,project:PROJECT})}={}){
 async function call(stage,path,{body,method='GET',query={},binary=false}={}){
   const url=new URL(path,'https://api.vercel.com');
   for(const [k,v] of Object.entries({teamId:TEAM,...query}))url.searchParams.set(k,v);
   const r=await fetcher(url,{method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(150000),headers:{'content-type':'application/json',authorization:'Bearer '+await identity()},...(body!==undefined?{body:JSON.stringify(body)}:{})});
   if(!r.ok){await r.body?.cancel().catch(()=>{});throw err(stage,r.status);}
   if(binary){
     if(!r.headers.get('content-type')?.includes('application/octet-stream'))throw err(stage,502);
     const data=Buffer.from(await r.arrayBuffer());if(data.length>1048576)throw err(stage,413);return data;
   }
   return r.status===204?{}:r.json();
 }
 function box(v,name){
   const s=v.sandbox, session=v.session, id=session?.id;
   if(s?.name!==name || (id && !/^sbx_[a-zA-Z0-9]+$/.test(id)) || (session?.projectId && session.projectId!==PROJECT))throw err('BOX_ID',502);
   const root='/v2/sandboxes/sessions/'+id, status=session?.status||s.status;
   const start=Number(session?.startedAt||session?.createdAt), timeout=Number(session?.timeout);
   async function runCommand(cmd,args=[]){
     if(!id)throw err('NO_SESSION',410);
     const o=typeof cmd==='string'?{cmd,args}:cmd;
     const result=await call('COMMAND',root+'/cmd',{method:'POST',body:{command:o.cmd,args:o.args||[],sudo:!!o.sudo,wait:false}});
     const cid=result.command?.id;if(!/^cmd_[a-zA-Z0-9]+$/.test(cid||''))throw err('COMMAND_ID',502);
     if(o.detached||result.command.exitCode!=null)return result.command;
     return (await call('COMMAND_WAIT',root+'/cmd/'+cid,{query:{wait:'true'}})).command;
   }
   return {status,createdAt:new Date(s.createdAt),expiresAt:status==='running' && start && timeout?new Date(start+timeout):null,
     domain(port){const u=v.routes?.find(x=>x.port===port)?.url;if(!/^https:\/\/sb-[a-z0-9-]+\.vercel\.run$/.test(u||''))throw err('VIEWER_DOMAIN',502);return u;},
     runCommand,async writeFiles(files){
       // Only install our fixed worker source. Inputs, passwords and session state never use the command API.
       if(files.length!==1||files[0].path!==DIR+'browser.cjs'||typeof files[0].content!=='string')throw err('WORKER_FILE',400);
       const cmd=await runCommand('bash',['-c','umask 077; printf %s "$1" > /vercel/deskhotel/browser.cjs','deskhotel',files[0].content]);if(cmd.exitCode!==0)throw err('WORKER_WRITE',500);
     },
     async readFileToBuffer({path}){if(!['ready','viewer.private','checked','state'].includes(path.slice(DIR.length))||!path.startsWith(DIR))throw err('FILE_PATH',400);
       try{return await call('FILE_READ',root+'/fs/read',{method:'POST',body:{path},binary:true});}catch(e){if(e.response?.status===404)return null;throw e;}},
     stop(){return call('STOP',root+'/stop',{method:'POST'});},
     delete(){if(status==='running')throw err('RUNNING',409);return call('RETIRE','/v2/sandboxes/'+name,{method:'DELETE',query:{projectId:PROJECT}});}
   };
 }
 function check(name){if(!/^deskhotel-access-[0-9a-f]{30}$/.test(name))throw err('NAME',400);}
 async function get({name}){check(name);return box(await call('LOOKUP','/v2/sandboxes/'+name,{query:{projectId:PROJECT,resume:'false'}}),name);}
 return {get,async getOrCreate(o){try{return await get(o);}catch(e){if(e.response?.status!==404)throw e;}
   let value;try{value=await call('CREATE','/v3/sandboxes',{method:'POST',body:{name:o.name,projectId:PROJECT,image:o.image,persistent:false,ports:[8080],timeout:o.timeout}});}
   catch(e){if(e.response?.status===409)return get(o);throw e;}
   const b=box(value,o.name);await o.onCreate(b);return b;
 }};
}
module.exports={client};
