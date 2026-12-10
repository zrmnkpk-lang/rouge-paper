import {playCombat,playPaper,unlockAudio} from './audio-manager.js';

export const unlockPaperAudio=unlockAudio;
export function paperSound(cue){
  const partials=cue==='bell'?[[571,1.1,.09],[1147,.8,.045],[1718,.52,.019]]:
    cue==='snap'?[[162,.065,.13],[690,.055,.07],[1240,.040,.055]]:
    cue==='resonance'?[[330,.77,.052],[495,1.1,.046],[660,1.45,.042]]:
    ({
      page:[[420,.085,.038],[880,.05,.027],[1320,.038,.021]],
      seal:[[73,.23,.16],[148,.12,.085],[312,.09,.045]],
      clasp:[[106,.19,.074],[466,.07,.044],[1120,.055,.033]],
      arrival:[[394,.36,.026],[590,.29,.017],[787,.38,.011]],
      slot:[[224,.08,.073],[701,.045,.035],[1240,.033,.02]],
      pin:[[121,.095,.075],[466,.045,.043]],
      scan:[[522,.20,.053],[782,.31,.039],[1046,.41,.025]],
      potion:[[361,.095,.045],[540,.15,.038],[821,.25,.026]],
      shot:[[146,.076,.045],[465,.028,.029]],
      deny:[[105,.13,.078],[179,.075,.031]],
    }[cue]??[[96,.16,.10],[303,.11,.06]]);
  playPaper(cue,partials);
}

export function wagonSound(duration){
  playCombat('wagon_axle',{duration:duration*.39,volume:.74});
  playCombat('wagon_road',{duration,volume:.57,delay:duration*.045});
}
