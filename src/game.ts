export type Slot='weapon'|'armor';
export type Grade=0|1|2|3;
export type Stats={atk:number;hit:number;def:number;dodge:number;hp:number};
export type Item={id:string;slot:Slot;potential:number;a:number;b:number;used:number;locked:boolean};
export type Monster={base:number;level:number;grade:Grade;name:string};
export type Route={kind:'monster';monster:Monster}|{kind:'chest'|'spring'};
export type Rewards={gold:number;xp:number;items:Item[]};
export type Run={stage:number;step:number;hp:number;phase:'fight'|'choice';monster:Monster;enemyHp:number;actor:'player'|'enemy';round:number;choices:Route[];reward:Rewards;log:string[]};
export type Result={reason:'death'|'return'|'clear';stage:number;step:number;reward:Rewards;from:number;to:number};
export type Stage={stage:number;mask:number;cleared:boolean};
export type Core={id:1;revision:number;level:number;xp:number;gold:number;weapon:string|null;armor:string|null;unlocked:number;selected:number;speed:1|2|4;run:Run|null;candidate:{itemId:string;a:number;b:number}|null;result:Result|null};
export type State={core:Core;items:Item[];stages:Stage[]};
export const grades=['일반','엘리트','네임드','보스'];
const names=['슬라임','고블린','늑대','스켈레톤','오크','트롤','망령','가고일','와이번','미노타우로스','암흑 기사','리치','바실리스크','키메라','골렘','그리핀'];
export const dice=(n:number)=>n>0?Math.floor(Math.random()*n)+1:0;
export const need=(l:number)=>Math.max(10*l*l,3*l*(l+9));
export const exp=(stage:number,level:number,first:boolean)=>level*(stage+9+(first?1:0));
export const itemLevel=(i:{a:number;b:number})=>i.a+i.b;
export const itemName=(i:Item)=>i.slot==='weapon'?'모험가의 검':'모험가의 갑옷';
export const cost=(i:Item)=>i.potential*(i.used+1);
export const sellPrice=(i:Item)=>2*itemLevel(i);
export const fresh=():State=>({core:{id:1,revision:0,level:1,xp:0,gold:0,weapon:null,armor:null,unlocked:1,selected:1,speed:1,run:null,candidate:null,result:null},items:[],stages:[]});
export const stageRecord=(s:State,n:number)=>s.stages.find(x=>x.stage===n);
export const first=(s:State,n:number,j:number)=>!((stageRecord(s,n)?.mask??0)&(1<<(j-1)));
function mark(s:State,n:number,j:number,clear=false){let x=stageRecord(s,n);if(!x){x={stage:n,mask:0,cleared:false};s.stages.push(x)}x.mask|=1<<(j-1);x.cleared||=clear;}
export function stats(s:State):Stats{const w=s.items.find(i=>i.id===s.core.weapon),a=s.items.find(i=>i.id===s.core.armor),l=s.core.level;return {atk:l+(w?.a??0),hit:l+(w?.b??0),def:a?.a??0,dodge:l+(a?.b??0),hp:(l+2)*3};}
export function monsterStats(m:Monster):Stats{return {atk:m.level,hit:m.level,def:0,dodge:m.level,hp:(m.level+2)*3};}
export function createMonster(n:number,j:number):Monster{let grade:Grade; if(n===1&&j===1)grade=0;else if(j===10)grade=3;else{const roll=dice(100),[a,b]=j<=3?[85,98]:j<=6?[75,95]:[60,90];grade=roll<=a?0:roll<=b?1:2;}const base=n+(j===1?0:j===10?1:dice(100)<=(j<=3?20:j<=6?50:80)?1:0);return {base,grade,level:base+Math.max(grade,Math.floor(base*grade/10)),name:names[(base-1)%names.length]};}
export function rollStats(l:number){const a=dice(l);return {a,b:dice(l-a)};}
export function createItem(l:number):Item{return {id:crypto.randomUUID(),slot:dice(2)===1?'weapon':'armor',potential:l,...rollStats(l),used:0,locked:false};}
function reward():Rewards{return {gold:0,xp:0,items:[]};}
function pushLog(r:Run,msg:string){r.log=[...r.log.slice(-59),msg];}
function routes(stage:number,step:number):Route[]{if(step===10)return [{kind:'monster',monster:createMonster(stage,step)}];const roll=dice(100);return [{kind:'monster',monster:createMonster(stage,step)},roll<=10?{kind:'chest'}:roll<=20?{kind:'spring'}:{kind:'monster',monster:createMonster(stage,step)}];}
function beginBattle(r:Run,m:Monster){r.phase='fight';r.monster=m;r.enemyHp=monsterStats(m).hp;r.actor='player';r.round=1;r.choices=[];pushLog(r,`${r.stage}-${r.step} · Lv.${m.level} ${m.name} 등장`);}
export function start(s:State){if(s.core.run||s.core.candidate||s.core.result)return;const n=s.core.selected,m=createMonster(n,1);s.core.run={stage:n,step:1,hp:stats(s).hp,phase:'fight',monster:m,enemyHp:monsterStats(m).hp,actor:'player',round:1,choices:[],reward:reward(),log:[]};beginBattle(s.core.run,m);}
export function attack(a:Stats,b:Stats,roll:number){if(roll===1||(roll!==20&&roll+a.hit-b.dodge<=8))return 0;return Math.max(1,a.atk*(roll===20?2:1)-b.def);}
function advance(r:Run){r.phase='choice';r.choices=routes(r.stage,r.step+1);}
export function finish(s:State,reason:Result['reason']){const r=s.core.run;if(!r)return;const c=s.core,from=c.level;c.gold+=r.reward.gold;c.xp+=r.reward.xp;s.items.push(...r.reward.items);while(c.xp>=need(c.level)){c.xp-=need(c.level);c.level++;}if(reason==='clear'){c.unlocked=Math.max(c.unlocked,r.stage+1);c.selected=c.unlocked;}c.result={reason,stage:r.stage,step:r.step,reward:r.reward,from,to:c.level};c.run=null;}
export function turn(s:State){const r=s.core.run;if(!r||r.phase!=='fight')return;const p=stats(s),m=monsterStats(r.monster),roll=dice(20),player=r.actor==='player',damage=attack(player?p:m,player?m:p,roll);pushLog(r,`${r.round}턴 · ${player?'모험가':r.monster.name} · d20 ${roll} · ${damage===0?'빗나감':(roll===20?'치명타 ':'')+damage+' 피해'}`);if(player){r.enemyHp=Math.max(0,r.enemyHp-damage);if(r.enemyHp===0){const e=r.monster,bonus=first(s,r.stage,r.step),xp=exp(r.stage,e.level,bonus);r.reward.gold+=dice(e.level)+dice(e.level);r.reward.xp+=xp;if(dice(20)>19-e.grade)r.reward.items.push(createItem(e.level));mark(s,r.stage,r.step,r.step===10);pushLog(r,`승리 · ${xp} XP${bonus?' (첫 공략 +10%)':''}`);if(r.step===10)finish(s,'clear');else advance(r);return;}r.actor='enemy';}else{r.hp=Math.max(0,r.hp-damage);if(r.hp===0){finish(s,'death');return;}r.actor='player';r.round++;}}
export function choose(s:State,index:number){const r=s.core.run;if(!r||r.phase!=='choice')return;const route=r.choices[index];if(!route)return;r.step++;if(route.kind==='monster'){beginBattle(r,route.monster);return;}if(route.kind==='spring'){r.hp=Math.min(stats(s).hp,r.hp+Math.max(1,Math.floor(stats(s).hp/2)));pushLog(r,'회복샘 · HP 회복');}else{if(dice(2)===1){const g=dice(r.stage)+dice(r.stage)+dice(r.stage)+dice(r.stage);r.reward.gold+=g;pushLog(r,`보물상자 · ${g} G`);}else{r.reward.items.push(createItem(r.stage));pushLog(r,'보물상자 · 장비 획득');}}advance(r);}
export function reroll(s:State,id:string){const c=s.core,i=s.items.find(x=>x.id===id);if(c.run||c.result||c.candidate||!i||i.used>=10||c.gold<cost(i))return;c.gold-=cost(i);i.used++;c.candidate={itemId:id,...rollStats(i.potential)};}
export function resolveRoll(s:State,accept:boolean){const c=s.core;if(!c.candidate)return;const i=s.items.find(x=>x.id===c.candidate!.itemId);if(i&&accept){i.a=c.candidate.a;i.b=c.candidate.b;}c.candidate=null;}
export function equip(s:State,id:string){const i=s.items.find(x=>x.id===id);if(!i||s.core.run||s.core.candidate)return;s.core[i.slot]=s.core[i.slot]===id?null:id;}
export function sell(s:State,ids:string[]){if(s.core.run||s.core.candidate)return;const sold=s.items.filter(i=>ids.includes(i.id)&&!i.locked&&i.id!==s.core.weapon&&i.id!==s.core.armor);s.core.gold+=sold.reduce((sum,i)=>sum+sellPrice(i),0);s.items=s.items.filter(i=>!sold.includes(i));}
