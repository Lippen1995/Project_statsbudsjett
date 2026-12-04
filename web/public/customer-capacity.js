'use strict';
window.FellestallCapacity=(api,{request})=>{
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const percent=new Intl.NumberFormat('nb-NO',{maximumFractionDigits:2});
  const offer=window.FellestallOffer;
  const price=value=>new Intl.NumberFormat('nb-NO',{maximumFractionDigits:2}).format(value);
  const modelLabel=id=>({'claude-sonnet-5-5':'Claude Sonnet 5.5','claude-opus-5-5':'Claude Opus 5.5'}[id]||id);
  let checking,lastRead=0,topupQuantity=1;
  function topupTotal(quantity) {
    return `${quantity} ${quantity===1?'ramme':'rammer'} · ${price(quantity*offer.topup.priceExVat)} kr eks. mva. totalt`;
  }
  function updateTopupQuantity(input) {
    const quantity=Number(input.value),valid=Number.isSafeInteger(quantity)&&quantity>=offer.topup.minQuantity&&quantity<=offer.topup.maxQuantity;
    input.setAttribute('aria-invalid',String(!valid));
    const total=document.getElementById('subscription-topup-total');
    if(valid)topupQuantity=quantity;
    if(total)total.textContent=valid?topupTotal(quantity):`Velg et helt antall mellom ${offer.topup.minQuantity} og ${offer.topup.maxQuantity} rammer.`;
  }
  const previousFetch=api.fetch;
  api.fetch=async(...args)=>{
    const response=await previousFetch(...args);
    if(api.user&&/^\/api\/sven\/(chat|file)/.test(String(args[0])))void api.refreshUsage({force:response.status!==202});
    return response;
  };
  api.refreshUsage=async({force=false}={})=>{
    if(!api.user||checking||!force&&Date.now()-lastRead<3000)return checking;
    lastRead=Date.now();
    checking=(async()=>{
      try {
        const usage=await request('/api/customer/usage');api.usage=usage;api.usageUnavailable=false;api.account.plan=usage.plan;
        if(typeof saved!=='undefined'&&usage.ready&&usage.models.length&&!usage.models.includes(saved.svenModel)) {
          saved.svenModel=usage.models[0];persist();
        }
        if(typeof updateQuotaMeter==='function')updateQuotaMeter();
        const details=document.getElementById('customer-capacity-details');
        if(details) {
          details.innerHTML=capacityDetails();
          const select=document.getElementById('sven-model');
          if(select)for(const option of select.options) {
            option.disabled=!usage.models.includes(option.value);
            const label=models.find(model=>model.id===option.value)?.label||option.value;
            option.textContent=label+(option.disabled?(usage.ready?' · krever betalt tilgang':' · ikke konfigurert'):'');
          }
        }
      }catch {api.usageUnavailable=true}
    })();
    updateSubscription();
    try{await checking}finally{checking=null;updateSubscription()}
  };
  api.monthlyQuota=()=>{
    const usage=api.usage||{};
    const reset=usage.period?new Date(usage.period.resetAt).toLocaleDateString('nb-NO',{timeZone:'Europe/Oslo',day:'numeric',month:'long',year:'numeric'}):'når kapasiteten er konfigurert';
    return {...usage,remaining:usage.ready&&!usage.blocked&&(usage.unlimited||usage.remaining>0)?Number.MAX_SAFE_INTEGER:0,
      usedPercent:usage.usedPercent??0,totalUsedPercent:usage.totalUsedPercent??0,extraPercent:usage.extraPercent??null,reset};
  };
  api.capacityMeter=()=>{
    const usage=api.usage||{},total=(usage.included||0)+(usage.extra||0),used=(usage.spent||0)+(usage.extraSpent||0),held=(usage.held||0)+(usage.extraHeld||0);
    const busy=total?(used+held)/total*100:0;
    const label=!usage.ready?'Kapasitet ikke konfigurert':usage.blocked?'Nye analyser er stanset':usage.unlimited?'Administrator · uten kvote':`${percent.format(total?used/total*100:0)} % brukt${held?' · '+percent.format(total?held/total*100:0)+' % reservert':''}`;
    return `<span class="quota-meter-row"><span class="quota-label">Kapasitet</span><strong>${esc(label)}</strong><span class="quota-track" aria-hidden="true"><span style="width:${Math.max(0,Math.min(100,busy))}%"></span></span></span>`;
  };
  function capacityDetails() {
    const usage=api.usage||{},quota=api.monthlyQuota(),held=(usage.held||0)+(usage.extraHeld||0),total=(usage.included||0)+(usage.extra||0);
    return `<p><strong>${usage.unlimited?'Administrator uten kvote':usage.plan==='paid'?'Betalt versjon':'Gratisversjon'}</strong></p>
      ${usage.ready?usage.unlimited?'<p>Administratorbruk har ingen kapasitetskvote. Forbruk registreres fortsatt. Ekstra kapasitet på kontoen belastes ikke.</p>':`<p>${percent.format(quota.totalUsedPercent)} % brukt i perioden. ${held?percent.format(total?held/total*100:0)+' % er reservert for arbeid som ikke er ferdig avregnet.':''}</p><p class="note">Ny periode starter ${esc(quota.reset)}. Modell, svarlengde, kildearbeid og cachebruk påvirker forbruket.</p>`:'<p role="status">Kapasitetsgrensene er ikke konfigurert. Du kan fortsatt åpne og eksportere lagret arbeid.</p>'}
      ${usage.unresolved?'<p role="status">Noe forbruk avventer bekreftelse. Reservasjonen beholdes til forbruket er avklart.</p>':''}
      ${usage.blocked?'<p role="status">Nye analyser er midlertidig stanset. Lagret arbeid er tilgjengelig.</p>':''}
      ${usage.extra?`<p>Ekstra kapasitet: ${percent.format(usage.extraPercent??0)} % igjen.</p>`:''}`;
  }
  const dateLabel=value=>new Date(value).toLocaleDateString('nb-NO',{timeZone:'Europe/Oslo',day:'numeric',month:'long',year:'numeric'});
  function subscriptionStatus() {
    const usage=api.usage;
    if(!usage)return '<p>Kontostatus er ikke tilgjengelig. Prøv å oppdatere status.</p>';
    const paid=usage.plan==='paid',plan=paid?'Betalt versjon':'Gratisversjon';
    if(!usage.ready)return `<p class="subscription-plan-name">${plan}</p><p>Kapasiteten er ikke tilgjengelig ennå. Lagret arbeid kan fortsatt åpnes og eksporteres.</p>`;
    const total=usage.included+usage.extra,used=usage.spent+usage.extraSpent,held=usage.held+usage.extraHeld;
    const fraction=total?used/total*100:0,reserved=total?held/total*100:0;
    const modelNames=usage.models.map(id=>(typeof models!=='undefined'?models:[]).find(model=>model.id===id)?.label||id).join(', ');
    if(usage.unlimited)return `<p class="subscription-plan-name">Administrator uten kvote</p>
      <p>Administratorbruk har ingen kapasitetskvote. Forbruk registreres fortsatt. Du trenger ikke kjøpe abonnement eller ekstra kapasitet for denne tilgangen.</p>
      <dl class="subscription-facts"><div><dt>Tilgjengelige modeller</dt><dd>${esc(modelNames)}</dd></div></dl>
      ${usage.extra?'<p>Ekstra kapasitet på kontoen beholdes og belastes ikke ved administratorbruk.</p>':''}
      ${usage.unresolved?'<p class="subscription-message">Noe forbruk avventer bekreftelse. Samme kall gjentas ikke automatisk.</p>':''}
      ${usage.blocked?'<p class="subscription-message">Nye analyser er midlertidig stanset. Lagret arbeid er tilgjengelig.</p>':''}`;
    return `<p class="subscription-plan-name">${plan}</p>
      <p id="subscription-progress-label">${percent.format(fraction)} % av kapasiteten er brukt.</p>
      <progress class="subscription-progress" max="100" value="${Math.min(100,Math.max(0,fraction))}" aria-labelledby="subscription-progress-label"></progress>
      ${held?`<p>${percent.format(reserved)} % er reservert for pågående eller uavklart arbeid.</p>`:''}
      <dl class="subscription-facts">
        <div><dt>${paid?'Tilgang til':'Ny gratiskapasitet'}</dt><dd>${esc(dateLabel(usage.period.resetAt))}</dd></div>
        <div><dt>Tilgjengelige modeller</dt><dd>${esc(modelNames||'Ingen modeller tilgjengelig')}</dd></div>
        ${usage.extra?`<div><dt>Ekstra kapasitet</dt><dd>${percent.format(usage.extraPercent??0)} % igjen</dd></div>`:''}
      </dl>
      ${usage.remaining===0?'<p class="subscription-message">Ingen ledig kapasitet akkurat nå. Fullført arbeid er fortsatt tilgjengelig.</p>':''}
      ${usage.unresolved?'<p class="subscription-message">Noe forbruk avventer bekreftelse. Reservasjonen beholdes til forbruket er avklart.</p>':''}
      ${usage.blocked?'<p class="subscription-message">Nye analyser er midlertidig stanset. Lagret arbeid er tilgjengelig.</p>':''}
      <p class="note">Modell, svarlengde og kildearbeid påvirker hvor mye kapasitet en analyse bruker.</p>`;
  }
  function updateSubscription() {
    const root=document.getElementById('customer-subscription');
    if(!root||!api.user)return;
    const status=root.querySelector('#customer-subscription-status'),html=subscriptionStatus();
    if(status.innerHTML!==html)status.innerHTML=html;
    status.setAttribute('aria-busy',String(Boolean(checking)));
    const refresh=root.querySelector('[data-customer-usage-refresh]');
    refresh.setAttribute('aria-disabled',String(Boolean(checking)));
    const message=root.querySelector('#customer-subscription-feedback');
    message.textContent=api.usageUnavailable?'Kunne ikke oppdatere kontostatus. Viser sist bekreftede opplysninger. Prøv igjen.':checking?'Henter kontostatus …':'';
    for(const badge of root.querySelectorAll('[data-customer-plan-mark]'))badge.hidden=badge.dataset.customerPlanMark!==api.usage?.plan;
  }
  api.subscriptionView=()=>{
    if(api.user)queueMicrotask(()=>api.refreshUsage({force:true}));
    const plan=api.usage?.plan;
    return `<div id="customer-subscription" class="subscription-page">
      <a class="back textlink" href="#innstillinger">Innstillinger</a>
      <h1>Abonnement</h1><p class="lede">Velg kapasitet for arbeidet ditt med Sven.</p>
      <section class="subscription-account block" aria-labelledby="subscription-account-title">
        <h2 id="subscription-account-title">${api.user?'Din konto':'Har du en konto?'}</h2>
        ${api.user?`<div id="customer-subscription-status">${subscriptionStatus()}</div>
          <button type="button" class="btn" data-customer-usage-refresh>Oppdater status</button>
          <p id="customer-subscription-feedback" class="note" role="status"></p>`:
          '<p>Logg inn for å se tilgangen og kapasiteten på kontoen din.</p><a class="btn" href="#konto">Logg inn</a>'}
      </section>
      <section class="block" aria-labelledby="subscription-options-title">
        <h2 id="subscription-options-title">Gratis og betalt</h2>
        ${offer&&!offer.confirmed?'<p class="subscription-message" role="status">Kapasitet og påfyll nedenfor er et forslag til lanseringstilbud. Månedsprisen på 314 kr eks. mva. er fastsatt. Kjøp er ikke åpnet.</p>':''}
        <div class="subscription-plans">
          <article class="subscription-option" aria-labelledby="subscription-free-title">
            <div class="subscription-option-head"><h3 id="subscription-free-title">Gratis</h3><span class="subscription-current" data-customer-plan-mark="free"${plan==='free'?'':' hidden'}>Din plan</span></div>
            <p class="subscription-price">0 kr</p><p>Kom i gang med Sven.</p>
            <ul><li>${offer?esc(offer.free.models.map(modelLabel).join(', ')):'Gratis tilgang til Sven'}</li><li>Ny kapasitetsramme hver kalendermåned</li></ul>
            ${api.user?'<a class="btn" href="#sven">Åpne Sven</a>':'<a class="btn primary" href="#konto/registrer">Opprett gratiskonto</a>'}
          </article>
          <article class="subscription-option subscription-option-paid" aria-labelledby="subscription-paid-title">
            <div class="subscription-option-head"><h3 id="subscription-paid-title">Betalt</h3><span class="subscription-current" data-customer-plan-mark="paid"${plan==='paid'?'':' hidden'}>Din plan</span></div>
            <p class="subscription-price">${price(offer?.paid.priceExVat??314)} kr <span>eks. mva. / måned</span></p><p>For deg som bruker Sven mer.</p>
            <ul><li>${offer?esc(offer.paid.models.map(modelLabel).join(' og ')):'Betalt tilgang til Sven'}</li><li>${offer?price(offer.paid.capacityMultiple)+' ganger gratisnivåets kapasitetsramme':'Kapasitet'} per abonnementsperiode</li></ul>
            <button type="button" class="btn primary" disabled aria-describedby="subscription-sales-status">Kjøp åpner snart</button>
          </article>
        </div>
        <p class="note subscription-terms">${offer?.confirmed?'Ubrukt inkludert kapasitet overføres ikke til neste periode.':'Endelig kapasitet, modelltilgang og påfyllsvilkår fastsettes før kjøp åpner.'} En analyse kan bruke ulik kapasitet avhengig av modell, vedlegg, kildearbeid og svarlengde. Opus bruker normalt kapasiteten raskere enn Sonnet. Et bestemt antall analyser er ikke garantert.</p>
      </section>
      ${offer?`<section class="block" aria-labelledby="subscription-topup-title"><h2 id="subscription-topup-title">Ekstra kapasitet</h2>
        <p class="subscription-price">${price(offer.topup.priceExVat)} kr <span>eks. mva. per ramme</span></p>
        <p>Én ramme gir ${offer.topup.capacityMultiple===1?'like stor kapasitet som én gratis månedsramme':price(offer.topup.capacityMultiple)+' gratis månedsrammer'}. Den ekstra saldoen har ikke utløpsdato og beholdes hvis du går tilbake til gratisversjonen. Modelltilgangen følger gjeldende kontotype.</p>
        <p id="subscription-topup-total" role="status" aria-live="polite">${topupTotal(topupQuantity)}</p>
        <label class="field" for="subscription-topup-quantity">Antall rammer<input id="subscription-topup-quantity" data-customer-topup-quantity type="number" inputmode="numeric" min="${offer.topup.minQuantity}" max="${offer.topup.maxQuantity}" step="1" value="${topupQuantity}" aria-describedby="subscription-topup-help subscription-topup-total"></label>
        <p id="subscription-topup-help" class="note">Velg ${offer.topup.minQuantity}–${offer.topup.maxQuantity} rammer i samme kjøp.</p>
        <button type="button" class="btn" disabled aria-describedby="subscription-sales-status">Kjøp ekstra kapasitet</button>
        <p class="note">Inkludert kapasitet brukes før ekstra kapasitet. Du ser brukt, reservert og tilgjengelig kapasitet i måleren. Saldoen tilhører kontoen og fjernes ved kontosletting. Kjøps- og refusjonsvilkår kommer før betaling åpner.</p></section>`:''}
      <section class="block" aria-labelledby="subscription-included-title">
        <h2 id="subscription-included-title">Med Fellestall-konto</h2>
        <ul class="subscription-included"><li>Sven-samtaler med kilder</li><li>Private samtaler og prosjekter</li><li>Lagret arbeid på tvers av enheter</li></ul>
      </section>
      <section class="subscription-account block" aria-labelledby="subscription-manage-title">
        <h2 id="subscription-manage-title">Administrer abonnementet</h2>
        <p id="subscription-sales-status">Kjøp og abonnementsadministrasjon er ikke åpnet ennå.</p>
        <div class="actions">${offer?'':'<button type="button" class="btn" disabled aria-describedby="subscription-sales-status">Kjøp ekstra kapasitet</button>'}
          <button type="button" class="btn" disabled aria-describedby="subscription-sales-status">Administrer abonnement</button></div>
        <p class="note">Kvitteringer, fornyelse og oppsigelse blir tilgjengelig sammen med abonnementskjøp. Gjeldende tilgang vises under Din konto.</p>
      </section>
    </div>`;
  };
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-customer-usage-refresh]'))void api.refreshUsage({force:true});
    if(event.target.closest('[data-customer-subscription-link]'))sheet.close();
  });
  document.addEventListener('input',event=>{
    if(offer&&event.target.matches('[data-customer-topup-quantity]'))updateTopupQuantity(event.target);
  });
  api.capacitySheet=async()=>{
    await api.refreshUsage({force:true});const usage=api.usage||{};
    const modelOptions=(typeof models!=='undefined'?models:[]).map(option=>`<option value="${esc(option.id)}"${selectedModel().id===option.id?' selected':''}${!usage.models?.includes(option.id)?' disabled':''}>${esc(option.label)}${usage.models?.includes(option.id)?'':' · krever betalt tilgang'}</option>`).join('');
    openSheet('Kapasitet',`<div id="customer-capacity-details">${capacityDetails()}</div>
      <div class="quota-model"><label class="field">Modell for neste melding<select id="sven-model">${modelOptions}</select></label>
      ${fieldSelect('sven-effort','Resonneringsstyrke',effortLevels.map(option=>[option.id,option.label]),selectedEffort().id)}</div>
      <div class="actions">${command('buy-capacity','Kjøp ekstra kapasitet','btn primary')}</div>
      <p class="note">Betalt abonnement: 314 kr eks. mva. per måned. Betaling er ennå ikke koblet til denne forhåndsvisningen.</p>
      <a class="textlink" href="#innstillinger/abonnement" data-customer-subscription-link>Se abonnement og kapasitet</a>`);
  };
  api.billingUnavailable=()=>openSheet('Ekstra kapasitet','<p>Betaling er ikke åpnet ennå. På abonnementssiden kan du velge antall rammer og se totalprisen.</p><a class="btn" href="#innstillinger/abonnement" data-customer-subscription-link>Velg antall rammer</a><p>Ingen kapasitet er lagt til, og ingen betaling er startet.</p>');
  window.addEventListener('focus',()=>api.refreshUsage({force:true}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void api.refreshUsage({force:true})});
  setInterval(()=>{if(!document.hidden)void api.refreshUsage({force:true})},15000);
};
