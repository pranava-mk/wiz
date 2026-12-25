// The plot. Two people tell it: the Gravewright, who buried the dead of the farms, and the Regent, who built them.
// arrive: read on black before a land. nails: a voice when each nail breaks. enter, rage, fall: the god speaks.
export const PROLOGUE = [
  [
    'We won the war against heaven.',
    'We did not kill the four gods. The sea rose for one day, and forty ships sailed inland on it, with a nail in each hold. We nailed them down, and we opened them.',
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

// The fleet that sailed inland. When the sea went over the land for one day, forty ships rode it to the gods, with a hammer in each hold.
// Each lantern hangs from what is left of a ship. ship: its name. log: what the lamp-keeper wrote. The first lantern of a land is near the start.
export const LANTERNS = [
  [
    ['The Patient Daughter', 'We dropped anchor in a forest today. The sea has gone home without us. The captain says that we will not need it again.'],
    ['Nine Widows', 'We sing when we haul, so that we do not hear her. She has begun to sing the same song.'],
    ['Good Rope', 'She asked my name. I told her. All night she has been saying it to the trees.'],
    ['The Second Mercy', 'The nail was too long for the ship, so we built the ship round the nail.'],
    ['Hollow Bess', 'We have no wood left that did not grow from her. The new mast has a pulse.'],
    ['The Tithe', 'The first bucket was gold. We drank it. Nobody has died since, and we have tried.'],
    ['Last Orders', 'The carpenter hanged himself. The tree would not let him finish. We cannot reach the rope.'],
  ],
  [
    ['The Full Table', 'He came down to meet us with bread. He had counted us from the hill. There was enough for everybody.'],
    ['Salt and Iron', 'We ate his bread for six days before we brought up the hammer. He asked if it was for the door.'],
    ['The Third Helping', 'The cook will not go ashore. She says that you do not nail down a person who has washed your plate.'],
    ['Black Kettle', 'The hull is burning, and it does not burn away. We sleep in shifts, on the cold side.'],
    ['The Grateful Guest', 'He is still asking if we have eaten.'],
    ['Old Appetite', 'They sent word from the coast. They want the fires hotter. They did not say what to put in them.'],
    ['The Clean Plate', 'Eight small coats on the hooks in the galley. We carry no children. We carried no children.'],
  ],
  [
    ['Dearest Wish', 'It asked what we wanted. We said: hold still.'],
    ['The Small Request', 'It held still. It thanked us for asking.'],
    ['Paid in Full', 'The engineers have run a wire up the mast and into its back. The lamps on board have never been so bright.'],
    ['Yes, Captain', 'The bosun wished for his leg back. It came back. It has been walking round the deck since Tuesday.'],
    ['The Long Queue', 'There are people outside the ship. They have formed a line. It goes to the horizon.'],
    ['Any Other Business', 'I wished that I had never come here. I am still here. Nobody on board can see me.'],
    ['Kindly Hold', 'The bell rings each time it says yes. We have taken down the bell. It still rings.'],
  ],
  [
    ['The Honest Witness', 'The sea carried us up. There was no storm. It watched us climb all the way, and it lit the rocks for us.'],
    ['Eyes Front', 'Orders: do not look at it. Orders: do not let it look at you. The second order was not possible.'],
    ['The Blind Pilot', 'Our pilot was chosen because he cannot see. This morning he told me the colour of my coat.'],
    ['No Survivors', 'We named her as a joke.'],
    ['Quiet Hands', 'The one with the crown held the first nail alone. I held the lamp. The hand did not shake. I have thought about that every day.'],
    ['The Fortieth', 'We are the last ship. There was no god left for us, so they gave us the knives, and told us to begin on the eyelid.'],
    ['Going Home', 'We turned her bow to the sea. There is no sea. We are all at our stations.'],
  ],
];
// What the places are called. They are written on the chart when you have been there.
export const PLACES = [
  { start: 'The Dry Anchorage', arena: 'The Mother’s Clearing', nail: ['The Cradle Nail', 'The Milk Nail', 'The Name Nail'], place: ['The Cut Ropes', 'The Drinking Roots', 'Mercy’s Kennel', 'The Bell That Fell'], camp: ['Carpenters’ Rest', 'The Hanging Mess', 'Splinter Camp', 'The Tally Fire', 'Ropewalk', 'The Nine Hammocks', 'Bone Lantern', 'The Deserters'] },
  { start: 'The Doorstep', arena: 'The King’s Table', nail: ['The Bread Nail', 'The Knife Nail', 'The Door Nail'], place: ['The Ember Pit', 'The Honest Oven', 'The Tasting Floor', 'Eight Places'], camp: ['Stokers’ Rest', 'The Fat Pit', 'Ladle Camp', 'The Cold Side', 'Clinker Row', 'The Second Sitting', 'Hook and Apron', 'The Unpaid'] },
  { start: 'Arrivals', arena: 'The Exchange', nail: ['The Yes Nail', 'The Please Nail', 'The Always Nail'], place: ['The Relay', 'Engine Row', 'Unsent Street', 'The Dead Letter Quay'], camp: ['The Night Shift', 'Overtime', 'Lost Property', 'The Waiting Room', 'Complaints', 'Platform None', 'The Hold Music', 'Returned to Sender'] },
  { start: 'High Water', arena: 'The Pupil', nail: ['The Lash Nail', 'The White Nail', 'The Salt Nail', 'The First Nail'], place: ['Where the Lid Lay', 'The Altar of the Lid', 'The Place It Looks At', 'The Witness’s Perch'], camp: ['Blindfold Camp', 'The Oar Shrine', 'Gull Mess', 'The Averted', 'Tidemark', 'The Hammer Tent', 'Ballast', 'The Last Watch'] },
];
export const nameOf = (land, s) => s.kind === 'grave' ? (s.i ? `Wreck of the ${LANTERNS[land][s.i][0].replace(/^The /, '')}` : PLACES[land].start) : s.kind === 'arena' ? PLACES[land].arena : PLACES[land][s.kind]?.[s.i] ?? '';
// Read while the land is built.
export const TIPS = [
  'Forty ships sailed inland, on the one day that the sea forgot where it ended. None of them sailed back.',
  'Roll into the blow, not away from it. What is behind a god is safer than what is in front of it.',
  'They carried one hammer in each ship. Somebody had to choose who would swing it.',
  'A lantern remembers you. Rest there, and fall there, and get up there.',
  'A god sees you drink. Drink behind something.',
  'Eleven thousand and six graves. The spade is older than the gravewright.',
  'Heavy blows wear down the thin bar. When the god kneels, do not be polite.',
  'The dead who ask for help are not a danger to you. They were, once. They are sorry.',
  'It has been light for three hundred years. Ask what is burning.',
];

// The black page: one line at a time. A key or a click moves on; Escape leaves.
const page = document.getElementById('page'); let left = [], then = null, timer = 0;
const next = () => { clearTimeout(timer); if (!left.length) return close(); const p = document.createElement('p'); p.textContent = left.shift(); const head = p.textContent === p.textContent.toUpperCase(); if (page.children.length > 5) page.firstChild.remove(); for (const o of page.children) o.className = o.classList.contains('head') ? 'old head' : 'old'; if (head) p.className = 'head'; page.append(p); timer = setTimeout(next, 1500 + p.textContent.length * 52); };
const close = () => { clearTimeout(timer); const f = then; then = null; left = []; if (f) f(); };
export const tell = (lines, after) => { page.replaceChildren(); left = [...lines]; then = after; next(); };
export const turnPage = all => { if (then) all ? close() : next(); };
// A voice while you play. People and nails speak at the foot of the screen, gods at the top.
const voice = document.getElementById('voice'), high = document.getElementById('voice-god'); let hush = 0;
export const silence = () => { clearTimeout(hush); voice.className = high.className = ''; };
export const say = (line, god = false, seconds = 5.5) => { silence(); const v = god ? high : voice; v.textContent = line; void v.offsetWidth; v.className = 'show'; hush = setTimeout(silence, seconds * 1000); };
