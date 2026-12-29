import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { playOut } from '../src/battle/assault/autoRaid';
import { civTroops } from '../src/config/army';
import { armySpace, suggestArmy, villageTroopLevel } from '../src/config/assault';
import { huntSide } from '../src/config/hunt';
import { type HeroId } from '../src/config/heroes';
for(const team of ['kael','kael wukong lubu diepham vanlong','kael duongtien megumi hangnga diepham','duongtien kael megumi lubu diepham','lubu chucuoi wukong diepham vanlong','nhatthuc']) {
 for(const level of [80,100]){
 const army=suggestArmy(civTroops('tamquoc').map(d=>d.kind),armySpace([25,25]))
 const sim=playOut(new AssaultSim({...huntSide('tamquoc',army),squad:team.split(' ').map(id=>({heroId:id as HeroId,level})),troopLevels:Array(40).fill(villageTroopLevel(25)),autoSkill:true,seed:42}))
 console.log(team,level,sim.result?.outcome,sim.percent+'%',sim.time/1000,sim.raidResult?.lost,sim.hunt?.impacts.length,sim.hunt?.phase,sim.raiders().length)
 }
}