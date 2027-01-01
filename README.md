# Baseball Versus

A 1v1 online baseball game. One player pitches, the other hits, then you swap. Fielders and runners play on their own.

## Play

Double-click **START GAME.bat**. It starts the game server and opens http://localhost:3000. Keep the black window open while you play.

- **Friend on the same Wi-Fi:** choose *Play a friend* and send them the invite link. If Windows asks, allow Node.js on private networks.
- **Friend somewhere else:** host the game online (below) and share that address.
- **Your team:** nine batters and four pitchers, each with their own look and skills. Set them up in the locker room under *Team*, and bring in relievers during a match with *Bullpen*.
- **Series:** choose *Series* for a best of 3, 5 or 7 against a friend. The same setting is in the practice lobby.
- **Three to twelve friends:** choose *Tournament* and share the one link. The host starts it, the draw is random, and one loss knocks you out. Anyone waiting can watch the live matches.
- **Career:** choose *Career mode*. Create a player, earn coins and levels, buy and sell teammates, and climb five leagues to the World Series. It is saved in your browser; a save code moves it to another device.
- **Alone:** choose *Practice against the computer*.

## Put it online

`render.yaml` is set up for [Render](https://render.com)'s free plan. Push this folder to a GitHub repository, then in Render choose *New > Blueprint* and pick the repository. Every later push updates the live game. The free server sleeps after 15 quiet minutes, so the first visitor then waits about a minute. Updating or restarting the server ends any match in progress.

Any other host that runs Node 18 or newer also works: start command `node server/index.js`, and it reads `PORT`.

## Controls

| | |
|---|---|
| Pitch | `1`–`7` pick a pitch, mouse aims, hold left button and let go in the gold arc, then click again as the marker crosses the green zone |
| Hit | Mouse moves the ring, left click swings, right click is a power swing |
| Hit by a pitch | `F` charges the mound, or take your base |
| Fight | Left click jabs, right click throws a haymaker, hold `Space` to block |
| After a homer | `Space` skips the celebration |
| Use your power-up | `Q` when the bar is full |
| Menu | `Esc` |

On a phone or tablet the game switches to touch: drag anywhere to aim, then use the Throw, Swing, Power, Jab, Haymaker and Block buttons. It works upright or sideways.

## Stadiums

Thirteen parks, five of them down to earth with day, sunset and night. The host also picks the weather, the ball, who is in the crowd and how full the seats are. In the locker room each player picks a batting stance and a swing type (`STANCES` and `SWINGS` in `shared/data.js`), each with a small upside and a small cost. *Stadium builder* on the main menu makes custom ones; they are saved in your browser and sent to your opponent when you play.

## House rules

A half-inning also ends after 8 runs. A 10-run lead at the end of an inning ends the match. Extra innings start with a runner on second.

## Where things are

- `shared/data.js` pitches, archetypes, builds, celebrations, maps and looks. Change numbers here to rebalance.
- `shared/parks.js` weather, balls and the stadium builder's options. `parkFor()` combines them with the park; `cleanPark()` checks custom stadiums sent by players.
- `shared/traits.js` the strengths that switch on by situation (inside or outside pitches, runners on base and so on).
- `shared/physics.js` ball flight, contact and fielding, used by both server and browser.
- `server/` the web server, match rules and computer opponent. The server decides every outcome.
- `shared/career.js` career rules: leagues, seasons, playoffs, coins, levels, the market and save cleaning. `public/js/career.js` has its screens.
- `server/cup.js` tournaments: the players, the bracket and the clock between matches. Each match is an ordinary room.
- `public/js/` `maps.js` the ballpark and the first six worlds, `scenery.js` the newer parks, weather and ball designs, `places.js` the cave, reef, mountain top, rooftop and cruise ship, `pets.js` the crowds, `body.js` athlete shapes, `beasts.js` animal and other characters, `clothes.js` skin, fur and outfits, `figure.js` athletes, `motion.js` animations, `music.js` the six EDM songs, `audio.js` every other sound, `engine.js` camera and drawing, `main.js` screens and controls.
- A pitch mix is three to seven pitches plus focus points (`cleanMix`, `focusMods` and `MIXES` in `shared/data.js`). Saved mixes stay in the player's browser.
- Online matches start on Pro; practice starts on Rookie. Difficulty numbers live in `TEMPOS` in `shared/data.js`.
- Swings are graded on timing and contact. Perfect on both is a Perfect Perfect (`resolveSwing` in `shared/physics.js`). Perfect pitches and strikes on the edge make hitting harder and build energy (`server/room.js`).
- `npm test` runs the rules and network tests. `node test/balance.mjs` prints how each park plays.

Three.js, ws, Big Shoulders and Barlow are bundled under their own open licences.
