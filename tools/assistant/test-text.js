const t=require('./text.js'), assert=require('assert');
const EN="qwertyuiop[]asdfghjkl;'zxcvbnm,.`", RU='йцукенгшщзхъфывапролджэячсмитьбюё';
const toEn=s=>s.toLowerCase().split('').map(c=>{const i=RU.indexOf(c);return i>=0?EN[i]:(c==='?'?'&':c===','?'?':c)}).join('');
const ru=['массаж','сколько стоит маникюр','можно записаться на завтра','есть ли парковка','где вы находитесь','хочу подарить сертификат подруге','а педикюр делаете','во сколько открываетесь','мне нужна йога для начинающих','привет','да','нет','спасибо большое','сколько длится массаж спины','можно с ребенком','как добраться от метро','саундхилинг','кундалини','запись на макияж','а цены какие','хочу к вам','подскажите','когда свободно','отмена записи'];
const en=['hi','hello there','how much is a massage','do you have parking','where are you located','I want to book a manicure','thanks','yes please','can I pay by card','what time do you open','is it ok for pregnant women','sound healing price','kundalini class schedule','see you tomorrow','great','no','my friend recommended you','book for two people','any slots on friday','gift card','cool','nice place','What is MIAU','prices please','ok','lol','omg','https://miau.ru','anna@mail.ru','@anna_m'];
let bad=0;
for(const s of ru){const r=t.fixLayout(toEn(s)).text; if(r!==s){bad++;console.log('RU miss',s,'→',r)}}
for(const s of en){const r=t.fixLayout(s); if(r.changed){bad++;console.log('EN false',s,'→',r.text)}}
const mixed=[['Хочу на vfybr.h в субботу','Хочу на маникюр в субботу'],['мaссаж','массаж'],['Запишите на MIAU yoga','Запишите на MIAU yoga']];
for(const [a,b] of mixed){const r=t.fixLayout(t.fixHomoglyphs?t.fixHomoglyphs(a):a).text; if(r!==b){bad++;console.log('MIX',a,'→',r)}}
console.log('layout fails',bad,'of',ru.length+en.length+mixed.length);
process.exitCode = bad ? 1 : 0;
