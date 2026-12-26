/* ENOT 2.1 — native dialog, one handler, no runtime dependencies. */
(() => {
  'use strict';
  const dialog = document.getElementById('enot-support-dialog');
  const form = document.getElementById('enot-support-form');
  if (!dialog || !form || typeof dialog.showModal !== 'function') return;
  const status = form.querySelector('.enot-support-status');
  const submit = form.querySelector('[type=submit]');
  const success = dialog.querySelector('.enot-support-success');
  const confirmation = success.querySelector('.enot-support-confirmation');
  const title = dialog.querySelector('h2');
  const copy = dialog.dataset;
  const email = form.elements.email, message = form.elements.message;
  const app = form.elements.app, topic = form.elements.topic;
  const consent = form.elements.consent;
  const live = location.origin === 'https://enot.kids' || (location.origin === 'https://galyminsky.github.io' && location.pathname.startsWith('/enot/'));
  const endpoint = 'https://api.web3forms.com/submit';
  // Public Web3Forms form ID, intentionally not a server credential.
  const accessKey = '99b44048-8cd8-4ebb-a13e-db2345d7fe5b';
  let opener = null, pending = false;
  function announce(text, error = false) { status.textContent = text; status.dataset.error = String(error); }
  function reset() {
    form.reset(); message.setCustomValidity(''); app.value = copy.defaultApp || ''; form.hidden = false; success.hidden = true;
    form.querySelectorAll('[aria-invalid]').forEach(el => {el.removeAttribute('aria-invalid'); el.classList.remove('enot-support-invalid');});
    announce('');
  }
  reset();
  document.querySelectorAll('[data-enot-support-open]').forEach(el => {
    el.setAttribute('aria-haspopup', 'dialog'); el.setAttribute('aria-controls', dialog.id);
    el.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); if (dialog.open) return;
      opener = el; dialog.showModal(); document.documentElement.classList.add('enot-support-open');
      (success.hidden ? title : confirmation).focus({preventScroll:true}); dialog.scrollTop = 0;
    });
  });
  dialog.querySelectorAll('[data-enot-support-close]').forEach(el => el.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('close', () => {document.documentElement.classList.remove('enot-support-open'); if(opener) opener.focus({preventScroll:true});});
  dialog.addEventListener('click', e => {if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  dialog.querySelector('[data-enot-support-reset]').addEventListener('click', () => {reset(); title.focus({preventScroll:true}); dialog.scrollTop=0;});
  form.addEventListener('input', e => {if(e.target === message) message.setCustomValidity(''); if(e.target.validity?.valid){e.target.removeAttribute('aria-invalid');e.target.classList.remove('enot-support-invalid');}});
  form.addEventListener('submit', async e => {
    e.preventDefault(); if(pending) return;
    const trimmedMessage = message.value.trim();
    message.setCustomValidity(!trimmedMessage ? copy.invalid : trimmedMessage.length > message.maxLength ? copy.limit : '');
    form.querySelectorAll('[aria-invalid]').forEach(el => {el.removeAttribute('aria-invalid');el.classList.remove('enot-support-invalid');});
    const invalid = [...form.elements].filter(el => el.willValidate && !el.validity.valid);
    if (invalid.length) {
      for (const field of invalid) {
        field.setAttribute('aria-invalid', 'true');
        field.classList.add('enot-support-invalid');
      }
      announce(copy.invalid, true);
      const first = invalid[0];
      first.reportValidity();
      first.focus({preventScroll: true});
      // Some browsers reveal the field during native validation but leave its label behind the sticky bar.
      (first.labels?.[0] ?? first).scrollIntoView({block: 'nearest'});
      return;
    }
    if(form.elements.botcheck.checked){announce(copy.error,true);return;}
    pending=true; submit.disabled=true; submit.textContent=copy.sending; form.setAttribute('aria-busy','true');announce(copy.sending);
    const fields=[...form.querySelectorAll('input:not([type=hidden]),select,textarea')];
    const payload={access_key:accessKey,subject:'ЕНОТ — Новое обращение',from_name:'Серия Енот',name:form.elements.name.value.trim(),email:email.value.trim(),app:app.value,topic:topic.value,message:trimmedMessage,site_language:document.documentElement.lang,page:live?location.origin+location.pathname:'preview',consent:'adult / processing and cross-border transfer / v2.1 / '+document.documentElement.lang};
    fields.forEach(el=>el.disabled=true);
    const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),20000);
    try {
      if(!live){ // Local preview never sends a real message, even if a public key is present.
        await new Promise(resolve=>setTimeout(resolve,350));
      } else {
        const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload),signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        const result=await response.json();if(!response.ok||result.success!==true)throw new Error('Submission not confirmed');
        // Count only confirmed live submissions, using static page/language labels.
        const analyticsPage=document.querySelector('script[data-enot-page]')?.dataset.enotPage;
        try {
          if(analyticsPage)window.goatcounter?.count?.({path:`support-sent/${analyticsPage}/${document.documentElement.lang}`,title:'Support sent',event:true,referrer:''});
        } catch (_) { /* Analytics must not affect a confirmed submission. */ }
      }
      reset();form.hidden=true;success.hidden=false;confirmation.textContent=live?copy.success:copy.preview;if(dialog.open){confirmation.focus({preventScroll:true});dialog.scrollTop=0;}
    } catch (_) {announce(copy.error,true);if(dialog.open)status.scrollIntoView({block:'nearest'});}
    finally {clearTimeout(timer);pending=false;fields.forEach(el=>el.disabled=false);submit.disabled=false;submit.textContent=copy.send;form.removeAttribute('aria-busy');}
  });
})();

/* Shared back-to-top control, independent of the support form. */
(() => {
  'use strict';
  const labels={ru:'Наверх',kk:'Жоғарыға',en:'Back to top'};
  const label=labels[document.documentElement.lang]||labels.ru;
  const control=document.createElement('button');
  control.type='button';control.className='site-back-top';control.hidden=true;
  control.setAttribute('aria-label',label);control.title=label;
  document.body.append(control);
  function sync(){const hidden=window.scrollY<400;if(control.hidden!==hidden)control.hidden=hidden;}
  window.addEventListener('scroll',sync,{passive:true});sync();
  control.addEventListener('click',()=>{
    document.querySelector('.site-header .brand-lockup')?.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
})();
