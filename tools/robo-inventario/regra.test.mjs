import assert from "node:assert/strict";
import test from "node:test";
import {linhasInventario} from "../../public/inventario-kpi.mjs";
import {revisar,revisarPorNoite,validPeriod} from "../../public/inventario-regra.mjs";
import {parseGrade} from "./omnibees.mjs";

const hotel="SUEDS PLAZA",date="2027-02-20";
function dados() {
  const roomTypes=[["STD",89,60],["LX",20,19],["MAS",7,6]].map(([code,apartments,available])=>({code,apartments,available}));
  return [{hotel,days:[{date,capturedAt:"2026-11-19T17:10:34Z",available:85,apartments:116,roomTypes}]}];
}
test("Plaza aplica os 80% por categoria, com a captura do Portal",()=>{
  const rows=linhasInventario(dados());
  assert.deepEqual(rows.map(r=>[r.targetOccupied,r.targetAvailable]),[[41,48],[5,15],[3,4]]);
  assert.equal(revisar(rows,hotel,date,date),"");
  assert.ok(revisar(rows,hotel,date,"2027-02-21"));
  assert.ok(revisar([...rows,rows[0]],hotel,date,date));
});
test("distingue saldo zero de captura ausente e bloqueia divergência",()=>{
  const data=dados(),day=data[0].days[0];
  day.available-=6; day.roomTypes[2].available=0;
  assert.equal(linhasInventario(data)[2].targetOccupied,7);
  day.roomTypes[2].available=null;
  assert.ok(revisar(linhasInventario(data),hotel,date,date));
  assert.ok(!validPeriod("2027-02-30","2027-03-03"));
});
test("distribui o saldo de cada categoria pelos percentuais salvos",()=>{
  const p={omnibees:65,juniper:25,cvc:10};
  const rows=linhasInventario(dados(),p);
  assert.deepEqual(rows.map(r=>[r.targetAvailable,r.juniper,r.cvc]),[[39,15,6],[12,4,1],[3,1,0]]);
  assert.equal(revisar(rows,hotel,date,date),"");
  const integrais=linhasInventario(dados(),{omnibees:100,juniper:100,cvc:100});
  for (const r of integrais) assert.deepEqual([r.targetAvailable,r.juniper,r.cvc],[r.available,r.available,r.available]);
  assert.equal(revisar(integrais,hotel,date,date),"");
  assert.throws(()=>linhasInventario(dados(),{...p,cvc:101}));
  assert.throws(()=>linhasInventario(dados(),{...p,cvc:-1}));
  assert.equal(linhasInventario(dados(),{omnibees:0,juniper:0,cvc:0})[0].targetOccupied,89);
});
test("Trancoso pode usar 100% do KPI e voltar a seguir a regra geral",()=>{
  const trancoso="SUEDS TRANCOSO";
  const data=[...dados(),{...dados()[0],hotel:trancoso}];
  const geral={omnibees:80,juniper:50,cvc:0};
  const integral={omnibees:100,juniper:100,cvc:100};
  const rows=linhasInventario(data,{...geral,porHotel:{[trancoso]:integral}});
  const saldos=r=>[r.targetAvailable,r.juniper,r.cvc];
  assert.deepEqual(saldos(rows[1]),[15,9,0]);
  assert.deepEqual(saldos(rows[4]),[19,19,19]);
  assert.equal(rows[4].percentualOmnibees,100);
  assert.deepEqual(saldos(linhasInventario(data,{...geral,porHotel:{}})[4]),[15,9,0]);
});
test("31 de março do Plaza usa os saldos das categorias e sinaliza a diferença do hotel",()=>{
  const data=dados(),day=data[0].days[0];
  day.date="2027-03-31";
  day.available=108;
  day.roomTypes[0].available=64;
  day.roomTypes[2].available=7;
  const rows=linhasInventario(data);
  assert.deepEqual(rows.map(r=>[r.targetAvailable,r.targetOccupied]),[[51,38],[15,5],[5,2]]);
  assert.deepEqual([rows[0].categoryAvailable,rows[0].hotelAvailable],[90,108]);
  assert.deepEqual(revisarPorNoite(rows,hotel,day.date,day.date),{dates:[day.date],skipped:[],issue:""});
});
test("confere a grade da noite e rejeita valores ambíguos",()=>{
  const grid="Apartamento Standard\nTotal de Apartamentos 89\n89\nOcupados\n41\nTotal de Disponíveis\n48";
  assert.deepEqual(parseGrade(grid,["Apartamento Standard"]).rows["Apartamento Standard"],{capacity:89,occupied:41,available:48});
  assert.throws(()=>parseGrade(grid.replace("48","47"),["Apartamento Standard"]));
});

test("CVC em Trancoso valida somente a Standard e mantém bloqueios da própria categoria",()=>{
  const h="SUEDS TRANCOSO", canais=["cvc"], std={code:"STD",apartments:5,available:3};
  const preview=(types,channels=canais)=>{
    const rows=linhasInventario([{hotel:h,days:[{date,apartments:9,available:6,capturedAt:date+"T10:00:00Z",roomTypes:types}]}],undefined,channels);
    return {rows,review:revisarPorNoite(rows,h,date,date,channels)};
  };
  const ok=preview([std,{code:"JNR",apartments:4,available:null}]);
  assert.deepEqual(ok.rows.map(r=>r.code),["STD"]);assert.equal(ok.review.issue,"");
  for(const types of [[],[std,std],[{...std,available:null}],[{...std,available:6}]]) assert.ok(preview(types).review.issue);
  assert.ok(preview([std],["cvc","omnibees"]).review.issue);
});
