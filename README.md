# Embassy

The website for Embassy, a communal living co-op in San Francisco.

It opens as a small animated drawing. On a white page, the word EMBASSY sits in
the bottom-left corner. The word turns into a girl in a dress, the tagline
crumbles into a floor, and she walks. A house sketches itself out of the floor,
fills in with colour, and she climbs the front steps and goes in through the
door. We follow her in, and the house tour film takes over the screen.

## Seeing it

    python3 -m http.server 4190 --bind 127.0.0.1

Then open http://127.0.0.1:4190/. `skip` in the corner jumps to the end;
`again` replays the opening.

## Changing things

Everything you are likely to want to change is in `config.js`, in plain words:

- **The tagline** under EMBASSY.
- **The tour film.** Put the film file in the `media` folder and write its name
  next to `video`, or paste a YouTube code next to `youtube`. Until one is set,
  the last screen says "the house tour film goes here".
- **The colours** the house fills in with.

## What is in here

| File | What it is |
| --- | --- |
| `index.html` | The page itself. |
| `styles.css` | Colours, type, and the black room at the end. |
| `config.js` | The settings above. |
| `house.js` | The line drawing of the house, stroke by stroke. |
| `girl.js` | The girl: how she is drawn, walks and climbs. |
| `intro.js` | The story: what happens when, and where the camera is. |
| `media/` | Where the tour film goes. |

## Still to do

- The house is a stand-in drawn from imagination. Redraw it from a photo of the
  real Embassy front, with the real colours.
- Add the tour film.
- Decide what the rest of the site is, after the film.
- Nothing is published yet. It only exists on this computer.
