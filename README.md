# Portfolio

A GIS and journalism portfolio. Plain HTML, CSS and JavaScript, with no framework and no build step.

```
index.html          Home: intro, filters, project grid, footer, project viewer
about.html          Longer bio and contact links
404.html            "Page not found" page shown by GitHub Pages
projects.json       Every project on the site
css/site.css        All styles
js/site.js          Grid, filters, thumbnails, the expand transition, project URLs
fonts/              Archivo, self-hosted (SIL Open Font License)
media/headshot-placeholder.svg
media/projects/<id>/  One folder of media per project
```

## Preview on your computer

The site reads `projects.json`, and browsers block that when you open `index.html` straight from a folder. Run a small local server instead:

```
python -m http.server 8765
```

Then go to http://localhost:8765. If that address shows a different project, another program is already using that port. Pick any other number, such as 8766, and use it in both places.

## Fill in your details

Search the project for `FILL IN`. You'll find:

- **Name:** the `<title>` and `.site-name` in `index.html`, `about.html` and `404.html`.
- **Bio:** two or three sentences in `index.html` and the longer version in `about.html`. Write in the third person and state facts only. Follow AP style.
- **Headshot:** save a square photo as `media/headshot.jpg`, about 320 by 320 pixels, and change the two `src="media/headshot-placeholder.svg"` references. Write your name in the `alt` text.
- **Contact links:** the footer list in `index.html`, and both lists in `about.html`.

## Add a project

1. **Make a folder** named after the project's id, in lowercase with hyphens:
   `media/projects/flood-risk-map/`
2. **Drop in the media:**
   - `poster.jpg`, at 1200 by 900 pixels (4:3). Every project needs one. Keep it under about 200 KB.
   - Optional: `cover.mp4` for an animated thumbnail, or `cover.html` for a coded one.
   - Any images the write-up uses.
3. **Add an entry to `projects.json`.** Copy an existing entry, paste it inside the `"projects": [ ... ]` list, and edit it. Put a comma between entries. The order in the file doesn't matter: the site puts projects with an `order` number first (1, 2, 3 ...), then GIS projects, then sorts by date, newest first.
4. **Delete the placeholders** once you have real projects: their entries in `projects.json` and their folders in `media/projects/`.

### Fields

| Field | Required | What it is |
|---|---|---|
| `id` | yes | Matches the folder name. It also becomes the project's URL: `?project=flood-risk-map`. |
| `title` | yes | Shown under the thumbnail and at the top of the project. |
| `summary` | yes | One or two sentences on what the project is and what it shows. |
| `categories` | yes | `["gis"]`, `["journalism"]` or `["gis", "journalism"]`. A project with both shows under both filters. |
| `date` | yes | `"2026-09-15"`, `"2026-09"` or `"2026"`. The project page shows AP style dates (Sept. 15, 2026). |
| `thumbnail.type` | yes | `"image"`, `"video"` or `"html"`. |
| `thumbnail.src` | yes | The image, video or HTML file in the project's folder. |
| `thumbnail.poster` | for video and html | The still image. It shows before the animation loads, and in place of it for visitors who turn off motion. |
| `view.type` | yes | `"embed"` to show the live project full screen, or `"writeup"` for a page inside the portfolio. |
| `view.url` | for embed | Address of the live project. |
| `view.frameable` | no | Set to `false` if the site refuses to be shown inside another page. The project then opens as a write-up with a large "Open the project" button. |
| `facts` | no | `role`, `tools` (list), `data` (list of data sources) and `published` (where it ran). Shown in a box on write-ups. |
| `body` | for write-ups | A list. Each text item is a paragraph and can contain simple HTML such as `<a href="...">` and `<em>`. Each image is `{ "image": "map.jpg", "alt": "...", "caption": "..." }`. |
| `links` | no | `[{ "label": "Read the story", "url": "https://..." }]`. Name each link by what it opens. |
| `lead` | no | The big image at the top of a write-up. Defaults to the poster. |

File names in a project's fields are relative to its folder. Full URLs work too.

### Video thumbnails

Use a short, muted, looping MP4, at 960 by 720 pixels and a few seconds long. Keep it under 1 MB if you can. With [ffmpeg](https://ffmpeg.org):

```
ffmpeg -i title-card.mov -vf scale=960:-2 -an -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p -movflags +faststart cover.mp4
ffmpeg -i cover.mp4 -frames:v 1 -q:v 3 poster.jpg
```

The second command saves the first frame as the poster, so nothing jumps when the video starts. The site loads the video only when its box scrolls into view and pauses it when the box leaves the screen. Visitors who turn off motion never download it.

### HTML thumbnails

A `cover.html` is a small self-contained page: inline CSS and JavaScript, no outside files. It's shown inside the box, but clicks go to the box. The portfolio sends it `{ cover: "play" }` and `{ cover: "pause" }` messages as it enters and leaves the screen. See `media/projects/placeholder-gis-embed/cover.html` for a working example. If the cover draws on a `<canvas>`, its current frame is what grows out of the box when the project opens.

### Embeds

Projects you host on GitHub Pages can be shown inside the portfolio. Many news sites block this. If an embedded project shows a blank or error page, set `"frameable": false`. Every embed also shows an "Open in new tab" button next to Close.

Esc closes a project while focus is anywhere in the portfolio. Inside an embed from another site, the browser keeps keystrokes for that site, so visitors use the Close button there. That's also why the Close button is always shown.

## Deploy to GitHub Pages

1. Create a repository on GitHub. Name it `username.github.io` for the address `https://username.github.io/`. Any other name gives you `https://username.github.io/repo-name/`.
2. Push these files to it:
   ```
   git init
   git add .
   git commit -m "First version of the portfolio"
   git branch -M main
   git remote add origin https://github.com/username/repo-name.git
   git push -u origin main
   ```
3. On GitHub, go to **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then select `main` and `/ (root)`.
4. **For a `repo-name` site only:** open `404.html` and set `SITE_ROOT` to `'/repo-name/'`. Every other path in the site is relative and needs no change.

The site is live within a minute or two. Leave out `portfolio-brief.md` if you don't want it public.

## Move to a custom domain

1. In **Settings > Pages > Custom domain**, enter your domain, such as `yourname.com`, and save. GitHub adds a `CNAME` file to the repository. You can also create it yourself: a file named `CNAME` containing only `yourname.com`.
2. At your domain registrar, add these DNS records:
   - For `yourname.com`, four **A** records: `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`
   - Optional **AAAA** records for IPv6: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153` and `2606:50c0:8003::153`
   - For `www.yourname.com`, a **CNAME** record pointing to `username.github.io`
3. Once DNS has updated, which can take up to a day, turn on **Enforce HTTPS** in Settings > Pages.
4. In `404.html`, set `SITE_ROOT` back to `'/'`.

Check GitHub's current documentation for these addresses before you change DNS: https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site

## Design notes

- **Colors:** paper `#FAF8F2`, ink brown `#5B4232`, softer brown `#7A6250`, green `#2F4A3A`, beige `#D9CBB0` and muted yellow `#D8B95A`. Yellow appears only on the active filter and the main button. Text colors pass WCAG AA on the backgrounds they're used on.
- **Type:** Archivo throughout. Titles use its condensed widths, like topographic map lettering. Italic is kept for summaries and captions, borrowing the topo convention of italic water names.
- **Motion:** only the thumbnails and the expand transition move. Visitors who turn off motion get still posters and a quick fade.
