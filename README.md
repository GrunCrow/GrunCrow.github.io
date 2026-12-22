# GrunCrow

Welcome to my personal GitHub Pages repository. This repository powers my personal website hosted at [https://gruncrow.github.io](https://gruncrow.github.io).

## Description

This website serves as my online portfolio showcasing my projects, blogs, and professional experiences.

## Wildlife diary

The unlinked `/wildlife.html` page is public, not password-protected. Search engines are asked not to index it, but this is not a privacy guarantee.

Edit `data/wildlife-trips.json` to add collections and their field-trip descriptions. Give each collection a unique `id`. In `data/wildlife-photos.json`, set a photograph's `collection` to that ID, or omit it to place the photograph in “Other photographs”. Set `category` to `birds` or `other` for the gallery filters.

The wildlife views show uncropped photographs grouped by collection. The Collections view shows expandable field-trip entries, with up to the first four photographs in each preview.

For a field-trip story, write in that collection's `description` field in `data/wildlife-trips.json`. Use `\n\n` between paragraphs: JSON strings cannot contain literal line breaks. Both descriptions and photo notes support `**bold**`, `*italic*`, and `***bold italic***` text; HTML and other Markdown are displayed as plain text. The collection's `title` appears above the story. A collection can also have a `landscape` object with a web-ready image `src` and descriptive `alt`; it appears alongside the story on wider screens.

To add text to an individual photograph, edit its `note` field in `data/wildlife-photos.json`. The text appears when the photograph is opened. Its `alt` field describes the image for people using screen readers; `commonName`, `species`, `date`, and `place` supply the other details. Leave `species` empty when an identification is uncertain: the photographed-species count uses unique nonempty scientific names.

Put web-ready images in `images/wildlife/` and use paths relative to `wildlife.html`, such as `images/wildlife/birds/example.webp`. Strip image metadata before publishing.

The eBird export `data/MyEBirdData.csv`, original photos in `images/birds/` and `images/photos/profile/nature-nov-2026.jpg`, and JPEGs under `images/wildlife/` are ignored by Git. Keep originals out of commits: exports and originals may contain exact locations. To update the public summary from a Spanish-language eBird export, run:

```powershell
node scripts\import-ebird.cjs data\MyEBirdData.csv data\wildlife-ebird.json data\wildlife-ebird-rules.json
```

The public summary includes checklist totals, identified species and their exported common names for areas rounded to 0.1 degrees. Use English common names in the export to match the page language. It excludes original locality IDs, precise coordinates, checklist IDs, dates and comments. **Review species, approximate locations and area names before publishing:** even rounded species-location records can expose sensitive wildlife. The diary is public to anyone with its URL.

Edit `data/wildlife-areas.json` to add or name approximate areas. Each ID maps to a public name and rounded latitude and longitude. Link a field trip to one of these IDs with its `areaId` in `data/wildlife-trips.json`; its photographs will appear in that area. An individual photograph can instead have its own `areaId` in `data/wildlife-photos.json`. Leave `species` empty for unidentified wildlife; its photographs remain visible but are not counted as identified species.

Normally, eBird localities at the same rounded coordinates are grouped together. To separate one, add a rule to `data/wildlife-ebird-rules.json` with a safe area `id`, rounded `latitude` and `longitude`, and a date already intended to be public. The importer uses that date and rounded point to identify one original locality internally and includes all its matching records under the area ID. It stops with an error if the rule identifies no locality or more than one. Add the same ID and coordinates to `data/wildlife-areas.json`. Never put original locality IDs or precise coordinates in these public files.

The map distinguishes eBird observations (O) and photographs (P), not field trips as a separate type. Areas without either are not mapped. It uses OpenStreetMap tiles and needs a network connection. The recorded-area list and details remain available if the map cannot load.
