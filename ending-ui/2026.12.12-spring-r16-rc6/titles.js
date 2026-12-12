import {endingCopy,dynamicTitles} from './ending-copy.js';
const retained = g => ['continue','missed','promoted'].includes(g.ending);
const count = (g, ...ops) => (g.commands||[]).filter(c => ops.includes(c)).length;
const activities = (g,...ids) => g.activity_counts && typeof g.activity_counts==='object' ? ids.reduce((n,id)=>n+Math.max(0,Number(g.activity_counts[id])||0),0) : count(g,...ids.map(id=>'do/'+id));
// Fixed specificity priorities, never invented population rarity or random selection.
const priority = {'day-one-exit':1000,freedom:990,founder:980,collapse:970,burnout:960,rent:950,'low-cash-exit':930,'own-resignation':920,'dark-promotion':810,'expert-promotion':800,'network-promotion':790,principle:750,'night-resident':740,'absence-regular':730,ability:720,healthy:710,slacker:600,'pip-graduate':300,dismissed:290,'balanced-promotion':780,'missed-junior':200,survived:100,visited:-1};
// Specificity-ranked identity-v5. Existing IDs stay stable; pip/missed gain separate representative IDs. Pure functions: no changes to game state, RNG or economy.
export const titles = [
 ['day-one-exit',endingCopy.quit.title,'本轮第 1 天就主动离职，体验到此为止。',g=>g.ending==='quit'&&g.day===1],
 ['low-cash-exit',dynamicTitles['low-cash-exit'],'主动离职时，存款不足一季房租。',g=>g.ending==='quit'&&g.state.c<6000],
 ['own-resignation',dynamicTitles['own-resignation'],'亲手发送辞职信。',g=>g.ending==='quit'],
 ['burnout',endingCopy.burnout.title,'因精神燃尽停工休养。',g=>g.ending==='burnout'],
 ['collapse',endingCopy.collapse.title,'触发过劳猝死结局。',g=>g.ending==='collapse'],
 ['rent',endingCopy.evicted.title,'未付清房租，留宿办公室后被辞退。',g=>g.ending==='evicted'],
 ['founder',endingCopy.founder.title,'走上独立做产品的路线。',g=>g.ending==='founder'],
 ['freedom',endingCopy.freedom.title,'达成阶段性财务自由。',g=>g.ending==='freedom'],
 ['dark-promotion',dynamicTitles['dark-promotion'],'晋升 Senior 时，道德不高于 3。',g=>g.ending==='promoted'&&g.state.m<=3],
 ['expert-promotion',dynamicTitles['expert-promotion'],'达到本局专精门槛并晋升（新版能力至少9，旧局至少12）。',g=>g.ending==='promoted'&&g.state.a>=(g.rules_model>=4?9:12)],
 ['network-promotion',dynamicTitles['network-promotion'],'通过本局的人脉晋升路线；人际与实际经营记录共同判定。',g=>g.ending==='promoted'&&(g.state.r>=(g.rules_model>=4?7:9)||(g.rules_model>=4&&((g.state.r>=6&&Number(g.network_actions??activities(g,'treat','friend'))>=4)||(g.state.r>=5&&Number(g.network_actions??activities(g,'treat','friend'))>=3&&activities(g,'treat','friend')>=1))))],
 ['balanced-promotion',endingCopy.promoted.title,'能力、人际、道德均不低于 6，晋升。',g=>g.ending==='promoted'],
 ['pip-graduate',endingCopy.pip.title,'绩效改进未通过，离开公司。',g=>g.ending==='pip'],
 ['dismissed',endingCopy.complaint.title,'因投诉或绩效改进未通过而解聘。',g=>['complaint','pip'].includes(g.ending)],
 ['night-resident',dynamicTitles['night-resident'],'留任，加班至少 4 次，睡眠债至少 4 小时。',g=>retained(g)&&activities(g,'overtime')>=4&&g.state.d>=4],
 ['slacker',dynamicTitles['slacker'],'留任，刷剧或发呆累计至少 4 次。',g=>retained(g)&&activities(g,'tv','idle')>=4],
 ['ability',dynamicTitles['ability'],'未晋升但留任，能力不低于 8。',g=>retained(g)&&!g.promoted&&g.state.a>=8],
 ['principle',dynamicTitles['principle'],'未晋升但留任，道德至少 8、人际低于 6。',g=>retained(g)&&!g.promoted&&g.state.m>=8&&g.state.r<6],
 ['healthy',dynamicTitles['healthy'],'留任，体魄与精神均不低于 7。',g=>retained(g)&&g.state.b>=7&&g.state.s>=7],
 ['absence-regular',dynamicTitles['absence-regular'],'本轮旷工至少2天；年假、病假不计入。',g=>count(g,'skip_work')>=2],
 ['missed-junior',endingCopy.missed.title,'申请晋升未通过，职级仍是 Junior。',g=>g.ending==='missed'],
 ['survived',endingCopy.continue.title,'选择保留职级，春季继续留任。',g=>retained(g)],
 ['visited',dynamicTitles['visited'],'完成一轮游戏。',()=>true]
].map(([id,name,description,matches])=>({id,name,description,matches,collectible:id!=='visited',priority:priority[id]??0,availabilityNote:['founder','freedom'].includes(id)?'积蓄与准备都要够，不保证首季可得。':''}));
export function pickTitle(g) { return titles.filter(t=>t.matches(g)).reduce((best,t)=>!best||t.priority>best.priority?t:best,null); }
export const collectionKey='996.title-collection.v1';
