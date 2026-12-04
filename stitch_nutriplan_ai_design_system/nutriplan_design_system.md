---
name: "NutriPlan — Fresh Organic Wellness Design System"
description: "An airy, daylight-first nutrition and AI meal-planning design system built around deep forest greens, soft mint-wash surfaces, and approachable geometric typography."
---

## Overview

NutriPlan is a Vietnamese-first AI personalized nutrition and meal-planning web application. Its interface balances scientific credibility with everyday warmth: crisp white floating cards rest over soft mint-tinted organic wave backgrounds, paired with sunlit whole-food photography and a friendly green-and-white AI assistant mascot.

The design system blends **Organic Minimalism** with **Modern SaaS Bento Structure**. Generous whitespace, soft pill-shaped status badges, and high-legibility typography keep calorie counts, macronutrients, and biometric metrics (`BMI`, `TDEE`, hydration) effortless to scan without feeling clinical. Light mode is the primary product experience, reflecting fresh daytime vitality; a deliberate forest-night dark mode is provided for evening meal logging.

## Colors

The palette is anchored by NutriPlan's **Forest Leaf Green** (`#227342` container / `#005A2D` interactive primary) paired with a vibrant **Sprout Accent** (`#5DC24A`) seen in the two-leaf brand mark and active wellness indicators. Surfaces use ultra-clean mint-tinted whites (`#EDFEF1` canvas, `#FFFFFF` elevated cards) and muted sage-gray neutrals for borders and secondary text.

- **Primary (`#005A2D` / `#227342`):** Drives primary CTAs (`Đăng nhập`, `Đăng ký`, `Tạo thực đơn với AI`), active links, and key action icons.
- **Secondary (`#056E00` / `#5DC24A`):** Used for active navigation pill highlights, healthy status badges (`Bình thường`), and organic wave accents.
- **Tertiary (`#6D4400` / `#FFB95F`):** Reserved for warm nutritional highlights, meal-time indicators, and subtle macro accents.
- **Surfaces & Outlines:** Elevated cards use pure `#FFFFFF` (`surface-container-lowest`) over a soft `#EDFEF1` mint-wash canvas (`surface`), separated by whisper-quiet `#BFC9BE` (`outline-variant`) hairlines.

```yaml
colors:
  brand-forest: "#227342"
  brand-sprout: "#5DC24A"
  mint-wash: "#E4F6E7"
  light:
    primary: "#005A2D"
    on-primary: "#FFFFFF"
    primary-container: "#227342"
    on-primary-container: "#A4F5B8"
    secondary: "#056E00"
    on-secondary: "#FFFFFF"
    secondary-container: "#92FB7A"
    on-secondary-container: "#067500"
    tertiary: "#6D4400"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#8E5900"
    on-tertiary-container: "#FFDDB8"
    success: "#196C3C"
    warning: "#A16600"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD5"
    on-error-container: "#930009"
    background: "#EDFEF1"
    on-background: "#111E17"
    surface: "#EDFEF1"
    surface-dim: "#CEDED2"
    surface-bright: "#EDFEF1"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#E7F8EB"
    surface-container: "#E2F2E5"
    surface-container-high: "#DCECE0"
    surface-container-highest: "#D6E7DA"
    on-surface: "#111E17"
    surface-variant: "#DBE5D9"
    on-surface-variant: "#404940"
    outline: "#6C766C"
    outline-variant: "#BFC9BE"
    inverse-surface: "#26332B"
    inverse-on-surface: "#E4F5E8"
    inverse-primary: "#88D89D"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#88D89D"
    on-primary: "#00391A"
    primary-container: "#227342"
    on-primary-container: "#A4F5B8"
    secondary: "#77DD61"
    on-secondary: "#023A00"
    secondary-container: "#067A00"
    on-secondary-container: "#9FFF87"
    tertiary: "#FFB95F"
    on-tertiary: "#472A00"
    tertiary-container: "#8E5900"
    on-tertiary-container: "#FFDDB8"
    success: "#498A64"
    warning: "#FFB95F"
    error: "#FFB4AB"
    on-error: "#690004"
    error-container: "#930009"
    on-error-container: "#FFDAD5"
    background: "#09160F"
    on-background: "#D6E7DA"
    surface: "#09160F"
    surface-dim: "#09160F"
    surface-bright: "#2E3C34"
    surface-container-lowest: "#04110A"
    surface-container-low: "#111E17"
    surface-container: "#15221B"
    surface-container-high: "#1F2D25"
    surface-container-highest: "#2A382F"
    on-surface: "#D6E7DA"
    surface-variant: "#404940"
    on-surface-variant: "#BFC9BE"
    outline: "#899389"
    outline-variant: "#404940"
    inverse-surface: "#D6E7DA"
    inverse-on-surface: "#26332B"
    inverse-primary: "#196C3C"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

NutriPlan pairs **Plus Jakarta Sans** for headings, page greetings, and biometric KPI values with **Instrument Sans** for body copy, form inputs, and navigation items, and **Spline Sans Mono** for tabular nutritional figures when aligned in tables or macro breakdowns. Both primary families support full Vietnamese diacritics cleanly.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 30px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.1px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.25px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

NutriPlan uses two primary desktop templates built on an **8px base spacing scale** (with 4px micro-steps):

1. **Split Authentication Layout (`login`, `signup`):** Full-bleed sunlit food photography on the left half (`50%`) flowing via a smooth organic wave into a soft mint-tinted right half (`50%`) housing a centered floating white card (`max-width: 440px` to `480px`, `padding: 32px`–`40px`).
2. **Sidebar + Bento Dashboard (`dashboard`, `meal-plan`, `bmi-tdee`):** A fixed `220px` left navigation rail with generous item padding (`12px 16px`) paired with a fluid main workspace (`max-width: 1280px`, `24px` outer padding, `20px`–`24px` bento card gutters).
3. **Responsive Adaptation:** Below `1024px` (`lg`), the 4-column meal grid collapses to 2x2 and the bottom 2-column bento row stacks vertically; below `768px` (`md`), the sidebar collapses into a top bar with a slide-over drawer, and auth pages stack the card over a compact top food banner.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface contrast** and **whisper-soft ambient shadows** rather than heavy drop shadows or dark borders:

- **Primary Canvas:** Soft mint-wash (`surface`) with subtle organic SVG wave accents (`mint-wash` / `surface-container-low`).
- **Floating Cards & Modals:** Pure white (`surface-container-lowest`) with a `1px solid` hairline (`outline-variant` at ~50% opacity) and a diffused, forest-tinted ambient shadow (`0 8px 30px -6px rgba(17, 30, 23, 0.06)`).
- **Nested Bento Tiles:** Inside dashboard containers, metric tiles and meal cards use `1px solid` borders with a subtle lift (`0 2px 10px rgba(17, 30, 23, 0.03)`) and soft mint icon wells (`surface-container-low`).
- **Floating Badges:** Calorie pills (`350 kcal`) overlaid on food photography use pure white (`#FFFFFF`) at 95% opacity with subtle backdrop blur (`backdrop-blur-sm`) and crisp dark text.

## Shapes

The shape language is **soft, organic, and approachable**, avoiding sharp 90-degree corners:

- **Outer Auth & Hero Cards:** `20px`–`24px` (`rounded-lg` to `rounded-xl`) to echo the curved organic waves in the background.
- **Meal Cards, Metric Tiles & Inputs:** `12px` (`rounded`) for form inputs, primary buttons, and food thumbnails, creating a cohesive nested geometry inside `20px` parent cards.
- **Navigation Pills & Prompt Chips:** `10px`–`12px` for sidebar items and `9999px` (`rounded-full`) for status pills (`Bình thường`), calorie badges, and user avatars.

```yaml
rounded:
  sm: 6px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion feels **fresh, calm, and responsive**—never bouncy or distracting. Interactive controls (buttons, prompt chips, nav items) respond within `120ms`, while cards and drawers enter with a smooth deceleration curve. Respect `prefers-reduced-motion` by disabling transform translations and keeping only instant opacity transitions.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Warm, encouraging, and scientifically grounded—like a knowledgeable nutritionist friend. Avoids guilt-inducing diet language (`cấm`, `kiêng khem`) in favor of personalized, sustainable habits (`phù hợp với mục tiêu và lối sống của bạn`).
- **Capitalisation:** Sentence case across headings, navigation links, button labels, and form labels (`Đăng nhập`, `Tạo thực đơn với AI`, `Chỉ số cơ bản`).
- **Terminology:** Consistent Vietnamese nutrition terms: `Thực đơn` (meal plan), `Tra cứu` (food lookup), `Bữa sáng / Bữa trưa / Bữa tối / Bữa phụ` (meals), `Chỉ số cơ bản` (core metrics).
- **Numbers & Units:** Vietnamese decimal comma for biometrics (`22,4`, `2,0 lít/ngày`) and dot thousands separator (`2.050 kcal/ngày`); always pair numeric values with units (`kcal`, `g`, `lít/ngày`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
