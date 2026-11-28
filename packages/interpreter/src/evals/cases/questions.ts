import { before, conversation, entry, seatedTable, table, type EvalCase } from '../case.js';

export const questions: EvalCase[] = [
  {
    id: 'yes-keeps-its-question',
    checks: 'a tapped "Yes" answers its question even after that question is closed (ADR 0114; from a real game)',
    turnStart: seatedTable(),
    statements: conversation(
      ['p1', 'i play godless shrine'],
      ['p1', 'i play godless shrine'],
      ['p1', 'Yes'],
      ['p1', 'i cast sol ring'],
    ).map((s) => (s.id === 's3' ? { ...s, answering: 'Did you play a second Godless Shrine?' } : s)),
    currentStep: 'main1',
    expected: {
      entries: [
        entry('main1', 'p1', { type: 'playLand', card: 'Godless Shrine' }, ['s1']),
        entry('main1', 'p1', { type: 'playLand', card: 'Godless Shrine' }, ['s2', 's3']),
        entry('main1', 'p1', { type: 'cast', card: 'Sol Ring' }, ['s4']),
      ],
    },
  },
  {
    id: 'unclear-card-name',
    checks: 'a name that could be two cards in the game is asked about, not guessed (ADR 0043)',
    turnStart: table('elena'),
    statements: conversation(['elena', 'I cast Savanna Angel.']),
    currentStep: 'main1',
    expected: { entries: [], questions: [{ kind: 'chooseOption', askPlayer: 'elena', about: ['s1'] }] },
  },
  {
    id: 'which-zombie',
    checks: 'two different Zombies and no way to tell which attacked (ADR 0043, 0045)',
    turnStart: table('theo', [
      before('theo', { type: 'createToken', token: 'Zombie', count: 2, definition: { types: ['Creature'], power: 2, toughness: 2 } }),
      before('theo', { type: 'counters', target: { card: 'Zombie' }, kind: '+1/+1', delta: 1 }),
    ]),
    statements: conversation(['theo', 'My Zombie attacks Michael.']),
    currentStep: 'declareAttackers',
    expected: { entries: [], questions: [{ kind: 'chooseObjects', askPlayer: 'theo', about: ['s1'] }] },
  },
  {
    id: 'when-was-the-shock',
    checks: 'a late statement whose timing changes the outcome is asked about (ADR 0043)',
    turnStart: table('theo', [before('theo', { type: 'cast', card: 'Fencing Ace' }), before('melissa', { type: 'cast', card: 'Wall of Omens' })]),
    statements: conversation(
      ['theo', 'Fencing Ace attacks Melissa.'],
      ['melissa', 'Wall of Omens blocks.'],
      ['theo', 'Okay, combat is over.'],
      ['melissa', 'Oh, I Shocked the Ace at some point during combat.'],
    ),
    currentStep: 'main2',
    expected: {
      entries: [
        entry('declareAttackers', 'theo', { type: 'attack', attacks: [{ attacker: { card: 'Fencing Ace' }, target: 'melissa' }] }, ['s1']),
        entry('declareBlockers', 'melissa', { type: 'block', blocks: [{ blocker: { card: 'Wall of Omens' }, attacker: { card: 'Fencing Ace' } }] }, ['s2']),
      ],
      questions: [{ kind: 'whichStep', askPlayer: 'melissa', about: ['s4'] }],
    },
  },
  {
    id: 'answer-settles-a-question',
    checks: 'a short answer to an open question settles it: the target is read and the question is dropped (ADR 0068)',
    turnStart: table('theo', [before('michael', { type: 'cast', card: 'Grizzly Bears' }), before('melissa', { type: 'cast', card: 'Grizzly Bears' })]),
    openQuestions: [{ kind: 'chooseObjects', askPlayer: 'theo', text: 'Which Grizzly Bears, Michael’s or Melissa’s?', about: ['s1'] }],
    statements: conversation(['theo', 'Murder the Bears.'], ['theo', "Michael's."]),
    currentStep: 'main1',
    expected: {
      entries: [
        entry('main1', 'theo', {
          type: 'cast',
          card: 'Murder',
          targets: [{ card: 'Grizzly Bears', controller: 'michael' }],
          effects: [{ type: 'move', object: { card: 'Grizzly Bears', controller: 'michael' }, to: 'graveyard', how: 'destroy' }],
        }, ['s1', 's2']),
      ],
    },
  },
  {
    id: 'follow-up-names-the-card-meant',
    checks: 'a follow-up tagged as answering "Which card did you mean?" is the card meant, not a second cast (ADR 0146; from a real game)',
    turnStart: seatedTable(),
    openQuestions: [{ kind: 'chooseObjects', askPlayer: 'p1', text: 'You said: "i play hinterland sanctifier". No card by that name is in this game. Which card did you mean to play?', about: ['s1'] }],
    statements: conversation(['p1', 'i play hinterland sanctifier'], ['p1', 'i play savannah lions']).map((s) =>
      s.id === 's2' ? { ...s, answering: 'You said: "i play hinterland sanctifier". No card by that name is in this game. Which card did you mean to play?' } : s,
    ),
    currentStep: 'main1',
    expected: { entries: [entry('main1', 'p1', { type: 'cast', card: 'Savannah Lions' }, ['s1', 's2'])] },
  },
  {
    id: 'tagged-statement-that-doesnt-answer',
    checks: 'a statement tagged as answering that is about something else is read as said, and the question stays open (ADR 0146)',
    turnStart: table('theo', [
      before('theo', { type: 'createToken', token: 'Zombie', count: 2, definition: { types: ['Creature'], power: 2, toughness: 2 } }),
      before('theo', { type: 'counters', target: { card: 'Zombie' }, kind: '+1/+1', delta: 1 }),
    ]),
    openQuestions: [{ kind: 'chooseObjects', askPlayer: 'theo', text: 'Which Zombie, the 2/2 or the 3/3?', about: ['s1'] }],
    statements: conversation(['theo', 'My Zombie attacks Michael.'], ['theo', 'I gain 2 life.']).map((s) =>
      s.id === 's2' ? { ...s, answering: 'Which Zombie, the 2/2 or the 3/3?' } : s,
    ),
    currentStep: 'declareAttackers',
    expected: {
      entries: [entry('declareAttackers', 'theo', { type: 'life', player: 'theo', delta: 2 }, ['s2'])],
      questions: [{ kind: 'chooseObjects', askPlayer: 'theo', about: ['s1'] }],
    },
  },
  {
    id: 'dismissed-question-not-asked-again',
    checks: 'a dismissed question is not asked again, and the rest of its statement still counts (ADR 0147)',
    turnStart: seatedTable(),
    dismissedQuestions: [{ kind: 'chooseObjects', askPlayer: 'p1', text: 'I don\'t see Hinterland Sanctifier. Which card did you mean?', about: ['s1'] }],
    statements: conversation(['p1', 'i play a forest and hinterland sanctifier'], ['p1', 'i cast sol ring']),
    currentStep: 'main1',
    expected: {
      entries: [entry('main1', 'p1', { type: 'playLand', card: 'Forest' }, ['s1']), entry('main1', 'p1', { type: 'cast', card: 'Sol Ring' }, ['s2'])],
    },
  },
  {
    id: 'no-question-when-clear',
    checks: 'a slightly misspoken name with only one match is read, not asked about',
    turnStart: table('theo'),
    statements: conversation(['theo', 'I cast Sarah Angel.']),
    currentStep: 'main1',
    expected: { entries: [entry('main1', 'theo', { type: 'cast', card: 'Serra Angel' }, ['s1'])] },
  },
];
