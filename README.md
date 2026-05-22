# Midnight Syndicate

A cinematic browser-based Mafia social deduction game prototype built with plain HTML, CSS, and JavaScript.

## Included features

- Public matchmaking and password-capable custom rooms
- Host controls for Mafia count, Jester count, vote timer, bots, kicks, and invites
- Exactly 11 playable roles: Mafia, Godfather, Doctor, Detective, Sheriff, Jester, Bomber, Witch, Mayor, Bodyguard, Civilian
- Dynamic role assignment, day/night cycle, discussion, voting, night actions, eliminations, role reveals, and win detection
- Global day chat, Mafia night chat, dead chat, emoji-style reactions, voice permission adapter, Last Will notes, and moderation reports
- Roles-in-game panel, player stats, MVP voting, leaderboard, match history, friends list, and 20 avatar choices
- Full action log with timestamps and JSON export for replay/server ingestion
- Responsive PC/mobile UI with cinematic transitions and PWA metadata

## Architecture note

This build uses a local realtime adapter with `BroadcastChannel` and local storage so it can run immediately without dependencies. The client state is separated into room, match, player, action, chat, log, moderation, stats, and profile models. A production backend can replace the adapter with WebSockets, authoritative timers, signed reconnect tokens, database persistence, voice relay, anti-cheat validation, and account services.

## Run locally

```powershell
npm.cmd start
```

Then open:

```text
http://localhost:3000
```

## Play with a friend on the same Wi-Fi

1. Start the server on your PC with `npm.cmd start`.
2. Keep that terminal open.
3. Open the game on your PC and copy the LAN invite URL shown in the top bar or lobby.
4. Your friend opens that URL on their device, for example `http://192.168.x.x:3000`.

If Windows Firewall asks, allow Node.js on private networks. The built-in multiplayer server stores rooms and matches in memory, so restarting the server resets live lobbies.

## Tests

```powershell
npm.cmd test
```
