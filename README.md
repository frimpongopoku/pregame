# Pregame

Check your FC 27 and Fortnite ping on Wi-Fi and on a cable before you queue.

It times WebSocket round trips to public speed-test servers in each city where EA runs FC 27 game servers (Fortnite's cities are a subset), lists them lowest ping first, and estimates the other connection type from the shape of your results.

Plain HTML, CSS and JavaScript. No build step: open `index.html` through any static server.

After a match you can log the ping the game actually showed. Once a game has 3 logged matches, Pregame fits in-game ≈ a × app + b with a robust (Theil–Sen) line, shows its typical error, and offers an in-game prediction view. Its own measurements never change. A logged ping that's far from the chosen server but close to another is flagged as a likely wrong-server entry. It also shows which internet provider you're on, using a free IP lookup.
