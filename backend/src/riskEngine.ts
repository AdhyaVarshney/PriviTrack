// Personalized anomaly scoring: instead of one fixed number for every admin,
// each request is judged against *that specific person's* normal behavior.
// Still fully rule-based (no ML) — this is the same baseline+deviation
// approach real UEBA tools (Splunk, Exabeam) use before any ML layer.

const HARD_CAP_RECORDS = 400; // no legitimate single query should ever need this many at once
const FLAG_SCORE_THRESHOLD = 60;

export interface RiskResult {
  score: number;
  flagged: boolean;
  reasons: string[];
}

export function computeRisk(params: {
  count: number;
  baselineAvg: number;
  simulateOffHours?: boolean;
}): RiskResult {
  const { count, baselineAvg, simulateOffHours } = params;
  const reasons: string[] = [];
  let score = 0;

  const ratio = count / Math.max(baselineAvg, 1);
  let volumeScore = 0;
  if (ratio >= 15) volumeScore = 70;
  else if (ratio >= 5) volumeScore = 45;
  else if (ratio >= 2) volumeScore = 20;

  if (volumeScore > 0) {
    score += volumeScore;
    reasons.push(
      `Volume anomaly: ${count} records requested vs personal baseline of ${baselineAvg}/session (${ratio.toFixed(1)}x normal) — +${volumeScore}`
    );
  }

  const hour = new Date().getHours();
  const isOffHoursNow = hour < 9 || hour >= 18;
  const offHours = simulateOffHours ?? isOffHoursNow;
  if (offHours) {
    score += 25;
    reasons.push("Off-hours access pattern — outside typical 9AM-6PM banking window — +25");
  }

  const hardCapHit = count >= HARD_CAP_RECORDS;
  if (hardCapHit) {
    reasons.push(`Hard cap exceeded: ${count} >= ${HARD_CAP_RECORDS} records — automatic flag regardless of baseline`);
  }

  const flagged = hardCapHit || score >= FLAG_SCORE_THRESHOLD;

  return { score: Math.min(score, 100), flagged, reasons };
}
