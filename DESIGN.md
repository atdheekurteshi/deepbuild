---
version: alpha
name: DACH Matcher
description: Black lettering on signpost yellow, square edges, no shadows on the page.
colors:
  primary: "#171716"
  on-primary: "#ffffff"
  surface: "#ffffff"
  surface-quiet: "#f7f7f5"
  text: "#171716"
  text-quiet: "#565652"
  line: "#c4c4bf"
  sign: "#ffcf00"
  sign-soft: "#fff6cc"
  on-sign: "#171716"
typography:
  hero:
    fontFamily: Barlow
    fontSize: 60px
    fontWeight: 700
    lineHeight: 1.05
  page-title:
    fontFamily: Barlow
    fontSize: 36px
    fontWeight: 700
    lineHeight: 1.25
  job-title:
    fontFamily: Barlow
    fontSize: 24px
    fontWeight: 700
    lineHeight: 1.25
  body:
    fontFamily: Barlow
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: Barlow
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.4
rounded:
  sm: 3px
  md: 4px
  lg: 6px
spacing:
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
motion:
  hover:
    duration: 150ms
    timingFunction: ease-out
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 48px
  score-sign:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.on-sign}"
  score-sign-medium:
    backgroundColor: "{colors.sign-soft}"
    textColor: "{colors.on-sign}"
  page:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
  field-quiet:
    backgroundColor: "{colors.surface-quiet}"
    textColor: "{colors.text-quiet}"
  divider:
    backgroundColor: "{colors.line}"
---

# DACH Matcher design

## Overview

The look comes from the yellow signposts on roads and hiking trails in Austria, Germany and Switzerland. A score is a signpost that points at the job. The values live in `src/index.css`.

## Colors

- Yellow means "this fits you" or "you are here": high scores, the current menu item and the next step. Always put black text on it.
- Main buttons are black. Use one per job or dialog.
- Green, amber and red only mark what fits, what to check and what failed.

## Typography

Barlow, a typeface in the style of road signs, for everything. Size and weight make the difference between levels. Write labels in sentence case, and keep reading text at 14px or larger.

## Layout

Separate things with a line and space, not with a box. Never put a card in a card. Text starts on the left. Design for a 320px wide phone first, with touch targets of at least 44px.

## Elevation & Depth

Only dialogs and the undo message have a shadow, because only they sit above the page.

## Shapes

Corners are 3 to 6px. The arrow shape (`blade`) is for scores and the logo.

## Components

- Empty lists say why they are empty and offer one next step.
- Loading shows grey placeholder lines.
- Icons sit beside a label when they help to find an action. They are not decoration.
- Drafts written by AI say so in words, without sparkle icons.

## Do's and Don'ts

- Do say each fact once per screen.
- Do use plain words: "Cover letter", not "AI Cover Letter Generator".
- Don't use gradients, glows, glass effects, coloured shadows, coloured side stripes, emoji or a badge above a headline.
- Don't animate things into view. Motion only answers a tap, and it is off for people who ask for less motion.
