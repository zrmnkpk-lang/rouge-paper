// Short in-world cues. Unlock audio only after the reader opens the journal contract.
let audio;
export function unlockPaperAudio(){
  try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch{}
}
export function paperSound(cue){
  if(!audio||audio.state!=='running')return;
  const now=audio.currentTime;
  const partials=cue==='bell'?[[571,1.1,.09],[1147,.8,.045],[1718,.52,.019]]:
    cue==='snap'?[[162,.065,.13],[690,.055,.07],[1240,.040,.055]]:
    cue==='resonance'?[[330,.77,.052],[495,1.1,.046],[660,1.45,.042]]:
    ({
      page:[[420,.085,.038],[880,.05,.027],[1320,.038,.021]],
      seal:[[73,.23,.16],[148,.12,.085],[312,.09,.045]],
      slot:[[224,.08,.073],[701,.045,.035],[1240,.033,.02]],
      pin:[[121,.095,.075],[466,.045,.043]],
      scan:[[522,.20,.053],[782,.31,.039],[1046,.41,.025]],
      potion:[[361,.095,.045],[540,.15,.038],[821,.25,.026]],
      shot:[[146,.076,.045],[465,.028,.029]],
      deny:[[105,.13,.078],[179,.075,.031]],
    }[cue]??[[96,.16,.10],[303,.11,.06]]);
  for(const [hz,duration,amplitude] of partials){
    const osc=audio.createOscillator(),gain=audio.createGain();osc.type=['snap','page','shot','slot'].includes(cue)?'triangle':'sine';
    osc.frequency.setValueAtTime(hz,now);
    if(cue==='page'||cue==='shot'||cue==='potion')osc.frequency.exponentialRampToValueAtTime(hz*(cue==='potion'?1.3:.68),now+duration);gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(amplitude,now+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(gain).connect(audio.destination);osc.start(now);osc.stop(now+duration+.015);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
}
