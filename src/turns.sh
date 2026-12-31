#!/usr/bin/env bash
# Runs once. If people are waiting, stays for up to 6 turns, a few minutes each, and saves the line after every one.
# That keeps turns on time even when GitHub starts scheduled runs late.
save() {
  [ -f state.json ] || return 0
  git add state.json
  git diff --cached --quiet && return 0
  git -c user.name="next in line" -c user.email="actions@users.noreply.github.com" commit -qm "Next in line"
  # If you pushed something at the same moment, try again on top of it. Losing this would give someone a second turn.
  for try in 1 2 3 4 5; do
    git pull -q --rebase -X theirs && git push -q && return 0
    git rebase --abort 2>/dev/null || true
    sleep $((try * 3))
  done
  echo "Couldn't save the line to the repo."
  return 1
}
for turn in 1 2 3 4 5 6; do
  node src/run.js; result=$?
  [ "$BUTTON" = check ] && exit $result
  save || exit 1
  [ $result -ne 0 ] && exit $result
  export BUTTON=
  # How long until the next person's turn? Nothing if nobody is waiting or we have to stop for now.
  wait=$(node -e '
    const s = JSON.parse(require("fs").readFileSync("state.json")), c = JSON.parse(require("fs").readFileSync("config.json"));
    const go = s.line.length && !s.paused && Date.now() > s.waitUntil && s.quotaDay !== s.day;
    console.log(go ? Math.max(5, Math.ceil((s.lastTurn + (c.minutesEach ?? 8) * 60e3 - Date.now()) / 1000)) : "");')
  [ -z "$wait" ] || [ $turn = 6 ] && break
  echo "Next turn in $wait seconds."
  sleep "${TEST_WAIT:-$wait}"
done
