// Places: live door-to-door time to TMPL clubs and grocery stores, using real-time arrivals
// at the exit station, plus measured walks (and a few minutes to change, for the clubs).
const CHANGE_MIN = 5;   // locker room: from the front desk to the sauna

// Exit walks measured on Google Maps (station → club entrance).
const STOP_NAMES = {
  D21: "Broadway–Lafayette", L03: "Union Sq", D15: "47–50 Sts", D20: "W 4 St", L01: "8 Av",
  M18: "Delancey–Essex", L06: "1 Av", F11: "Lexington Av/53", B08: "Lexington Av/63", L10: "Lorimer St", M13: "Lorimer St",
  D16: "42 St–Bryant Pk", D19: "14 St", F12: "5 Av/53", B10: "57 St", F09: "Court Sq–23 St", B04: "21 St–Queensbridge",
  L08: "Bedford Av", M16: "Marcy Av",
};
const MJZ = (stop, walk) => [{ route: "M", stop, walk }, { route: "J", stop, walk }, { route: "Z", stop, walk }];
const CLUBS = [
  { name: "Astor Place",     doing: "in the sauna",          exits: [{ route: "M", stop: "D21", walk: 8 }, { route: "L", stop: "L03", walk: 9 }] },
  { name: "Hell's Kitchen",  doing: "in the saltwater pool", exits: [{ route: "M", stop: "D15", walk: 9 }] },
  { name: "West Village",    doing: "in the infrared sauna", exits: [{ route: "M", stop: "D20", walk: 4 }, { route: "L", stop: "L01", walk: 10 }] },
  { name: "Avenue A",        doing: "in the infrared sauna", exits: [{ route: "M", stop: "M18", walk: 7 }, { route: "J", stop: "M18", walk: 7 }, { route: "Z", stop: "M18", walk: 7 }, { route: "L", stop: "L06", walk: 13 }] },
  { name: "Lexington",       doing: "at the spa",            exits: [{ route: "M", stop: "F11", walk: 1 }, { route: "M", stop: "B08", walk: 12 }, { route: "M", stop: "D15", walk: 13 }] },
];

// Groceries. Walks from Google Maps; homeWalk = walking the whole way from home, used when it beats the train.
const GROCERIES = [
  { name: "Essex Crossing", doing: "at Trader Joe's + Target", extra: 0,
    exits: [{ route: "M", stop: "M18", walk: 4 }, { route: "J", stop: "M18", walk: 4 }, { route: "Z", stop: "M18", walk: 4 }] },
  { name: "Lower East Side", doing: "at Lidl", extra: 0,
    exits: [{ route: "M", stop: "M18", walk: 4 }, { route: "J", stop: "M18", walk: 4 }, { route: "Z", stop: "M18", walk: 4 }] },
  { name: "Times Square", doing: "at Aldi", extra: 0, hours: [9, 21],   // 311 W 42nd St, opened June 2026
    exits: [{ route: "M", stop: "D16", walk: 11 }, { route: "M", stop: "D15", walk: 13 }] },
  { name: "Williamsburg", doing: "at Lidl", extra: 0, homeWalk: 38,
    exits: [{ route: "L", stop: "L10", walk: 4 }, { route: "M", stop: "M13", walk: 11 }, { route: "J", stop: "M13", walk: 11 }] },
];

// Wander: parks, gardens, the water, and museums that are free (or close to it) for New Yorkers.
// Walks here are estimated from the map (not yet checked on Google Maps), so they may be off by a few minutes.
// hours: [open, close] every day, or { day-of-week: [open, close] } (0 = Sunday; missing day = closed).
// free: when it's free, as [{ days, from, to }] or "always"; freeNote is what the row says.
const WANDER = [
  { name: "Bryant Park", doing: "in Bryant Park", hours: [7, 22], exits: [{ route: "M", stop: "D16", walk: 2 }, { route: "M", stop: "D15", walk: 9 }] },
  { name: "Central Park", doing: "by the Pond in Central Park", hours: [6, 24],
    exits: [{ route: "M", stop: "B10", walk: 6 }, { route: "M", stop: "F12", walk: 10 }, { route: "M", stop: "B08", walk: 11 }] },
  { name: "Washington Sq", doing: "under the arch", hours: [6, 24], exits: [{ route: "M", stop: "D20", walk: 5 }, { route: "M", stop: "D21", walk: 10 }, { route: "L", stop: "L03", walk: 12 }] },
  { name: "Union Square", doing: "in Union Square", market: [1, 3, 5, 6], hours: [0, 24],
    exits: [{ route: "L", stop: "L03", walk: 1 }, { route: "M", stop: "D19", walk: 8 }] },
  { name: "High Line", doing: "up on the High Line", hours: d => [7, d.getMonth() >= 11 || d.getMonth() <= 2 ? 19 : 22], exits: [{ route: "L", stop: "L01", walk: 9 }] },
  { name: "Little Island", doing: "on Little Island", hours: [6, 24], exits: [{ route: "L", stop: "L01", walk: 11 }] },
  { name: "Williamsburg waterfront", doing: "on the river at Domino Park", hours: [6, 24], exits: [{ route: "L", stop: "L08", walk: 15 }, ...MJZ("M16", 17)] },
  { name: "Marsha P. Johnson", doing: "on the East River shore", hours: [6, 24], exits: [{ route: "L", stop: "L08", walk: 11 }] },
  { name: "Two Bridges", doing: "on the swings at Pier 35", exits: MJZ("M18", 16) },
  { name: "Maria Hernandez", doing: "in the park around the corner", homeWalk: 10, hours: [6, 24], exits: [] },
  { name: "The Met", doing: "at the Met", free: "always", freeNote: "Pay what you wish with NY ID",
    hours: { 0: [10, 17], 1: [10, 17], 2: [10, 17], 4: [10, 17], 5: [10, 21], 6: [10, 21] },
    exits: [{ route: "M", stop: "B08", walk: 25 }, { route: "M", stop: "B10", walk: 30 }] },
  { name: "MoMA", doing: "at MoMA", free: [{ days: [5], from: 17.5, to: 20.5 }], freeNote: "Free Fridays 5:30–8:30 with NY ID",
    hours: { 0: [10.5, 17.5], 1: [10.5, 17.5], 2: [10.5, 17.5], 3: [10.5, 17.5], 4: [10.5, 17.5], 5: [10.5, 20.5], 6: [10.5, 19] },
    exits: [{ route: "M", stop: "F12", walk: 3 }, { route: "M", stop: "B10", walk: 5 }, { route: "M", stop: "D15", walk: 7 }] },
  { name: "Whitney", doing: "at the Whitney", free: [{ days: [5], from: 17, to: 22 }, { days: [0], from: 0, to: 24, secondSunday: true }],
    freeNote: "Free Fridays 5–10 pm & second Sundays · book a free ticket",
    hours: { 0: [10.5, 18], 1: [10.5, 18], 3: [10.5, 18], 4: [10.5, 18], 5: [10.5, 22], 6: [10.5, 18] }, exits: [{ route: "L", stop: "L01", walk: 9 }] },
  { name: "MoMA PS1", doing: "at MoMA PS1", free: "always", freeNote: "Always free · book a timed ticket",
    hours: { 0: [12, 18], 1: [12, 18], 4: [12, 18], 5: [12, 18], 6: [10, 18] },
    exits: [{ route: "M", stop: "F09", walk: 4 }, { route: "M", stop: "B04", walk: 17 }] },
];

function hoursOn(place, d) {
  const h = typeof place.hours === "function" ? place.hours(d) : place.hours;
  if (!h) return [0, 24];
  return Array.isArray(h) ? h : h[d.getDay()] || null;
}
function openAt(place, ts) {   // is it open when you'd get there?
  const d = new Date(ts * 1000), h = hoursOn(place, d);
  const x = d.getHours() + d.getMinutes() / 60;
  return !!h && x >= h[0] && x < h[1];
}
function freeAt(place, ts) {
  if (!place.free) return false;
  if (place.free === "always") return true;
  const d = new Date(ts * 1000), x = d.getHours() + d.getMinutes() / 60;
  return place.free.some(f => f.days.includes(d.getDay()) && x >= f.from && x < f.to && (!f.secondSunday || (d.getDate() >= 8 && d.getDate() <= 14)));
}

// rows: the model's catchable options (each has o, catchable[{t, leave, after:[[stop, time]...]}])
function tmplTimes(rows, now) { return destTimes(CLUBS, rows, now, CHANGE_MIN); }

function destTimes(list, rows, now, extraMin) {
  return list.map(club => {
    const extra = club.extra ?? extraMin;
    let best = club.homeWalk ? { inside: now + club.homeWalk * 60 + extra * 60, leave: 0, route: "walk", from: "home", exit: null, walkOnly: true } : null;
    for (const r of rows) for (const x of r.catchable) {
      if (x.leave < -30) continue;
      for (const ex of club.exits) {
        if (ex.route !== r.o.route) continue;
        const hit = (x.after || []).find(s => s[0] === ex.stop);
        if (!hit || !hit[1]) continue;
        const inside = hit[1] + (ex.walk + extra) * 60;
        if (!best || inside < best.inside)
          best = { inside, leave: x.leave, route: r.o.route, from: r.o.station, exit: STOP_NAMES[ex.stop] || ex.stop, color: r.color };
      }
    }
    const at = best ? best.inside : now;
    const closed = club.hours ? !openAt(club, at) : false;
    const doing = club.market && club.market.includes(new Date(at * 1000).getDay()) && !closed && new Date(at * 1000).getHours() >= 8 && new Date(at * 1000).getHours() < 18
      ? "at the Greenmarket" : club.doing;
    return { ...club, doing, best, closed, freeNow: !closed && freeAt(club, at), mins: best ? Math.max(0, Math.round((best.inside - now) / 60)) : null };
  }).sort((a, b) => (a.closed - b.closed) || ((a.mins ?? 1e9) - (b.mins ?? 1e9)));
}
