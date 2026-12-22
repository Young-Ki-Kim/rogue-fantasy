import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from './game.ts';
test('experience curves and level 1 floor',()=>{assert.equal(g.need(1),30);assert.equal(g.need(2),66);assert.equal(g.need(3),108);assert.equal(g.need(4),160);assert.equal(g.exp(10,10,true),200);assert.equal(g.exp(10,10,false),190)});
test('first fight and boss bounds',()=>{for(let i=0;i<100;i++){assert.deepEqual(g.createMonster(1,1),{base:1,level:1,grade:0,name:'슬라임',trait:'균형형'});assert.deepEqual([1,2,3,4,5,10,20].map(g.stageMonsterLevel),[1,6,11,16,23,102,1480]);assert.equal(g.createMonster(10,1).base,102);assert.equal(g.createMonster(10,1,'right').base,102);for(let step=2;step<=9;step++){assert.equal(g.createMonster(10,step,'left').base,102);assert.equal(g.createMonster(10,step,'right').base,103);assert.ok(g.monsterNames.includes(g.createMonster(10,step).name))}assert.equal(g.createMonster(10,10).grade,3);assert.equal(g.createMonster(10,10).base,103);assert.equal(g.createMonster(10,10).level,133)}});
test('natural die and damage rules',()=>{const p={atk:5,hit:1,def:3,dodge:1,hp:10};assert.equal(g.attack(p,p,1),0);assert.equal(g.attack(p,p,8),0);assert.equal(g.attack(p,p,9),2);assert.equal(g.attack(p,p,20),7);assert.equal(g.attack({...p,atk:1},p,9),1)});
test('reroll rejection spends one attempt and gold, cap 10',()=>{const s=g.fresh();const i=g.createItem(20);s.items.push(i);s.core.gold=2000;const old=[i.a,i.b];for(let j=1;j<=10;j++){g.reroll(s,i.id);assert.equal(i.used,j);assert.ok(s.core.candidate);g.resolveRoll(s,false);assert.deepEqual([i.a,i.b],old)}assert.equal(s.core.gold,900);g.reroll(s,i.id);assert.equal(s.core.candidate,null)});
test('reward settlement only once and first flag',()=>{const s=g.fresh();g.start(s);const r=s.core.run!;r.reward.xp=35;r.reward.gold=10;g.finish(s,'death');assert.equal(s.core.level,2);assert.equal(s.core.xp,5);assert.equal(s.core.gold,10);g.finish(s,'death');assert.equal(s.core.gold,10);assert.equal(g.first(s,1,1),true)});
test('special path does not earn first flag',()=>{const s=g.fresh();g.start(s);const r=s.core.run!;r.phase='choice';r.choices=[{kind:'spring'}];g.choose(s,0);assert.equal(r.step,2);assert.equal(g.first(s,1,2),true);assert.equal(r.reward.xp,0)});
test('equipped and locked gear cannot be sold',()=>{const s=g.fresh();const a=g.createItem(2),b=g.createItem(2),c=g.createItem(2);s.items=[a,b,c];g.equip(s,a.id);b.locked=true;g.sell(s,[a.id,b.id,c.id]);assert.equal(s.items.length,2);assert.equal(s.core.gold,g.sellPrice(c))});
test('first victory grants bonus once and boss unlock follows the result phase',()=>{const original=Math.random;Math.random=()=>.999;try{const s=g.fresh();g.start(s);s.core.run!.enemyHp=1;g.turn(s);assert.equal(s.core.run!.phase,'impact');assert.equal(s.core.run!.reward.xp,0);g.turn(s);assert.equal(s.core.run!.phase,'outcome');assert.equal(s.core.run!.reward.xp,11);assert.equal(g.first(s,1,1),false);g.turn(s);assert.equal(s.core.run!.phase,'choice');g.finish(s,'return');s.core.result=null;g.start(s);s.core.run!.enemyHp=1;g.turn(s);g.turn(s);assert.equal(s.core.run!.reward.xp,10);g.turn(s);const r=s.core.run!;r.step=9;r.choices=[{kind:'monster',monster:g.createMonster(1,10)}];g.choose(s,0);r.enemyHp=1;g.turn(s);assert.equal(r.phase,'impact');g.turn(s);assert.equal(r.phase,'outcome');g.turn(s);assert.equal(s.core.run,null);assert.equal(s.core.unlocked,2);assert.equal(s.core.selected,2);assert.equal(s.core.result!.reason,'clear');assert.equal(g.stageRecord(s,1)!.cleared,true)}finally{Math.random=original}});
test('accept reroll applies options and keeps potential',()=>{const s=g.fresh(),i=g.createItem(30);s.items.push(i);s.core.gold=30;g.reroll(s,i.id);const candidate=s.core.candidate!;g.resolveRoll(s,true);assert.equal(i.a,candidate.a);assert.equal(i.b,candidate.b);assert.equal(i.potential,30);assert.equal(i.used,1);assert.equal(s.core.gold,0)});

test('monster traits preserve the stat budget, floors and hit/dodge caps',()=>{
  const baseline={atk:10,hit:10,def:0,dodge:10,hp:36};
  const types:g.MonsterTrait[]=['공격형','명중형','방어형','회피형','체력형','균형형'];
  const expected=[{atk:12,hit:10,def:0,dodge:10,hp:30},{atk:10,hit:12,def:0,dodge:10,hp:30},{atk:8,hit:10,def:2,dodge:10,hp:36},{atk:8,hit:10,def:0,dodge:12,hp:36},{atk:8,hit:10,def:0,dodge:10,hp:42},baseline];
  const m:g.Monster={base:10,level:10,grade:0,name:'오크'};
  assert.deepEqual(g.monsterStats(m),baseline);
  types.forEach((trait,i)=>assert.deepEqual(g.monsterStats({...m,trait}),expected[i]));
  for(let l=1;l<=100;l++)for(const trait of types){
    const p=g.monsterStats({...m,level:l,trait});
    assert.equal(p.atk+p.hit+p.def+p.dodge+p.hp/3,4*l+2);
    assert.ok(p.atk>=1&&p.hit>=1&&p.dodge>=1&&p.def>=0&&p.hp>=3);
    assert.ok(p.hit-l<=3&&p.dodge-l<=3);
  }
  assert.deepEqual(g.monsterStats({...m,base:1,level:1,trait:'방어형'}),{atk:1,hit:1,def:1,dodge:1,hp:6});
  assert.deepEqual(g.monsterStats(g.createMonster(1,1)),{atk:1,hit:1,def:0,dodge:1,hp:9});
});

test('equipment drop probabilities and d20 thresholds by grade',()=>{
  const grades:g.Grade[]=[0,1,2,3];
  assert.deepEqual(grades.map(g.equipmentDropChance),[20,30,40,50]);
  assert.deepEqual(grades.map(g.equipmentDropThreshold),[16,14,12,10]);
  for(const grade of grades){const rolls=Array.from({length:20},(_,i)=>i+1);assert.equal(rolls.filter(roll=>roll>g.equipmentDropThreshold(grade)).length*5,g.equipmentDropChance(grade));}
});

test('new runs use previous boss plus one while legacy runs keep their base and grade rules',()=>{
  const s=g.fresh();s.core.selected=10;s.core.unlocked=10;g.start(s);const r=s.core.run!;
  assert.equal(r.stageBase,102);assert.equal(r.fixedGrades,false);assert.equal(r.monster.base,102);
  const boss=()=>{r.step=9;r.phase='outcome';g.turn(s);const route=r.choices[0];assert.equal(route.kind,'monster');if(route.kind!=='monster')throw Error('expected boss');return route.monster;};
  assert.equal(boss().level,133);
  r.stageBase=46;r.fixedGrades=true;assert.equal(boss().level,50);
  r.stageBase=37;delete r.fixedGrades;assert.equal(boss().level,49);
  delete r.stageBase;assert.equal(boss().level,14);
});
test('each new stage starts one level above the preceding boss',()=>{
  for(let n=1;n<=100;n++)assert.equal(g.stageMonsterLevel(n+1),g.createMonster(n,10).level+1);
});
