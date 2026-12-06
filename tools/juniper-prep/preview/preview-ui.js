// This preview is gated by Vercel team authentication. Only the Juniper upload is routed.
window.suedsManagerAuthReady=Promise.resolve({roles:['admin_geral']});
for(const id of ['cvc-reservas','cvc-disponibilidade','juniper-disponibilidade','cvc-map-form']){
  const el=document.createElement('div');el.hidden=true;el.id=id;
  el.innerHTML='<span class="capture-status"></span><span class="capture-last"></span><span class="capture-details"></span>';document.body.append(el);
}
