export const MAX_PARTICIPANTS = 120;
export const MAX_TEAMS = 24;
export const MAX_NAME_LENGTH = 60;

export function readNames(text) {
  return text.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
}

function randomIndex(size) {
  const ceiling = 2 ** 32;
  const limit = ceiling - (ceiling % size);
  const value = new Uint32Array(1);
  do {
    crypto.getRandomValues(value);
  } while (value[0] >= limit);
  return value[0] % size;
}

function shuffle(items, pick) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const next = pick(index + 1);
    [shuffled[index], shuffled[next]] = [shuffled[next], shuffled[index]];
  }
  return shuffled;
}

export function splitTeams(participants, teamCount, pick = randomIndex) {
  if (!Array.isArray(participants) || participants.length < 2 || participants.length > MAX_PARTICIPANTS) return null;
  if (!Number.isInteger(teamCount) || teamCount < 2 || teamCount > Math.min(participants.length, MAX_TEAMS)) return null;

  const teams = Array.from({ length: teamCount }, () => []);
  const order = shuffle(Array.from(teams.keys()), pick);
  const roster = shuffle(participants, pick);
  for (const [index, participant] of roster.entries()) {
    teams[order[index % teamCount]].push(participant);
  }
  return teams;
}
