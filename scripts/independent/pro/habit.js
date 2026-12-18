'use strict';
globalThis.KaradaHabit=(()=>{
  const cues={brush:'朝の歯みがきの後',home:'帰宅して着替えた後',lunch:'昼休みの始まり',bath:'お風呂の前',free:'自分の好きな時間'};
  const ratings={easy:'余裕あり',steady:'ちょうどいい',hard:'きつかった',small:'少しだけできた'};
  const gentle=p=>p.startMode==='small'||(p.startMode!=='regular'&&p.experience==='beginner');
  const track=p=>[gentle(p)?'small':'regular',p.experience,p.equipment,p.sessions].join('/');
  // Product defaults, not clinical thresholds. A missed day never adds load.
  function progress(log,p,date){
    let level=gentle(p)?0:10, easy=0;
    const rows=log.filter(r=>r.track===track(p)&&r.id<date).sort((a,b)=>a.id.localeCompare(b.id));
    for(const r of rows){
      if(r.rating==='easy'){
        if(++easy===2){level=Math.min(15,level+1);easy=0}
      }else{
        easy=0;
        if(r.rating==='hard')level=Math.max(0,level-1);
      }
    }
    return {level,easy};
  }
  function dose(count,level,index,sets){
    const value=parseInt(count.match(/\d+/)[0],10);
    const amount=level<5?Math.min(value,3+level):value+(level>10+index?1:0);
    return count.replace(/\d+/,String(amount))+' × '+(level<5?1:level<10?(index<level-5?2:1):sets);
  }
  function plan(date,p,log,offset,alternative){
    const day=new Date(Date.parse(date)+86400000*offset).toISOString().slice(0,10);
    const {level,easy}=progress(log,p,day);
    const profile=level<5?{...p,equipment:'body',experience:'beginner'}:p;
    const base=KaradaRotation.workout(date,profile,offset,alternative);
    const available=KaradaRotation.available(profile);
    const exercises=base.exercises.slice(0,Math.min(level+1,5)).map(([name,reps,target],i)=>{
      const [count,sets]=reps.split(' × ');
      return [name,dose(count,level,i,sets),target];
    });
    return {...base,exercises,level,easy,available};
  }
  return {progress,plan,track,dose,ratings,cues,gentle};
})();
