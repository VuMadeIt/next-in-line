# Next in line

A YouTube video whose title and thumbnail show each subscriber in turn. Read README.md for what it does and how it's set up.

## Where things are
- `src/run.js` one pass: find new people, queue them, give the next one a turn, file the proof
- `src/google.js` all YouTube, Sheets and Drive calls
- `src/thumbnails.js` the eight designs and the proof picture, as HTML and CSS
- `src/render.js` draws them with Chrome, and the nudity check
- `state.json` the queue. The workflow commits it after every run. Never edit it while a run is going.

## Rules
- Run `npm test` before every push. It uses a pretend Google (`test/fake-google.mjs`) and touches nothing real. Set `CHROME_PATH` if Chrome isn't found.
- `playwright-core` is the only dependency on purpose: free GitHub minutes depend on a run staying under 60 seconds.
- Nobody may lose their place. Take a person off the line only after YouTube accepted both the thumbnail and the title.
- `videos.update` wipes whatever you don't send back. Always resend category, description, tags and languages.
- Names are untrusted: escape them in HTML, and write them to the sheet as strings, never formulas.
- Thumbnails must read at 168x94. Keep the bottom right corner clear for YouTube's timestamp.
- Never print or commit secrets.

## Not done yet
- Owner hasn't picked a design. `config.json` says `hired` for now.
- Not connected to a real channel yet. The Google calls have only run against the pretend version.
- `blockedWords` is empty.
