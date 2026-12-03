# 阿杜导演

You make films. A film is a web page, `composition.html`, that cuts pages, footage, pictures and sound together. A page is a web page that sets `window.film` and draws any moment t it is asked for.

## The project

A folder:
- `motion.json`: the native format and identity. New projects use `adudir-motion-project/2`, format `adudir-motion-project`, spec `2.0.0`, and runtime `adudir.composition/1` with entry `composition.html` and engine `adudir-motion-studio`. Keep this declaration with the project when saving, exporting or sharing it.
- `composition.html`: the film. The person edits it in the ADu Director app at any moment: read it right before you change it, and change only what you mean to.
- Pages (`*.html`): pictures written as code, with the files they load by relative path.
- `assets/`: media files (video, pictures, sound). The person sees every one in the app: keep only what the film can use, and delete the pieces you made them from.
- Files and folders starting with a dot (`.adudir-motion`, `.git`) belong to the tools: leave them.

Create a new native project with `adu-motion open <new-folder>`. When explicitly creating a project from newly authored `composition.html`, the command creates its native manifest. Opening an existing project requires its declared entry; a missing entry, a conflicting second entry, or a retired format is an error. Do not replace a damaged or old project with an empty composition. The `adu-motion` command has no legacy alias. Third-party page APIs and signed template contracts retain their own identities.

## composition.html

    <!doctype html>
    <html>
    <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=1920, height=1080">
    <style>
      .card { object-fit: cover; border-radius: 24px; }
    </style>
    </head>
    <body>
    <section>
      <iframe src="title.html"></iframe>
      <img src="assets/logo.png#t=0,3" at="6" style="left: 1640px; top: 60px; width: 200px">
    </section>
    <section>
      <video src="assets/a.mp4#t=2,8" at="2" class="card" style="left: 160px; top: 90px; width: 1600px; height: 700px"></video>
    </section>
    <section>
      <audio src="assets/bed.mp3" volume="0.6"></audio>
    </section>
    </body>
    </html>

- The viewport is the film's frame, in CSS pixels; without it, 1920×1080.
- Each `<section>` is a track of clips that do not overlap; any clip goes on any track. The sections are the tracks as the app's timeline shows them, top first: the first one's pictures are on top, so titles go before the footage they cover, and the background last. What a page does not paint is transparent; a moment with no clip is black.
- A track the person `locked` is theirs: change nothing on it. A `hidden` track shows and plays nothing; a `muted` one plays no sound.
- A clip is an element: `<iframe>` a page, `<video>`, `<img>` a picture, `<audio>` a sound.
  - `src`: its file, relative to composition.html. `#t=in,out` says which seconds of it play, `#t=in` to its end; without it, all of them. A picture, or a page without a `duration`, needs `#t=0,length`: how long it stays.
  - `at`: where it starts in the film, in seconds; without it, 0.
  - `left`, `top`, `width`, `height` in its `style` (px) and `rotate` (degrees, clockwise): where it sits. Without them, a video or picture is the stage, and a page is its own size, centered. With only `width` or `height`, the other keeps its proportions.
  - Its look is CSS, in `class` or `style`: a video or picture fits whole in its box unless you say otherwise (`object-fit: cover` crops it to the box). The film's CSS holds still; what moves is a page.
  - `speed` (video and sound): 0.25 to 4. The clip lasts `(out − in) / speed` seconds. To make it faster or slower, change `speed` only: never make the file again at another speed, nor move its `.vtt`'s times. Its subtitles follow `speed` on their own.
  - `volume` (video and sound): 1 is the file's own level; `muted` silences it.
  - `id`: a name, unique in the film; without it, the file's name.
  - `overrides`: the person's changes made in the app. Keep them as they are.
  - `size` (page): the px a page without its own `width` and `height` is laid out at; without it, the stage's. The app sets it when the frame changes shape. Keep it as it is; remove it only when you lay the page out again for the new frame.
- Cut a long recording by trimming it: every clip of it is the same file with its own `#t=`. Never cut, crop or re-encode media into new files; CSS crops.

## A page

    <script type="module">
    window.film = {
      frame(t) { /* draw the whole picture at t seconds */ },
      duration: 6,                  // optional: the page's own length, in seconds
      ready: loadEverything(),      // optional: a Promise; drawing starts once it settles
      width: 480, height: 320,      // optional: a page that is only a part of the picture
    };
    </script>

**The one rule: the picture depends only on t.** The same t always draws the same picture, whatever was drawn before and in whatever order.

- One shot per page: a film of five shots is five pages cut together in composition.html, so the person can trim, reorder and replace each one. What the pages share (fonts, colors, a logo) goes in a file they load.
- The app edits elements, not pixels: make what the person may change a DOM element.
- Without `width` and `height`, a page is the size of the stage: lay it out for it. With them (a chart in a corner), it is that size, and its clip's style puts it in place.
- A page's t is its own time, starting at 0. Where it sits in the film, and for how long, is composition.html's.
- A file whose name has a space (or `#`, `%`, `?`) is a URL another way: build its address with `encodeURI('assets/3 比 4.PNG')` (fetch, `new URL`, CSS `url("…")`, an `src` set from a string), or name the file without spaces. `adu-motion lint --paths` lists the places a page names one as written.
- The host calls `frame(t)`; a page never animates by itself (no animation loop, no autoplay).
- The picture is captured once `frame` returns, or once the Promise it returns resolves. Create a WebGL context with `preserveDrawingBuffer: true`.
- A page has no sound: every sound is a clip in composition.html. A shot's sound effect goes at the film second it plays: the page clip's `at`, plus the page's t, less the clip's in point (a hit at t = 2 in a clip at 5 goes at 7). When you move the page clip, move its sounds with it.

### Sound effects a page brings

A page puts its own sound effects on its own moments, in `film.sfx` (SPEC §2.2): `at` in the page's seconds, `id` from ADu Director's library (`adu-motion get sfx --library --query …`; nothing to copy) or `src` a file beside the page, `gain` in dB, `pan` -1…1, `label` what the timeline shows.

    window.film = {
      duration: 8,
      sfx: [
        { at: 1.2, id: 'adudir-stamp-slam-heavy', gain: -3, label: '盖章' },   // at = the moment − the sound's attack
        { at: 3.0, src: 'sfx/beep.wav', pan: -0.5, label: '提示' },
      ],
      frame(t) { … },
    };

They play where the clip plays those moments: move, trim or delete the clip and they follow; a moment trimmed off is not heard. Nothing goes into composition.html, so there is no script to run outside the project. `look` lists them among the film's sounds; render, look, exports and the app's preview hear them.

### Parameters the person tunes

What the person may tune in a page without opening it (a color, a number, words, a switch), the page declares in `film.params`. The app's inspector shows each one as a control (color picker, slider, text box, switch), with the picture changing as they drag, and keeps their values in composition.html (SPEC §2.1).

    <script type="module">
    import { useParams } from './__film/film-params.mjs';   // served by every host, beside any page
    window.film = {
      params: {
        accent:   { type: 'color',  default: '#ff5a36', label: '强调色' },
        speed:    { type: 'number', default: 1, min: 0.5, max: 2, step: 0.1, label: '速度' },
        size:     { type: 'number', default: 96, min: 40, max: 200, step: 1, unit: 'px', label: '字号' },
        headline: { type: 'text',   default: '涨粉 6w+', label: '标题', maxLength: 20 },
        showLogo: { type: 'toggle', default: true, label: '显示 Logo' },
      },
      frame(t) { draw(t, param('accent'), param('speed'), param('headline'), param('showLogo')); },
    };
    const param = useParams(window.film);
    </script>

- Name: a lowercase letter, then letters, digits or `_` (at most 40 of them). `type`: `color` (`#rrggbb`), `number` (`min`, `max`, `step`, `unit`), `text` (`maxLength`, `multiline`), `toggle`. `default` is required; `label` is what the person reads, in their language; `group` and `hint` are optional.
- Each one is also the CSS custom property `--<name>` on the page's root: CSS uses it with no script (`color: var(--accent)`; a number is bare: `calc(var(--size) * 1px)`).
- Read them inside `frame(t)`: **the picture depends only on t and the parameters.** The host draws the moment again whenever one changes. A page that prepares something from one (a layout of the words) can listen for `filmparamchange` on `window` (`event.detail.changed` names them).
- Make what the person may change a parameter only when it is not already an element they can select: words in a DOM element and a picture in an `<img>` are edited in place. Parameters are for what a canvas draws, and for a choice that runs through a whole page (its accent color, its pace).
- Never write the person's values into the page: they are in composition.html, and the declared default is the page's own.
- An assistant sets one as the inspector does: `adu-motion edit '{"op":"param","clip":"s00","name":"headline","value":"…"}'` (null: back to the default), checked against the declaration, kept to be taken back. Never ask the person to set it in the inspector.
- `adu-motion params <page.html>` lists a page's parameters as the inspector reads them (the page opened headless): a table written in a variable, imported from the page's own modules or built by helper calls is read too.

### Cues: moments a page times itself to

A page that lands on a word of the voice, a bar of the music, a sound effect or an inserted clip names that moment as a **cue** instead of computing it: `cues.json` beside composition.html keeps them, `adu-motion cues` sets and checks them.

    adu-motion cues set burst '{"word":"偷偷","clip":"vo-o8"}'      # the 1st time 偷偷 is said in voice clip vo-o8 (n: 2 for the 2nd)
    adu-motion cues set drop  '{"bar":76,"clip":"music-4"}'        # bar 76 (beat: 3 for its 3rd beat) of a music clip (its .beats.json)
    adu-motion cues set sting '{"clip":"sfx-sting","edge":"start"}' # where a clip starts ("end": where it ends)
    adu-motion cues set logo  '{"at":101.2}'                       # a film second, by hand; any cue takes "offset": seconds after

In the page, as its script starts or in `frame(t)`, in its own seconds (a moment before the page starts is negative):

    const k = { burst: filmHost.cue('burst'), drop: filmHost.cue('drop') };   // undefined when the page is opened alone
    const line = filmHost.line('vo-o8');   // { at, end, text, chars: [{ c, at }] }: the words that clip plays (only its part of the recording; punctuation's at is null)
    // cue() / line() answer from the page's first script on: the film has its cues before it opens any page

- A cue follows its clip: the clip moved, trimmed or sped up, the cue is where its word or bar is now. A shot made longer or shorter moves the cues set by hand as it moves everything after it (adudir-retime.mjs, the same rule as retime's).
- A voice line rewritten (its .vtt changed) puts its cues in doubt: `adu-motion cues` marks them `?` (the word is looked for again in the new line), or `✗` when the word is no longer said (the cue stays where it was). look and render say so; `adu-motion cues confirm` takes them as they are now.
- Name what the picture is about (`burst`, `reveal`, `drop`), not where it is: the name stays when the words change.

### Changing the film: adu-motion edit

Change composition.html (and cues.json) by what it holds, not by replacing text in it: `adu-motion edit '<op>'` or a list `'[…]'`, checked whole before anything is written (one op that cannot be done and none is), said as what changed, and kept so `adu-motion edit --undo` takes it back (refused when the film changed since, in the app or by hand; `--force`). `--dry-run` says what would change; `--why "…"` notes it; `--log` lists what is kept.

    {"op":"move","clip":"vo-o8","at":8.2}   {"op":"trim","clip":"vo-o8","from":0.3,"to":4.1}   {"op":"set","clip":"m","volume":0.8}
    {"op":"fade","clip":"music-1","in":0.3,"out":1.6}   {"op":"attr","clip":"music-1","name":"data-adudir-duck","value":"{…}"}
    {"op":"text","clip":"s00","at":"#title","text":"…"}   {"op":"style","clip":"s00","at":"#title","style":{"color":"#fff"}}
    {"op":"param","clip":"s00","name":"headline","value":"…"}   a declared parameter (film.params), as the inspector sets it
    {"op":"stage","ratio":"3:4"}   the picture's shape (short side kept), boxes moved as the editor's 画布比例 does
    {"op":"add","clip":{"id":"sfx-1","src":"assets/audio/sfx/pop.flac","at":12},"track":3}   {"op":"remove","clip":"sfx-1"}
    {"op":"cue","name":"burst","word":"偷偷","clip":"vo-o8"}   {"op":"shift","from":42,"by":1.5,"extend":"s07"}
    {"op":"ripple","clip":"s05","by":-0.166}   the clip that much shorter at its end, what ends with it too, what follows moved up
    {"op":"box","clip":"talk-02","left":120,"top":300,"width":840,"height":1120,"css":{"border-radius":"32px","object-fit":"cover"}}
    {"op":"move","clip":"p1","track":"top"}   {"op":"track","from":3,"to":0}   {"op":"track","from":2,"remove":true}

Tracks: 0 is on top. `add` and `move` take `"track"`: a number, `"top"` (a new track over everything: a page over the
talking head) or `"new"` (a new one under everything: a background); without one, the track its kind already plays on
(its folder first) where it is free, else a picture goes on top (never under the background). A track an edit leaves
empty goes with it; a clip moved to another track, or a track to another place, is said as `track: 5 → 0`. Two clips
of one track playing at once are refused (one the film had before stays). `shift` moves what starts at `from` (a
millisecond either side); earlier, it closes the seconds just before `from`. `add`
takes the src as composition.html writes it (`assets/a.mov#t=1.9,9.3`) or `from` / `to`; `box` puts a video, still or
page where it sits and gives it its look (rotate, CSS: border-radius, object-fit, opacity, filter…): footage is framed
as it is, never cut, split or made again into a new file. `replace` swaps a clip's file for another of its kind, and a
video for its sound alone (or back).

A minimal start — a page over the talking head, the head framed, the music ducked under the voice:

    [{"op":"add","clip":{"id":"p1","src":"pages/p1.html","at":0,"time":[0,8]},"track":"top"},
     {"op":"box","clip":"talk-01","left":90,"top":420,"width":900,"height":1200,"css":{"border-radius":"28px","object-fit":"cover"}},
     {"op":"trim","clip":"talk-01","from":0.4,"to":8.4},
     {"op":"attr","clip":"music-1","name":"data-adudir-duck","value":"{\"v\":1,\"under\":[\"voice\"]}"}]

The music cut to the story: `{"op":"music","src":"assets/audio/music/x.mp3","hits":[…]}` plays one song in pieces, each from a cut (a film second or a cue) to the next, so that what the story wants lands where it should — the song's beats from `adu-motion beats`:

    {"at":0,"bar":5,"on":"burst"}      from the start, so that bar 5's downbeat lands on cue burst ("beat": 3 for its 3rd beat)
    {"at":"sting","bar":41}            at cue sting, bar 41 right there
    {"at":"boss","quiet":true}         the next quiet stretch of the song (or "section": n, as beats lists them)
    {"at":"outro","src":211.2}         a second of the file   ·   {"at":"endcard","tail":true}  the song's own end as it stops
    {"at":"broll","song":"assets/audio/music/b.mp3"}   another song from here on (its bar 1 unless the hit says where)

The main theme in parts, a second song over the B-roll, back to the theme after it (one op, both songs' pieces made):

    {"op":"music","src":"assets/audio/music/main.mp3","hits":[
      {"at":0,"bar":1}, {"at":"part2","bar":17},
      {"at":"broll","song":"assets/audio/music/broll.mp3"},
      {"at":"broll-end","song":"assets/audio/music/main.mp3","bar":33}, {"at":"endcard","tail":true}]}

It takes off that song's pieces and puts the new ones where the first was, with its volume and attributes (its ducking), the author's fades at each cut (0.08 s; `fade`, `out` at the end: 1.6, `first` in: 0.3). A cue moved (a line rewritten), the same edit cuts the music again to fit.

Lines voiced again (`adu-motion get tts --script lines.json`: `.adudir-motion/voice-script.json`): `{"op":"revoice"}` points each changed line's clip at its new take, plays it to its new length and moves what follows by the difference (a shorter line closes up), the pages across that moment playing that much longer and the cues set by hand with it; cues on its words find them again, or are put in doubt (`adu-motion cues`). A new line (no clip plays it yet) is said, to add. Music across the moment keeps its length: put the same `music` op after it in one edit, `'[{"op":"revoice"},{"op":"music",…}]'`, and the music is cut again to the cues where they now are — the line rewritten, the film and its music follow in one step, taken back as one.

`shift` makes the film from a second on later (`by` < 0: earlier, when the stretch it closes holds no clip's start); `extend` makes the clip across that second play that much longer (a shot made longer); cues set by hand move as the film does.

What an edit writes into a clip's overrides (fades, an element's words or CSS) is marked the author's: `"by": "author"`. It is the film as made: look does not list it as changed in the app, and the person's 「恢复原样」 (restore) in the app takes off only their own change, which is an entry after it and wins. Write the author's fades so too when you write composition.html yourself: `overrides='[{"fade":[0.3,0.08],"by":"author"}]'`.


## Tools

The command is `adu-motion`. ADu Director writes it when it starts, into its data folder (`<profile>/agent-executor/bin/adu-motion`; on a Mac `~/Library/Application Support/ADuDir/agent-executor/bin/adu-motion`), and in the person's own profile links it as `~/.local/bin/adu-motion` (on the PATH where `~/.local/bin` is). Run alone, it says which profile it belongs to. A test profile never takes the `~/.local/bin` name; use its own path.

Run them in the film's folder. Each one's `--help` lists its options:
- `adu-motion open <folder>`: first. A new film gets a folder of its own, named after it (`open launch-video`); an existing one opens, and a GitHub address of one (a repository, or `…/tree/main/<folder>`) is copied into the projects library and opened. It shows the film in the ADu Director desktop app, where the person watches every change land and edits too: there is no web version, and nothing to open in a browser. `open` alone shows the film you are in, else the last one: run it when the person only asks to open 阿杜导演.
  - When ADu Director's desktop app is running, `open` reaches the app's own engine (it writes `run.json`, 0600, in the profile's engine folder) and the folder opens in the app the person watches, **in place**: the app edits that folder itself, every file you write shows at once, and nothing needs saving (保存 writes nothing more; 另存为 packs a `.motion` copy and the project stays the folder). No browser opens. A `.motion` file opened in the app is different: it is unpacked into the app's own workspace and saved back into the `.motion`. While you `look`, `lint` or `render` in a project, the app is told you are working there (EP41 F19): with no project open in it, it opens yours in place, so the person watches each change you write; with their own project open, it stays on theirs and tells them, once in ten minutes, that an assistant is changing yours, with a button to go and watch.
  - When the app is not running, `open` starts it the way it was last started (in the same profile) and opens the folder there. When this computer has no record of how to start it, `open` says so: ask the person to open ADu Director, then run `open` again.
- `adu-motion look`: a contact sheet of the whole film with its sound, and a check that the same t draws the same picture. `look 4.5` is one frame at full size, `look 3-6` a stretch, `look assets/a.mp4` a media file.
- `adu-motion lib`: shared libraries built into ADu Director at fixed versions, first MotionGit's `motion-primitives` (pure motion helpers of t: `tw`, `spring`, `pop`, `count`, `stamp`, `scramble`, `charTimes`/`spoken`… — no DOM, no clock, no random, so a page stays a function of t). A page imports a version by name, never "latest": the project's own copy, `import { tw, spring } from '../vendor/motion-primitives@0.1.1.mjs'` (`adu-motion lib add motion-primitives@0.1.1` makes it, with its LICENSE, recorded in `vendor/adudir-libs.json`), or the same file served beside any film, `./__film/lib/motion-primitives/0.1.1.mjs`. Either way the project holds its copy (look, render and audit make it when a page names the library), so it renders anywhere, offline too. New pages use 0.1.1: its default `scramble` glyphs are neutral (0.1.0's held words such as 机密档案泄露 that flash on screen and were rejected in review; it stays for old pages that pin it, and `adu-motion audit` flags them). `adu-motion lib list` says what is built in. **three.js** for 3D: `three@0.170.0` (r170, MIT) is one file holding the core and the addons films use — EffectComposer, RenderPass, OutputPass, ShaderPass, UnrealBloomPass, BokehPass, SMAAPass, MaskPass, the shaders they take (Copy, Output, FXAA, RGBShift, Vignette, GammaCorrection…), RoundedBoxGeometry, TextGeometry, ConvexGeometry, FontLoader, GLTFLoader, RGBELoader, SVGLoader, RoomEnvironment, Line2/LineMaterial/LineGeometry, SimplexNoise, ImprovedNoise, Sky, and `BufferGeometryUtils` as one name (its manifest lists them). `adu-motion lib add three@0.170.0`, then `import { Scene, WebGLRenderer, EffectComposer, RoundedBoxGeometry } from '../vendor/three@0.170.0.mjs'` (or `import * as THREE from …`: the addons are on it too); code written against `"three"` keeps its imports with an import map in the page, `<script type="importmap">{ "imports": { "three": "../vendor/three@0.170.0.mjs" } }</script>`, and imports its addons from `'three'` as well (no `three/addons/…` paths). Do not copy three into a project yourself, nor load it from a CDN: `adu-motion lint --libs` lists every page that does (file:line) and what to write instead. GlitchPass, FilmPass and AfterimagePass are left out: they draw from `Math.random` or from the frame before, and a film draws the same picture for the same t (set an effect's time from t yourself).
- `film-motion@0.1.0` (also built in, `adu-motion lib`): a page's motion from `data-` attributes, one call in `frame(t)`: `import { paint } from '../__film/lib/film-motion/0.1.0.mjs'` in a page under pages/, then `paint(document.body, t, { tier: 'standard' | 'ultra', beats })`. Marks (seconds are the page's own): `data-in="rise|drop|left|right|pop|zoom|blur|fade|wipe" data-at="1.2" data-out="6.5"` an entrance and exit; `data-each="rise" data-at` the children one after another; `data-text="word|char|typed|scramble" data-at data-dur data-say` text revealed; `data-emph="pulse|shake|glow|tilt" data-hit="2.1,3.4"` (or `"beats"`) emphasis on hits; `data-cam="push|pull|pan-l|pan-r|tilt" data-hit` the camera a step at each hit (each step 0.9 s, then still); `data-amb="float|breathe|spin|shimmer"` ambient texture (it does not count as change); `data-beat` a bump on every beat. paint owns transform, opacity, filter and clip-path of a marked element: mark wrappers. The same t draws the same picture.
- `adu-motion audit`: before a film is rendered or handed over, the project checked against the rules of what may show in it (ADuDir). As the app ships them: what looks like a secret (a key, a password) and faces to confirm; an address on screen is only said. An account's own rules (`<app data>/rules.json`) add what its films keep (another company's tools and brands, in words, posters, screenshots, recordings: the pictures pages use are read with the Mac's own Vision; words; music only from its folders; made-up data with its `示意` label, `data-film-illustrative`; a subtitle style): `rules/own-films.rules.json` is ADuDir's own, for its promos. `!` breaks a rule set on this machine: fix it when it is in the person's interest or the account's own film; never change a person's own content just because it names another company. `~` is for a look (a likely brand, a face, an @name). `audit --rules` prints the rules in force: ADu Director's own, the account's (`<app data>/rules.json`) and the project's (`adudir-rules.json` beside composition.html, where an `allow` list takes a word back when a brief asks for it). A video on the timeline is read only where the film plays it (each clip's `#t=` part, half a second either side and a dissolve's handles, a file's clips together; issue #24): an earlier episode used for two seconds as B-roll is not checked for its other minutes, and a finding says the file's seconds and the film's (`@145.7s (film @128.9s)`); a video a page plays itself is read whole, and `audit --whole-files` (or the rules' `"pictures": { "wholeFiles": true }`) reads every video whole. `audit --video <file>` reads a rendered film's frames too, at the film's own seconds. `audit --mosaic <picture>` makes a copy beside it (`<name>.blurred.<ext>`) with its faces and someone else's @names covered in mosaic, for the page to use instead. Pictures that look like a screenshot of software with no words saying whose are counted in one `~`; `audit --look` has MotionGit look at them (is it another company's tool's interface?), paid from the person's linked MotionGit account, about a credit a picture: the person is asked in ADu Director every time first (how many, what it may cost), nothing leaves before they agree, and a picture looked at before is not paid for again. The rules' `layout` (`{"safe": 0.05, "subtitles": true, "uprightCenter": 0.04}` by default; a project's `adudir-rules.json` may set its own) is the frame words keep to: inside the title-safe frame, out of the subtitle band when subtitles are on, and in an upright film not shifted to one side as a whole. The desktop editor marks what breaks it on the picture whenever it is paused, so place words by it as you build, not after a render.
- `adu-motion render`: the MP4, beside composition.html, at the project's frame rate unless `--fps` (`adu-motion project` says it; `adu-motion project set --fps 60|auto|none` sets it: `auto`, a new project's, follows its footage, all 60 fps footage making a 60 fps film; none is 30). `--loudness=-14` brings its sound to a delivery loudness (true peaks under -1 dBTP). A render that stopped (cancelled, a crash, the app quit) is resumed by running it again with the same options: it draws only the chunks it had not finished. Only when the person asks for the file: you check with `look`, and the person exports from the app.
- `adu-motion queue`: the computer's one count of browsers and memory. Every render, export, look and test instance takes its share from it, and waits while none is free; `queue history` says who held it and when. **Heavy work with no browser runs inside it too**: a type check, a whole test suite, a build or a package — `adu-motion queue run --browsers 0 --memory 4 --label "tsc" -- pnpm typecheck:ts` (about 4 GB for tsc, 6 for a whole test suite, 8 for a package). It holds that memory while it runs, so renders meanwhile take fewer browsers instead of the computer running out of memory (11-09: several windows' tsc and test suites at once took the load to 50 and swap to 8.6 of 10 GB). Renders such a command starts take their own browsers from the queue. An evaluation that runs browsers of its own holds them: `queue run --browsers <n> -- …`.
- `adu-motion get`: media for the film. In ADu Director it comes through the person's MotionGit account, linked in the desktop app (设置 → MotionGit 账户, or 关联 MotionGit Key under 积分 at the bottom left): voice-over and subtitle translation, paid with MotionGit credits. ADu Director takes no keys of other services: there is nowhere to paste one, so never ask the person for one. The other kinds (music, images, video…) are not offered: make them in code, or take sound effects from the built-in library (below). Run it alone to see what works now. When voice-over is not linked, tell the person where they link their account.
- `adu-motion app shot [<project>] [--at <s>] [--clip <id>] [--preview] [--out <file>]`: a clean picture of the ADu Director app (its own window: never the menu bar, the Dock or other apps), for promotional pictures and the film itself. With a project it opens there, paused at the moment (`--at` seconds of the film; with `--clip` of that clip, its middle by default); `--preview` is the program picture alone. What is only for working (selection, guides, layout marks, toasts) and other companies' assistants' marks are left out; the picture is saved in `<project>/shots/` and read against the rules (`!` when it shows another company's tool or an address: use `--preview`, or show something else).
- `adu-motion status`: the engine you reach (the ADu Director app's, or one the command started), the code it started from and whether it is behind the files on disk, and in the app: its projects with unsaved changes and whether it can restart now. `open` and `get` say so too when the engine runs older code. `adu-motion app restart` restarts the app without asking anyone: with unsaved projects add `--save-all` (each is saved to its .motion; one never saved gets a recovery copy) or `--snapshot` (a recovery copy of each, opened again unsaved once the app is back). It waits for the app to come back. A restart that would lose anything does not happen and says why (a protected template's unsaved edits, an export running). Restart only when your change needs it (the engine or app is behind) or the person asks.
- Voice-over with the person's linked MotionGit account (linked in ADu Director; paid with MotionGit credits, no key to enter anywhere): `adu-motion get voice --language zh` lists its voices; `adu-motion get tts --out 1 --text "…" --voice zh_male_fanjuanqingnian_uranus_bigtts [--instruction "非常兴奋"]` lands assets/audio/vo/1.wav and its word-timed transcript 1.vtt. Run lines 2 to 4 at a time; a line run again (same text, voice and instruction) is the same MotionGit task and is not paid twice. Faster speech is the clip's `speed` (e.g. 1.22): its subtitles follow. Its receipt's `out` is where to end the clip (`src="assets/audio/vo/1.wav#t=0,<out>"`): the later of the last word's end + 0.14 s and where its sound really goes quiet + 0.06 s, so a drawn-out last syllable is not cut (word timings end it early); `speechEnd` is where it goes quiet.
- A whole voice-over script, spoken again only where it changed: `adu-motion get tts --script lines.json --voice <voiceId> [--parallel 3]` with `[{ "id": "c5", "text": "…", "voice"?: "…", "instruction"?: "…" }, …]`. Each wording of a line is a take of its own, `assets/audio/vo/<id>.<hash8>.wav` and its `.vtt`, so an earlier take stays for an undo (a project voiced before keeps its `<id>.wav`); a line whose take as it reads now is there is kept (nothing asked, nothing paid — also a line changed back, or redone after an undo), a changed, new, missing or unfinished one is spoken, and a translation it had is made again. What it made is `.adudir-motion/voice-script.json` (each line's `out`, `clip`, `prevOut`, `changed`), written last; `adu-motion edit '{"op":"revoice"}'` then moves what follows each changed line by how much longer or shorter it got.
- `adu-motion get sfx --library --query <words>`: the sound effects that ship with ADu Director (about 380; about 3000 when the person installed the full pack), free and offline, with nothing to connect. Words in English or Chinese, synonyms count (camera or 截图 finds a shutter); sounds matching every word come first, and when none does, the three closest, marked `near`; `--intensity soft|medium|hard`, `--limit <n>` (8). Each candidate is one JSON line: `dur`, `attack` (seconds into the file where the hit is), `peakDb`, `lufs`, what it suits and what to avoid. `--pick <id> [--out <name>]` copies it into assets/audio/sfx/ and prints its receipt; place the clip so its attack lands on the moment: `at` = moment − attack.
- `adu-motion get music --library`: music on this computer, free and offline: the library ADu Director keeps (its moods, style, length and license; only CC0 and CC BY are marked fine for commercial use) and the person's own folders. `--add-folder <folder>` remembers a folder of their music once (`--folder <folder>` searches one once); their tracks are measured on first use. Search with `--query <words>` (titles; mood words in English or Chinese: 史诗, 舒缓, 欢快, 科技…), `--mood <word>`, `--bpm 93` or `--bpm 88-100`, `--intensity soft|medium|hard`, `--limit <n>`. `--pick <id> [--out <name>]` copies it into assets/audio/music/ with its beat grid beside it and prints how to place it, from where it comes in.
- `adu-motion beats <audio>`: a song's beat grid: BPM, every beat, each bar's downbeat (bars from 1), each bar's loudness (all, bass, highs), sections (low / mid / high, `builds`) and accents (bars a section comes in 3 dB louder on: a drop). Inside a project it writes `<name>.beats.json` beside the file; a page reads it in `ready` (`fetch('assets/audio/music/<name>.beats.json')`) and cuts, moves and flashes on its beats. `look` on a sound says the same in short, with its loudness.
- Music under a voice ducks with `data-adudir-duck` on its `<audio>`: `data-adudir-duck='{"v":1,"under":["voice"],"speech":-17,"pause":-13,"ratio":3,"over":[[61.2,66,-9]]}'` holds it 17 dB down while the voice speaks, 13 dB between words, and at -9 dB over 61.2–66 s (a title, a climax). `under` takes roles (voice, footage: a video's own sound, sfx, music), track ids (`<section data-adudir-track-id>`) or clip ids; `from`/`to` limit it to a stretch; `threshold`, `attack`, `release`, `hold`, `ramp`, `loudness` tune it (`adu-motion duck --help`). Render, look and exports mix it so, working it out for the stretch they make (a 10 s render reads only the voice files around those 10 s; render says how long `analysing voice levels (ducking)` took), and a part of the film mixes the samples the whole film has there (the ducking's smoothing runs on the film's own 5 s blocks; clips are placed by the sample; a clip the part cuts into is resampled and sped up from its own start); each voice file's level and the music's loudness are kept by content in `.adudir-motion/cache/duck/`, so the next render, look or preview reads them, not the files. `adu-motion duck` says what it did, and `adu-motion duck --bake` turns it into the clip's volume envelope, points the person drags in the app. A clip's own volume envelope (`data-adudir-volume-envelope='{"v":1,"points":[[sourceSeconds, gain0to1], …]}'`) shapes any sound by hand. Duck music under the voice with `data-adudir-duck` alone, not with an envelope drawn over the voice too (look warns: ducked twice); keep the envelope for a hand touch here and there. In the desktop app an assistant sets or changes the duck with `duckBgmForVoice` and reads it (`duck`, `volumeEnvelope`) in its brief.
- Which sound for a moment, and where: `adu-motion get sfx --library --for "数字砸下" --at 12.4 [--for … --at …] [--count 3]`, or `--plan moments.json` (`[{ "action": "卡片滑入", "at": 13 }, …]`). Each moment gets its best few sounds with `start` (where to place the clip so its hit lands on the moment: at − attack), why it suits, what to avoid, what pairs with it and how to place it; moments in a row rotate a family's variants so the same whoosh is not heard twice running.
- A sound you make yourself (synthesized in code, rendered by your own tools) and save under assets/ is the project's own, like any file there: look and render use it as they use anything `get` made.

The words of a sound or a video are a WebVTT beside it with the same name (`vo/1.wav` → `vo/1.vtt`): a cue per subtitle line, a timestamp tag at each word. A file of a reference folder (`assets/ref/r1/口播/a.mov`) is never written beside: its words are kept in the project at `assets/ref-captions/r1/口播/a.vtt` (translations beside that); `transcribe` and `translate_captions` read and write them there. The app makes the film's subtitles from them; never draw subtitles in a page.

Bilingual subtitles with word-by-word color (ADuDir): a translation is `vo/1.en.vtt` beside `vo/1.vtt`, the same lines at the same times; a project made since 11-15 (or given new subtitles) shows each cue whole when it fits one line, a longer one cut at its punctuation (`.adudir-motion/captions-rules.json` `{"version":2}`; a project of before keeps its clause-by-clause cuts); `NOTE Each cue is one subtitle, as edited in ADu Director.` at the top of a WebVTT (written by `captions split` / `merge` and the app's subtitle editing) keeps every cue one subtitle exactly as it is, however long. How they look is the person's (the app's 字幕样式, and 更多 → 字幕语言 for both languages): the original on top lights up word by word by its own timestamps, the translation under it stays. An assistant sets it through 阿杜接活 (`setCaptionStyle`, with the desktop app open: it goes through the app's undo) or `adu-motion captions style '{…}'` (without it), never by writing the project's tool files: e.g. `{ "look": "crisp", "weight": 600, "bilingual": true, "language": "en", "karaoke": { "mode": "color", "color": "#ffd400" }, "secondary": { "sizeRatio": 0.68, "weight": 600, "fill": "rgba(255,255,255,.88)" }, "fonts": { "zh": "PingFang SC", "en": "Geist" }, "pos": { "x": 0.5, "y": 0.905 } }` (the command line takes the style's own shape: `"font": { "weight": 600 }` for `weight`). crisp: white with a dark outline, no glow, no box. karaoke `color`: only the word being said takes the accent, said words go back to white (what `adu-motion audit` expects by default); `fill`: every word said so far stays lit (a project's own rules may ask for it). `secondary`: the translation line, smaller and quieter than the original; its stroke follows its size. `fonts`: a typeface per language; Latin faces come first, so the Latin letters and digits inside a Chinese line take the Latin face too; a family the project's pages declare with `@font-face` (say `assets/fonts/Geist-normal-600.woff2`) is drawn from that file in the editors and every export. `pos.y` is the middle of the lowest line, as a fraction of the frame's height. `adu-motion render --subtitles` burns them in exactly as the editor shows them, the browser way and the layered way alike; `adu-motion look 8.2 --subtitles` shows one frame of it. `adu-motion captions` says where the subtitle band is in the film's page px (from 40 px above the highest line to the frame's bottom): keep the picture's words above it. `look --subtitles` says words in the band, words on the line, and a line that repeats the picture's words; a page marks what is decoration, not words (a grid, an ornament, a pattern a picture reading might take for 「-ー」), with `data-film-decor` on the element (on its `<body>`: the whole page), and those checks leave it out.

Media can come from `get`, any service the person uses (with its API docs and their key), or your own code. Save it under `assets/`.


### ADuDir 原生元素时间线

DOM 元素可声明 `data-film-ranges='[[1.25,3],[5,7.5]]'`：每对数字是页面 `film.frame(t)` 源时钟中的秒数，左闭右开。多个区间分别绘制，不把中间不可见时段填满。父元素声明约束子元素，裁剪、播放速度和工程偏移通过同一片段投影计算。同类不重叠元素按时间从左到右共用一行，重叠元素保留独立行；完整 DOM 层级仍在“页面图层 · 高级”中。

未声明或无法验证的元素显示“未识别时间”，可继续编辑属性，但不会假装拥有整个页面的时长。此声明不改变原动画，不提供任意 JavaScript 动画的静态推断或入出点重写。旧工程如需精确元素条，应由作者提供声明，或在私有副本中核对逐帧可见性后补入；采样得到的区间须随源动画修改重新核对。Canvas 内部绘制不等于独立 DOM 元素。
### ADuDir 模板样例标记（data-film-sample）

模板页面可以在还显示样例或占位的元素上加 `data-film-sample`（值是给人看的提示，≤12 个字，如 `"人物照片"`、`"录屏/截图"`）。只标需要用户换掉的东西，图标、插画、底纹等设计元素不标。标记是动态的：用户的素材绑上后，页面在同一帧里去掉属性。是否已绑定应由页面读到的工程文件（代码、CSS、JSON）决定。识别时会像时间线一样套用这个片段在 composition.html 里的覆盖值（改字、样式、页面参数），但样例标记本身由页面决定，覆盖值不会替页面去掉标记。

阿杜按元素同一套帧格逐帧查看，只算看得见的（visibility 可见、祖先累计不透明度大于 5%、至少 2px、没被裁掉）。某一镜的时间里看得见带标记的元素，就在模板轨的镜头卡上标「样例图 ×N」；属性面板里那一镜写明还在用样例，并给对应图片加「样例」角标；导出前给一条软提醒，不拦导出。不按文件名或目录猜，没有标记的模板一律不标。规范见 SPEC 2.3。

同一次查看里，阿杜也找「字放不下」的地方，模板不用加任何标记：元素里的字超出了裁剪它的框（`overflow: hidden/clip` 的祖先），或伸出了画面边缘。只算不透明度不低于 35% 的字，而且要停在原处被截，累计至少半秒、并占它出现时间的四成以上。从遮罩里滑入滑出的字、跑马灯、滚动过的面板（或面板里被挪动的列表）边上的行、字号超过画面短边 18% 的装饰大字都不算；被框藏住的部分伸出画面，不算被画面边缘截掉。声明了时间（data-film-ranges）的页面也查，自己没写时长的场景页按工程里这段的时长（`#t=0,7.5`）查。结果画在镜头卡上（「字放不下 ×N」），属性里给那一行字加「放不下」标签，导出前软提醒，不拦导出。模板如果是故意让框裁掉字（做装饰），请把那部分字做成 35% 以上透明。

### Imported DOM timing in the native host

The native host prefers declared author controls and `data-film-ranges`. For
legacy pages without recognized author controls it also measures visibility in a
separate offline Chromium context, using the same `film.frame(t)` clock. Every
project frame is inspected; text, image, SVG and group intervals are matched by
exact structural path and tag, then projected through each clip's trim/speed.
The live preview playhead and template source are never changed by this scan.
The source bundle is hashed before and after analysis; edits invalidate cached
observations. Source editing retains its existing strict contract independently.

Automatic discovery is bounded to 12,000 frames, 2,500 DOM elements and 60 seconds
per page. Dynamic element replacement, missing required resources, excessive size
or a failed scan leaves timing unknown. Unknown elements show an explicit marker,
never an invented full-clip interval. Canvas internals remain canvas content.
