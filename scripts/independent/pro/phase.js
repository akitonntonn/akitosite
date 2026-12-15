'use strict';

globalThis.KaradaPhase = (() => {
  const dayMs = 86_400_000;
  const labels = { gain: '増量期（バルク）', lose: '減量期', maintain: '維持期' };
  const japanDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  function today() {
    const parts = Object.fromEntries(japanDate.formatToParts(new Date()).map(part => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  const timeOf = date => Date.parse(date + 'T00:00:00Z');
  const dateOf = time => new Date(time).toISOString().slice(0, 10);
  const roundWeight = value => Math.round(value * 10) / 10;

  function direction(profile) {
    if (!profile.targetWeight) return profile.goal;
    if (profile.targetDirection) return profile.targetDirection;
    const difference = roundWeight(profile.targetWeight - profile.weight);
    return difference > 0 ? 'gain' : difference < 0 ? 'lose' : 'maintain';
  }

  function calculate(profile, todayKey = today()) {
    const squareMetres = (profile.height / 100) ** 2;
    const bmi = profile.weight / squareMetres;
    const targetBmi = profile.targetWeight ? profile.targetWeight / squareMetres : null;
    const minimumBmi = profile.age >= 65 ? 21.5 : profile.age >= 50 ? 20 : 18.5;
    const intent = direction(profile);
    const difference = profile.targetWeight ? roundWeight(profile.targetWeight - profile.weight) : null;
    const achieved = difference !== null && (
      profile.targetReached === true || difference === 0 ||
      (intent === 'gain' && difference < 0) || (intent === 'lose' && difference > 0)
    );
    const blockedLoss = intent === 'lose' && !achieved && (
      bmi <= minimumBmi || (targetBmi !== null && targetBmi < minimumBmi)
    );
    const phase = achieved || blockedLoss ? 'maintain' : intent;
    const result = { phase, bmi, targetBmi, minimumBmi, difference, achieved, blockedLoss, today: todayKey };
    if (!difference || phase === 'maintain') return result;

    const directionSign = phase === 'gain' ? 1 : -1;
    // These are planning assumptions, independent of the calorie estimate.
    const planningPace = phase === 'gain'
      ? Math.min(profile.weight * 0.0025, 0.35)
      : Math.min(profile.weight * 0.005, 0.5);
    const startTime = timeOf(todayKey);
    const desiredTime = profile.targetDate ? timeOf(profile.targetDate) : NaN;
    const daysToDeadline = (desiredTime - startTime) / dayMs;
    const requiredPace = daysToDeadline > 0 ? Math.abs(difference) * 7 / daysToDeadline : null;
    const pace = requiredPace === null ? planningPace : Math.min(requiredPace, planningPace);
    const durationDays = Math.ceil(Math.abs(difference) * 7 / pace - 1e-9);
    const checkpointDays = Math.min(28, durationDays);
    const checkpointWeight = checkpointDays === durationDays ? profile.targetWeight
      : roundWeight(profile.weight + directionSign * pace * checkpointDays / 7);
    return {
      ...result, durationDays, pace, planningPace, requiredPace,
      deadlineTooSoon: requiredPace !== null && requiredPace > planningPace + 1e-9,
      deadlinePassed: Boolean(profile.targetDate) && daysToDeadline <= 0,
      endDate: dateOf(startTime + durationDays * dayMs),
      checkpointDate: dateOf(startTime + checkpointDays * dayMs),
      checkpointWeight
    };
  }

  return { calculate, direction, labels, today };
})();
