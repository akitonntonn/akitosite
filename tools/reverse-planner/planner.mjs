const MINUTES_PER_DAY = 1440;

export function planTimes(arrival, travel, prep, sleep) {
  if (typeof arrival !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(arrival)) return null;
  if (![travel, prep, sleep].every(minutes => Number.isInteger(minutes) && minutes >= 0 && minutes <= MINUTES_PER_DAY)) return null;
  const [hours, minutes] = arrival.split(":").map(Number);
  const arrivalMinutes = hours * 60 + minutes;
  const leave = arrivalMinutes - travel;
  const wake = leave - prep;
  return { bed: wake - sleep, wake, leave, arrival: arrivalMinutes };
}

export function splitTime(minutes) {
  const day = Math.floor(minutes / MINUTES_PER_DAY);
  const withinDay = minutes - day * MINUTES_PER_DAY;
  const clock = [Math.floor(withinDay / 60), withinDay % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  const dayLabel = { 0: "明日", [-1]: "今日", [-2]: "昨日", [-3]: "一昨日" }[day] ?? `到着の${-day}日前`;
  return { dayLabel, clock };
}

function setupPlanner(form) {
  const timeline = document.getElementById("timeline");
  const error = document.getElementById("plan-error");
  const fields = form.elements;

  function render() {
    const plan = form.checkValidity() && planTimes(
      fields.arrival.value,
      fields.travel.valueAsNumber,
      fields.prep.valueAsNumber,
      fields.sleepHours.valueAsNumber * 60 + fields.sleepMinutes.valueAsNumber,
    );
    timeline.hidden = !plan;
    error.hidden = Boolean(plan);
    if (!plan) return;

    for (const row of timeline.tBodies[0].rows) {
      const step = row.dataset.step;
      const extra = step === "bed" || step === "wake" ? 10 : 0;
      for (const [index, minutes] of [plan[step], plan[step] - extra].entries()) {
        const { dayLabel, clock } = splitTime(minutes);
        const dayElement = document.createElement("span");
        const clockElement = document.createElement("strong");
        dayElement.textContent = dayLabel;
        clockElement.textContent = clock;
        row.cells[index + 1].replaceChildren(dayElement, clockElement);
      }
    }
  }

  form.addEventListener("input", render);
  form.addEventListener("submit", event => event.preventDefault());
  render();
}

if (typeof document !== "undefined") setupPlanner(document.getElementById("plan"));
