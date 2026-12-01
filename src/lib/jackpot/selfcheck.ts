import { buildView, demargin, engineRecords, hybridProbs, playSlip, toCsv } from "./model";
import { parseSlip } from "./parse";
import { makeSampleBook } from "./sample";

const problems: string[] = [];

function check(cond: boolean, message: string) {
  if (!cond) problems.push(message);
}

const fair = demargin(2, 3, 4);
check(Math.abs(fair[0] + fair[1] + fair[2] - 1) < 1e-9, "demargin does not sum to 1");

const still = hybridProbs([2, 3.4, 3.8], [2, 3.4, 3.8], 0.5, 0, null);
check(still.p.every((value, index) => Math.abs(value - still.pMkt[index]) < 1e-9), "zero move should match the market");

const pushed = hybridProbs([1.5, 4, 6], [1.8, 3.6, 4.4], 0.5, 0, null);
check(pushed.pMkt[0] > demargin(1.8, 3.6, 4.4)[0], "home price shortened");
check(pushed.p[0] > pushed.pMkt[0], "steam follow should extend the move");
check(Math.abs(pushed.p[0] + pushed.p[1] + pushed.p[2] - 1) < 1e-9, "model probs must sum to 1");
check(/^[1X2]{2}$/.test(pushed.double) && [...pushed.double].every((ch, i, arr) => i === 0 || "1X2".indexOf(arr[i - 1]) < "1X2".indexOf(ch)), "double order");

const voiced = hybridProbs([2.2, 3.2, 3.2], [2.2, 3.2, 3.2], 0, 0.1, [0, 0, 1]);
const quiet = hybridProbs([2.2, 3.2, 3.2], [2.2, 3.2, 3.2], 0, 0, null);
check(voiced.p[2] > quiet.p[2], "a unanimous away voice should lift away");

const lines = Array.from({ length: 17 }, (_, i) => `Home ${i + 1} vs Away ${i + 1} 1.${50 + i} 3.40 5.20`).join("\n");
check(parseSlip(lines, 17).length === 17, "line parser missed a full mega coupon");
check(parseSlip("home,away,odds_1,odds_x,odds_2\nA,B,1.50,3.40,6.00\n", 1).length === 1, "csv parser");

const block = ["Arsenal", "Wolves", "1.36", "4.80", "8.50"].join("\n");
check(parseSlip(block, 1)[0]?.home === "Arsenal", "block parser");

const book = makeSampleBook("mega");
const view = buildView("mega", book, 0.5, 0.1);
check(view.ready, view.reason ?? "sample mega not ready");
check(view.sms?.startsWith("MJP#") === true && view.sms.split(",").length === 17, "mega sms");
check(view.dayLabels.length === 3, "three sample days");
check(view.rows[0]?.trail.length === 3, "home price trail");
const played = playSlip("mega", view.rows, []);
check(played?.sms === "MJP#" + view.rows.map((row) => row.pick).join("#"), "mega hash sms");
check(played?.lines === 1 && played.shillings === 99, "one line is KSh 99");
const doubled = playSlip("mega", view.rows, [{ game_id: 1, code: "1X" }]);
check(doubled?.sms.startsWith("MJP#1X#") === true && doubled.lines === 2 && doubled.shillings === 198, "one double");
check(view.dirty === false, "sample board should match the last stamp");
check(view.movers.length > 0, "sample should show steam");

const mid = buildView("midweek", makeSampleBook("midweek"), 0.5, 0.1);
check(mid.sms?.startsWith("JP#") === true && mid.sms.split(",").length === 13, "midweek sms");
const midPlay = playSlip("midweek", mid.rows, []);
check(midPlay?.sms === "JP#" + mid.rows.map((row) => row.pick).join(""), "midweek compact sms");

const file = engineRecords("mega", book, 0.5, 0.1, "2026-11-28T21:00+03:00");
check(!!file, "engine file");
if (file) {
  const csv = toCsv(file.columns, file.records);
  check(csv.startsWith("jackpot,snapshot_ts,game_id,"), "csv header");
  check(file.records.length === 17, "17 engine rows");
  check(file.columns.includes("odds_1_day3") && file.columns.includes("open_1") && file.columns.includes("gain_if_doubled"), "engine columns");
  const parsed = JSON.parse(file.json) as { single_line: string; days: Record<string, string> };
  check(parsed.single_line === view.sms, "json sms");
  check(parsed.days.day1 === "2026-11-26" && parsed.days.day3 === "2026-11-28", "day map");
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("selfcheck ok");
