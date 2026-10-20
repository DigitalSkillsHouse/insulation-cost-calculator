# Codebase Structure, SEO & Internal Linking Architecture

> **Domain:** `https://insulationcostcalculator.com`  
> **Repository:** `d:/insulation calculator/web`  
> **Technology Stack:** Static Jamstack (HTML5, Vanilla CSS3, Modular ES6 JavaScript, Serverless APIs, Supabase PostgreSQL, Netlify / Vercel Edge Hosting)  
> **Last Updated:** October 2026  

---

## Table of Contents

1. [High-Level Architectural Overview](#1-high-level-architectural-overview)
2. [Complete Directory & File Structure](#2-complete-directory--file-structure)
3. [Component-by-Component Breakdown](#3-component-by-component-breakdown)
4. [SEO Architecture & Strategy](#4-seo-architecture--strategy)
   - [Meta & Head Tag Standard](#meta--head-tag-standard)
   - [Structured Data & Schema.org Implementation](#structured-data--schemaorg-implementation)
   - [XML Sitemap & robots.txt Configuration](#xml-sitemap--robotstxt-configuration)
   - [AI & Generative Engine Optimization (GEO / llms.txt)](#ai--generative-engine-optimization-geo--llmstxt)
   - [Indexing & Crawl Health Analysis (GSC Insights)](#indexing--crawl-health-analysis-gsc-insights)
5. [Internal Linking Architecture](#5-internal-linking-architecture)
   - [Visual Link Graph & Topic Silo Map](#visual-link-graph--topic-silo-map)
   - [Header Navigation & Interactive Dropdown](#header-navigation--interactive-dropdown)
   - [Footer 3-Column Silo Distribution](#footer-3-column-silo-distribution)
   - [Peer-to-Peer Calculator Cards](#peer-to-peer-calculator-cards)
   - [Editorial-to-Tool Cross-Linking (Blog ↔ Calculators)](#editorial-to-tool-cross-linking-blog--calculators)
   - [Breadcrumb Navigation Paths](#breadcrumb-navigation-paths)
6. [Hosting, Clean URL Routing & Redirect Rules](#6-hosting-clean-url-routing--redirect-rules)
7. [SEO & Internal Linking Improvement Recommendations](#7-seo--internal-linking-improvement-recommendations)

---

## 1. High-Level Architectural Overview

The application is built as an ultra-fast, zero-dependency, serverless Jamstack site. It prioritizes instant loading speed (average server response time 48ms–227ms), high search engine discoverability, and frictionless interactive cost estimations.

```
                         [ USER / SEARCH BOTS ]
                                    │
                                    ▼
                      [ Vercel / Netlify Edge CDN ]
                         (Clean URL Rewrites)
                                    │
    ┌───────────────────────────────┼──────────────────────────────┐
    ▼                               ▼                              ▼
[ Core Calculators ]        [ Content Silos ]            [ Static Trust Pages ]
• Main Multi-Estimator      • /blog (Hub)                • /about
• /attic-insulation-calc    • /blog/attic-insulation-cost• /contact
• /wall-insulation-calc     • /blog/wall-insulation-cost • /methodology
• /spray-foam-calc                                       • /privacy
• /blown-in-calc                    │
    │                               │                              │
    └───────────────────────┬───────┴──────────────────────────────┘
                            ▼
              [ Shared Global Assets Layer ]
              • assets/css/style.css (Design System Tokens)
              • assets/js/layout.js (Nav, Dropdowns, Telemetry)
              • assets/images/ (SVGs, Avatars, WebP/PNG Logos)
                            │
                            ▼
              [ Edge Serverless API & Data ]
              • /api/leads.js (Lead routing & SMS/email notifications)
              • /api/db.js (Supabase Postgres client + fallback JSON)
              • /api/heartbeat.js (Cron keepalive)
```

---

## 2. Complete Directory & File Structure

```
d:/insulation calculator/web/
├── .env                              # Production environment variables
├── .env.example                      # Template environment variables
├── .env.local                        # Local development environment secrets
├── .gitignore                        # Git exclusion rules
├── .vercelignore                     # Vercel deployment exclusions
├── package.json                      # Node packages (Supabase, sharp, dotenv, jimp)
├── package-lock.json                 # Dependency lockfile
├── deno.lock                         # Deno runtime lockfile
├── vercel.json                       # Vercel rewrites, cleanUrls, and cron jobs
├── netlify.toml                      # Netlify build settings, redirects, functions
├── supabase_schema.sql               # Database DDL schema (leads, contractors, calls)
├── sitemap.xml                       # XML Sitemap for search engines
├── robots.txt                        # Search engine and AI crawler directives
├── llms.txt                          # LLM & AI agent semantic index
│
├── index.html                        # Homepage: Main Multi-Material Calculator Hub
├── about.html                        # Company background, editorial team, mission
├── contact.html                      # Contact form, direct telephone, address
├── privacy.html                      # Privacy policy and GDPR/CCPA disclosures
├── admin.html                        # Internal CRM dashboard (leads, contractor assignments)
│
├── attic-insulation-calculator/      # Silo 1: Dedicated Attic Estimator
│   ├── index.html                    # Attic calculator landing page
│   ├── attic-calculator.css          # Attic-specific styling
│   └── attic-calculator.js           # Attic calculation & multi-step engine
│
├── wall-insulation-calculator/       # Silo 2: Dedicated Wall Estimator
│   ├── index.html                    # Wall calculator landing page
│   ├── wall-calculator.css           # Wall-specific styling
│   └── wall-calculator.js            # Framing depth & wall material calculations
│
├── spray-foam-insulation-calculator/ # Silo 3: Dedicated Spray Foam Estimator
│   ├── index.html                    # Spray foam calculator landing page
│   ├── spray-foam-calculator.css     # Spray foam specific styling
│   └── spray-foam-calculator.js      # Board feet & open/closed cell calculations
│
├── blown-in-insulation-calculator/   # Silo 4: Dedicated Blown-In Estimator
│   ├── index.html                    # Blown-in calculator landing page
│   ├── blown-in-calculator.css       # Blown-in specific styling
│   └── blown-in-calculator.js        # Bag count, attic joist depth calculations
│
├── blog/                             # Editorial Content Hub
│   ├── index.html                    # Blog directory / Guides index
│   ├── attic-insulation-cost/        # Deep-dive Guide: Attic Insulation Cost
│   │   └── index.html                # Comprehensive 2026 pricing guide
│   └── wall-insulation-cost/         # Deep-dive Guide: Wall Insulation Cost
│       └── index.html                # Comprehensive 2026 pricing guide
│
├── methodology/                      # Trust & E-E-A-T Data Hub
│   └── index.html                    # Data sources, formulas, update cadence
│
├── api/                              # Serverless Backend Functions
│   ├── db.js                         # Supabase database abstraction & JSON fallback
│   ├── leads.js                      # Lead capture, email/SMS dispatch, phone click tracking
│   └── heartbeat.js                  # Daily cron task keepalive
│
├── data/                             # Local Data Persistence & GSC Audit Logs
│   ├── contractors_store.json        # Pre-seeded contractor partner records
│   ├── leads_store.json              # Local fallback lead cache
│   ├── messages_store.json           # Contact form messages fallback cache
│   ├── phone_clicks_store.json       # Telemetry phone click records
│   └── https___insulationcostcalculator.com_-Crawl-stats-2026-10-09.xlsx # GSC crawl log
│
└── assets/                           # Shared Static Assets
    ├── css/
    │   └── style.css                 # Master site stylesheet (responsive design tokens)
    ├── js/
    │   ├── layout.js                 # Shared header, nav dropdown, mobile menu, toast
    │   └── insulation-calculator.js  # Main homepage multi-material calculation engine
    └── images/                       # Brand icons, logo files, advisor photos
        ├── logo_horizontal.png       # Primary header logo
        ├── favicon.png               # High-res favicon
        ├── favicon-32x32.png         # Standard favicon
        ├── apple-touch-icon.png      # iOS home screen bookmark icon
        ├── advisor_mike.jpg          # Trust asset: certified advisor photo
        ├── advisor_sarah.jpg         # Trust asset: certified advisor photo
        ├── advisor_jason.jpg         # Trust asset: certified advisor photo
        └── ...
```

---

## 3. Component-by-Component Breakdown

### 3.1. Front-End Core Pages & Interactive Tools
* **`index.html` (Homepage)**: The primary entry point and high-converting hub. Combines an interactive 5-step calculator (Attic, Spray Foam, Blown-In, Wall) with automatic ZIP-to-climate-zone detection, comprehensive educational copy, climate zone tables, an interactive FAQ accordion, and dual CTAs.
* **`attic-insulation-calculator/index.html`**: Specialized tool focusing on attic square footage, bag count estimation for blown fiberglass/cellulose, batt calculations, and joist depth requirements.
* **`wall-insulation-calculator/index.html`**: Specialized tool calculating exterior/interior wall square footage with 2×4 vs 2×6 framing depth toggles and material comparisons (fiberglass, mineral wool, spray foam).
* **`spray-foam-insulation-calculator/index.html`**: Focuses on board feet calculations, comparing Open-Cell (0.5 lb) vs Closed-Cell (2.0 lb) cost and thickness targets.
* **`blown-in-insulation-calculator/index.html`**: Calculates exact manufacturer bag coverage (Owens Corning, Greenfiber) based on target R-value.

### 3.2. Editorial & Trust Cluster
* **`blog/index.html`**: Hub page listing all cost guides with filter badges and read-time estimates.
* **`blog/attic-insulation-cost/index.html`**: Comprehensive 2026 pricing guide covering square footage cost tables, labor breakdown, add-ons (air sealing, removal), and calculator links.
* **`blog/wall-insulation-cost/index.html`**: Comprehensive 2026 pricing guide covering wall types, framing cavities, existing drywall retrofit techniques, and cost per square foot.
* **`methodology/index.html`**: Demonstrates Google E-E-A-T (Experience, Expertise, Authoritativeness, Trustworthiness) by detailing mathematical formulas, primary data sources (DOE, IECC, RSMeans, Angi, HomeAdvisor), and editorial review schedules.
* **`about.html`**, **`contact.html`**, **`privacy.html`**: Necessary regulatory and business identity pages establishing corporate credibility.

### 3.3. Client-Side Scripting & Shared Styles
* **`assets/css/style.css`**: CSS Custom Properties design system (`--accent: #D9622B`, `--accent-cool: #3A5A6B`, `--surface: #FFFFFF`, etc.), fluid typography (`Space Grotesk`, `Inter`, `IBM Plex Mono`), responsive cards, step wizards, and accessible contrast ratios.
* **`assets/js/layout.js`**: Global script loaded on every page via `defer`. Manages:
  1. Active state highlighting for the top nav and dropdown menus.
  2. Dropdown open/close interactions on hover and click with outside-click detection.
  3. Mobile drawer hamburger navigation.
  4. Global event listener capturing clicks on all `tel:` links (`trackPhoneClick`) sent via beacon to `/api/leads?action=save_phone_click`.
  5. Global toast notification container (`showToast`).

---

## 4. SEO Architecture & Strategy

### 4.1. Meta & Head Tag Standard
Every page adheres to strict on-page optimization conventions:

```html
<!-- Character encoding & responsive viewport -->
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">

<!-- Verification badges for Search & Social Networks -->
<meta name="google-site-verification" content="5J9Hf6UAXJfd-K5_trjZI22Bj0cdoX3yuXxl6zTCmfI">
<meta name="p:domain_verify" content="072b7b532f7ba9aea23f1e0619ae115b"/>

<!-- Canonical Tag (Always canonicalizes to clean root URL without trailing slash or .html) -->
<link rel="canonical" href="https://insulationcostcalculator.com/[clean-slug]">
<link rel="sitemap" type="application/xml" href="/sitemap.xml">

<!-- Search Snippet Meta -->
<title>[Primary Keyword] (2026) — [Value Proposition / Brand]</title>
<meta name="description" content="[Compelling 150-160 character meta description with CTA and target parameters]">

<!-- Open Graph Protocol (Facebook, LinkedIn, Pinterest) -->
<meta property="og:title" content="...">
<meta property="og:description" content="...">
<meta property="og:type" content="website | article">
<meta property="og:url" content="https://insulationcostcalculator.com/[clean-slug]">
<meta property="og:image" content="https://insulationcostcalculator.com/assets/images/logo_horizontal.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">

<!-- Twitter Cards -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="...">
<meta name="twitter:description" content="...">
<meta name="twitter:image" content="https://insulationcostcalculator.com/assets/images/logo_horizontal.png">

<!-- Font Resource Preconnections for Core Web Vitals -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
```

### 4.2. Structured Data & Schema.org Implementation
The site deploys rich JSON-LD graph structures across pages:

| Page / Route | Schema Types | Key Entities & Properties |
| :--- | :--- | :--- |
| **Homepage (`/`)** | `WebSite`, `Organization`, `WebApplication`, `FAQPage` | • `SearchAction` query template<br>• `sameAs` linking 8 verified social profiles<br>• `Offer` with `price: 0`<br>• 8 Google SERP accordion FAQs |
| **Calculators (`/[type]-calculator`)** | `WebPage`, `WebApplication`, `BreadcrumbList`, `FAQPage` | • Two-tier breadcrumbs (`Home` → `Tool Name`)<br>• `applicationCategory: UtilitiesApplication`<br>• Targeted tool FAQs |
| **Blog Articles (`/blog/[guide-slug]`)** | `Article`, `BreadcrumbList`, `FAQPage` | • Three-tier breadcrumbs (`Home` → `Blog` → `Guide`)<br>• `headline`, `datePublished`, `dateModified`<br>• `author` & `publisher` Organization linkage |
| **Blog Directory (`/blog`)** | `CollectionPage`, `BreadcrumbList` | • Aggregated articles collection entity |
| **Methodology (`/methodology`)** | `WebPage` | • Trust entity confirming verified calculations |

#### Verified Social Profiles linked in `Organization.sameAs`:
1. YouTube: `https://www.youtube.com/@insulationcostadvisor`
2. Reddit: `https://www.reddit.com/user/InsulationCostAdvisr/`
3. Instagram: `https://www.instagram.com/insulationcostadvisor/`
4. Pinterest: `https://www.pinterest.com/InsulationCostAdvisor/`
5. TikTok: `https://www.tiktok.com/@insulationcostadvisor`
6. Facebook: `https://www.facebook.com/profile.php?id=61594522985766`
7. GitHub: `https://github.com/InsulationCostAdvisor`
8. Twitch: `https://www.twitch.tv/insulationcostadvisor/about`

---

### 4.3. XML Sitemap & robots.txt Configuration

#### XML Sitemap (`/sitemap.xml`)
Contains all 11 indexable site pages with granular priority weightings:
* **`1.0` Priority (Weekly)**: `https://insulationcostcalculator.com/` (Homepage)
* **`0.9` Priority (Weekly)**:
  * `/attic-insulation-calculator`
  * `/blown-in-insulation-calculator`
  * `/spray-foam-insulation-calculator`
  * `/wall-insulation-calculator`
* **`0.8` Priority (Weekly/Monthly)**:
  * `/blog`
  * `/blog/attic-insulation-cost`
  * `/blog/wall-insulation-cost`
* **`0.7` Priority (Monthly)**:
  * `/about`
  * `/contact`
* **`0.6` Priority (Quarterly)**:
  * `/methodology`
* **`0.5` Priority (Yearly)**:
  * `/privacy`

#### Robots Directives (`/robots.txt`)
Protects private admin routes and APIs while explicitly inviting standard and AI crawlers:
```txt
User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin.html
Disallow: /api/

# Explicit permissions for Generative AI crawlers
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: PerplexityBot
User-agent: ClaudeBot
User-agent: Google-Extended
User-agent: Applebot-Extended
Allow: /
Disallow: /admin
Disallow: /admin.html
Disallow: /api/

Sitemap: https://insulationcostcalculator.com/sitemap.xml
```

---

### 4.4. AI & Generative Engine Optimization (GEO / `llms.txt`)
To ensure high citation rates in LLM-assisted search engines (Perplexity, ChatGPT Search, Gemini, Claude), the repository features **`/llms.txt`**:
* Summarizes tool capabilities, cost per sq ft formulas, and R-value climate standards in high-signal markdown format.
* Maps direct URLs to all calculators and core pricing guides so AI answer engines can synthesize authoritative citations and source attributions.

---

### 4.5. Indexing & Crawl Health Analysis (GSC Insights)
Based on Google Search Console crawl analysis (`crawl_stats_analysis.md`):
* **Server Performance**: Average response time is **48ms to 227ms** (Fast server latency).
* **Response Statuses**: 83.52% `200 OK`, 8.79% `404 Not Found`, 7.69% `301 Moved Permanently`.
* **Crawl Distribution**: 95.6% Refresh crawls vs. 4.4% Discovery crawls.
* **Core Takeaway**: Googlebot requires clear, non-conflicting internal links and zero `.html` extensions in href attributes to prevent redirect hops and maximize crawl budget discovery.

---

## 5. Internal Linking Architecture

### 5.1. Visual Link Graph & Topic Silo Map

```mermaid
graph TD
    Home["Homepage Hub (/)<br>Multi-Material Estimator"]

    subgraph CalculatorsSilo ["Calculators Silo (High-Intent Conversion)"]
        AtticCalc["/attic-insulation-calculator"]
        WallCalc["/wall-insulation-calculator"]
        SprayCalc["/spray-foam-insulation-calculator"]
        BlownCalc["/blown-in-insulation-calculator"]
    end

    subgraph ContentSilo ["Editorial Guides Silo (Top-of-Funnel Educational)"]
        BlogIndex["/blog<br>(Resource Directory)"]
        AtticGuide["/blog/attic-insulation-cost"]
        WallGuide["/blog/wall-insulation-cost"]
    end

    subgraph TrustSilo ["Authority & E-E-A-T Silo"]
        Methodology["/methodology"]
        About["/about"]
        Contact["/contact"]
        Privacy["/privacy"]
    end

    %% Global Header Links
    Home --> AtticCalc
    Home --> WallCalc
    Home --> SprayCalc
    Home --> BlownCalc
    Home --> BlogIndex
    Home --> About
    Home --> Contact

    %% Peer-to-Peer Interlinking between calculators
    AtticCalc <--> WallCalc
    AtticCalc <--> BlownCalc
    AtticCalc <--> SprayCalc
    WallCalc <--> SprayCalc
    WallCalc <--> BlownCalc
    BlownCalc <--> SprayCalc

    %% Content Silo Cross-Links to Calculators
    BlogIndex --> AtticGuide
    BlogIndex --> WallGuide
    AtticGuide ==> AtticCalc
    AtticGuide --> BlownCalc
    AtticGuide --> SprayCalc
    WallGuide ==> WallCalc
    WallGuide --> SprayCalc

    %% Calculators linking back to Cost Guides & Methodology
    Home -.-> AtticGuide
    Home -.-> WallGuide
    AtticCalc -.-> AtticGuide
    WallCalc -.-> WallGuide
    AtticCalc -.-> Methodology
    WallCalc -.-> Methodology

    %% Global Footer links to all Trust pages
    Home --> Methodology
    Home --> Privacy
    CalculatorsSilo --> Methodology
    ContentSilo --> Methodology
```

---

### 5.2. Header Navigation & Interactive Dropdown
Implemented uniformly across all HTML files:

| Navigation Item | Target URL | Interaction / Role |
| :--- | :--- | :--- |
| **Brand Logo** | `/` | Returns to Homepage Hub |
| **Home** | `/` | Top-level active link |
| **Calculators** | `#` (Dropdown Toggle) | Hover/Click triggers menu containing all 4 child tools |
| ↳ *Attic Insulation Calculator* | `/attic-insulation-calculator` | Sub-calculator 1 |
| ↳ *Wall Insulation Calculator* | `/wall-insulation-calculator` | Sub-calculator 2 |
| ↳ *Spray Foam Insulation Calculator* | `/spray-foam-insulation-calculator` | Sub-calculator 3 |
| ↳ *Blown-In Insulation Calculator* | `/blown-in-insulation-calculator` | Sub-calculator 4 |
| **Blog** | `/blog` | Guides hub |
| **About Us** | `/about` | Team & mission |
| **Contact Us** | `/contact` | Inquiry & direct contact |
| **Privacy Policy** | `/privacy` | Legal compliance |
| **Mobile Toggle** | `#` | Expands drawer on mobile devices (`max-width: 860px`) |

---

### 5.3. Footer 3-Column Silo Distribution
The footer divides link equity into three structured semantic columns:

```
┌─────────────────────────┬─────────────────────────┬─────────────────────────┐
│     1. CALCULATORS      │   2. GUIDES & COSTS     │       3. COMPANY        │
├─────────────────────────┼─────────────────────────┼─────────────────────────┤
│ • Attic Calculator      │ • Attic Cost Guide      │ • About Us              │
│ • Wall Calculator       │ • Wall Cost Guide       │ • Contact Us            │
│ • Blown-In Calculator   │ • R-Value & FAQ (/#faq) │ • Privacy Policy        │
│ • Spray Foam Calculator │                         │ • Our Methodology       │
└─────────────────────────┴─────────────────────────┴─────────────────────────┘
```
* **Brand Summary Column**: Includes copyright notice, descriptive site mission statement, and 8 social profile links (`YouTube`, `Reddit`, `Instagram`, `Pinterest`, `TikTok`, `Facebook`, `GitHub`, `Twitch`).
* **Back-to-Top**: Native smooth scroll button returning users to top of viewport.

---

### 5.4. Peer-to-Peer Calculator Cards
Each dedicated sub-calculator features a **Related Calculators** section above the footer.
* **Purpose**: Prevents bounce-offs by cross-recommending other tools.
* **Layout**: Multi-column grid with dedicated icons, short summaries, and `Calculate now →` call-to-actions.
* **Example in `/attic-insulation-calculator`**:
  * Card 1: *Blown-In Insulation Calculator* (`/blown-in-insulation-calculator`)
  * Card 2: *Spray Foam Insulation Calculator* (`/spray-foam-insulation-calculator`)
  * Card 3: *Wall Insulation Calculator* (`/wall-insulation-calculator`)

---

### 5.5. Editorial-to-Tool Cross-Linking (Blog ↔ Calculators)
1. **From Blog Index (`/blog`)**:
   * Banner block ("Estimate Your Project in 30 Seconds") with 4 direct buttons linking to all calculators.
2. **From In-Depth Guides (`/blog/attic-insulation-cost` & `/blog/wall-insulation-cost`)**:
   * High-contrast CTA blocks embedding links directly into the calculation engines:
     * *“Want to calculate your exact attic square footage and bag count? Use our free [Attic Insulation Calculator](/attic-insulation-calculator).”*
     * *“Compare framing depths and material options using our [Wall Insulation Calculator](/wall-insulation-calculator).”*
3. **From Calculators back to Guides**:
   * Explanatory text links under square footage tables: *“See full breakdown in our [Attic Insulation Cost Guide](/blog/attic-insulation-cost).”*

---

### 5.6. Breadcrumb Navigation Paths
Structured breadcrumb paths provide clear crawling trails for Googlebot and users:

1. **Calculators**:
   ```
   Home (/) ──► Attic Insulation Calculator (/attic-insulation-calculator)
   ```
2. **Blog Directory**:
   ```
   Home (/) ──► Blog (/blog)
   ```
3. **Blog Guides**:
   ```
   Home (/) ──► Blog (/blog) ──► How Much Does Attic Insulation Cost? (/blog/attic-insulation-cost)
   ```

---

## 6. Hosting, Clean URL Routing & Redirect Rules

The codebase is dual-configured for deployment on either **Vercel** or **Netlify**:

### 6.1. Vercel Configuration (`vercel.json`)
* **`cleanUrls: true`**: Automatically strips `.html` extensions from requests.
* **Explicit Rewrites**:
  * Maps `/attic-insulation-calculator` → `/attic-insulation-calculator/index.html`
  * Maps `/wall-insulation-calculator` → `/wall-insulation-calculator/index.html`
  * Maps `/spray-foam-insulation-calculator` → `/spray-foam-insulation-calculator/index.html`
  * Maps `/blown-in-insulation-calculator` → `/blown-in-insulation-calculator/index.html`
  * Maps `/about` → `/about.html`
  * Maps `/contact` → `/contact.html`
  * Maps `/privacy` → `/privacy.html`
  * Maps `/blog` → `/blog/index.html`
  * Maps `/blog/attic-insulation-cost` → `/blog/attic-insulation-cost/index.html`
  * Maps `/blog/wall-insulation-cost` → `/blog/wall-insulation-cost/index.html`
* **Cron Jobs**: Executes daily heartbeat at 06:00 UTC (`/api/heartbeat`).

### 6.2. Netlify Configuration (`netlify.toml`)
* Redirects `/api/*` to `/.netlify/functions/:splat` with HTTP 200 rewrite.
* Forces clean URL rewrites with `status = 200, force = true`.

---

## 7. SEO & Internal Linking Improvement Recommendations

1. **Add Methodology to Hosting Rewrites**:
   * *Status*: `/methodology` is an index.html directory folder, but adding explicit rewrites in `vercel.json` and `netlify.toml` guarantees uniform zero-slash resolution.
2. **Sync `netlify.toml` with `wall-insulation-calculator`**:
   * Ensure `/wall-insulation-calculator` is explicitly defined in `netlify.toml` to match `vercel.json`.
3. **Add HTML Sitemaps / Comprehensive In-Content Links in Blog**:
   * As new blog guides are created (e.g., *Spray Foam Cost Guide*, *Blown-In vs Batt Comparison*), create a two-way link to maintain reciprocal topical authority.
4. **Resubmit Sitemap After Major Guide Additions**:
   * Whenever adding new sub-pages or editing `/sitemap.xml`, request re-indexing in Google Search Console to increase discovery crawl ratios.

---
*Document produced for Insulation Cost Advisor repository.*
