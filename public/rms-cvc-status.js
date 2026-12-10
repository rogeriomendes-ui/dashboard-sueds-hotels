(function(root){
'use strict';
const hotels=[
  {
    "id": "3048d28f-271b-487c-bd41-31af8f7b095e",
    "name": "Sueds Plaza",
    "rooms": {
      "standard": "Standard",
      "luxo": "Luxo",
      "suite": "Suíte Master"
    },
    "rates": [
      "Exclusivo Lojas - PC",
      "Exclusivo Lojas - MAP",
      "Exclusivo Lojas - CM",
      "Fretamento - PC",
      "Fretamento - MAP",
      "Fretamento - CM",
      "Livelo - IUPP - Esfera MAP",
      "Livelo - IUPP - Esfera Café",
      "Brasil Fácil - MP",
      "Brasil Fácil - CM",
      "Brasil Fácil - PC"
    ]
  },
  {
    "id": "9e1bf5be-e8d6-4a4f-b202-61dda3b3b874",
    "name": "Sueds Cabrália",
    "rooms": {
      "standard": "Standard"
    },
    "rates": [
      "Exclusivo Lojas - MAP",
      "Exclusivo Lojas - CM",
      "Fretamento - MP",
      "Fretamento - CM",
      "Livelo - IUPP - Esfera MAP",
      "Livelo - IUPP - Esfera",
      "Brasil Fácil - MP",
      "Brasil Fácil - CM"
    ]
  },
  {
    "id": "56313d8e-c392-4f23-8632-a74944166e75",
    "name": "Sueds Premium",
    "rooms": {
      "standard": "Apartamento"
    },
    "rates": [
      "Exclusivo Lojas - PC",
      "Exclusivo Lojas - MP",
      "Exclusivo Lojas - CM",
      "Fretamento - PC",
      "Fretamento - MAP",
      "Fretamento - CM",
      "Livelo - IUPP - Esfera MAP",
      "Livelo - IUPP - Esfera Café",
      "Brasil Fácil - CM"
    ]
  },
  {
    "id": "c94c7a47-d502-4d6e-8d6a-88809c75978a",
    "name": "Sueds Segundo Sol",
    "rooms": {
      "standard": "Standard"
    },
    "rates": [
      "Exclusivo Lojas - FAP",
      "Exclusivo Lojas - MP",
      "Exclusivo Lojas - CM",
      "Fretamento - FAP",
      "Fretamento - MP",
      "Fretamento - CM",
      "Livelo - IUPP - Esfera MAP",
      "Livelo - IUPP - Esfera Café",
      "Brasil Fácil - MP",
      "Brasil Fácil - CM"
    ]
  },
  {
    "id": "f02ede1a-5d18-4b00-a2c1-6faba64c9e15",
    "name": "Sueds Trancoso",
    "rooms": {
      "Suite Standard": "Suite Standard",
      "Suite Junior": "Suite Junior",
      "Suite Deluxe": "Suite Deluxe",
      "Suite Deluxe Quádrupla": "Suite Deluxe Quádrupla"
    },
    "rates": [
      "Fretamento - CM",
      "Exclusivo Lojas - CM"
    ]
  }
];
const priceBasis='net-after-fluctuation-before-offers';
const validDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
const meal=rate=>/(PC|FAP)$/.test(rate)?'NET PC':/(MP|MAP)$/.test(rate)?'NET MAP':'NET Café';
const validMoney=v=>Number.isSafeInteger(v)&&v>0&&v<1e10;
function validateReceipt(r){
 const hotel=hotels.find(h=>h.id===r?.hotelId);
 if(!hotel||!Object.values(hotel.rooms).includes(r.room)||!hotel.rates.includes(r.rate)||r.priceBasis!==priceBasis||
  typeof r.id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(r.id)||
  !Array.isArray(r.dates)||!r.dates.length||r.dates.length>731||!r.dates.every(validDate)||new Set(r.dates).size!==r.dates.length||
  !Array.isArray(r.adults)||r.adults.length!==4||!r.adults.every(v=>v===null||validMoney(v))||!validMoney(r.adults[0])||!validMoney(r.adults[1])||
  !Array.isArray(r.children)||r.children.length!==(hotel.name==='Sueds Trancoso'?1:2)||!r.children.every(v=>v===0)||
  typeof r.savedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(r.savedAt)||!Number.isFinite(Date.parse(r.savedAt))||
  typeof r.publication!=='string'||r.publication.length>200||!/^\d{4}-\d\d-\d\dT[\w.:-]+\.json\.gz$/.test(r.publication))throw Error('Confirmação CVC inválida.');
 return {...r,dates:[...r.dates].sort(),roomKey:Object.keys(hotel.rooms).find(k=>hotel.rooms[k]===r.room)};
}
function applyReceipt(days,hotelId,input){
 const r=validateReceipt(input);if(r.hotelId!==hotelId)return;
 for(const day of days){
  if(!r.dates.includes(day.date))continue;
  const records=day.cvcConfirmations??={};const rates=records[r.roomKey]??={};const old=rates[r.rate];
  // A delayed synchronization must not replace a later CVC save.
  if(old&&(old.savedAt>r.savedAt||(old.savedAt===r.savedAt&&old.id>=r.id)))continue;
  rates[r.rate]={id:r.id,adults:r.adults,children:r.children,savedAt:r.savedAt,publication:r.publication};
 }
}
function expected(day,group,room){
 const webGroup=group.replace('NET ','WEB '),web=day.tariffs?.[webGroup],net=day.tariffs?.[group],grid=web?.adults?.[room];
 if(!grid||day.management?.edits?.[webGroup]?.[room]||day.management?.edits?.[group]?.[room])return null;
 const factor={'NET Café':60,'NET MAP':70,'NET PC':76}[group],raw=[1,2,3,4].map(p=>grid[p]??null);
 if(!factor||!raw.every(v=>v===null||validMoney(v))||!validMoney(raw[0])||!validMoney(raw[1])||Object.keys(grid).some(k=>!['1','2','3','4'].includes(k))||raw[1]!==Math.round(web.current?.[room]*100))return null;
 const result=raw.map(v=>v===null?null:Math.round(v*factor/100));
 return result[1]===Math.round(net?.current?.[room]*100)?result:null;
}
function status(hotelId,day,groups,room){
 const hotel=hotels.find(h=>h.id===hotelId);
 if(!hotel||!Object.hasOwn(hotel.rooms,room))return {text:'—',title:'Categoria sem configuração CVC.'};
 const rates=hotel.rates.filter(r=>groups.includes(meal(r))),records=day.cvcConfirmations?.[room]||{};
 const details=[];let confirmed=0,seen=0,changed=false,last='';
 for(const rate of rates){
  const r=records[rate],values=expected(day,meal(rate),room);
  if(!r){details.push(rate+': sem confirmação');continue;}
  seen++;last=r.savedAt>last?r.savedAt:last;
  const same=values&&JSON.stringify(values)===JSON.stringify(r.adults)&&r.children?.length===(hotel.name==='Sueds Trancoso'?1:2)&&r.children.every(v=>v===0);
  if(same)confirmed++;else changed=true;
  details.push(rate+': '+(same?'confirmado':'NET atual divergente ou sem grade conferida'));
 }
 const text=!seen?'—':changed?'Pendente':confirmed===rates.length?'OK':`Parcial ${confirmed}/${rates.length}`;
 return {text,updatedAt:last,title:'NET após flutuação, antes das ofertas. '+details.join(' · ')};
}
const api={hotels,priceBasis,validDate,meal,validateReceipt,applyReceipt,expected,status};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RmsCvcStatus=api;
})(globalThis);
