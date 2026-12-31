# Next in line

Your video's title and thumbnail show one subscriber at a time. Everyone who subscribes joins a line and gets a turn. Runs free on GitHub. No server.

Each turn:

1. The title becomes "{name} is my latest subscriber".
2. The thumbnail is redrawn with their profile picture.
3. A picture of how the video looked, with the view count, is saved to Google Drive.
4. A row with their name goes in a public Google Sheet, so they can search for themselves.

## Set up (about 20 minutes, once)

**Google** (https://console.cloud.google.com, free)

1. Make a project. Turn on **YouTube Data API v3**, **Google Sheets API** and **Google Drive API**.
2. Set up the OAuth consent screen as **External** and set it to **In production**. On "Testing" your sign-in dies after 7 days.
3. Create an OAuth client, type **Desktop app**. Keep the client ID and secret handy.

**Your computer** (needs Node.js and the GitHub CLI, signed in)

```
npm install
npm run connect
```

It opens two Google sign-ins: first the channel, then the account that should own the sheet. Google warns that the app isn't verified, which is expected because it's yours. The results go straight into this repo's secrets. Don't film this part.

**config.json**

- `videoId`: the part after `v=` in your video's link
- `design`: which thumbnail to use (see below)
- `title`: keep `{name}` in it
- `blockedWords`: starts empty, so fill it in before you launch
- `photo` and `face`: for the `interview` design, a 1280x720 JPEG of you and where the circle goes

**Go live:** in the repo, Settings, Secrets and variables, Actions, Variables: add `LIVE` with the value `yes`. Then Actions, Next in line, Run workflow.

After the first run, the log prints the sheet's link. Put it in your video's description.

## Thumbnails

`npm run preview` draws every design into `preview/`. `npm run preview -- hired "any name" face.jpg` tries one.
Designs: interview, you, paper, employee, hired, call, museum, ticket. They live in `src/thumbnails.js`.

## Buttons, from your phone too

GitHub app, Actions, Next in line, Run workflow:

- **remove-current**: this person's name or picture is bad. Moves on to the next person, and they never come back.
- **pause** and **resume**

## Limits

- YouTube only shows people whose subscriptions are public. The default is private. Someone who changes the setting later still gets in line within a day.
- A turn costs about 101 of YouTube's 10,000 daily units, so 90 turns a day is the ceiling.
- In a private repo, GitHub's free time covers a run every 30 minutes: 48 turns a day. In a public repo it's free every 15 minutes: change the cron line in `.github/workflows/next-in-line.yml`. Your secrets stay secret in a public repo, but `state.json` (the line) is visible.
- Check the first run in the Actions tab takes under a minute. GitHub rounds up, so 61 seconds costs double.
- GitHub sometimes starts scheduled runs late or drops one. Nobody loses their place.
- YouTube also limits how often thumbnails can change and doesn't publish the number. If it says slow down, the line waits two hours and carries on.
- Profile pictures go through an automatic nudity check. If one fails, or the check breaks, their initial is used instead. It can't read text or spot hateful images, so keep an eye on it.
- Don't run a title A/B test on this video. YouTube blocks title changes while one is active.
