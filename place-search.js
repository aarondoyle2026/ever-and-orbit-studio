/* City/place lookup for this non-commercial gift studio.
 * Open-Meteo Geocoding API: https://open-meteo.com/en/docs/geocoding-api
 * Location data: GeoNames, https://www.geonames.org/
 * Returned WGS84 points identify the named place, not an event venue or a
 * measured GPS fix. Exact event coordinates can still be entered manually.
 */
(function(root,factory){
  'use strict';
  const api=factory(root);
  root.EverOrbitPlaces=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis,function(root){
  'use strict';
  const ENDPOINT='https://geocoding-api.open-meteo.com/v1/search';
  const SOURCE_URL='https://open-meteo.com/en/docs/geocoding-api';
  const UNAVAILABLE='Place search is unavailable. Try again, or enter the event coordinates and time zone manually.';
  const CODES=new Set(('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' '));
  // These abbreviations can mean both a country and an administrative area.
  // Preserve the provider's documented admin-first interpretation, but require
  // the user to choose the result rather than guessing what they meant.
  const AMBIGUOUS_CODES=new Set('CA CO DE GA ID IL IN LA MA MD ME MN MO MS MT NC NE SC SD VA'.split(' '));
  const UK_REGIONS=new Map([
    ['england','England'],['scotland','Scotland'],['wales','Wales'],['northernireland','Northern Ireland'],
  ]);
  let countryNames;
  function normalise(value){return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[’'`´]/g,'').replace(/[\s._-]+/g,' ').trim().toLocaleLowerCase('en');}
  const countryKey=value=>normalise(value).replace(/[^\p{L}\p{N}]/gu,'');
  function countries(){
    if(countryNames)return countryNames;
    countryNames=new Map();
    let display;try{display=new Intl.DisplayNames(['en'],{type:'region'});}catch{}
    for(const code of CODES){countryNames.set(code.toLowerCase(),code);if(display){const name=display.of(code);if(name&&name!==code)countryNames.set(countryKey(name),code);}}
    for(const [code,aliases]of Object.entries({
      GB:['UK','U.K.','United Kingdom','Great Britain','Britain','GBR','United Kingdom of Great Britain and Northern Ireland'],
      IE:['Ireland','Éire','Eire','Republic of Ireland','IRL'],
      US:['USA','U.S.A.','United States','United States of America','U.S.'],
      AE:['UAE','United Arab Emirates'],CZ:['Czech Republic','Czechia'],KR:['South Korea','Republic of Korea'],
      KP:['North Korea'],RU:['Russia','Russian Federation'],TR:['Turkey','Türkiye'],CI:['Ivory Coast','Côte d’Ivoire'],
    }))for(const name of aliases)countryNames.set(countryKey(name),code);
    return countryNames;
  }
  function queryError(message,code){const error=new Error(message);error.code=code;return error;}
  function parseQuery(value){
    const query=String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
    if(query.length>100)throw queryError('Keep the city and country within 100 characters.','PLACE_QUERY_TOO_LONG');
    const parts=query.split(',').map(part=>part.trim()),city=parts.shift()||'';
    let countryCode='',admin1='',qualifier='',requiresChoice=false,countryAlternative='';
    if(city.length<2)return {query,city,name:city,countryCode,admin1,requiresChoice,searchable:false};
    const qualifiers=parts.filter(Boolean);
    for(let index=0;index<qualifiers.length;index++){
      const part=qualifiers[index],key=countryKey(part),region=UK_REGIONS.get(key);
      if(region){
        if(countryCode&&countryCode!=='GB')throw queryError('Choose a country and region that belong together.','PLACE_QUERY_CONFLICT');
        countryCode='GB';admin1=region;continue;
      }
      const upper=part.toUpperCase(),ambiguous=qualifiers.length===1&&AMBIGUOUS_CODES.has(upper);
      const code=countries().get(key);
      if(code&&!ambiguous){
        if(countryCode&&countryCode!==code)throw queryError('Choose one country for this place.','PLACE_QUERY_CONFLICT');
        countryCode=code;continue;
      }
      if(qualifier&&normalise(qualifier)!==normalise(part))throw queryError('Use a city, one region and a country.','PLACE_QUERY_CONFLICT');
      qualifier=part;requiresChoice=requiresChoice||ambiguous;if(ambiguous)countryAlternative=code||'';
    }
    const name=city+(admin1||qualifier?', '+(admin1||qualifier):'');
    return {query,city,name,countryCode,admin1,qualifier,requiresChoice,countryAlternative,searchable:true};
  }
  function safeText(value,max=120){return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';}
  function usableZone(value){if(typeof value!=='string'||!value||value.length>100)return false;try{new Intl.DateTimeFormat('en',{timeZone:value}).format(0);return true;}catch{return false;}}
  function resultFor(value,query){
    if(!value||typeof value!=='object'||!Number.isSafeInteger(value.id)||value.id<1)return null;
    const latitude=value.latitude,longitude=value.longitude,name=safeText(value.name),countryCode=typeof value.country_code==='string'?value.country_code.toUpperCase():'';
    if(!name||typeof latitude!=='number'||!Number.isFinite(latitude)||Math.abs(latitude)>90||typeof longitude!=='number'||!Number.isFinite(longitude)||Math.abs(longitude)>180||!CODES.has(countryCode)||!usableZone(value.timezone))return null;
    if(query.countryCode&&query.countryCode!==countryCode)return null;
    const admin1=safeText(value.admin1);
    if(query.admin1&&normalise(query.admin1)!==normalise(admin1))return null;
    const suppliedElevation=typeof value.elevation==='number'&&Number.isFinite(value.elevation)&&value.elevation>=-500&&value.elevation<=9000;
    let country=safeText(value.country);if(!country)try{country=new Intl.DisplayNames(['en'],{type:'region'}).of(countryCode)||countryCode;}catch{country=countryCode;}
    const components=[];for(const text of [name,admin1,country])if(text&&!components.some(part=>normalise(part)===normalise(text)))components.push(text);
    const exactName=normalise(name)===normalise(query.city);
    return {id:value.id,name,label:components.join(', '),latitude,longitude,elevation:suppliedElevation?value.elevation:0,elevationEstimated:!suppliedElevation,timeZone:value.timezone,countryCode,country,admin1,population:Number.isFinite(value.population)&&value.population>0?value.population:0,exactName,requiresChoice:query.requiresChoice||!exactName};
  }
  function abortError(){try{return new DOMException('Place search cancelled.','AbortError');}catch{const error=new Error('Place search cancelled.');error.name='AbortError';return error;}}
  async function find(value,options={}){
    const query=parseQuery(value);if(options.signal?.aborted)throw abortError();if(!query.searchable)return [];
    const fetcher=options.fetch||root.fetch;if(typeof fetcher!=='function')throw new Error(UNAVAILABLE);
    const url=new URL(ENDPOINT);url.searchParams.set('name',query.name);url.searchParams.set('count','20');url.searchParams.set('language','en');url.searchParams.set('format','json');if(query.countryCode)url.searchParams.set('countryCode',query.countryCode);
    const controller=new AbortController();let timer,rejectPending,timedOut=false;
    const cancelled=new Promise((_,reject)=>{rejectPending=reject;});
    const cancel=()=>{controller.abort();rejectPending(abortError());};
    options.signal?.addEventListener('abort',cancel,{once:true});
    const timeout=Number.isFinite(options.timeoutMs)?Math.min(20000,Math.max(1,options.timeoutMs)):12000;
    timer=setTimeout(()=>{timedOut=true;controller.abort();rejectPending(new Error('Place search took too long. Try again, or enter the event coordinates and time zone manually.'));},timeout);
    const request=(async()=>{
      const searches=[{url,query}];
      if(query.countryAlternative){const alternate=new URL(url);alternate.searchParams.set('name',query.city);alternate.searchParams.set('countryCode',query.countryAlternative);searches.push({url:alternate,query:{...query,countryCode:query.countryAlternative}});}
      const payloads=await Promise.all(searches.map(async search=>{
        const response=await fetcher.call(root,search.url.href,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,headers:{Accept:'application/json'}});
        if(!response?.ok)throw new Error(UNAVAILABLE);
        const payload=await response.json();
        if(!payload||typeof payload!=='object'||Array.isArray(payload)||payload.error||payload.results!==undefined&&!Array.isArray(payload.results))throw new Error(UNAVAILABLE);
        return {candidates:payload.results||[],query:search.query};
      }));
      const unique=new Map();
      for(const {candidates,query:constraints}of payloads)for(const candidate of candidates.slice(0,100)){const result=resultFor(candidate,constraints);if(result&&!unique.has(result.id))unique.set(result.id,result);}
      const candidates=[...unique.values()],exact=candidates.filter(place=>place.exactName);
      const results=(exact.length?exact:candidates).sort((a,b)=>Number(b.exactName)-Number(a.exactName)||b.population-a.population||a.label.localeCompare(b.label));
      if(results.length>1)for(const result of results)result.requiresChoice=true;
      return results;
    })();
    try{return await Promise.race([request,cancelled]);}
    catch(error){if(options.signal?.aborted)throw abortError();if(timedOut)throw new Error('Place search took too long. Try again, or enter the event coordinates and time zone manually.');if(error?.name==='AbortError')throw error;throw new Error(UNAVAILABLE);}
    finally{clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);}
  }
  return Object.freeze({find,parseQuery,normalise,source:SOURCE_URL});
});
