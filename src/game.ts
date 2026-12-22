export type Slot='weapon'|'armor';
export type Grade=0|1|2|3;
export type Stats={atk:number;hit:number;def:number;dodge:number;hp:number};
export type Item={id:string;slot:Slot;potential:number;a:number;b:number;used:number;locked:boolean};
export type MonsterTrait='공격형'|'명중형'|'방어형'|'회피형'|'체력형'|'균형형';
export type Monster={base:number;level:number;grade:Grade;name:string;trait?:MonsterTrait;tier?:number};
export type Route={kind:'monster';monster:Monster}|{kind:'chest'|'spring'};
export type Rewards={gold:number;xp:number;items:Item[]};
export type LogKind='event'|'player'|'enemy'|'critical'|'miss'|'heal'|'reward'|'item'|'danger';
export type AttackLog={side:'player'|'enemy';name:string;target:string;roll:number;damage:number;before:number;after:number};
export type SideSummary={attacks:number;hits:number;misses:number;criticals:number;damage:number;hpStart:number;hpEnd:number};
export type SubstageSummary={kind:'battle';outcome:'victory'|'death';monster:string;rounds:number;complete:boolean;player:SideSummary;enemy:SideSummary}|{kind:'spring'|'chest';hpStart:number;hpEnd:number;gold:number;items:number};
export type LogEntry={stage:number;step:number;round?:number;kind:LogKind;message:string;detail?:string;attack?:AttackLog;substage?:SubstageSummary};
// Strings are retained for compatibility with saves made before structured logging.
export type AdventureLog=LogEntry|string;
export type Run={stage:number;stageBase?:number;fixedGrades?:boolean;sevenTiers?:boolean;step:number;hp:number;phase:'fight'|'impact'|'outcome'|'choice';monster:Monster;enemyHp:number;actor:'player'|'enemy';round:number;choices:Route[];reward:Rewards;log:AdventureLog[]};
export type Result={reason:'death'|'return'|'clear';stage:number;step:number;reward:Rewards;from:number;to:number;log?:AdventureLog[]};
export type Stage={stage:number;mask:number;cleared:boolean};
export type Core={id:1;revision:number;level:number;xp:number;gold:number;weapon:string|null;armor:string|null;unlocked:number;selected:number;speed:1|2|4;run:Run|null;candidate:{itemId:string;a:number;b:number}|null;result:Result|null;history?:Result[]};
export type State={core:Core;items:Item[];stages:Stage[]};
export const grades=['일반','엘리트','네임드','보스'];
export const equipmentDropChance=(grade:Grade)=>20+10*grade;
export const equipmentDropThreshold=(grade:Grade)=>20-equipmentDropChance(grade)/5;
export const monsterNames=['슬라임','고블린','늑대','스켈레톤','오크','트롤','망령','가고일','와이번','미노타우로스','암흑 기사','리치','바실리스크','키메라','골렘','그리핀'];
const monsterTraits:Record<string,MonsterTrait>={슬라임:'체력형',고블린:'균형형',늑대:'회피형',스켈레톤:'균형형',오크:'공격형',트롤:'체력형',망령:'회피형',가고일:'방어형',와이번:'공격형',미노타우로스:'공격형','암흑 기사':'방어형',리치:'명중형',바실리스크:'명중형',키메라:'균형형',골렘:'방어형',그리핀:'회피형'};
export const monsterTrait=(m:Monster):MonsterTrait=>m.trait??'균형형';
export const dice=(n:number)=>n>0?Math.floor(Math.random()*n)+1:0;
export const need=(l:number)=>Math.max(10*l*l,3*l*(l+9));
// Sum the existing level-up costs from 'from' (inclusive) to 'to' (exclusive).
export function experienceToLevel(from:number,to:number){
  const count=Math.max(0,to-from);
  if(!count)return 0;
  let total=10*count*(from*from+from*(count-1)+(count-1)*(2*count-1)/6);
  for(let l=Math.max(1,from);l<Math.min(to,4);l++)total+=need(l)-10*l*l;
  return Math.round(total);
}
export function baseExperience(stage:number,level:number,sevenTiers=true){
  const floor=level*(stage+9);
  if(!sevenTiers)return floor;
  const m=stageMonsterLevel(stage),d=stageLevelGap(m);
  const required=experienceToLevel(m,m+7*d);
  // Normalize the cubic weights to avoid large intermediate products.
  const weight=(l:number)=>(l/m)**3;
  const lowerWeight=3*(weight(m)+weight(m+2*d)+weight(m+4*d))+weight(m+6*d);
  return Math.max(floor,Math.floor(required/2.25*(weight(level)/lowerWeight)));
}
export function exp(stage:number,level:number,first:boolean,sevenTiers=true){
  const base=baseExperience(stage,level,sevenTiers);
  return base+(first?(sevenTiers?Math.floor(base/10):level):0);
}
export const itemLevel=(i:{a:number;b:number})=>i.a+i.b;
export const itemName=(i:Item)=>i.slot==='weapon'?'모험가의 검':'모험가의 갑옷';
export const cost=(i:Item)=>i.potential*(i.used+1);
export const sellPrice=(i:Item)=>2*itemLevel(i);
export const fresh=():State=>({core:{id:1,revision:0,level:1,xp:0,gold:0,weapon:null,armor:null,unlocked:1,selected:1,speed:1,run:null,candidate:null,result:null,history:[]},items:[],stages:[]});
export const stageRecord=(s:State,n:number)=>s.stages.find(x=>x.stage===n);
export const first=(s:State,n:number,j:number)=>!((stageRecord(s,n)?.mask??0)&(1<<(j-1)));
function mark(s:State,n:number,j:number,clear=false){let x=stageRecord(s,n);if(!x){x={stage:n,mask:0,cleared:false};s.stages.push(x)}x.mask|=1<<(j-1);x.cleared||=clear;}
export function stats(s:State):Stats{const w=s.items.find(i=>i.id===s.core.weapon),a=s.items.find(i=>i.id===s.core.armor),l=s.core.level;return {atk:l+(w?.a??0),hit:l+(w?.b??0),def:a?.a??0,dodge:l+(a?.b??0),hp:(l+2)*3};}
export function monsterStats(m:Monster):Stats{
  const l=m.level,k=Math.max(1,Math.floor(l/5)),q=Math.min(k,3);
  const p:Stats={atk:l,hit:l,def:0,dodge:l,hp:(l+2)*3};
  // One point is equivalent to 3 HP. Transfer only available points above each floor.
  const useHp=(amount:number)=>{const n=Math.min(amount,Math.floor((p.hp-3)/3));p.hp-=3*n;return n;};
  const useAttack=(amount:number)=>{const n=Math.min(amount,p.atk-1);p.atk-=n;return n;};
  const fromAttackOrHp=(amount:number)=>{const n=useAttack(amount);return n+useHp(amount-n);};
  switch(monsterTrait(m)){
    case '공격형':p.atk+=useHp(k);break;
    case '명중형':p.hit+=useHp(q);break;
    case '방어형':p.def+=fromAttackOrHp(k);break;
    case '회피형':p.dodge+=fromAttackOrHp(q);break;
    case '체력형':p.hp+=3*useAttack(k);break;
  }
  return p;
}
export const monsterLevel=(base:number,grade:Grade,fixedGrades=false)=>base+(fixedGrades?grade:Math.max(grade,Math.floor(base*grade/10)));
export const stageLevelGap=(base:number)=>Math.max(1,Math.ceil(base/20));
export function stageMonsterLevel(stage:number){
  let base=1;
  for(let n=1;n<stage&&Number.isFinite(base);n++)base+=7*stageLevelGap(base);
  return base;
}
export const monsterTierLabel=(m:Monster)=>m.tier===undefined?grades[m.grade]:m.tier===6?'보스':`${m.tier%2?'상위':'하위'} ${grades[m.grade]}`;
export function createMonster(n:number,j:number,side:'left'|'right'='left',stageBase=stageMonsterLevel(n),fixedGrades=false,sevenTiers=true):Monster{
  let grade:Grade;
  const fixed=n===1&&j===1;
  if(fixed)grade=0;
  else if(j===10)grade=3;
  else if(sevenTiers)grade=j<=3?0:j<=6?1:2;
  else{const roll=dice(100),[a,b]=j<=3?[85,98]:j<=6?[75,95]:[60,90];grade=roll<=a?0:roll<=b?1:2;}
  const name=fixed?monsterNames[0]:monsterNames[dice(monsterNames.length)-1];
  const trait=fixed?'균형형':monsterTraits[name]??'균형형';
  if(sevenTiers){
    const tier=grade===3?6:2*grade+(j!==1&&side==='right'?1:0);
    return {base:stageBase,grade,level:stageBase+tier*stageLevelGap(stageBase),name,trait,tier};
  }
  const base=stageBase+(j===10?1:j===1?0:side==='right'?1:0);
  return {base,grade,level:monsterLevel(base,grade,fixedGrades),name,trait};
}
export function rollStats(l:number){const a=dice(l);return {a,b:dice(l-a)};}
export function createItem(l:number):Item{return {id:crypto.randomUUID(),slot:dice(2)===1?'weapon':'armor',potential:l,...rollStats(l),used:0,locked:false};}
function reward():Rewards{return {gold:0,xp:0,items:[]};}
function pushLog(r:Run,kind:LogKind,message:string,detail?:string,round?:number,attack?:AttackLog,substage?:SubstageSummary){r.log.push({stage:r.stage,step:r.step,kind,message,detail,round,attack,substage});}
export function readAttack(l:LogEntry):AttackLog|undefined{
  if(l.attack)return l.attack;
  const m=l.message.match(/^(.+?) → (.+?) · d20 (\d+) · (빗나감|(?:치명타 )?(\d+) 피해) · HP (\d+) → (\d+)$/);
  if(!m)return undefined;
  return {side:m[1]==='모험가'?'player':'enemy',name:m[1],target:m[2],roll:Number(m[3]),damage:Number(m[5]??0),before:Number(m[6]),after:Number(m[7])};
}
function battleSummary(r:Run,outcome:'victory'|'death'):SubstageSummary{
  const attacks=r.log.flatMap(l=>{
    if(typeof l==='string'||l.stage!==r.stage||l.step!==r.step)return [];
    const a=readAttack(l);return a?[a]:[];
  });
  const player=attacks.filter(a=>a.side==='player'),enemy=attacks.filter(a=>a.side==='enemy');
  const side=(actions:AttackLog[],incoming:AttackLog[],hpEnd:number):SideSummary=>{
    const hits=actions.filter(a=>a.damage>0).length;
    return {attacks:actions.length,hits,misses:actions.length-hits,criticals:actions.filter(a=>a.damage>0&&a.roll===20).length,damage:actions.reduce((sum,a)=>sum+Math.max(0,a.before-a.after),0),hpStart:incoming[0]?.before??hpEnd,hpEnd};
  };
  return {kind:'battle',outcome,monster:r.monster.name,rounds:r.round,complete:player.length===r.round&&enemy.length===r.round-(outcome==='victory'?1:0),player:side(player,enemy,r.hp),enemy:side(enemy,player,r.enemyHp)};
}
function itemLog(r:Run,i:Item,source?:string,extra?:string,substage?:SubstageSummary){pushLog(r,'item',`${source?source+' · ':''}${itemName(i)} Lv.${itemLevel(i)}/${i.potential}`,(i.slot==='weapon'?`ATK ${i.a} · HIT ${i.b}`:`DEF ${i.a} · DODGE ${i.b}`)+(extra?' · '+extra:''),undefined,undefined,substage);}
function routeName(route:Route){return route.kind==='monster'?`${monsterTierLabel(route.monster)} Lv.${route.monster.level} ${route.monster.name}`:route.kind==='spring'?'회복샘':'보물상자';}
function routes(stage:number,step:number,stageBase:number,fixedGrades:boolean,sevenTiers:boolean):Route[]{if(step===10)return [{kind:'monster',monster:createMonster(stage,step,'left',stageBase,fixedGrades,sevenTiers)}];const roll=dice(100);return [{kind:'monster',monster:createMonster(stage,step,'left',stageBase,fixedGrades,sevenTiers)},roll<=10?{kind:'chest'}:roll<=20?{kind:'spring'}:{kind:'monster',monster:createMonster(stage,step,'right',stageBase,fixedGrades,sevenTiers)}];}
function beginBattle(r:Run,m:Monster){r.phase='fight';r.monster=m;r.enemyHp=monsterStats(m).hp;r.actor='player';r.round=1;r.choices=[];pushLog(r,m.grade===3?'danger':'event',`${monsterTierLabel(m)} Lv.${m.level} ${m.name} (${monsterTrait(m)}) 등장`,`적 HP ${r.enemyHp} · 모험가 HP ${r.hp} · 모험가 선공`);}
export function start(s:State){if(s.core.run||s.core.candidate||s.core.result)return;const n=s.core.selected,stageBase=stageMonsterLevel(n),m=createMonster(n,1,'left',stageBase);s.core.run={stage:n,stageBase,fixedGrades:false,sevenTiers:true,step:1,hp:stats(s).hp,phase:'fight',monster:m,enemyHp:monsterStats(m).hp,actor:'player',round:1,choices:[],reward:reward(),log:[]};pushLog(s.core.run,'event',`스테이지 도전 시작`,`Lv.${s.core.level} 모험가 · HP ${s.core.run.hp}`);beginBattle(s.core.run,m);}
export function attack(a:Stats,b:Stats,roll:number){if(roll===1||(roll!==20&&roll+a.hit-b.dodge<=8))return 0;return Math.max(1,a.atk*(roll===20?2:1)-b.def);}
function advance(r:Run){r.phase='choice';r.choices=routes(r.stage,r.step+1,r.stageBase??r.stage,r.fixedGrades===true,r.sevenTiers===true);pushLog(r,'event',`다음 경로 선택`,r.choices.map(routeName).join(' / '));}
export function finish(s:State,reason:Result['reason']){
  const r=s.core.run;if(!r)return;
  const c=s.core,from=c.level,oldHp=r.hp;
  if(reason==='death'&&r.phase!=='outcome')pushLog(r,'danger','모험가 사망','추가 패널티 없음 · 누적 보상 유지',undefined,undefined,battleSummary(r,'death'));
  if(reason==='return')pushLog(r,'event','귀환 선택');
  if(reason==='clear'){c.unlocked=Math.max(c.unlocked,r.stage+1);c.selected=c.unlocked;pushLog(r,'reward',`스테이지 ${r.stage} 공략 완료`,`다음 스테이지 ${r.stage+1} 해금`);}
  c.gold+=r.reward.gold;c.xp+=r.reward.xp;s.items.push(...r.reward.items);
  pushLog(r,'reward',`보상 정산 · +${r.reward.gold} G · +${r.reward.xp} XP · 장비 ${r.reward.items.length}개`);
  while(c.xp>=need(c.level)){c.xp-=need(c.level);c.level++;}
  if(c.level>from)pushLog(r,'reward',`레벨업! Lv.${from} → Lv.${c.level}`,`남은 XP ${c.xp}/${need(c.level)}`);
  pushLog(r,'heal',`마을 복귀 · HP ${oldHp} → ${stats(s).hp}`);
  const result:Result={reason,stage:r.stage,step:r.step,reward:r.reward,from,to:c.level,log:r.log};
  c.result=result;c.history=[structuredClone(result),...(c.history??[])].slice(0,10);c.run=null;
}
// Resolve once, after the final hit has had time to remain on screen.
function settleBattle(s:State,r:Run){
  if(r.phase!=='impact')return;
  if(r.hp===0){
    pushLog(r,'danger','모험가 사망','추가 패널티 없음 · 누적 보상 유지',undefined,undefined,battleSummary(r,'death'));
  }else if(r.enemyHp===0){
    const e=r.monster,bonus=first(s,r.stage,r.step),xp=exp(r.stage,e.level,bonus,r.sevenTiers===true),g1=dice(e.level),g2=dice(e.level),gold=g1+g2,drop=dice(20),threshold=equipmentDropThreshold(e.grade);
    r.reward.gold+=gold;r.reward.xp+=xp;
    pushLog(r,'event',`${e.grade===3?'보스 처치':'전투 승리'} · ${e.name}`,`모험가 HP ${r.hp}/${stats(s).hp}`,undefined,undefined,battleSummary(r,'victory'));
    pushLog(r,'reward',`+${gold} G · +${xp} XP${bonus?' (첫 공략 +10%)':''}`,`골드 2d${e.level}: ${g1} + ${g2} · XP ${baseExperience(r.stage,e.level,r.sevenTiers===true)}${bonus?' + 첫 처치 '+(xp-baseExperience(r.stage,e.level,r.sevenTiers===true)):''}`);
    if(drop>threshold){const i=createItem(e.level);r.reward.items.push(i);itemLog(r,i,`드랍 d20 ${drop}`,`기준 > ${threshold} · 확률 ${equipmentDropChance(e.grade)}%`);}
    else pushLog(r,'reward',`장비 없음 · d20 ${drop}`,`필요 d20 > ${threshold} · 확률 ${equipmentDropChance(e.grade)}%`);
    mark(s,r.stage,r.step,r.step===10);
  }else return;
  r.phase='outcome';
}
export function turn(s:State){
  const r=s.core.run;if(!r||r.phase==='choice')return;
  if(r.phase==='impact'){settleBattle(s,r);return;}
  if(r.phase==='outcome'){if(r.hp===0)finish(s,'death');else if(r.step===10)finish(s,'clear');else advance(r);return;}
  const p=stats(s),m=monsterStats(r.monster),roll=dice(20),player=r.actor==='player',a=player?p:m,b=player?m:p,damage=attack(a,b,roll);
  const before=player?r.enemyHp:r.hp,after=Math.max(0,before-damage),target=player?r.monster.name:'모험가',actor=player?'모험가':r.monster.name;
  const kind:LogKind=damage===0?'miss':roll===20?'critical':player?'player':'enemy';
  const check=roll===1?'자연 1: 자동 빗나감':roll===20?'자연 20: 자동 치명타':`${roll} + HIT ${a.hit} − DODGE ${b.dodge} = ${roll+a.hit-b.dodge} (명중 기준 > 8)`;
  const formula=damage===0?'피해 0':`피해 max(1, ${a.atk}${roll===20?' × 2':''} − DEF ${b.def}) = ${damage}`;
  pushLog(r,kind,`${actor} → ${target} · d20 ${roll} · ${damage===0?'빗나감':(roll===20?'치명타 ':'')+damage+' 피해'} · HP ${before} → ${after}`,`${check} · ${formula}`,r.round,{side:player?'player':'enemy',name:actor,target,roll,damage,before,after});
  if(player){
    r.enemyHp=after;
    if(r.enemyHp===0){r.phase='impact';return;}
    r.actor='enemy';
  }else{
    r.hp=after;if(r.hp===0){r.phase='impact';return;}r.actor='player';r.round++;
  }
}
export function chestLevel(r:Run,step:number){
  const base=r.stageBase??r.stage;
  const grade:Grade=step<=3?0:step<=6?1:2;
  return r.sevenTiers===true?base+(2*grade+1)*stageLevelGap(base):monsterLevel(base+1,grade,r.fixedGrades===true);
}
export function choose(s:State,index:number){
  const r=s.core.run;if(!r||r.phase!=='choice')return;const route=r.choices[index];if(!route)return;
  r.step++;
  if(route.kind==='monster'){beginBattle(r,route.monster);return;}
  if(route.kind==='spring'){
    const before=r.hp,max=stats(s).hp,amount=Math.max(1,Math.floor(max/2));r.hp=Math.min(max,before+amount);
    pushLog(r,'heal',`회복샘 · HP +${r.hp-before} (${before} → ${r.hp}/${max})`,`최대 HP의 50% · 회복 가능량 ${amount} · 첫 공략 XP 유지`,undefined,undefined,{kind:'spring',hpStart:before,hpEnd:r.hp,gold:0,items:0});
  }else{
    const level=chestLevel(r,r.step),rolls=Array.from({length:4},()=>dice(level)),gold=rolls.reduce((a,b)=>a+b,0),i=createItem(level);
    r.reward.gold+=gold;r.reward.items.push(i);
    pushLog(r,'reward',`보물상자 · +${gold} G`,`4d${level}: ${rolls.join(' + ')} · 첫 공략 XP 유지`,undefined,undefined,{kind:'chest',hpStart:r.hp,hpEnd:r.hp,gold,items:1});
    itemLog(r,i,'보물상자','장비 확정 획득 · 첫 공략 XP 유지');
  }
  advance(r);
}
export function reroll(s:State,id:string){const c=s.core,i=s.items.find(x=>x.id===id);if(c.run||c.result||c.candidate||!i||i.used>=10||c.gold<cost(i))return;c.gold-=cost(i);i.used++;c.candidate={itemId:id,...rollStats(i.potential)};}
export function resolveRoll(s:State,accept:boolean){const c=s.core;if(!c.candidate)return;const i=s.items.find(x=>x.id===c.candidate!.itemId);if(i&&accept){i.a=c.candidate.a;i.b=c.candidate.b;}c.candidate=null;}
export function equip(s:State,id:string){const i=s.items.find(x=>x.id===id);if(!i||s.core.run||s.core.candidate)return;s.core[i.slot]=s.core[i.slot]===id?null:id;}
export function sell(s:State,ids:string[]){if(s.core.run||s.core.candidate)return;const sold=s.items.filter(i=>ids.includes(i.id)&&!i.locked&&i.id!==s.core.weapon&&i.id!==s.core.armor);s.core.gold+=sold.reduce((sum,i)=>sum+sellPrice(i),0);s.items=s.items.filter(i=>!sold.includes(i));}
