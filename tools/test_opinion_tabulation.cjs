const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const server=require('../server').__test;
const sandbox=vm.createContext({});
vm.runInContext(fs.readFileSync('google-apps-script/operacional_opinarios_drive.gs','utf8')+'\nthis.api={profiles:OPINARIOS_FORM_PROFILES,headers:OPINARIOS_HEADERS,apply:applyOmrRatings_,row:buildOpinionRow_,score:calculateOpinionScore_,apartment:normalizeOpinionApartment_,fields:opinionRatingFields_,versions:getAcceptedFormVersions_,ensureHeaders:ensureOpinionHeaders_};',sandbox);
const script=sandbox.api,options=['Excelente','Muito bom','Bom','Regular'],scores=[100,75,50,25];
const file={getId:()=> 'test-photo',getName:()=> '20260825-test.jpg',getUrl:()=> 'https://example.invalid/photo'};
assert.equal(script.apartment('103','SUEDS TRANCOSO'),'03');
assert.equal(script.apartment('104','SUEDS TRANCOSO'),'04');
assert.equal(script.apartment('108','SUEDS TRANCOSO'),'08');
assert.equal(script.apartment('10','SUEDS TRANCOSO'),'10');
let tested=0;
const forms = Object.keys(script.profiles).flatMap((hotel) => ['20260729', '20261111'].map((version) => [hotel, version]));
for(const [hotel, version] of forms){
 const fields=script.fields(hotel,version);
 const profile=server.opinionOmrProfile({hotelSlug:script.profiles[hotel].slug,formVersion:version});
 assert.deepEqual(profile.fields.map(f=>f[0]),Array.from(fields,f=>f[0]),hotel+' '+version+' question order');
 for(const [field,label] of fields){
  for(let i=0;i<options.length;i++){
   const extracted={confidence:72,formVersion:version};
   const ratings=Object.fromEntries(fields.map(([key])=>[key,key===field?options[i]:'']));
   script.apply(extracted,{ok:true,confidence:98,ratings,formActive:true,layout:{templateVersion:version}},hotel);
   assert.equal(extracted.omrAnswered,1);assert.equal(extracted.score,scores[i]);
   const row=script.row(file,new Date('2026-08-25T15:00:00Z'),hotel,extracted,'Aprovado',{});
   const object=Object.fromEntries(script.headers.map((h,j)=>[h,row[j]]));
   assert.equal(object[label],options[i]);
   const normalized=server.normalizeOperationalOpinion(object);
   assert.equal(normalized.fieldScores[field],scores[i]);
   assert.equal(Object.values(normalized.fieldScores).filter(Number.isFinite).length,1,'No invented rating');
   const summary=server.summarizeOperationalHotel(hotel,[normalized]);
   assert.equal(summary.answeredItems,1);assert.equal(summary.finalScore,scores[i]);
   tested++;
  }
 }
 const blank={confidence:98};script.apply(blank,{ok:true,confidence:98,ratings:{}},hotel);
 assert.equal(blank.omrAnswered,0);assert.equal(blank.score,0);
}

const plaza = 'SUEDS PLAZA';
const oldVersion = '20260729';
const newVersion = '20261111';
assert.ok(script.versions({OPINARIOS_ACCEPTED_FORM_VERSIONS:'20260719,20260720,20260729'}, plaza).includes(newVersion));
assert.ok(script.versions({}, 'SUEDS PREMIUM').includes(newVersion));
const mismatched = { formVersion: newVersion, confidence: 98 };
script.apply(mismatched, {ok:true, confidence:98, ratings:{foodLunch:'Excelente'}, layout:{templateVersion:oldVersion}}, plaza);
assert.equal(mismatched.omrOk, false);
assert.equal(mismatched.omrAnswered, 0);
const pendingPremium = { formVersion: newVersion, confidence: 98, foodBreakfast: 'Bom' };
script.apply(pendingPremium, {
 ok:true, confidence:98, ratings:{foodBreakfast:'Excelente'}, formActive:false, layout:{templateVersion:newVersion}
}, 'SUEDS PREMIUM');
assert.equal(pendingPremium.omrOk, false);
assert.equal(pendingPremium.omrAnswered, 0);
assert.equal(pendingPremium.foodBreakfast, '');
assert.match(pendingPremium.reviewReason, /aguardando ativacao/);

function plazaOpinion(version, expectedFields) {
 const grades = Object.fromEntries(Array.from(script.fields(plaza,version), ([,header]) => [header,'Muito bom']));
 const opinion = server.normalizeOperationalOpinion({
   Hotel:plaza, Status:'Revisao', 'Form Version':version,
   'Alimentos Almoco':'Regular', 'Equipe de Recreacao':'Excelente', ...grades, ...expectedFields
 });
 assert.equal(server.isCurrentOperationalOpinion(opinion), true);
 return opinion;
}

const legacy = plazaOpinion(oldVersion, {'Alimentos Almoco':'Regular'});
const current = plazaOpinion(newVersion, {'Equipe de Recreacao':'Excelente'});
assert.equal(legacy.fieldScores.foodLunch, 25);
assert.equal(legacy.fieldScores.recreationTeam, undefined);
assert.equal(current.fieldScores.recreationTeam, 100);
assert.equal(current.fieldScores.foodLunch, undefined);
const summary = server.summarizeOperationalHotel(plaza,[legacy,current]);
assert.equal(summary.answeredItems, 24);
assert.deepEqual(summary.blocks.find(({label}) => label === 'Equipe de Recreação'), {
 label:'Equipe de Recreação', score:100, answered:1, status:'excelente'
});
assert.equal(summary.blocks.find(({label}) => label === 'A&B').answered, 5);

const previousHeaders = [...script.headers].filter((header) => header !== 'Equipe de Recreacao');
previousHeaders.splice(37, 0, 'Observacao Tratativa Ocorrencia');
let headerWrite;
const simulatedSheet = {
 getLastColumn: () => previousHeaders.length,
 getMaxColumns: () => 52,
 getRange: (row, column, height, width) => ({
   getValues: () => [previousHeaders],
   setValues: (values) => { headerWrite = {row, column, height, width, values}; }
 })
};
const headers = script.ensureHeaders(simulatedSheet);
assert.deepEqual(Array.from(headers), [...previousHeaders, 'Equipe de Recreacao']);
assert.equal(headerWrite.column, previousHeaders.length + 1);
assert.deepEqual(Array.from(headerWrite.values[0]), ['Equipe de Recreacao']);

const publicForm = vm.createContext({ URLSearchParams, window: { location: { search: '' } } });
vm.runInContext(fs.readFileSync('public/opinion-form-rollout.js','utf8'), publicForm);
vm.runInContext(fs.readFileSync('public/opinario.js','utf8').replace(/\binit\(\);\s*$/, '')+'\nthis.api={formMeta, opinionFormConfig};', publicForm);
const before = new Date('2026-12-04T02:59:59Z');
const after = new Date('2026-12-04T03:00:00Z');
publicForm.window.location.search = '?hotel=sueds-plaza&form_version=20260729';
assert.equal(publicForm.api.formMeta(before).formVersion, oldVersion);
assert.equal(publicForm.api.formMeta(after).formVersion, newVersion);
const digitalFields = Array.from(publicForm.api.opinionFormConfig(publicForm.api.formMeta(after)).fields);
assert.deepEqual(digitalFields, Array.from(script.fields(plaza,newVersion), ([key]) => key));
const midnightHotels = new Set(['sueds-plaza', 'sueds-cabralia', 'sueds-trancoso', 'sueds-segundo-sol']);
const rollout = require('../public/opinion-form-rollout');
for (const [hotel, {slug}] of Object.entries(script.profiles)) {
 const startsAtMidnight = midnightHotels.has(slug);
 assert.equal(rollout.isActive(slug, before), false, slug);
 assert.equal(rollout.isActive(slug, after), startsAtMidnight, slug);
 publicForm.window.location.search = `?hotel=${slug}&form_version=${newVersion}`;
 assert.equal(publicForm.api.formMeta(before).formVersion, oldVersion, slug);
 assert.equal(publicForm.api.formMeta(after).formVersion, startsAtMidnight ? newVersion : oldVersion, slug);
 for (const version of [oldVersion,newVersion]) {
   const fields = Array.from(publicForm.api.opinionFormConfig({hotelSlug:slug,formVersion:version}).fields);
   assert.deepEqual(fields, Array.from(script.fields(hotel,version), ([key]) => key));
 }
}
const casasSlug = 'casas-sueds-arraial';
const beforeCasas = new Date('2026-12-04T03:00:59Z');
const casasStart = new Date('2026-12-04T03:01:00Z');
publicForm.window.location.search = `?hotel=${casasSlug}&form_version=${newVersion}`;
assert.equal(rollout.isActive(casasSlug, beforeCasas), false);
assert.equal(rollout.isActive(casasSlug, casasStart), true);
assert.equal(publicForm.api.formMeta(beforeCasas).formVersion, oldVersion);
assert.equal(publicForm.api.formMeta(casasStart).formVersion, newVersion);
const beforePremium = new Date('2026-12-08T02:59:59Z');
const premiumStart = new Date('2026-12-08T03:00:00Z');
assert.equal(rollout.isActive('sueds-premium', beforePremium), false);
assert.equal(rollout.isActive('sueds-premium', premiumStart), true);
publicForm.window.location.search = '?hotel=sueds-premium';
assert.equal(publicForm.api.formMeta(beforePremium).formVersion, oldVersion);
assert.equal(publicForm.api.formMeta(premiumStart).formVersion, newVersion);
publicForm.window.location.search = '?hotel=sueds-segundo-sol';
assert.equal(publicForm.api.formMeta(premiumStart).formVersion, newVersion);

console.log(`PASS: ${tested} question/option round-trips, phased version cutover, historical scores and append-only header migration`);
