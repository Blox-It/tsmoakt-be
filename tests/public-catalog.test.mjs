import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import catalog from '../functions/public-catalog.js';

const {publicItems,validSlug}=catalog;
const input={id:'bbq-1',title:'BBQ vernieuwd',description:'Nieuwe beschrijving',priceAmount:18.5,price:'€ 10,00',unit:'p.p.',homepagePrice:true,order:10,productLines:[{productId:'private',quantityPerPerson:2}],purchasePrice:4,supplierId:'secret',sourceKey:'private'};
test('projects only public fields and prefers CRM price over legacy price',()=>{
  const [item]=publicItems([input]);
  assert.deepEqual(Object.keys(item).sort(),['id','title','description','group','unit','priceAmount','priceOnRequest','price','homepagePrice','active','order'].sort());
  assert.equal(item.price,'€ 18,50');
  assert.equal(item.homepagePrice,true);
  assert.equal(item.title,'BBQ vernieuwd');
  assert.deepEqual(publicItems([item]),[item]); // safe repeat projection
});
test('request prices, free offers, inactive and deleted offers, ordering',()=>{
  const items=publicItems([{...input,id:'disabled',active:false},{...input,id:'free',priceAmount:0,order:20},{...input,id:'request',priceOnRequest:true,order:5},{...input,id:'null',priceAmount:null,order:30}]);
  assert.deepEqual(items.map(i=>i.id),['request','free','null']);
  assert.equal(items[0].price,'Prijs op aanvraag');
  assert.equal(items[0].homepagePrice,false);
  assert.equal(items[1].price,'€ 0,00');
  assert.equal(items[2].price,'Prijs op aanvraag');
  assert.deepEqual(publicItems([]),[]);
});
test('rejects invalid prices, duplicate IDs and unsupported publication categories',()=>{
  assert.throws(()=>publicItems([{...input,priceAmount:-1}]));
  assert.throws(()=>publicItems([input,input]));
  assert.equal(validSlug('bbq'),true);
  assert.equal(validSlug('kerst-2026'),false);
  assert.equal(validSlug('__proto__'),false);
});

function browser(items, status=200) {
  const node=(dataset={})=>({dataset,textContent:'old',children:[],append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children}});
  const price=node({catalogPrice:'bbq'}),list=node({catalogFormulas:'bbq'});
  const document={
    querySelector:()=>null,
    querySelectorAll:selector=>selector==='[data-catalog-price]'?[price]:selector==='[data-catalog-formulas]'?[list]:[],
    createElement:()=>node()
  };
  const urls=[];
  const fetch=async(url,options)=>{urls.push({url:String(url),cache:options.cache});return {ok:status===200,json:async()=>({categories:items===undefined?{}:{bbq:{items}}})}};
  const source=readFileSync(new URL('../site.js',import.meta.url),'utf8').replace('void refreshPublishedCatalog();','');
  const context=vm.createContext({document,fetch,URL,AbortSignal});
  vm.runInContext(source,context);
  return {price,list,urls,refresh:()=>vm.runInContext('refreshPublishedCatalog()',context)};
}
test('website replaces price and formulas from published snapshot using text nodes',async()=>{
  const b=browser(publicItems([{...input,title:'<script>unsafe</script>'}]));
  await b.refresh();
  assert.equal(b.price.textContent,'Vanaf € 18,50 p.p.');
  assert.equal(b.list.children[0].children[0].children[0].textContent,'<script>unsafe</script>');
  assert.ok(b.urls[0].url.endsWith('?slug=bbq'));
  assert.equal(b.urls[0].cache,'no-store');
});
test('website preserves fallback when unpublished/unreachable, and respects empty publication',async()=>{
  for(const b of [browser(undefined),browser([],503)]){await b.refresh();assert.equal(b.price.textContent,'old');}
  const b=browser([]);await b.refresh();assert.equal(b.price.textContent,'Prijs op aanvraag');assert.match(b.list.children[0].textContent,/actuele mogelijkheden/);
});
