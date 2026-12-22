# Embassy

The website for the embassy, a commune at 399 Webster Street, San Francisco.

It opens as one continuous line drawing. On a white page, the word EMBASSY sits
in the bottom-left corner. The word unravels like a thread, and the thread draws
a woman's silhouette. The tagline is pulled down into a line that becomes the
floor. She walks, and the same line draws the house: the teal corner building
with its round tower. Colour comes in, she climbs the front steps and goes in
through the door, and we follow her into a black room of photos and films.

The only colours are the house's teal, its navy, and white.

## Seeing it

    python3 -m http.server 4190 --bind 127.0.0.1

Then open http://127.0.0.1:4190/. `skip` in the corner jumps to the end;
`again` replays the opening.

## Adding photos and films

Drop them into `media/gallery`, then run:

    python3 tools/update_gallery.py

New pieces go to the front of the gallery. To reorder, move the lines around
in `media.js`.

## Changing things

Everything else you are likely to want to change is in `config.js`:

- **The tagline** under EMBASSY.
- **The tour film.** Put the film in the `media` folder and write its name next
  to `video`, or paste a YouTube code next to `youtube`. When one is set it
  fills the screen as you walk in, with the gallery below it.
- **The three colours.**

## What is in here

| File | What it is |
| --- | --- |
| `index.html` | The page itself. |
| `styles.css` | Type, the black room, the gallery grid. |
| `config.js` | The settings above. |
| `house.js` | The line drawing of the house, stroke by stroke. |
| `girl.js` | The woman: how she is drawn, walks and climbs. |
| `intro.js` | The story: what happens when, and where the camera is. |
| `gallery.js`, `media.js` | The gallery and the list of what is in it. |
| `media/gallery/` | The photos and films themselves. |
| `tools/update_gallery.py` | Rebuilds the gallery list from that folder. |
| `notes/voice.md` | How the embassy talks about itself, for writing the site. |

## Still to do

- Add the tour film, and more photos and films.
- Write the rest of the site (about, come & visit, join, host an event) in the
  house's own voice.
- Nothing is published yet. It only exists on this computer.
