/* Sourced birth-year history. Country and season labels are kept on the print. */
(function(root,factory){
  'use strict';
  const data=typeof module==='object'&&module.exports?require('./birthday-facts-data.js'):root.EverOrbitBirthdayHistoryData;
  const api=factory(data);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.EverOrbitBirthdayFacts=api;
})(typeof window!=='undefined'?window:globalThis,function(data){
  'use strict';
  const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  function forYear(value){
    const year=Number(value),currentYear=new Date().getUTCFullYear();
    if(!Number.isInteger(year)||year<1800||year>currentYear)throw new Error('Choose a birth year between 1800 and the current year.');
    if(!data)throw new Error('The birth-year records could not load. Refresh and try again.');
    const ireland=data.ireland,music=data['music-football'],cups=data['world-cup'],culture=data['films-events'];
    const items=[],sources=[],missing=[];
    function add(id,label,content,record,ids=[]){
      items.push({id,label,value:content});
      for(const key of ids){
        const source=Array.isArray(record.sources)?record.sources.find(item=>item.id===key):record.sources[key];
        if(!source||!/^https:\/\//.test(source.url))throw new Error('A birth-year record is missing its source.');
        if(!sources.some(item=>item.url===source.url))sources.push({title:source.title,url:source.url});
      }
    }
    const population=ireland.population.years[year];
    if(population)add('population','Ireland population (est.)',Number(population).toLocaleString('en-IE'),ireland,[ireland.population.yearSources[year]]);
    else missing.push('population');
    const inYear=term=>term.start<`${year+1}-01-01`&&(!term.endExclusive||term.endExclusive>`${year}-01-01`);
    if(year<1938)add('ireland-president','President of Ireland','Office began in 1938',ireland,['irishHyde']);
    else if(year<=Number(ireland.verifiedThrough.slice(0,4))){
      const terms=ireland.presidentsIreland.filter(inYear);
      if(terms.length)add('ireland-president',terms.length>1?'Irish presidents':'President of Ireland',terms.map(term=>term.name).join(' / '),ireland,terms.map(term=>term.sourceId));
    }else missing.push('Irish president');
    if(year<=Number(ireland.verifiedThrough.slice(0,4))){
      const terms=ireland.presidentsUSA.filter(inYear);
      if(terms.length)add('usa-president',terms.length>1?'US presidents':'US president',terms.map(term=>term.name).join(' / '),ireland,terms.map(term=>term.sourceId));
    }
    const single=music.christmasNumberOnes.find(item=>item.year===year);
    if(single)add('christmas','UK Christmas No. 1',`${single.title} — ${single.artist}`,music,[single.sourceId]);
    else if(year<1952)add('christmas','UK Christmas No. 1','Singles chart began in 1952',music,['official-charts']);
    else {add('christmas','UK Christmas No. 1',year===currentYear&&new Date().getUTCMonth()<11?'Not yet decided':'Not in the verified archive',music,['official-charts']);missing.push('Christmas number one');}
    const season=music.englishChampions.find(item=>item.endYear===year);
    if(season){
      const label=`${season.competition} ${season.season}`;
      add('league',label,season.status==='not-held'?'No completed season (war)':season.team,music,[season.sourceId]);
    }else missing.push('English football');
    const cup=cups.men.tournaments.find(item=>item.year===year);
    if(cup)add('world-cup',"Men’s World Cup",`${cup.champion} won · ${cup.hosts.join(' / ')}`,cups,cup.sourceIds);
    else if(year<1930)add('world-cup',"Men’s World Cup",'First held in 1930',cups,['fifa-men-1930-1978']);
    else if(cups.men.cancelledYears.includes(year))add('world-cup',"Men’s World Cup",'Cancelled during World War II',cups,['fifa-host-history']);
    else if(year<=cups.men.verifiedThroughYear)add('world-cup',"Men’s World Cup",'No tournament this year',cups,['fifa-host-history']);
    else missing.push('World Cup');
    const yearCulture=culture.years[year];
    if(yearCulture?.films?.length)add('films',`On screen in ${year}`,yearCulture.films.map(film=>film.title).join('; '),culture,yearCulture.films.flatMap(film=>film.sourceIds));
    else missing.push('films');
    if(yearCulture?.event)add('event','World event',yearCulture.event.text,culture,yearCulture.event.sourceIds);
    else missing.push('world event');
    if(items.length<3){
      const leap=year%4===0&&(year%100!==0||year%400===0);
      items.push({id:'calendar',label:String(year),value:`Began on a ${weekdays[new Date(Date.UTC(year,0,1)).getUTCDay()]}; ${leap?366:365} days`});
    }
    const facts=items.map(item=>`${item.label}: ${item.value}.`.replace(/\.\.$/,'.')).join('\n\n');
    const notice=missing.length?`Some records for ${year} are outside the verified archive: ${missing.join(', ')}. You can add your own sourced notes.`:'Facts are from the selected calendar year. Population is an estimate for Ireland (State). Presidents include anyone who served that year; football uses the season ending that year.';
    return {year,facts,items,sources,sourceLabel:'Sources in the studio · verified historical archive',coverage:{missing,notice}};
  }
  return Object.freeze({forYear});
});
