import assert from "node:assert/strict";
import test from "node:test";
import { planTimes, splitTime } from "../tools/reverse-planner/planner.mjs";

test("就寝が日付をまたぐ場合も、到着日を基準に表示する", () => {
  const plan = planTimes("09:00", 45, 45, 450);
  assert.deepEqual(splitTime(plan.bed), { dayLabel: "明日", clock: "00:00" });
  assert.deepEqual(splitTime(plan.bed - 10), { dayLabel: "今日", clock: "23:50" });
  assert.deepEqual(splitTime(plan.wake - 10), { dayLabel: "明日", clock: "07:20" });
  assert.deepEqual(splitTime(plan.leave), { dayLabel: "明日", clock: "08:15" });
  assert.deepEqual(splitTime(-4330), { dayLabel: "到着の4日前", clock: "23:50" });
});

test("存在しない時刻と範囲外の所要時間を拒否する", () => {
  assert.equal(planTimes("24:00", 45, 45, 450), null);
  assert.equal(planTimes("09:00", -1, 45, 450), null);
  assert.equal(planTimes("09:00", 45, 45, 1441), null);
  assert.equal(planTimes("09:00", 45, 45, NaN), null);
  assert.deepEqual(planTimes("00:00", 0, 0, 0), { bed: 0, wake: 0, leave: 0, arrival: 0 });
});
