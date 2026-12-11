// Public projection of catering offers. Never spread a private CRM document.
const CATERING_SLUGS=Object.freeze(['burgers','bbq','paella','steak','tapas']);
const validSlug=slug=>typeof slug==='string' && CATERING_SLUGS.includes(slug);

function text(value, max, required=false) {
  if(value==null && !required)return '';
  if(typeof value!=='string' || value.length>max || (required&&!value.trim()))
    throw new TypeError('Ongeldige tekst in een formule.');
  return value.trim();
}
function legacyPrice(value) {
  if(typeof value==='number')return value;
  if(typeof value!=='string'||!/\d/.test(value))return null;
  return Number(value.replace(/[^\d,.-]/g,'').replace(',','.'));
}
function publicItems(formulas) {
  if(!Array.isArray(formulas)||formulas.length>100)throw new TypeError('Maximaal 100 formules per categorie.');
  const ids=new Set();
  return formulas.flatMap((f,i)=>{
    if(!f||typeof f!=='object')throw new TypeError('Ongeldige formule.');
    if(f.active===false)return [];
    const id=text(f.id,200,true);
    if(ids.has(id))throw new TypeError('Dubbele formule-ID.');
    ids.add(id);
    let amount=f.priceOnRequest===true?null:(Object.hasOwn(f,'priceAmount')?f.priceAmount:legacyPrice(f.price));
    if(amount!==null && (typeof amount!=='number'||!Number.isFinite(amount)||amount<0||amount>100000))
      throw new TypeError('Ongeldige prijs in een formule.');
    if(amount!==null)amount=Math.round((amount+Number.EPSILON)*100)/100;
    return [{
      id,title:text(f.title,200,true),description:text(f.description,4000),
      group:text(f.group,100),unit:text(f.unit,50),
      priceAmount:amount,priceOnRequest:amount===null,
      price:amount===null?'Prijs op aanvraag':'€ '+amount.toFixed(2).replace('.',','),
      homepagePrice:f.homepagePrice===true&&amount!==null,
      active:true,order:Number.isFinite(f.order)?f.order:(i+1)*10
    }];
  }).sort((a,b)=>a.order-b.order);
}
module.exports={CATERING_SLUGS,validSlug,publicItems};
