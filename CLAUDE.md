# Next in line

A YouTube video whose title and thumbnail show each subscriber in turn. Read README.md for what it does and how it's set up.

## Where things are
- `src/run.js` one pass: find new people, queue them, give the next one a turn, file the proof
- `src/google.js` all YouTube, Sheets and Drive calls
- `src/thumbnails.js` the simple designs and the proof picture, as HTML and CSS
- `src/render.js` draws them with Chrome, and the nudity check
- `state.json` the queue. The workflow commits it after every run. Never edit it while a run is going.

## Rules
- Run `npm test` before every push. It uses a pretend Google (`test/fake-google.mjs`) and touches nothing real. Set `CHROME_PATH` if Chrome isn't found.
- Two dependencies on purpose: `playwright-core` (drawing) and `obscenity` (name filter). Runs should stay fast.
- Nobody may lose their place. Take a person off the line only after YouTube accepted both the thumbnail and the title.
- `videos.update` wipes whatever you don't send back. Always resend category, description, tags and languages.
- Names are untrusted: escape them in HTML, and write them to the sheet as strings, never formulas.
- Thumbnails must read at 168x94. Keep the bottom right corner clear for YouTube's timestamp.
- Never print or commit secrets, or log blocked names. The repo and its logs are public.
- The thumbnail stays simple: white background, profile picture in a circle, a few words, an arrow, and the crown the owner asked for. The owner rejected busier designs.
- One bad name, picture or Google error must never stop the line for everyone else.

## Learned the hard way
- `myRecentSubscribers` left out a new public subscriber for over an hour, while `subscriptions?channelId=X&forChannelId=me` showed them right away. That's why commenters are checked one by one.
- GitHub's cron didn't fire for this new repo, so every run starts the next one.

## Not done yet
- Not connected to a real channel yet, and never run on GitHub's machines. The Google calls have only run against the pretend version.
