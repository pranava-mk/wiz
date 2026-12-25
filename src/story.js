// The plot. Two people tell it: the Gravewright, who buried the dead of the farms, and the Regent, who built them.
// arrive: read on black before a land. nails: a voice when each nail breaks. enter, rage, fall: the god speaks.
export const PROLOGUE = [
  [
    'We won the war against heaven.',
    'We did not kill the four gods. We nailed them down, one to each land, and we opened them.',
    'For three hundred years we lived on what came out. It lit the streets. It turned the mills. It cured the children of the rich.',
    'I dug the graves for the people who worked the wounds. Eleven thousand and six. I wrote down every name.',
    'Then the graves began to talk. Ten of the dead had been strong once. They gave me their hands, and one request.',
    'A god cannot die while it is nailed. Pull the nails. Let them come down. Finish it.',
  ],
  [
    'They will tell you a monster did this. Look closely at the crown. I am not hiding.',
    'Four gods. Four lands. My nails, my hammer, my signature.',
    'Three hundred years of light, and not one of you asked what was screaming under the floor.',
    'Now the gods rot, and rot dreams, and the dreams have teeth.',
    'I did not come to say sorry. I came because they remember my face.',
    'Pull the nails. Leave no witness.',
  ],
];
export const LANDS = [
  {
    arrive: ['THE WEEPING WOOD', 'She was the god of everything that is born.', 'They hung the first workers here for stealing a cup of her blood. She felt sorry for them. She made the trees hold them gently.', 'They are still up there. She will not let them finish dying.'],
    nails: ['One nail out. Something in the trees breathes in.', 'She is counting her children. She keeps getting a different number.', 'Do not look up. They are all looking down.'],
    enter: 'WHICH OF YOU IS HUNGRY', rage: 'I CARRIED YOU. I CARRIED ALL OF YOU', fall: 'Oh. There you are. I thought I had lost you.', name: 'Mother of Antlers', title: 'God of everything that is born',
  },
  {
    arrive: ['THE SLAUGHTER FORGE', 'He was the god of the hearth. He fed every house in the world and never sat down to eat.', 'So they gave him a kitchen, and a door that opens only inward.', 'Ask what they sent him to cook.'],
    nails: ['The ovens go quiet. You had not noticed that they were voices.', 'There is a list on the wall. The last eight lines are in a child’s handwriting.', 'He has heard you. He is laying another place at the table.'],
    enter: 'SIT. YOU ARE ALL BONE. SIT', rage: 'NOBODY LEAVES MY TABLE HUNGRY', fall: 'Was it enough? Did everyone get some?', name: 'The Butcher King', title: 'God of the hearth',
  },
  {
    arrive: ['CARRION CITY', 'The youngest god answered prayers. All of them. It could not learn to say no.', 'The city wired itself to its spine. Nine million wishes an hour, and every one of them hurt.', 'When the people were gone, the wishes kept coming. It grants them with what is left.'],
    nails: ['Every screen in the city turns to face you. PLEASE STATE YOUR WISH.', 'Behind the wall, nine million voices say your name in the wrong order.', 'WISH ACCEPTED, says the rain. You did not make one.'],
    enter: 'PLEASE STATE YOUR WISH', rage: 'PLEASE. PLEASE. SOMEBODY WISH FOR ME TO STOP', fall: 'Wish granted.', name: 'Saint Zero', title: 'God of answered prayers',
  },
  {
    arrive: ['THE DROWNED HEAVEN', 'The last god only watched. That was its whole office: to see each life, so that none would pass unseen.', 'They nailed its eye open.', 'It has seen everything done here for three hundred years. It has not been able to blink.'],
    nails: ['The sky looks at you. It is trying to look away.', 'It shows you a grave. It is the right size.', 'It shows you the hammer. It shows you whose hand.', 'One left. It has begun to weep, and the sea is rising.'],
    enter: 'I SAW WHAT YOU DID', rage: 'I SAW IT I SAW IT I SAW ALL OF IT', fall: 'Close it. Please. Close it.', name: 'The Eye That Begged', title: 'God of witness',
  },
];
export const ENDING = [
  [
    'It is quiet. I did not know the world had been making a noise.',
    'I went back to the graves to tell them. The ten were already gone. They had left the spade clean.',
    'Eleven thousand and six. I had one more line to write, and I had to think about how to spell them:',
    'she who carried, he who fed, the one who could not refuse, the one who saw.',
    'The lamps are out in every city. Someone will ask who is to blame for the dark.',
    'I have kept one nail. I know what people do when they are cold.',
  ],
  [
    'Four gods dead. No witness.',
    'I climbed down through the empty heaven to the first nail I ever drove, and I sat beside it.',
    'The sea at my feet was very still. For the first time in three hundred years I saw who was in it.',
    'The Eye had not been looking at me. It had been showing me.',
    'There is a throne for a god of witness, and it is empty, and I cannot close my eyes.',
    'Somewhere above, I can hear a hammer.',
  ],
];
export const DEATHS = ['The ground knows your name now.', 'Eleven thousand and seven.', 'It does not stop when you die. That is the problem.', 'Something is wearing your voice.', 'Get up. They are not finished with you.'];

// The black page: one line at a time. A key or a click moves on; Escape leaves.
const page = document.getElementById('page'); let left = [], then = null, timer = 0;
const next = () => { clearTimeout(timer); if (!left.length) return close(); const p = document.createElement('p'); p.textContent = left.shift(); if (page.children.length > 5) page.firstChild.remove(); for (const o of page.children) o.className = 'old'; page.append(p); timer = setTimeout(next, 1500 + p.textContent.length * 52); };
const close = () => { clearTimeout(timer); const f = then; then = null; left = []; if (f) f(); };
export const tell = (lines, after) => { page.replaceChildren(); left = [...lines]; then = after; next(); };
export const turnPage = all => { if (then) all ? close() : next(); };
// A voice while you play.
const voice = document.getElementById('voice'); let hush = 0;
export const say = (line, god = false, seconds = 5.5) => { voice.textContent = line; voice.className = god ? 'god show' : 'show'; clearTimeout(hush); hush = setTimeout(() => { voice.className = god ? 'god' : ''; }, seconds * 1000); };
export const silence = () => { clearTimeout(hush); voice.className = ''; };
