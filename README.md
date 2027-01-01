# Next in line

Your video's title and thumbnail show one subscriber at a time. Everyone who subscribes joins a line and gets a turn. Runs free on GitHub. No server.

Each turn:

1. If the title in `config.json` has `{name}` in it, it becomes their name.
2. The thumbnail becomes their profile picture in a circle, with "latest subscriber" and an arrow.
3. A picture of how the video looked, with the view count, is saved to Google Drive.
4. Everyone still waiting gets their picture early, linked in the sheet, so they can share it before their turn.
5. A live picture of the video in YouTube's own player is saved. If YouTube is slow to swap the thumbnail, it tries again on the next run.
6. A row with their name goes in a public Google Sheet, so they can search for themselves.

## Set up (about 20 minutes, once)

**Google** (https://console.cloud.google.com, free)

1. Make a project. Turn on **YouTube Data API v3**, **Google Sheets API** and **Google Drive API**.
2. Set up the OAuth consent screen as **External** and set it to **In production**. On "Testing" your sign-in dies after 7 days.
3. Create an OAuth client, type **Desktop app**. Press **Download JSON** and leave it in Downloads. `connect` finds it there if your project's id starts with `next-in-line`, and otherwise asks you to paste the ID and secret. Delete the file afterwards.

**Your computer** (needs Node.js and the GitHub CLI, signed in)

```
npm install
gh repo create next-in-line --public --source . --push
npm run connect
```

On Windows you can double-click `connect.bat` instead of the last line. It opens two Google sign-ins: first the channel, then the account that should own the sheet. Google warns that the app isn't verified, which is expected because it's yours. The results go straight into this repo's secrets. Don't film this part.

Your channel also needs a verified phone number (youtube.com/verify) or YouTube refuses custom thumbnails.

**config.json**

- `videoId`: your video's link, or just the part after `v=`. Changing it starts a fresh line.
- `design`: `crown`, `latest`, `next` or `plain` (see below)
- `title`: put `{name}` in it to show their name too. Without it, the title stays the same and only the thumbnail changes.
- `emptyTitle`: the title while nobody is up, for example right after you remove someone
- `friend`: optional, for testing. A channel id, and **check** tells you whether YouTube can see that they subscribe
- `minutesEach`: how long each person stays up
- `blockedWords`: English swearing and slurs are already blocked. Add anything else you don't want on your video.

**Check it.** Commit and push. In the repo: Actions, Next in line, Run workflow, **check**. It signs in, finds your video, finds your newest public subscriber and draws their thumbnail, without changing anything. Every line should say OK.

**Try it on an unlisted video first.** Put a test video in `config.json` and push. Then Settings, Secrets and variables, Actions, Variables: add `LIVE` with the value `yes`. Run workflow, **run**. Look at the video.

**Go live.** Put the real video in `config.json` and push. The line starts fresh by itself, and from then on it runs on its own.

After the first run, the log prints the sheet's link. Put it in your video's description.

## Thumbnails

- `crown`: "latest subscriber", an arrow and a gold crown on their picture
- `latest`: "latest subscriber" with an arrow pointing at their picture
- `next`: the same with "you're next"
- `plain`: just the picture

`npm run preview` draws them all into `preview/`. `npm run preview -- latest "any name" face.jpg` tries one. They live in `src/thumbnails.js`.

## Buttons, from your phone too

GitHub app, Actions, Next in line, Run workflow:

- **check**: tests everything without changing anything
- **run**: gives the next person their turn right now
- **remove-current**: takes this person's name and picture off the video straight away, then moves on. They never come back.
- **pause** and **resume**

## Limits

- **Ask people to comment.** YouTube's list of new subscribers can be hours behind. When someone comments, the program asks YouTube about that person directly, so they get in line within minutes.
- YouTube only shows people whose subscriptions are public. The default is private. Someone who changes the setting later still gets in line within a day.
- A turn costs about 101 of YouTube's 10,000 daily units, so 90 turns a day is the ceiling. With a title that stays the same it's about 51, so 170 turns a day, about one every 8 minutes.
- If YouTube's daily allowance runs out, it waits for the next day. Use a Google Cloud project that nothing else uses, because the allowance is shared by everything in the project.
- The repo is meant to be public, because GitHub then runs it free every 15 minutes. Your secrets stay hidden, but anyone can see the code and `state.json` (the line).
- If you make it private, change the cron line in `.github/workflows/next-in-line.yml` to `7,37 * * * *`. That's 48 turns a day inside GitHub's free time, as long as each run takes under a minute.
- GitHub sometimes starts scheduled runs late or drops one. Nobody loses their place.
- YouTube also limits how often thumbnails can change and doesn't publish the number. If it says slow down, the line waits two hours and carries on.
- Profile pictures go through an automatic nudity check. If one fails, or the check breaks, their initial is used instead. It can't read text or spot hateful images, so keep an eye on it.
- Don't run a title A/B test on this video. YouTube blocks title changes while one is active.
