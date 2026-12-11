import assert from "node:assert/strict";
import test from "node:test";
import { MAX_PARTICIPANTS, MAX_TEAMS, readNames, splitTeams } from "../tools/team-split/teams.mjs";

test("呼び名は空行と前後の空白を除き、行ごとに扱う", () => {
  assert.deepEqual(readNames("  あお \r\n\r\nクマ🐻\n  まつ、B  \n"), ["あお", "クマ🐻", "まつ、B"]);
});

test("指定範囲のすべての組み合わせで、全員が重複なく入って人数差は最大1人", () => {
  for (let people = 2; people <= MAX_PARTICIPANTS; people++) {
    const roster = Array.from({ length: people }, (_, index) => index);
    for (let teamCount = 2; teamCount <= Math.min(people, MAX_TEAMS); teamCount++) {
      const teams = splitTeams(roster, teamCount, size => Math.floor(size / 2));
      const sizes = teams.map(team => team.length);
      assert.equal(teams.length, teamCount);
      assert.ok(Math.min(...sizes) > 0 && Math.max(...sizes) - Math.min(...sizes) <= 1);
      assert.deepEqual(teams.flat().sort((a, b) => a - b), roster);
    }
  }
  assert.deepEqual(splitTeams(["A", "B", "C", "D"], 2).map(team => team.length), [2, 2]);
});

test("余りの参加者が入るチームはシャッフルに応じて変わる", () => {
  const roster = ["A", "B", "C", "D", "E", "F", "G"];
  assert.deepEqual(splitTeams(roster, 3, size => size - 1).map(team => team.length), [3, 2, 2]);
  assert.deepEqual(splitTeams(roster, 3, () => 0).map(team => team.length), [2, 3, 2]);
  assert.deepEqual(roster, ["A", "B", "C", "D", "E", "F", "G"]);
});

test("参加人数とチーム数が範囲外のときは結果を作らない", () => {
  for (const [people, teams] of [
    [0, 2], [1, 2], [MAX_PARTICIPANTS + 1, 2], [2, 1], [2, 3], [4, 2.5], [MAX_PARTICIPANTS, MAX_TEAMS + 1],
  ]) assert.equal(splitTeams(Array(people).fill("name"), teams), null);
});
