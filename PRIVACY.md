# Privacy

Next in line is a personal project. It changes the title and thumbnail of one YouTube video to show that channel's latest subscriber. Only the channel's owner signs in to it.

**What it reads.** From the owner's YouTube channel: the subscribers whose subscriptions are public, with their channel name, channel id, profile picture and the time they subscribed. It also reads the video's own details and its recent comments: who commented, not what they wrote, to ask YouTube whether they subscribe. People who keep their subscriptions private are never seen.

**What becomes public.** Your channel name and profile picture can appear in the video's title and thumbnail for a while. Your channel name, your place in line and a picture of your thumbnail (made when you join the line, and again at your turn) are kept in a public Google Sheet and Drive folder. The names and channel ids of people in line, and the ids of people who had a turn, are in `state.json` in this repository.

**What it doesn't do.** It doesn't sell anything, show adverts or send your details to anyone beyond YouTube, Google Drive, Google Sheets and GitHub, which it runs on. Profile pictures are checked for nudity on the machine that runs it and aren't sent anywhere for that.

**Staying out or being removed.** Keep your subscriptions private and you'll never appear. To be taken off, open an issue in this repository or comment on the video.

It uses YouTube API Services. See the [YouTube Terms of Service](https://www.youtube.com/t/terms) and the [Google Privacy Policy](https://policies.google.com/privacy). The owner can cut off its access at any time in [Google's security settings](https://myaccount.google.com/connections).
