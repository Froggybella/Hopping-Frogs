# Hopping Frogs shared records

The game stays on GitHub Pages. The optional Cloudflare Worker and D1 database count visits and provide a shared leaderboard, without storing IP addresses, visitor identities, or emails in the application database.

## Activate once

1. In your Cloudflare account, create a D1 database for Hopping Frogs and run `scores-schema.sql` in its console.
2. Deploy `score-worker.mjs` as a Worker. Add the D1 database binding named `DB`. Use a workers.dev URL or another HTTPS URL you control.
3. Open the deployed Worker's `/stats` endpoint. A new database should return `{"visits":0,"scores":[]}`.
4. Set the `data-score-api` attribute on the rankings panel in `index.html` to the HTTPS Worker URL (no trailing slash) and commit to GitHub Pages.
5. Check the live game with two devices. A new browser tab should count a visit; after a test player opts in and clears a level, the second device should see their nickname and score.

If the API is unconfigured or temporarily unavailable, the game still runs with browser-local rankings. No visit data is sent while it is unconfigured.

## What is recorded

- Visits are daily aggregate counts, not unique people. Reloads in the same tab are not counted again. No visitor identifier is sent by the game when counting visits.
- After opt-in and a completed level, the database stores a random per-profile identifier as a hash, the player's chosen nickname, their highest cleared level, the best time on that level, and total coins. Nicknames and scores are public. Previously published scores remain if sharing is unchecked.
- This is a casual guest leaderboard, not an authenticated or cheat-proof competition. A player on another browser can see the same public standings, but their local profile does not automatically follow them to another device.
