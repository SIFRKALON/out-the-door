# Time To Go!

A personal departure board for Bushwick: when to leave for the next Manhattan-bound M, J, Z or L,
plus live door-to-door times to TMPL clubs and grocery stores.

Live at https://sifrkalon.github.io/out-the-door/ (add to Home Screen in Safari).

Paper view, a black-and-white board for e-ink screens or an old tablet on the wall: https://sifrkalon.github.io/out-the-door/eink/ (add `?flash=0` to skip the refresh flash).

## What it does
- Live MTA arrivals for Central Av, Myrtle Av–Broadway (M, J and Z on one row), Jefferson St and Morgan Av, minus the real walk and a minute of slack.
- Ranked by when you'd actually reach Manhattan (the first Manhattan stop), with an "in Manhattan by" time on every row.
- Runs on New York time wherever the phone is. If one MTA feed fails the others stay up, and times older than 3 minutes are greyed out.
- Tap a train to pin it: the big countdown follows it, it chimes at 2 minutes and at "Time To Go!", and the screen stays on.
- Look: 1904 tile work for ornament (mosaic band, cream station-name plaques), 1970 Vignelli/Unimark signage for information (Helvetica, black bands, route bullets), thin map lines for the trains.
- Weather and air-quality heads-ups only when you need to do something; a late-night note when the M isn't running into Manhattan.
- Service notices for your lines, tucked away.
- TMPL and Groceries tabs: how soon you could actually be there, using live arrivals at the exit station.

## Files
- `index.html`, `style.css`: the page
- `app.js`: picks the train, draws the page, handles taps (pin, chime, keep-awake, moon, gold number)
- `data.js`: MTA trains and alerts, Open-Meteo weather and air quality, sunset/moon line
- `places.js`: door-to-door times for the TMPL, Groceries and Wander tabs (parks, waterfronts, free museums), with opening hours and free windows
- `mosaic.js`: the tile band, station-tablet sign, mosaic train lines
- `fx.js`: the living background (sky, weather, Grand Central ceiling at night, the little L and M, visitors)
- `pretend.js`: tap SIFRKALON to preview any weather, time, moon or visitor
- `sound.js`: the optional soundscape (Sound button in the footer), generated live with Web Audio: a soft city hum, a train rumble now and then, rain and wind from the weather, quiet bell tones (a major chord by day, a softer one at night).
- `eink/`: the Paper view. Same live data (`data.js`), drawn in plain black and white, redrawn every 30 seconds; tap anywhere to refresh
- `suncalc.js`: SunCalc 1.9.0 by Vladimir Agafonkin (BSD-2-Clause, see `suncalc-LICENSE.txt`)
