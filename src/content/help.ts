/** Help pages for the admin. Markdown, rendered with `marked`. Kept generic: no event-specific text. */
export type HelpPage = { slug: string; title: string; summary: string; body: string };

export const HELP: HelpPage[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    summary: "From an empty app to a wall playing photos.",
    body: `
1. **Name your event** on [Event settings](/account/settings) and set when it ends. The end time starts the photo retention countdown.
2. **Upload the roster** on [Photos](/account/photos). These are the photos you prepared. They go on the wall right away, no review.
3. **Make the design** on [Design](/account/design): your title, any PNG overlays, your fonts and the guest QR. Publish when it looks right.
4. **Pick the motion** on [Motion & timing](/account/motion). Start from a preset, then adjust.
5. **Add a wall** on [Walls](/account/walls). Open the wall's link on the computer that drives the display, or type its key at \`/wall\`.
6. **Check the guest page** on [Guest page](/account/guest), scan the QR with your phone, and send yourself a test photo.
7. **Add helpers** on [Team](/account/team) as moderators so they can approve photos from their phones. Send them the invite link: they choose their own password.

The day before, let every wall run for a while with the internet on. Each wall downloads all photos so it keeps playing if the venue Wi-Fi drops.
`,
  },
  {
    slug: "walls",
    title: "Setting up a wall",
    summary: "LED walls, screens, keys, full screen, offline play.",
    body: `
A wall is any browser in full screen. For an LED wall, that's the computer connected to the LED processor (usually over HDMI).

**Pairing.** On the wall computer, open \`/wall\` and type the wall's six-letter key, or open the link from the [Walls](/account/walls) page directly. The key is remembered, so after a restart the wall opens itself again.

**Full screen.** Press **F**. In Chrome you can also install the wall as an app (the install icon in the address bar) so it opens without browser bars. Press **S** to show or hide the status badge.

**Any resolution.** The wall fills whatever size the browser window is. Set the grid (columns and rows) on Motion & timing, or override it for one wall on the Walls page. Positions in the design are relative, so the same design fits a 16:9 screen and a long LED strip.

**Offline.** Each wall keeps a copy of every photo, the design and fonts on its disk. If the internet drops, the wall keeps playing what it has; new guest photos arrive when it reconnects. The Walls page shows how many photos each wall has cached. Wait until it reaches the total before doors open.

**Primary wall.** One wall is the primary. New guest photos land there first, at a time the guest's phone counts down to.

**Stats window.** Open \`/wall/stats\` in a second window on the same computer to see what's coming up next, and to take a photo off the wall in a hurry. Its **Countdowns** panel shows or hides each countdown on every wall right now, with a fade. A countdown set to **a set length, on cue** (say 5 minutes) waits until you press **Start** there, then every wall counts down together; **Restart** starts it over and **Stop** resets it. **Auto** hands it back to the times set in Design. The choice is saved, so it holds if a wall reloads.

**If something looks stuck**, use "Reload" on the Walls page. The wall also reloads itself if nothing has changed for three minutes.
`,
  },
  {
    slug: "photos",
    title: "Photos and approval",
    summary: "Roster, guest photos, approving, taking things down.",
    body: `
**Roster** photos are uploaded by the team and go on the wall immediately. Upload the same file twice and it is only stored once.

**Guest** photos arrive through the QR. They wait in the queue on [Photos](/account/photos) (and on the Overview) until someone approves them. Moderators can approve from a phone.

- **Approve** puts the photo in rotation. On the primary wall it jumps the queue and the guest gets a countdown.
- **Reject** hides it. The guest isn't told it was rejected; their page just shows it as not on the wall.
- **Take off the wall** removes an approved photo without deleting it. You can put it back later.
- **Approve automatically** (on the Guest page settings) skips review. Only use it with a crowd you trust.

All photos are re-saved on the server without their metadata, so location data from phones is never kept.
`,
  },
  {
    slug: "design",
    title: "Design",
    summary: "Text, fonts, overlays and the QR on top of the photos.",
    body: `
The design editor shows a frozen grid of your photos with the layers on top. Drag a layer to move it; use the arrow keys to nudge it.

- **Text** layers can use the built-in fonts or a font you upload (.ttf, .otf, .woff, .woff2). Only upload fonts you're licensed to use.
- **Image** layers are PNG, SVG or WebP overlays: logos, frames, ribbons. A transparent PNG at the wall's size makes a full frame.
- **QR card** is the code guests scan. Make it big: about a fifth of the wall's height is readable from across a room.
- **Dim** darkens the photos so the text stays readable.
- **Gradient overlay** fades a color over the wall: dark at the bottom behind a title, a soft edge on one side, or a glow from the center. Pick the colors, how see-through each end is, the direction and how far the fade reaches.
- **Behind the photos**: an image or a gradient overlay can be switched to sit under the photos instead of over them, as the wall's background. It shows between the falling photos and in the gaps of a grid. An image behind the photos can fill the whole wall at any size. While one is selected, the editor fades the photos so you can see and place it.
- **Countdown** counts down to a time you pick (midnight, the first dance, a toast) while the photos keep playing behind it. Choose a clock (4:59) or big numbers with units under them; days and hours drop off as they run out. At zero it can show a message such as "Happy New Year!" for a few minutes, or forever, or just disappear. It can stay hidden until a set time before the moment (say, 10 minutes before the program starts) and then ease in on cue. You can also show or hide it by hand from the stats window. Every wall follows the server's clock, so they all hit zero on the same second. Countdowns are left out of the after-event video.
- **Safe zone** is a box you draw where a new guest photo never makes its first appearance, for example behind a podium, under a banner, or at the edge of a projector. The guest sees their photo land somewhere clear; later it can rotate into the zone like any other photo. Drag the box to move it and its corner to resize it. Safe zones don't show on the wall, and if they cover every cell they are ignored so new photos still appear.

Sizes are a percent of the wall's height and positions a percent of its width and height, so one design fits any wall.

Your edits save as a draft. The walls only change when you press **Publish to walls**.
`,
  },
  {
    slug: "motion",
    title: "Motion and custom effects",
    summary: "Presets, sliders, and writing your own effect.",
    body: `
**Wall style** picks how photos move. **Grid** puts photos in cells that swap one at a time. **Falling photos** drops the grid: photos drift down in loose columns and loop back in at the top as the next photo. When a guest photo appears for the first time, it fades in and grows big while the photos around it move out of its way. It shows the guest's name and caption, then shrinks and falls with the rest. Several can be big at once, and if there's no room the next one waits. A big photo never covers the QR code, a text or image layer, or a safe zone. The swap effects below only apply to the grid.

The built-in effect is **whiten and drop**: a photo fades to white, the cell empties for a moment, then the new photo drops in with a slight tilt and settles.

**Timing** decides how often a swap starts, how many cells can change at once, and the least time a photo stays up. **The swap** sliders shape the effect itself. Presets are starting points.

**Custom effects** are small JSON files in the \`wallmotion/1\` format. They describe what happens inside one cell during a swap. They can't run code, so a bad file can't break a wall: the editor checks it as you type, and a wall that gets a broken effect falls back to the built-in one.

An effect can also change the whole wall instead of one cell. Add a \`layout\` block and the photos flow freely instead of sitting in a grid: down, up, left or right, at their own speeds, with your own tilt, sway, size and spacing, and with your own timing for how new guest photos grow and settle. Picking such an effect switches the wall style to **Falling photos**, whose sliders still apply wherever the effect uses them. The **Rising photos** and **Sideways drift** templates are good places to start. The same rules hold: new photos never cover the QR code, protected layers or safe zones.

To write one with an AI assistant, press **Copy AI instructions** on the Effect code tab, paste it into the assistant, and describe the feel you want. Paste the result back as a new effect. If the editor shows an error, send the error message to the assistant.

The full instructions are below for reference.
`,
  },
  {
    slug: "recap",
    title: "Recap video (same-day edit)",
    summary: "Highlight moments, roster and guest photos, played at the end of the night.",
    body: `
The [Recap video](/account/recap) page puts together a short film of the event from **scenes** that play in order, each fading into the next:

- **Title card**: text on a color or an image. Use it to open, to start a chapter, or to say thank you. Its image can sit behind the text, or *be* the title (a logo or title graphic).
- **Image**: one uploaded image on its own, such as the event pubmat, a title graphic or a sponsor slide. Show all of it (over a blurred copy or the recap background) or fill the screen. If the event has a pubmat, it's picked first.
- **Highlight moment**: one photo you pick (roster or guest), big, with a line of text such as "The first dance". The camera moves slowly over it.
- **Photos**: a run of the guests' photos, the roster, everyone's, or photos you hand-pick in order. Pick a style:
  - **Slideshow**: one photo at a time, full screen.
  - **Collage**: photos drop onto the screen like prints on a table, up to 7 at a time, with names and captions.
  - **Mosaic**: every photo at once in one big grid. A good ending.

**Pasting images.** Copy an image (from Canva, a design app, a screenshot) and press ⌘V / Ctrl+V on the Recap page, or drop the file onto it. With an image or title scene open, it goes into that scene; otherwise it becomes a new image scene.

**One background for every scene.** Under *Look & music*, pick a background image (your pubmat, a texture). It shows behind title cards, collages and the mosaic, and around photos instead of their blurred copy, so the whole recap looks consistent. Darken it with the slider so photos and text stand out.

Guest photos approved for the wall join their scenes on their own, so you can build the recap before the event and it fills up as the night goes on. Photos taken off the wall are left out.

**Music.** Upload an MP3 or M4A under *Look & music*. It loops if the recap is longer and fades out at the end. Only use music you have the rights to play.

**Showing it.** Save first: everything below plays the saved recap.

- **Play on every wall** (on the Recap page, or the **Recap video** panel of \`/wall/stats\`) starts it on all walls together about 8 seconds later. When it ends the walls go back to the photos. Walls usually play it without sound, because browsers block music until someone clicks on the page.
- **Open full screen player** plays it with sound on the computer you click Play on. Connect that one to the speakers. Space pauses, R starts over, F is full screen.
- **Render MP4** makes a video file on the worker service, like the wall video, with the music mixed in. The link lasts 7 days.
`,
  },
  {
    slug: "after-the-event",
    title: "After the event",
    summary: "Download everything, the video, retention.",
    body: `
On the [Overview](/account):

- **Download all photos** makes a zip of full-size photos in folders, with a captions.csv. The link lasts 7 days.
- **Download the wall as a video** renders an MP4 of the wall playing your photos, frame by frame on the server. It needs the worker service (see the README). Rendering takes a while; you can leave the page.

Close uploads on the [Guest page](/account/guest) settings when you're done. The landing page switches to its after-the-event text at the end time.

**Retention.** Guest photo files are deleted the number of days after the event set on [Event settings](/account/settings). Download the zip before then.
`,
  },
  {
    slug: "troubleshooting",
    title: "Troubleshooting",
    summary: "Common problems at the venue.",
    body: `
**The wall shows "Waiting for a connection".** It has never been online with this key. Connect it once; after that it can play offline.

**Photos stutter on the wall.** Lower the number of columns and rows, or the most photos changing at once. Close other programs on the wall computer. Make sure hardware acceleration is on in the browser.

**The QR doesn't scan.** Make it bigger in the design, keep the dark-on-light style, and check there's no glare. Print table cards from the Overview as a backup.

**A guest says their photo isn't showing.** Check the queue on Photos. If it's approved, it's in rotation; with many photos it can take a while to come around. The primary wall shows new photos first.

**The screen goes to sleep.** The wall asks the browser to keep the screen on (the status badge shows "awake"). Also turn off sleep in the computer's power settings.

**Something needs to come down right now.** Open \`/wall/stats\` on the wall computer, find the photo and remove it. Or take it off the wall from Photos on any phone.
`,
  },
];
