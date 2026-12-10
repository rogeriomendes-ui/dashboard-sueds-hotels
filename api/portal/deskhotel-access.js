const { getPortalProfile, json } = require('../../lib/portal-auth');
const { service } = require('../../lib/deskhotel-renewal');
const messages={
  PREPARING:'O navegador ainda está abrindo. Tente abrir novamente em alguns segundos.',
  EXPIRED:'A janela de renovação terminou. Abra uma nova para continuar.',
  LOGIN_REQUIRED:'Conclua o login no DeskHotel e abra a página de reservas antes de confirmar.',
  CHECKING:'A verificação já está em andamento.', SOURCE_LOCKED:'Há uma captura em andamento. Aguarde e confirme novamente.',
  VERIFY_AGAIN:'A captura não conseguiu reabrir as reservas com esse acesso. A sessão anterior foi preservada.',
  VERIFY_FAILED:'O serviço não confirmou a renovação. Tente verificar novamente.',
  SERVICE_DISABLED:'O serviço de captura não está disponível para receber uma renovação.',
  PREVIEW_ONLY:'Esta versão de teste não grava sessões na captura de produção.'
};
function handler(profile=getPortalProfile, run=service){
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store, max-age=0');
    res.setHeader('Referrer-Policy','no-referrer');
    try{
      const user=await profile(req,res);
      if(!user)return json(res,401,{error:'Entre no Portal Sueds para continuar.'});
      if(!user.id || !user.roles?.includes('admin_geral'))return json(res,403,{error:'Acesso restrito aos administradores.'});
      if(req.method!=='POST'){res.setHeader('Allow','POST');return json(res,405,{error:'Método inválido.'});}
      const h=req.headers||{};
      if(!h.host || h.origin!=='https://'+h.host || h['sec-fetch-site']==='cross-site' || !/^application\/json(?:;|$)/i.test(h['content-type']||''))return json(res,403,{error:'Origem inválida.'});
      let body=req.body;
      try {
        if(body===undefined){const chunks=[];let n=0;for await(const c of req){n+=Buffer.byteLength(c);if(n>512)throw Error();chunks.push(Buffer.from(c));}body=Buffer.concat(chunks).toString('utf8');}
        if(typeof body==='string'){if(Buffer.byteLength(body)>512)throw Error();body=JSON.parse(body);}
        if(!body||!['start','verify','close'].includes(body.action)||Object.keys(body).some(k=>!['action','generation'].includes(k)) ||
          (body.action==='start'?body.generation!==undefined:!Number.isSafeInteger(body.generation)))throw Error();
      }catch{return json(res,400,{error:'Solicitação inválida.'});}
      const result=await run(body.action,user.id,body.generation);
      return json(res,200,result);
    }catch(e){
      // No upstream bodies, URLs, environment values or operator inputs in logs.
      if(![409,410].includes(e.status))console.warn('deskhotel-renewal',/^[A-Z_]{1,32}$/.test(e.stage||e.code||'')?(e.stage||e.code):'REQUEST',Number(e.response?.status)||0);
      return json(res,[409,410].includes(e.status)?e.status:503,{code:messages[e.code]?e.code:'UNAVAILABLE',error:messages[e.code]||'Não foi possível abrir ou acessar o navegador na nuvem. Tente novamente.'});}
  };
}
module.exports=handler();module.exports.handler=handler;
