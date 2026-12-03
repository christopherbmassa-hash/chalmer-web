# CHALMER · Good. Human. Music.

The official website for **Chalmer**, a Southern Rock / Desert Soul band from Las Vegas.
It's plain HTML, CSS and JavaScript with no build step. It's hosted on **Azure Static Web Apps** and deploys automatically from GitHub.

## What's in here

| Path | What it is |
| --- | --- |
| `index.html` | The main page: hero, "Yoga Pants" video, story, band, shows, merch, contact |
| `css/style.css` | Desert Soul look (sunset palette, Polaroids, motel sign, VHS touches) |
| `js/main.js` | VHS counter, touch-tone keypad, and the secret-door triggers |
| `yoga.html`, `css/yoga.css`, `js/yoga.js` | 🤫 the secret "Catch the Pants" game |
| `404.html` | "We're off the air" page |
| `assets/img/` | Band photos |
| `staticwebapp.config.json` | Azure settings: the `/namaste` shortcut, the 404 page, security headers |

## 🤫 The Easter egg (keep it quiet)

There are three ways into the secret **Catch the Pants** game:

1. Type **`namaste`** (or `yogapants`) anywhere on the homepage.
2. Click the **big sun** in the hero **5 times** quickly.
3. Dial **1-800-CHALMER** (`1 8 0 0 2 4 2 5 6 3 7`) on the keypad in the Contact section.

You can also go straight to `/namaste` or `/yoga.html`.
`robots.txt` and a `noindex` tag keep the game page out of search results.

## Preview it on your computer

Run this from this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.
The `/namaste` shortcut only works once the site is on Azure. Locally, use `/yoga.html`.

## Updating content

- **Shows**: they come straight from the band's Google Calendar (embedded). Add a gig to that calendar and the site updates itself.
- **Video**: in `index.html`, find `youtube-nocookie.com/embed/25RftjVuRBw` and swap in a new video ID.
- **Photos**: put new images in `assets/img/` and update the `src=` paths in `index.html`.
- **Booking email**: there's a commented-out `mailto:` line in the Contact section of `index.html`. Fill it in and uncomment it.

Every push to `main` redeploys the site in about a minute.

---

## Deploying: GitHub → Azure Static Web Apps (one-time setup)

### 1. Put the code on GitHub

1. On <https://github.com/new>, create a repository named **`chalmer-web`**.
   Leave **all** the "Initialize this repository" boxes unchecked (no README, no .gitignore, no license).
   Public or private both work.
2. In Terminal, in this folder, run:

   ```bash
   git remote add origin https://github.com/YOUR-GITHUB-USERNAME/chalmer-web.git
   git push -u origin main
   ```

   If Git asks for a password, GitHub won't accept your account password. Either:
   - **Easiest:** install the GitHub CLI with `brew install gh`, run `gh auth login` and follow the browser prompts, then push again. Or:
   - Create a Personal Access Token at **GitHub → Settings → Developer settings → Personal access tokens** and paste it as the password.

### 2. Create the Static Web App in Azure

1. Go to <https://portal.azure.com> → **Create a resource** → search **Static Web App** → **Create**.
2. **Basics** tab:

   | Setting | Value |
   | --- | --- |
   | Subscription | yours |
   | Resource group | **Create new** → `chalmer-web-rg` |
   | Name | `chalmer-web` |
   | Plan type | **Free** |
   | Source | **GitHub** → **Sign in with GitHub** |
   | Organization | your GitHub username |
   | Repository | `chalmer-web` |
   | Branch | `main` |

3. **Build Details**:

   | Setting | Value |
   | --- | --- |
   | Build Presets | **Custom** |
   | App location | `/` |
   | Api location | *(leave empty)* |
   | Output location | *(leave empty)* |

4. **Review + create** → **Create** → **Go to resource**.

Azure then commits a workflow file (`.github/workflows/azure-static-web-apps-….yml`) to your repo and runs it.
Watch it in your repo's **Actions** tab. When it shows a green check, click the **URL** on the Azure resource page
(something like `https://happy-desert-0123.azurestaticapps.net`).

> **Important:** because Azure added a file to GitHub, run `git pull` on your computer before your next change, or your next push will be rejected.

**No repositories listed?** On GitHub go to **Settings → Applications → Authorized OAuth Apps → Azure Static Web Apps → Grant**.

### 3. (Optional) Use your own domain, like `chalmermusic.com`

1. In the Azure resource, open **Custom domains** → **+ Add** → **Custom domain on other DNS**.
2. Enter the domain. Azure shows a DNS record to add, a **CNAME** for `www`, or a **TXT** record to validate the bare domain.
3. Add that record at your domain registrar (GoDaddy, Namecheap, Squarespace, etc.), then click **Validate** in Azure.
4. HTTPS certificates are free and automatic.

### Day-to-day workflow

```bash
git pull                       # get any changes first
# ...edit files...
git add -A
git commit -m "Add new show photos"
git push                       # live in ~1 minute
```
