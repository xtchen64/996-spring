const retained = g => ['continue','missed','promoted'].includes(g.ending);
const count = (g, ...ops) => g.commands.filter(c => ops.includes(c)).length;
// Ordered proposal-v2. Pure functions: no changes to game state, RNG or economy.
export const titles = [
 ['day-one-exit','职场止损大师','本轮第 1 天，主动离职。',g=>g.ending==='quit'&&g.day===1],
 ['low-cash-exit','裸辞冒险家','主动离职时，存款不足一季房租。',g=>g.ending==='quit'&&g.state.c<6000],
 ['own-resignation','裸辞行动派','亲手发送辞职信。',g=>g.ending==='quit'],
 ['burnout','职场燃尽者','因精神燃尽停工休养。',g=>g.ending==='burnout'],
 ['collapse','工位永驻者','触发过劳猝死结局。',g=>g.ending==='collapse'],
 ['rent','工位借宿者','未付清房租，留宿办公室后被辞退。',g=>g.ending==='evicted'],
 ['founder','自雇打工人','走上独立做产品的路线。',g=>g.ending==='founder'],
 ['freedom','财务自由体验官','达成阶段性财务自由。',g=>g.ending==='freedom'],
 ['dark-promotion','天选管理层','晋升 Senior 时，道德不高于 3。',g=>g.ending==='promoted'&&g.state.m<=3],
 ['expert-promotion','技术实力派','以能力不低于 12 的专精路线晋升。',g=>g.ending==='promoted'&&g.state.a>=12],
 ['network-promotion','向上管理大师','以人际不低于 9 的人脉路线晋升。',g=>g.ending==='promoted'&&g.state.r>=9],
 ['balanced-promotion','职场均衡派','能力、人际、道德均不低于 6，晋升。',g=>g.ending==='promoted'],
 ['dismissed','被动离职者','因投诉或绩效改进未通过而解聘。',g=>['complaint','pip'].includes(g.ending)],
 ['night-resident','工位守夜人','留任，加班至少 4 次，睡眠债至少 4 小时。',g=>retained(g)&&count(g,'do/overtime')>=4&&g.state.d>=4],
 ['slacker','工位隐形人','留任，刷剧或发呆累计至少 4 次。',g=>retained(g)&&count(g,'do/tv','do/idle')>=4],
 ['ability','人形生产力工具','未晋升但留任，能力不低于 9。',g=>retained(g)&&!g.promoted&&g.state.a>=9],
 ['principle','职场老实人','未晋升但留任，道德至少 8、能力至少 6、人际低于 6。',g=>retained(g)&&!g.promoted&&g.state.m>=8&&g.state.a>=6&&g.state.r<6],
 ['healthy','大厂珍稀物种','留任，体魄与精神均不低于 7。',g=>retained(g)&&g.state.b>=7&&g.state.s>=7],
 ['survived','季度幸存者','活过春季，明天还要上班。',g=>retained(g)],
 ['visited','大厂路过人','完成一轮游戏。',()=>true]
].map(([id,name,description,matches])=>({id,name,description,matches,collectible:!['visited','burnout'].includes(id)}));
export function pickTitle(g) { return titles.find(t=>t.matches(g)); }
export const collectionKey='996.title-collection.v1';
