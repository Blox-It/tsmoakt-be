// Progressive enhancement: navigation and content remain available without JavaScript.
const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('#hoofdmenu');
if (toggle && nav) {
  document.documentElement.classList.add('js-menu');
  toggle.hidden = false;
  const setMenu = (open, restoreFocus = false) => {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Menu sluiten' : 'Menu openen');
    if (restoreFocus) toggle.focus();
  };
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) setMenu(false, true);
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.site-header') && nav.classList.contains('open')) setMenu(false);
  });
  matchMedia('(min-width: 801px)').addEventListener('change', () => setMenu(false));
}

const form = document.querySelector('#contact-form');
if (form) {
  const labels = { burgers: 'Verse burgers', bbq: 'BBQ', paella: 'Spaanse paella', steak: 'Steak friet', tapas: 'Tapas & planken' };
  const requested = labels[new URLSearchParams(location.search).get('formule')];
  if (requested && !form.elements.message.value) form.elements.message.value = `Ik ontvang graag een voorstel voor ${requested.toLowerCase()}.`;
  const date = form.elements.date;
  const now = new Date();
  date.min = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  let pending = null;
  let submitting = false;
  const button = form.querySelector('[type="submit"]');
  const status = document.querySelector('#contact-status');
  const error = document.querySelector('#contact-error');
  async function saveContact(payload) {
    if (typeof window.tsmoaktSubmitContact === 'function') return window.tsmoaktSubmitContact(payload);
    const [{initializeApp,getApps},{getFunctions,httpsCallable}] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-functions.js')
    ]);
    const app = getApps()[0] || initializeApp({apiKey:'AIzaSyDj5g9at9UQnpgTD0Q45O6AkaqycvTU6mo',authDomain:'tsmoakt-432c8.firebaseapp.com',projectId:'tsmoakt-432c8',appId:'1:866651532666:web:fd6693ffa8027b2cbafac3'});
    const response = await httpsCallable(getFunctions(app,'europe-west1'),'cateringAanvraag',{timeout:30000})(payload);
    return response.data;
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting || !form.reportValidity()) return;
    if (form.elements.website.value) return;
    error.hidden = true;
    status.textContent = '';
    const values = Object.fromEntries(new FormData(form));
    const fingerprint = JSON.stringify(values);
    if (!pending || pending.fingerprint !== fingerprint) pending = {fingerprint, requestId:crypto.randomUUID()};
    submitting = true;
    button.disabled = true;
    button.textContent = 'Bezig met versturen…';
    form.setAttribute('aria-busy','true');
    try {
      const result = await saveContact({...values,requestId:pending.requestId});
      document.querySelector('#contact-fields').hidden = true;
      status.textContent = `Bedankt! Je aanvraag is ontvangen. Aanvraagnummer: ${result.reference}. Je ontvangt een bevestiging per e-mail. We nemen contact met je op voor een voorstel.`;
      status.focus({preventScroll:true});
      document.dispatchEvent(new CustomEvent('sp:lead',{detail:{bron:'contactformulier'}}));
      status.scrollIntoView({behavior:'instant',block:'center'});
    } catch (problem) {
      const messages = {
        'functions/invalid-argument':'Controleer je naam, e-mailadres en de overige gegevens. Je bericht mag maximaal 3000 tekens bevatten.',
        'functions/resource-exhausted':'Er zijn te veel aanvragen kort na elkaar. Probeer over een kwartier opnieuw, of mail info@tsmoakt.be.',
        'functions/already-exists':'Deze aanvraagcode werd al gebruikt. Herlaad de pagina voor een nieuwe aanvraag.'
      };
      error.textContent = messages[problem.code] || 'We konden de ontvangst nog niet bevestigen. Probeer opnieuw; je ingevulde gegevens blijven staan. Lukt het nog niet? Mail info@tsmoakt.be of bel +32 499 62 83 36.';
      error.hidden = false;
      button.disabled = false;
      button.textContent = 'Aanvraag opnieuw versturen';
    } finally {
      submitting = false;
      form.removeAttribute('aria-busy');
    }
  });
  button.disabled = false;
}


// The static site remains crawlable and usable without JS. When available,
// replace its last build's snapshot with the latest explicitly published offers.
function publishedStartingPrice(items) {
  const marked=items.filter(item=>item.homepagePrice===true && Number.isFinite(item.priceAmount));
  if(!marked.length)return 'Prijs op aanvraag';
  const cheapest=marked.reduce((a,b)=>a.priceAmount<=b.priceAmount?a:b);
  return 'Vanaf '+cheapest.price+' p.p.';
}
function formulaElement(item) {
  const make=(tag,cls,value)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(value!==undefined)node.textContent=value;
    return node;
  };
  const article=make('article','formula'), copy=make('div');
  if(item.group)copy.append(make('span','formula-badge',item.group));
  copy.append(make('h3','',item.title),make('p','',item.description||''));
  const price=make('div','formula-price',item.price+' ');
  price.append(make('small','',item.unit||''));
  article.append(copy,price);
  return article;
}
async function refreshPublishedCatalog() {
  const prices=[...document.querySelectorAll('[data-catalog-price]')];
  const lists=[...document.querySelectorAll('[data-catalog-formulas]')];
  const slugs=[...new Set([...prices.map(node=>node.dataset.catalogPrice),...lists.map(node=>node.dataset.catalogFormulas)])];
  if(!slugs.length)return;
  try {
    const url=new URL('https://europe-west1-tsmoakt-432c8.cloudfunctions.net/publicCatalog');
    if(slugs.length===1)url.searchParams.set('slug',slugs[0]);
    const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!response.ok)return;
    const {categories}=await response.json();
    for(const slug of slugs){
      const items=categories?.[slug]?.items;
      if(!Array.isArray(items))continue; // No publication yet: preserve static HTML.
      if(items.some(item=>!item||typeof item.title!=='string'||typeof item.price!=='string'))continue;
      const price=publishedStartingPrice(items);
      prices.filter(node=>node.dataset.catalogPrice===slug).forEach(node=>node.textContent=price);
      lists.filter(node=>node.dataset.catalogFormulas===slug).forEach(node=>{
        const elements=items.map(formulaElement);
        if(!elements.length){
          const message=document.createElement('p');
          message.textContent='Vraag ons naar de actuele mogelijkheden en prijzen.';
          elements.push(message);
        }
        node.replaceChildren(...elements);
      });
    }
  } catch(error) {
    // Network failures never blank the last successfully built website.
  }
}
void refreshPublishedCatalog();
