import {endingCopy,dynamicTitles} from './ending-copy.js';
const retained = g => ['continue','missed','promoted'].includes(g.ending);
const count = (g, ...ops) => g.commands.filter(c => ops.includes(c)).length;
// Ordered identity-v4. Existing IDs stay stable; pip/missed gain separate representative IDs. Pure functions: no changes to game state, RNG or economy.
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
 ['expert-promotion',dynamicTitles['expert-promotion'],'以能力不低于 12 的专精路线晋升。',g=>g.ending==='promoted'&&g.state.a>=12],
 ['network-promotion',dynamicTitles['network-promotion'],'以人际不低于 9 的人脉路线晋升。',g=>g.ending==='promoted'&&g.state.r>=9],
 ['balanced-promotion',endingCopy.promoted.title,'能力、人际、道德均不低于 6，晋升。',g=>g.ending==='promoted'],
 ['pip-graduate',endingCopy.pip.title,'绩效改进未通过，离开公司。',g=>g.ending==='pip'],
 ['dismissed',endingCopy.complaint.title,'因投诉或绩效改进未通过而解聘。',g=>['complaint','pip'].includes(g.ending)],
 ['night-resident',dynamicTitles['night-resident'],'留任，加班至少 4 次，睡眠债至少 4 小时。',g=>retained(g)&&count(g,'do/overtime')>=4&&g.state.d>=4],
 ['slacker',dynamicTitles['slacker'],'留任，刷剧或发呆累计至少 4 次。',g=>retained(g)&&count(g,'do/tv','do/idle')>=4],
 ['ability',dynamicTitles['ability'],'未晋升但留任，能力不低于 9。',g=>retained(g)&&!g.promoted&&g.state.a>=9],
 ['principle',dynamicTitles['principle'],'未晋升但留任，道德至少 8、能力至少 6、人际低于 6。',g=>retained(g)&&!g.promoted&&g.state.m>=8&&g.state.a>=6&&g.state.r<6],
 ['healthy',dynamicTitles['healthy'],'留任，体魄与精神均不低于 7。',g=>retained(g)&&g.state.b>=7&&g.state.s>=7],
 ['missed-junior',endingCopy.missed.title,'申请晋升未通过，职级仍是 Junior。',g=>g.ending==='missed'],
 ['survived',endingCopy.continue.title,'选择保留职级，春季继续留任。',g=>retained(g)],
 ['visited',dynamicTitles['visited'],'完成一轮游戏。',()=>true]
].map(([id,name,description,matches])=>({id,name,description,matches,collectible:id!=='visited',availabilityNote:['founder','freedom'].includes(id)?'积蓄与准备都要够，不保证首季可得。':''}));
export function pickTitle(g) { return titles.find(t=>t.matches(g)); }
export const collectionKey='996.title-collection.v1';
