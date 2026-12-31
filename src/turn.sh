#!/usr/bin/env bash
# One turn: wait out the last bit of the current person's time, give the next person theirs, save the line.
if [ "$BUTTON" = auto ] || [ -z "$BUTTON" ]; then
  export BUTTON=
  left=$(node -e '
    const fs = require("fs"); if (!fs.existsSync("state.json")) process.exit();
    const s = JSON.parse(fs.readFileSync("state.json")), c = JSON.parse(fs.readFileSync("config.json"));
    const left = Math.ceil(((s.lastTurn ?? 0) + (c.minutesEach ?? 8) * 60e3 - Date.now()) / 1000);
    if (left > 0) console.log(Math.min(left, 240));')
  [ -n "$left" ] && echo "Waiting $left seconds for the current person's time to finish." && sleep "$left"
fi
node src/run.js; result=$?
[ "$BUTTON" = check ] && exit $result
[ -f state.json ] || exit $result
git add state.json
git diff --cached --quiet && exit $result
git -c user.name="next in line" -c user.email="actions@users.noreply.github.com" commit -qm "Next in line"
# If you pushed something at the same moment, try again on top of it. Losing this would give someone a second turn.
for try in 1 2 3 4 5; do
  git pull -q --rebase -X theirs && git push -q && exit $result
  git rebase --abort 2>/dev/null || true
  sleep $((try * 3))
done
echo "Couldn't save the line to the repo."
exit 1
