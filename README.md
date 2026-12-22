# Pregame

Check your FC 27 and Fortnite ping on Wi-Fi and on a cable before you queue.

It times WebSocket round trips to public speed-test servers in each city where EA runs FC 27 game servers (Fortnite's cities are a subset), lists them lowest ping first, and estimates the other connection type from the shape of your results.

Plain HTML, CSS and JavaScript. No build step: open `index.html` through any static server.

After a match you can enter the ping the game actually showed; Pregame then shifts its numbers to match (per game, and per internet provider when it has matches for yours). It also shows which provider you're on, using a free IP lookup.
