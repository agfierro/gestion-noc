window.NOC=window.NOC||{};
NOC.FechaMadrid=(()=>{
 const fmt=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"});
 function today(date=new Date()){
   const p=Object.fromEntries(fmt.formatToParts(date).map(x=>[x.type,x.value]));
   return `${p.year}-${p.month}-${p.day}`;
 }
 return {today,year:(date=new Date())=>Number(today(date).slice(0,4))};
})();
