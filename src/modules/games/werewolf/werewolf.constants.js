const MIN_PLAYERS = 5;
const MAX_PLAYERS = 12;

const DEFAULT_NIGHT_MS = 35_000;
const DEFAULT_DAY_MS = 120_000;
const DEFAULT_VOTE_MS = 30_000;
const DEFAULT_HUNTER_MS = 20_000;

const PHASES = Object.freeze({
  NIGHT: 'NIGHT',
  DAY: 'DAY',
  VOTING: 'VOTING',
  HUNTER_SHOT: 'HUNTER_SHOT',
  GAME_OVER: 'GAME_OVER',
});

const ROLES = Object.freeze({
  BODYGUARD: { name: 'BODYGUARD', faction: 'TOWN', priority: 1, desc: 'Protect a player. If attacked, you die instead.' },
  DOCTOR: { name: 'DOCTOR', faction: 'TOWN', priority: 2, desc: 'Heal a player from Werewolf attacks (1 self-heal max).' },
  WEREWOLF: { name: 'WEREWOLF', faction: 'MAFIA', priority: 3, desc: 'Eliminate a villager each night with your pack.' },
  WITCH: { name: 'WITCH', faction: 'TOWN', priority: 4, desc: 'Use 1 Life Potion (save target) or 1 Death Potion (poison).' },
  SEER: { name: 'SEER', faction: 'TOWN', priority: 5, desc: 'Investigate one player each night to learn if they are a Werewolf.' },
  HUNTER: { name: 'HUNTER', faction: 'TOWN', priority: 99, desc: 'When eliminated, immediately shoot one living player.' },
  JESTER: { name: 'JESTER', faction: 'NEUTRAL', priority: 99, desc: 'Trick the village into voting you out during the day to win.' },
  VILLAGER: { name: 'VILLAGER', faction: 'TOWN', priority: 99, desc: 'Find and vote out the Werewolves during the day.' },
});

const ROLE_DISTRIBUTION = Object.freeze({
  5: ['WEREWOLF', 'SEER', 'DOCTOR', 'VILLAGER', 'VILLAGER'],
  6: ['WEREWOLF', 'SEER', 'DOCTOR', 'HUNTER', 'VILLAGER', 'VILLAGER'],
  7: ['WEREWOLF', 'WEREWOLF', 'SEER', 'DOCTOR', 'HUNTER', 'VILLAGER', 'VILLAGER'],
  8: ['WEREWOLF', 'WEREWOLF', 'SEER', 'DOCTOR', 'HUNTER', 'VILLAGER', 'VILLAGER', 'VILLAGER'],
  9: ['WEREWOLF', 'WEREWOLF', 'SEER', 'DOCTOR', 'HUNTER', 'BODYGUARD', 'VILLAGER', 'VILLAGER', 'VILLAGER'],
  10: ['WEREWOLF', 'WEREWOLF', 'SEER', 'DOCTOR', 'HUNTER', 'BODYGUARD', 'JESTER', 'VILLAGER', 'VILLAGER', 'VILLAGER'],
  11: ['WEREWOLF', 'WEREWOLF', 'WEREWOLF', 'SEER', 'DOCTOR', 'HUNTER', 'BODYGUARD', 'WITCH', 'JESTER', 'VILLAGER', 'VILLAGER'],
  12: ['WEREWOLF', 'WEREWOLF', 'WEREWOLF', 'SEER', 'DOCTOR', 'HUNTER', 'BODYGUARD', 'WITCH', 'JESTER', 'VILLAGER', 'VILLAGER', 'VILLAGER'],
});

module.exports = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  DEFAULT_NIGHT_MS,
  DEFAULT_DAY_MS,
  DEFAULT_VOTE_MS,
  DEFAULT_HUNTER_MS,
  PHASES,
  ROLES,
  ROLE_DISTRIBUTION,
};
