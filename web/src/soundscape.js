// Original procedural ambience. The audio graph is created only on a user gesture.
export function soundscape(){
  let ctx,master,noise,wind,rain,water,room,echo,lastStep=0,steps=0,nextBird=0;
  function texture(hz,q,loop=true){
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),level=ctx.createGain(),pan=ctx.createStereoPanner();
    src.buffer=noise;src.loop=loop;
    filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q;
    level.gain.value=0;
    src.connect(filter).connect(level).connect(pan).connect(master);
    if(!loop)pan.connect(echo);
    return {src,filter,level,pan};
  }
  function start(){
    ctx=new AudioContext();
    master=ctx.createGain();master.connect(ctx.destination);master.gain.value=0;
    noise=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate);
    const pcm=noise.getChannelData(0);
    for(let i=0;i<pcm.length;i++)pcm[i]=2*Math.random()-1;
    echo=ctx.createDelay();echo.delayTime.value=.067;
    room=ctx.createGain();room.gain.value=0;echo.connect(room).connect(master);
    wind=texture(370,.7);rain=texture(4400,.8);water=texture(1400,.65);
    [wind,rain,water].forEach((s,i)=>s.src.start(0,i*1.49));
  }
  function bird(t){
    for(let i=0;i<3;i++){
      const o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner();
      const t0=t+i*.19, f=2200+i*220;
      p.pan.value=Math.sin(t)*.75;
      o.frequency.setValueAtTime(f,t0);o.frequency.exponentialRampToValueAtTime(f*1.23,t0+.06);
      o.frequency.exponentialRampToValueAtTime(f*.88,t0+.128);
      g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.013,t0+.024);
      g.gain.exponentialRampToValueAtTime(.0001,t0+.13);
      o.connect(g).connect(p).connect(master);o.start(t0);o.stop(t0+.14);
    }
  }
  let volume=0;
  document.addEventListener('visibilitychange',()=>{
    if(ctx)master.gain.setTargetAtTime(document.hidden?0:volume,ctx.currentTime,.05);
  });
  return {
    enable(value){
      if(!ctx && value>0)start();
      if(!ctx)return;
      volume=value;
      if(value>0)ctx.resume();
      master.gain.setTargetAtTime(volume,ctx.currentTime,.06);
    },
    update({x,z},yaw,dist,cover,weather,season){
      if(!ctx||!volume||document.hidden)return;
      const t=ctx.currentTime;
      function set(param,value){param.setTargetAtTime(value,t,.13)}
      const hush=1-cover*.64;
      set(room.gain,cover*.21);
      set(wind.level.gain,hush*(.048+.014*Math.sin(t*.67)));
      set(wind.filter.frequency,Math.hypot(x+58,z-56)<21?970:380);
      set(rain.level.gain,weather.rain?.155*hush:0);
      set(rain.filter.frequency,4400-cover*3200);
      // Select the closest audible watercourse, then pan in the listener's local frame.
      let best=100,pan=0;
      for(const [a,b] of [[0,76],[-52,62],[-100,-73],[163,-126],[23,-16],[-26,-36],[-38,-56]]){
        const d=Math.hypot(a-x,b-z);
        if(d<best){best=d;pan=((a-x)*Math.cos(yaw)-(b-z)*Math.sin(yaw))/Math.max(d,3)}
      }
      set(water.pan.pan,Math.max(-1,Math.min(1,pan)));
      set(water.level.gain,hush*(weather.snow?.025:.14)/(1+(best/7)**2));
      if(t>nextBird && !weather.night&&!weather.rain&&!weather.snow&&season!=='winter'&&cover<.25){
        bird(t);nextBird=t+12+Math.random()*24;
      }
      steps+=dist;
      if(steps>.76&&t-lastStep>.23){
        steps=0;lastStep=t;
        const soft=weather.snow||Math.hypot(x+122,z-18)<24;
        const step=texture(soft?720:cover>.5?260:430,soft?.45:1.2,false);
        step.level.gain.setValueAtTime(.22,t);step.level.gain.exponentialRampToValueAtTime(.0001,t+.16);
        step.src.start(t,Math.random()*5);step.src.stop(t+.18);
      }
    }
  };
}
