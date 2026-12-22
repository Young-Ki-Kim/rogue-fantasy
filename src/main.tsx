import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import * as G from './game.ts';
import type {State,Item,Slot,Route,Stats} from './game.ts';
import {load,save,backup,readBackup} from './db.ts';
import './style.css';
const fmt=(n:number)=>n.toLocaleString('ko-KR');
const slotName=(s:Slot)=>s==='weapon'?'무기':'방어구';
const labels=(s:Slot)=>s==='weapon'?['ATK','HIT']:['DEF','DODGE'];
function Meter({name,value,max,blue=false}:{name:string;value:number;max:number;blue?:boolean}){return <div className="meter"><div><span>{name}</span><b>{fmt(value)} / {fmt(max)}</b></div><div className="track"><i className={blue?'blue':''} style={{width:`${Math.max(0,Math.min(100,value/max*100))}%`}}/></div></div>}
function StatsView({p}:{p:Stats}){return <dl className="stats">{(['atk','hit','def','dodge'] as const).map(k=><div key={k}><dt>{k.toUpperCase()}</dt><dd>{fmt(p[k])}</dd></div>)}</dl>}
// Same original sprite for each species; rank affects the card frame, not the art.
function Sprite({name,grade}:{name:string;grade?:G.Grade}){
  const index=name==='모험가'?16:name==='보물상자'?17:name==='회복샘'?18:G.monsterNames.indexOf(name);
  if(index<0)return null;
  return <span className={'sprite-frame'+(grade!==undefined?' g'+grade:'')} title={name} role="img" aria-label={name}><span className="sprite-art" style={{backgroundPosition:`${(index%5)*25}% ${Math.floor(index/5)*100/3}%`}}/></span>;
}
const attackInfo=G.readAttack;
type JournalRow={l:G.AdventureLog;index:number;victory?:{title:string;reward:G.LogEntry;drop:G.LogEntry;summary?:string;substage?:G.SubstageSummary;first:boolean;gold:number;xp:number}};
function journalRows(log:G.AdventureLog[]):JournalRow[]{
  const rows:JournalRow[]=[];
  for(let i=0;i<log.length;i++){
    const l=log[i],reward=log[i+1],drop=log[i+2];
    // One victory card combines the result, reward, and drop logs without deleting any stored data.
    if(typeof l==='object'&&l.kind==='event'&&/^(전투 승리|보스 처치) · /.test(l.message)&&typeof reward==='object'&&typeof drop==='object'&&reward.stage===l.stage&&reward.step===l.step&&drop.stage===l.stage&&drop.step===l.step){
      const values=reward.message.match(/^\+(\d+) G · \+(\d+) XP(?: \(첫 공략 \+10%\))?$/);
      if(values&&(/장비 없음/.test(drop.message)||drop.kind==='item')){
        rows.push({l,index:i,victory:{title:l.message.replace('전투 승리 · ','').replace('보스 처치 · ','')+(l.message.startsWith('보스')?' 보스 처치':' 처치'),reward,drop,summary:l.detail,substage:l.substage,first:reward.message.includes('첫 공략'),gold:Number(values[1]),xp:Number(values[2])}});i+=2;continue;
      }
    }
    rows.push({l,index:i});
  }
  return rows;
}
function conciseMessage(l:G.LogEntry){
  return l.message
    .replace(/^장비 없음(?: · d20 \d+)?$/,'장비 드랍 실패')
    .replace(/^드랍 d20 \d+ · /,'장비 획득 · ')
    .replace(/^장비 드랍 d20 \d+ · 실패$/,'장비 드랍 실패')
    .replace(/^장비 드랍 d20 \d+ · 성공$/,'장비 드랍 성공')
    .replace(/^다음 경로 선택(?: 대기)?$/,'다음 구간 선택 대기')
    .replace(/^스테이지 도전 시작$/,'모험 시작')
    .replace(/^귀환 선택$/,'마을 귀환');
}
function diceDetail(l:G.LogEntry){
  const dice=l.message.match(/(?:d20)\s*(\d+)/);
  const condition=l.detail?.match(/(?:기준|필요 d20|d20)\s*>\s*(\d+)/);
  if(!dice)return l.detail;
  const roll=Number(dice[1]);
  if(!condition)return `주사위 ${roll}/20${l.detail?' · '+l.detail:''}`;
  const need=Number(condition[1])+1;
  const remainder=l.detail?.replace(/(?:기준|필요 d20|d20)\s*>\s*\d+\s*·?\s*/,'').trim();
  return `장비 판정: 주사위 ${roll}/20 · 성공 ${need===20?'20':need+'~20'}${remainder?' · '+remainder:''}`;
}
function SubstageStats({summary,full=false}:{summary:G.SubstageSummary;full?:boolean}){
  if(summary.kind!=='battle')return <div className="substage-special"><span>전투 없음</span><span>HP {fmt(summary.hpStart)} → {fmt(summary.hpEnd)}</span></div>;
  const {player:p,enemy:e}=summary;
  const rate=(x:G.SideSummary)=>x.attacks?`${Math.round(x.hits/x.attacks*100)}%`:'—';
  const metrics:[string,string,string][]=[
    ['공격',fmt(p.attacks)+'회',fmt(e.attacks)+'회'],
    ['명중',fmt(p.hits)+'회',fmt(e.hits)+'회'],
    ['빗나감',fmt(p.misses)+'회',fmt(e.misses)+'회'],
    ['명중률',rate(p),rate(e)],
    ['치명타',fmt(p.criticals)+'회',fmt(e.criticals)+'회'],
    ['가한 피해',fmt(p.damage),fmt(e.damage)],
    ['HP 변화',fmt(p.hpStart)+' → '+fmt(p.hpEnd),fmt(e.hpStart)+' → '+fmt(e.hpEnd)]
  ];
  return <div className={'substage-stats'+(full?' is-full':'')}><div className="substage-title"><b>전투 통계</b><span>{fmt(summary.rounds)} 라운드</span></div>
    {!summary.complete&&<p className="muted">이전 로그 일부 누락 · 남은 기록 기준</p>}
    <table className="substage-table"><thead><tr><th scope="col">항목</th><th scope="col">모험가</th><th scope="col">{summary.monster}</th></tr></thead><tbody>{metrics.map(([label,pv,ev])=><tr key={label}><th scope="row">{label}</th><td>{pv}</td><td>{ev}</td></tr>)}</tbody></table><div className="substage-mini"><span>명중률 <b>{rate(p)}</b></span><span>치명타 <b>{fmt(p.criticals)}회</b></span><span>가한 피해 <b>{fmt(p.damage)}</b></span><span>받은 피해 <b>{fmt(e.damage)}</b></span><span className="substage-hp">모험가 HP <b>{fmt(p.hpStart)} → {fmt(p.hpEnd)}</b></span></div>
  </div>;
}
function VictoryCard({v,detail,full}:{v:NonNullable<JournalRow['victory']>;detail:boolean;full:boolean}){
  const hasItem=v.drop.kind==='item';
  const item=v.drop.message.replace(/^드랍 d20 \d+ · /,'').replace(/^장비 획득 · /,'');
  return <div className="victory-log"><div className="victory-title"><span className="victory-mark">✓</span><b>{v.title}</b><span className="victory-status">승리</span></div>
    <div className="victory-rewards"><span><small>골드</small><strong>+{fmt(v.gold)} G</strong></span><span><small>경험치{v.first&&<em> · 첫 공략 +10%</em>}</small><strong>+{fmt(v.xp)} XP</strong></span></div>
    <div className={'victory-drop '+(hasItem?'log-item':'muted')}>{hasItem?'장비 획득 · '+item:'장비 드랍 실패'}</div>
    {v.substage&&<SubstageStats summary={v.substage} full={full}/>}{detail&&<div className="log-detail">{v.summary&&<small>{v.summary}</small>}{v.reward.detail&&<small>{v.reward.detail.replace('골드 2d','골드 주사위 2d')}</small>}{diceDetail(v.drop)&&<small>{diceDetail(v.drop)}</small>}</div>}
  </div>;
}
function LogList({log,detail=false,group=false,follow=false,filter='all'}:{log:G.AdventureLog[];detail?:boolean;group?:boolean;follow?:boolean;filter?:string}){
  const box=useRef<HTMLDivElement>(null),[paused,setPaused]=useState(false),scrollState=useRef({height:0,top:0,count:0});
  const rows=journalRows(log).filter(row=>{
    const l=row.l;
    if(!group&&typeof l==='object'&&/^다음 경로 선택(?: 대기)?$/.test(l.message))return false;
    if(filter==='all')return true;
    if(row.victory)return filter==='reward'||filter==='event';
    return typeof l==='object'&&(filter==='attack'?['player','enemy','critical','miss'].includes(l.kind):filter==='reward'?['reward','item'].includes(l.kind):['event','heal','danger'].includes(l.kind));
  });
  React.useLayoutEffect(()=>{const el=box.current;if(!el)return;const old=scrollState.current;if(follow){if(!paused)el.scrollTop=0;else if(log.length>old.count)el.scrollTop=old.top+Math.max(0,el.scrollHeight-old.height);}scrollState.current={height:el.scrollHeight,top:el.scrollTop,count:log.length};},[log,follow,paused]);
  const visible=rows.slice().reverse();
  return <><div className={'logs '+(group?'full-logs':'compact-logs')} ref={box} onScroll={()=>{if(box.current){const el=box.current;scrollState.current={height:el.scrollHeight,top:el.scrollTop,count:log.length};if(follow)setPaused(el.scrollTop>12)}}} tabIndex={0} aria-label="모험 기록 최신순">
    {visible.length===0&&<p className="muted">해당 기록 없음</p>}
    {visible.map(({l,index,victory},i)=>{
      const prev=visible[i-1]?.l;
      if(typeof l==='string')return <p className="log-entry" key={index}>{detail?l:l.replace(/\s*·\s*d20\s*\d+\s*·\s*/g,' · ')}</p>;
      const a=attackInfo(l),newStage=typeof prev!=='object'||prev.stage!==l.stage||prev.step!==l.step;
      const newRound=l.round!==undefined&&(newStage||typeof prev!=='object'||prev.round!==l.round);
      return <React.Fragment key={index}>
      {newStage&&(group||i>0)&&<h3 className="log-group">스테이지 {l.stage}-{l.step}</h3>}
      {newRound&&<div className="round-separator"><span>라운드 {l.round}</span></div>}
      {victory?<VictoryCard v={victory} detail={detail} full={group}/>:a?<div className={'log-entry log-attack log-'+l.kind+' attack-'+a.side}><div className="attack-line"><b>{a.name}</b><strong>{a.damage===0?'빗나감':(l.kind==='critical'?'치명타 · ':'')+fmt(a.damage)+' 피해'}</strong></div>{a.damage>0&&<small className="hp-change">{a.target} HP {fmt(a.before)} → {fmt(a.after)}</small>}{detail&&<div className="log-detail"><small>공격 주사위 {a.roll}/20</small>{l.detail&&<small>{l.detail}</small>}</div>}</div>:<div className={'log-entry log-'+l.kind+' event-entry'}><div>{l.substage?.kind==='spring'?`회복샘 · HP +${fmt(l.substage.hpEnd-l.substage.hpStart)}`:conciseMessage(l)}</div>{l.substage&&<SubstageStats summary={l.substage} full={group}/>} {detail&&<small>{diceDetail(l)}</small>}</div>}
      </React.Fragment>;
    })}
  </div>{follow&&paused&&<button className="log-resume secondary" onClick={()=>{setPaused(false);if(box.current)box.current.scrollTop=0}}>↑ 최신 기록으로</button>}</>;
}
function AdventureJournal({log,history,onClose,live=false}:{log?:G.AdventureLog[];history?:G.Result[];onClose:()=>void;live?:boolean}){
  const [filter,setFilter]=useState('all'),[detail,setDetail]=useState(false),[selectedRun,setSelectedRun]=useState(0);
  const entries=log??history?.[selectedRun]?.log??[];
  const reasons={death:'사망',return:'귀환',clear:'공략 완료'};
  return <div className="overlay log-overlay"><section className="dialog journal-dialog" role="dialog" aria-modal="true" aria-label="전체 모험 기록"><div className="section-title"><h2>모험 기록</h2><button className="secondary" onClick={onClose}>닫기</button></div>
  {!log&&history&&history.length>0&&<select aria-label="이전 모험 선택" value={selectedRun} onChange={e=>setSelectedRun(Number(e.target.value))}>{history.map((r,i)=><option value={i} key={i}>{i===0?'최근 · ':''}{r.stage}-{r.step} · {reasons[r.reason]} · {r.reward.xp} XP</option>)}</select>}
  <div className="journal-controls"><div className="journal-filters">{[['all','전체'],['attack','공격'],['reward','보상'],['event','이벤트']].map(([v,t])=><button key={v} className={v===filter?'active':''} onClick={()=>setFilter(v)}>{t}</button>)}</div><label><input type="checkbox" checked={detail} onChange={e=>setDetail(e.target.checked)}/> 주사위 · 상세 판정</label></div>
  <LogList key={selectedRun+'-'+filter} log={entries} filter={filter} detail={detail} group follow={live}/></section></div>;
}
function App(){const [s,setS]=useState<State|null>(null),ref=useRef<State|null>(null),busy=useRef(false);const [saving,setSaving]=useState(false),[error,setError]=useState(''),[view,setView]=useState<'town'|'inventory'|'settings'>('town'),[filter,setFilter]=useState('all'),[sort,setSort]=useState('current'),[selected,setSelected]=useState<string[]>([]);const file=useRef<HTMLInputElement>(null);const [journal,setJournal]=useState<'run'|'result'|'history'|null>(null);
useEffect(()=>{load().then(x=>{ref.current=x;setS(x)}).catch(e=>setError(String(e)))},[]);
async function change(fn:(x:State)=>void){if(busy.current||!ref.current||error)return;busy.current=true;setSaving(true);const old=ref.current,next=structuredClone(old);try{fn(next);await save(old,next);ref.current=next;setS(next);}catch(e){setError(String(e));}finally{busy.current=false;setSaving(false);}}
const c=s?.core,r=c?.run;
useEffect(()=>{if(!r||r.phase==='choice'||saving||error)return;const delay=r.phase==='fight'?1500/(c?.speed??1):1500;const t=window.setTimeout(()=>void change(G.turn),delay);return ()=>clearTimeout(t)},[s,saving,error]);
if(!s||!c)return <main className="shell"><h1>로그 판타지</h1><p>{error||'저장된 모험을 불러오는 중…'}</p></main>;
const p=G.stats(s),can=(!r&&!c.candidate&&!c.result&&!saving&&!error),items=s.items;
const outcomeLog=r?.phase==='outcome'?r.log.slice().reverse().find((l):l is G.LogEntry=>typeof l!=='string'&&l.stage===r.stage&&l.step===r.step&&l.substage?.kind==='battle'):undefined;
const candidate=c.candidate,ci=candidate?items.find(i=>i.id===candidate.itemId):null;
function rerollButton(i:Item){return <button className="secondary" disabled={!can||i.used>=10||c!.gold<G.cost(i)} onClick={()=>void change(x=>G.reroll(x,i.id))}>🎲 재분배 {10-i.used}/10 <small>{i.used<10?`${fmt(G.cost(i))} G`:'소진'}</small></button>}
function equipment(slot:Slot){const i=items.find(x=>x.id===c![slot]);return <article className="equipment town-equipment"><span className="kicker">{slot==='weapon'?'⚔':'⬡'} {slotName(slot)}</span>{i?<><h3>{G.itemName(i)}</h3><p className="level">Lv. {fmt(G.itemLevel(i))} <span>/ {fmt(i.potential)}</span></p><dl className="itemstats"><div><dt>{labels(slot)[0]}</dt><dd>{fmt(i.a)}</dd></div><div><dt>{labels(slot)[1]}</dt><dd>{fmt(i.b)}</dd></div></dl>{rerollButton(i)}</>:<div className="empty">착용 장비 없음</div>}</article>}
function routeCard(route:Route,i:number){const next=r!.step+1;return <button className="route" key={i} disabled={saving||!!error} onClick={()=>void change(x=>G.choose(x,i))}>{route.kind==='monster'?<><div className="route-identity"><Sprite name={route.monster.name} grade={route.monster.grade}/><div><span className={`grade g${route.monster.grade}`}>{G.monsterTierLabel(route.monster)}{route.monster.tier===undefined?` · 기본 Lv.${fmt(route.monster.base)}`:` · ${route.monster.tier+1}/7단계`}</span><h3 className={`g${route.monster.grade}`}>Lv.{fmt(route.monster.level)} {route.monster.name}</h3><span className="monster-trait">{G.monsterTrait(route.monster)}</span></div></div><StatsView p={G.monsterStats(route.monster)}/><p>HP {fmt(G.monsterStats(route.monster).hp)}</p><hr/><div className="route-rewards"><span>골드 <b>2–{fmt(route.monster.level*2)} G</b></span><span>경험치 <b>{fmt(G.exp(r!.stage,route.monster.level,G.first(s!,r!.stage,next),r!.sevenTiers===true))} XP</b></span><span>장비 획득 확률 <b>{G.equipmentDropChance(route.monster.grade)}%</b></span></div></>:<><div className="route-identity"><Sprite name={route.kind==='spring'?'회복샘':'보물상자'}/><div><span className="kicker">특수 경로</span><h3>{route.kind==='spring'?'회복샘':'보물상자'}</h3></div></div><p>{route.kind==='spring'?'최대 HP의 50% 회복':`골드 4–${fmt(G.chestLevel(r!,next)*4)} G + 장비 확정 (잠재 Lv.${fmt(G.chestLevel(r!,next))})`}</p><p className="muted">전투 없음 · 첫 처치 보너스 유지</p></>}<span className="route-action">{route.kind==='monster'?'전투':route.kind==='spring'?'회복':'보물 획득'}</span></button>}
const displayed=items.filter(i=>filter==='all'||i.slot===filter).sort((a,b)=>sort==='current'?G.itemLevel(b)-G.itemLevel(a):sort==='potential'?b.potential-a.potential:items.indexOf(b)-items.indexOf(a));const sellable=(i:Item)=>!i.locked&&i.id!==c.weapon&&i.id!==c.armor;
return <main className={`shell ${r?(r.phase==='choice'?'run-shell choice-shell':'run-shell fight-shell'):view==='town'?'town-shell':view==='inventory'?'manage-shell inventory-shell':'manage-shell settings-shell'}`}><header><div><span className="brand">로그 판타지</span><p className="sub">{r?`스테이지 ${fmt(r.stage)}-${r.step}`:view==='inventory'?'인벤토리':view==='settings'?'설정':'모험가 마을'}</p></div><div className="header-right"><b className="gold">◈ {fmt(c.gold)} G</b>{!r&&<button className="icon-button" aria-label="지난 모험 기록" disabled={!can} onClick={()=>setJournal('history')}>▤</button>}{!r&&<button className="icon-button" aria-label="설정" disabled={!can} onClick={()=>setView(view==='settings'?'town':'settings')}>⚙</button>}</div></header>{error&&<div role="alert" className="error">{error} <button onClick={()=>location.reload()}>새로고침</button></div>}
{r?<><div className="run-main"><section className="panel run-panel"><div className="section-title run-title"><h2>{r.phase==='choice'?'다음 경로 선택':r.phase==='outcome'?'전투 결과':'전투'}</h2><div className="speed">{([1,2,4] as const).map(n=><button key={n} className={c.speed===n?'active':''} disabled={saving||r.phase!=='fight'} onClick={()=>void change(x=>{x.core.speed=n})}>{n}×</button>)}</div></div><div className="stage-grid run-stage-grid">{Array.from({length:10},(_,i)=><span key={i} className={`${i+1===r.step?'current ':''}${G.first(s!,r.stage,i+1)?'pending':'done'}`}>{i+1}<small>{G.first(s!,r.stage,i+1)?'☆':'✓'}</small></span>)}</div><div className="duel"><article className={'player-card'+(r.hp===0?' defeated-fighter':'')}><div className="fighter-title"><Sprite name="모험가"/><div><span className="kicker">모험가</span><h3>Lv.{fmt(c.level)}</h3></div></div><Meter name="HP" value={r.hp} max={p.hp}/><StatsView p={p}/></article>{r.phase!=='choice'&&<article className={`enemy g${r.monster.grade}${r.enemyHp===0?' defeated-fighter':''}`}><div className="fighter-title"><Sprite name={r.monster.name} grade={r.monster.grade}/><div><span className="kicker">{G.monsterTierLabel(r.monster)}</span><h3>Lv.{fmt(r.monster.level)} {r.monster.name}</h3><span className="monster-trait">{G.monsterTrait(r.monster)}</span></div></div><Meter name="HP" value={r.enemyHp} max={G.monsterStats(r.monster).hp}/><StatsView p={G.monsterStats(r.monster)}/></article>}</div>{r.phase==='fight'?<div className="turn-status">라운드 {r.round} · {r.actor==='player'?'모험가':r.monster.name} 공격 대기</div>:r.phase==='impact'?<div className="turn-status final-impact" role="status">마지막 공격 · {r.hp===0?'모험가':r.monster.name} HP 0</div>:r.phase==='outcome'?<div className={'battle-outcome '+(r.hp===0?'outcome-loss':'outcome-win')} role="status"><strong>{r.hp===0?'패배':r.step===10?'보스 처치 · 승리':'승리'}</strong><span>{r.hp===0?'마을 귀환 준비':r.step===10?'스테이지 공략 완료':'다음 경로 준비'}</span>{outcomeLog?.substage&&<SubstageStats summary={outcomeLog.substage}/>}</div>:<><div className="section-title"><h3>{r.stage}-{r.step+1}</h3>{G.first(s,r.stage,r.step+1)&&<span className="gold">첫 처치 경험치 +10%</span>}</div><div className="route-grid">{r.choices.map(routeCard)}</div><button className="secondary wide" disabled={saving} onClick={()=>void change(x=>G.finish(x,'return'))}>마을 귀환</button></>}</section><section className="panel run-rewards"><h2>누적 보상</h2><div className="reward-grid"><span>◈ {fmt(r.reward.gold)} G</span><span>{fmt(r.reward.xp)} XP</span><span>장비 {r.reward.items.length}개</span></div></section></div><section className="panel run-logs"><div className="section-title"><h2>모험 기록</h2><button className="secondary log-open" onClick={()=>setJournal('run')}>전체 기록</button></div><LogList log={r.log} follow/></section></>:view==='town'?<><section className="panel profile"><div><div className="town-identity"><Sprite name="모험가"/><h2>Lv.{fmt(c.level)} 모험가</h2></div><Meter name="HP" value={p.hp} max={p.hp}/><Meter name="경험치" value={c.xp} max={G.need(c.level)} blue/></div><div className="profile-combat"><h2>전투 능력치</h2><StatsView p={p}/></div></section><section className="panel town-gear"><div className="section-title"><h2>착용 장비</h2><button className="secondary" disabled={!can} onClick={()=>setView('inventory')}>▣ 인벤토리</button></div><div className="equipment-grid">{equipment('weapon')}{equipment('armor')}</div></section><section className="panel town-stage"><div className="section-title"><h2>스테이지 선택</h2><span className="muted">최고 {fmt(c.unlocked)}</span></div><div className="stage-select"><button aria-label="이전 스테이지" disabled={!can||c.selected===1} onClick={()=>void change(x=>{x.core.selected--})}>‹</button><input aria-label="스테이지 번호" type="number" min={1} max={c.unlocked} key={c.selected} defaultValue={c.selected} disabled={!can} onBlur={e=>{const v=Math.max(1,Math.min(c!.unlocked,Math.floor(Number(e.target.value))||1));e.target.value=String(v);if(v!==c!.selected)void change(x=>{x.core.selected=v})}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/><button aria-label="다음 스테이지" disabled={!can||c.selected===c.unlocked} onClick={()=>void change(x=>{x.core.selected++})}>›</button></div><p className="muted">하위 일반 Lv.{fmt(G.stageMonsterLevel(c.selected))} · 상위 일반 Lv.{fmt(G.stageMonsterLevel(c.selected)+G.stageLevelGap(G.stageMonsterLevel(c.selected)))} · 보스 Lv.{fmt(G.stageMonsterLevel(c.selected)+6*G.stageLevelGap(G.stageMonsterLevel(c.selected)))}</p><div className="stage-grid">{Array.from({length:10},(_,i)=><span key={i} className={G.first(s,c.selected,i+1)?'pending':'done'}>{c.selected}-{i+1}<small>{G.first(s,c.selected,i+1)?'☆':'✓'}</small></span>)}</div><div className="legend"><span className="gold">☆ 첫 경험치 미획득</span><span>✓ 획득 완료</span></div><button className="primary wide" disabled={!can} onClick={()=>void change(G.start)}>⚔ 스테이지 도전</button></section></>:view==='inventory'?<section className="panel inventory-panel"><div className="section-title"><h2>보유 장비 {items.length}개</h2><button className="secondary" onClick={()=>setView('town')}>← 마을</button></div><div className="filters"><select value={filter} onChange={e=>{setFilter(e.target.value);setSelected([])}}><option value="all">전체</option><option value="weapon">무기</option><option value="armor">방어구</option></select><select value={sort} onChange={e=>setSort(e.target.value)}><option value="current">현재 레벨</option><option value="potential">잠재 레벨</option><option value="recent">획득 순서</option></select></div><div className="inventory-grid">{displayed.length===0&&<p className="empty">보유 장비 없음</p>}{displayed.map(i=>{const worn=c[i.slot]===i.id,w=items.find(x=>x.id===c[i.slot]);return <article className="inventory-item" key={i.id}><div className="section-title"><div><h3><input aria-label={`${G.itemName(i)} 판매 선택`} type="checkbox" disabled={!sellable(i)||!can} checked={selected.includes(i.id)&&sellable(i)} onChange={e=>setSelected(v=>e.target.checked?[...v,i.id]:v.filter(x=>x!==i.id))}/> {G.itemName(i)} {worn&&<span className="tag">착용 중</span>}</h3><span className="level">Lv.{fmt(G.itemLevel(i))} / {fmt(i.potential)}</span></div><button className="secondary" disabled={!can} onClick={()=>void change(x=>{const it=x.items.find(v=>v.id===i.id)!;it.locked=!it.locked})}>{i.locked?'🔒 잠금':'🔓 잠금'}</button></div><div className="compare">{labels(i.slot).map((label,j)=>{const val=j?i.b:i.a,delta=val-(w?(j?w.b:w.a):0);return <span key={label}>{label} <b>{fmt(val)}</b> {!worn&&<small className={delta>0?'positive':delta<0?'negative':''}>{delta>0?'+':''}{delta}</small>}</span>})}</div><div className="item-actions"><button disabled={!can} onClick={()=>void change(x=>G.equip(x,i.id))}>{worn?'해제':'착용'}</button>{rerollButton(i)}<button disabled={!can||!sellable(i)} onClick={()=>{if(confirm(`${fmt(G.sellPrice(i))} G에 판매하시겠습니까?`))void change(x=>G.sell(x,[i.id]))}}>판매 {fmt(G.sellPrice(i))} G</button></div></article>})}</div><div className="section-title bulk"><button className="secondary" disabled={!can} onClick={()=>setSelected(displayed.filter(sellable).map(i=>i.id))}>판매 가능 전체 선택</button><button className="primary" disabled={!can||!items.some(i=>selected.includes(i.id)&&sellable(i))} onClick={()=>{if(confirm('선택 장비를 판매하시겠습니까?')){void change(x=>G.sell(x,selected));setSelected([])}}}>선택 판매 {fmt(items.filter(i=>selected.includes(i.id)&&sellable(i)).reduce((n,i)=>n+G.sellPrice(i),0))} G</button></div></section>:<section className="panel"><div className="section-title"><h2>저장 관리</h2><button className="secondary" onClick={()=>setView('town')}>← 마을</button></div><p>IndexedDB 자동 저장 · 이 브라우저에 저장됩니다.</p><button className="secondary wide" disabled={!can} onClick={()=>backup(s)}>JSON 백업</button><button className="secondary wide" disabled={!can} onClick={()=>file.current?.click()}>JSON 복원</button><input type="file" hidden accept="application/json,.json" ref={file} onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{const next=readBackup(await f.text());if(confirm('현재 저장 데이터를 백업 내용으로 교체할까요?')){await change(x=>{x.core=next.core;x.items=next.items;x.stages=next.stages});setView('town')}}catch(err){alert(String(err))}e.target.value=''}}/><button className="danger wide" disabled={!can} onClick={()=>{if(confirm('모든 게임 데이터를 초기화하시겠습니까?')){void change(x=>Object.assign(x,G.fresh()));setView('town')}}}>게임 초기화</button></section>}
{candidate&&ci&&<div className="overlay"><section className="dialog" role="dialog" aria-modal="true"><h2>능력치 재분배</h2><p>잠재 Lv.{fmt(ci.potential)} · 남은 횟수 {10-ci.used}/10</p><div className="equipment-grid">{[{name:'기존',a:ci.a,b:ci.b},{name:'변경',a:candidate.a,b:candidate.b}].map(v=><article className="equipment" key={v.name}><span className="kicker">{v.name}</span><h3>Lv.{fmt(v.a+v.b)}</h3><p>{labels(ci.slot)[0]} {fmt(v.a)}</p><p>{labels(ci.slot)[1]} {fmt(v.b)}</p></article>)}</div><p className="muted">거절해도 골드와 횟수는 반환되지 않습니다.</p><div className="equipment-grid"><button disabled={saving} onClick={()=>void change(x=>G.resolveRoll(x,false))}>거절 · 유지</button><button className="primary" disabled={saving} onClick={()=>void change(x=>G.resolveRoll(x,true))}>수락 · 변경</button></div></section></div>}
{c.result&&<div className="overlay"><section className="dialog" role="dialog" aria-modal="true"><h2>{c.result.reason==='clear'?'스테이지 공략 완료':c.result.reason==='death'?'사망 · 마을 복귀':'마을 귀환'}</h2><p>{c.result.stage}-{c.result.step} · 누적 보상 수령</p><div className="reward-grid"><span>{fmt(c.result.reward.gold)} G</span><span>{fmt(c.result.reward.xp)} XP</span><span>장비 {c.result.reward.items.length}개</span></div>{c.result.to>c.result.from&&<p className="levelup">레벨업! Lv.{c.result.from} → Lv.{c.result.to}</p>}{c.result.reward.items.map(i=><p key={i.id}>{G.itemName(i)} · Lv.{G.itemLevel(i)} / {i.potential} · {labels(i.slot)[0]} {i.a}, {labels(i.slot)[1]} {i.b}</p>)}<button className="secondary wide" onClick={()=>setJournal('result')}>전체 모험 기록 보기</button><button className="primary wide" disabled={saving} onClick={()=>{void change(x=>{x.core.result=null});setJournal(null);setView('town')}}>확인</button></section></div>}
{journal&&<AdventureJournal live={journal==='run'&&!!r} log={journal==='run'?(r?.log??c.result?.log??[]):journal==='result'?(c.result?.log??[]):undefined} history={journal==='history'?(c.history??[]):undefined} onClose={()=>setJournal(null)}/>}<footer>{saving?'저장 중…':'자동 저장'} · 로그 판타지</footer></main>}
createRoot(document.getElementById('root')!).render(<App/>);
