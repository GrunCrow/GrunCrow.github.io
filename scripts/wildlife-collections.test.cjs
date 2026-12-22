const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildCollections, buildAreas, formatDiaryText, formatDate, getSpeciesNames, getOverviewRects, filterGallery, countWildSpecies } = require('../js/wildlife-model.js');

const trips = [{ id: 'marsh', place: 'The marsh', date: '2026-12-13', description: 'A visit.' }];
const photos = [
    { collection: 'marsh', category: 'birds', commonName: 'Stork' },
    { collection: 'marsh', category: 'other', commonName: 'Fox' },
    { category: 'birds', commonName: 'Unidentified bird' }
];

test('searches gallery names, places and dates while retaining only matching photographs', () => {
    const groups = [{ place: 'Los Toruños', areaId: 'algaida', date: '2026-12-06', photos: [
        { species: 'Tringa totanus', commonName: 'Common redshank' },
        { species: 'Pica pica', commonName: 'Eurasian magpie' }
    ] }];
    const names = { 'tringa totanus': { en: 'Common redshank', es: 'Archibebe común' } };
    const labels = { algaida: { name: 'La Algaida and Los Toruños Park' } };
    for (const query of ['TRINGA', 'redshank', 'archibebe comun']) {
        assert.deepEqual(filterGallery(groups, query, names, labels)[0].photos.map(p => p.species), ['Tringa totanus']);
    }
    for (const query of ['torunos', 'algaida', '2026-12-06', '6 December 2026']) {
        assert.equal(filterGallery(groups, query, names, labels)[0].photos.length, 2);
    }
    assert.deepEqual(filterGallery(groups, 'not found', names, labels), []);
    assert.equal(filterGallery(groups, '  ', names, labels)[0].photos.length, 2);
});

test('preserves month-only dates in photograph details and search', () => {
    const groups = [{ place: 'Early photographs', photos: [{ species: 'Cornu aspersum', date: '2018-10' }] }];
    assert.equal(filterGallery(groups, 'October 2018', {}, {}).length, 1);
    assert.equal(filterGallery(groups, '2018-10-01', {}, {}).length, 0);
    assert.equal(formatDate('2018-10'), 'October 2018');
    assert.equal(formatDate('2018-07-16'), '16 July 2018');
});

test('finds a tentative species in a photo note without counting it as confirmed', () => {
    const photo = {
        species: '', commonName: 'Demoiselle (Calopterygidae)',
        note: 'Possibly Calopteryx xanthostoma, but the species identification is uncertain.'
    };
    const groups = [{ place: 'Early photographs', photos: [photo] }];
    assert.equal(filterGallery(groups, 'Calopteryx xanthostoma', {}, {}).length, 1);
    assert.equal(countWildSpecies([], [photo], []), 0);
});

test('counts distinct wild species across records without double-counting subspecies or domestic animals', () => {
    const observations = ['Pica pica', 'Cervus elaphus'];
    const pictures = [{ species: 'Pica pica' }, { species: 'Tringa totanus' }, { species: '' }];
    const fieldTrips = [{ species: [
        { scientificName: 'Cervus elaphus hispanicus' },
        { scientificName: 'Dama dama' }, { scientificName: 'Bos taurus', domestic: true },
        { scientificName: 'Pica sp.' }
    ] }];
    assert.equal(countWildSpecies(observations, pictures, fieldTrips), 4);
});

test('formats diary paragraphs and bold, italic and combined emphasis', () => {
    assert.equal(
        formatDiaryText('A **bold** start with *italic* words.\n\nAnd ***both*** together.'),
        '<p>A <strong>bold</strong> start with <em>italic</em> words.</p><p>And <strong><em>both</em></strong> together.</p>'
    );
    assert.equal(formatDiaryText('  First line.\r\nSecond line.\r\n\r\nLast paragraph.  '),
        '<p>First line.\nSecond line.</p><p>Last paragraph.</p>');
    assert.equal(formatDiaryText(''), '');
});

test('keeps HTML and unsupported markup inert inside diary emphasis', () => {
    assert.equal(formatDiaryText('**<img src=x onerror=alert(1)>** & [link](javascript:alert(1))'),
        '<p><strong>&lt;img src=x onerror=alert(1)&gt;</strong> &amp; [link](javascript:alert(1))</p>');
});

test('groups trip photos and keeps unassigned photos separate', () => {
    const groups = buildCollections(photos, trips, 'all');
    assert.deepEqual(groups.map(group => [group.place, group.photos.map(photo => photo.commonName)]), [
        ['The marsh', ['Stork', 'Fox']],
        ['Other photographs', ['Unidentified bird']]
    ]);
});

test('filters photos without misplacing them between collections', () => {
    const groups = buildCollections(photos, trips, 'other');
    assert.deepEqual(groups.map(group => [group.place, group.photos.map(photo => photo.commonName)]), [
        ['The marsh', ['Fox']]
    ]);
    assert.deepEqual(buildCollections(photos, trips, 'missing'), []);
});

test('keeps historical fieldwork on the map without creating empty photo collections', () => {
    const historical = {
        id: 'historical', areaId: 'marsh', projects: ['ai-census'],
        species: [{ scientificName: 'Cervus elaphus hispanicus' }]
    };
    const entries = [...trips, historical, { id: 'landscape', landscape: { src: 'marsh.webp' } }];
    assert.deepEqual(buildCollections(photos, entries, 'all').map(group => group.id),
        ['marsh', 'landscape', undefined]);
    const mapped = buildAreas([], { marsh: { name: 'Marsh', latitude: 37, longitude: -6.5 } }, [historical], []);
    assert.deepEqual(mapped[0].trips[0].species, [{ scientificName: 'Cervus elaphus hispanicus' }]);
    assert.equal(mapped[0].checklists, 0);
    assert.deepEqual(mapped[0].species, []);
});

test('resolves bilingual names by scientific identity rather than exported English names', () => {
    const names = {
        'pluvialis squatarola': { en: 'Grey plover', es: 'Chorlito gris' },
        'cervus elaphus hispanicus': { en: 'Iberian red deer', es: 'Ciervo ibérico' }
    };
    assert.deepEqual(getSpeciesNames(' Pluvialis squatarola ', names, 'Black-bellied Plover'),
        { en: 'Grey plover', es: 'Chorlito gris' });
    assert.deepEqual(getSpeciesNames('Cervus elaphus hispanicus', names),
        { en: 'Iberian red deer', es: 'Ciervo ibérico' });
});

test('makes missing translations explicit without inventing a species identification', () => {
    assert.deepEqual(getSpeciesNames('New species', {}, 'Exported common name'),
        { en: 'Exported common name', es: 'Nombre en español pendiente' });
    assert.deepEqual(getSpeciesNames('', { 'unidentified bird': { en: 'Unidentified bird', es: 'Ave sin identificar' } }, 'Unidentified bird'),
        { en: 'Unidentified bird', es: 'Ave sin identificar' });
});

test('reports photos referencing a nonexistent collection', () => {
    assert.throws(() => buildCollections([{ collection: 'typo', category: 'birds' }], trips, 'all'), /typo/);
});

test('rejects duplicate collection IDs so photographs cannot be silently misassigned', () => {
    assert.throws(() => buildCollections(photos, [trips[0], trips[0]], 'all'), /duplicate/i);
});

test('keeps observations and photographs separate at overlapping areas and includes trip-only areas', () => {
    const observed = [
        { id: 'bay', latitude: 36.5, longitude: -6.2, checklists: 1, species: [{ scientificName: 'Pica pica' }] },
        { id: 'algaida', latitude: 36.5, longitude: -6.2, checklists: 2, species: [{ scientificName: 'Ciconia ciconia' }] }
    ];
    const areas = {
        bay: { name: 'Bay', latitude: 36.5, longitude: -6.2 },
        algaida: { name: 'Algaida', latitude: 36.5, longitude: -6.2 },
        marsh: { name: 'Marsh', latitude: 37.1, longitude: -6 }
    };
    const trips = [{ id: 'trip', areaId: 'algaida' }, { id: 'empty', areaId: 'marsh' }];
    const photos = [
        { collection: 'trip', species: 'Pica pica' },
        { collection: 'trip', species: '' },
        { species: 'Other bird' }
    ];
    const result = buildAreas(observed, areas, trips, photos);
    assert.deepEqual(result.find(area => area.id === 'bay').photos, []);
    assert.deepEqual(result.find(area => area.id === 'algaida').species.map(item => item.scientificName), ['Ciconia ciconia']);
    assert.deepEqual(result.find(area => area.id === 'algaida').photos, photos.slice(0, 2));
    assert.equal(result.find(area => area.id === 'marsh').trips.length, 1);
    assert.deepEqual(result.find(area => area.id === 'marsh').species, []);
});

test('reports trips referencing an unknown map area', () => {
    assert.throws(() => buildAreas([], {}, [{ id: 'trip', areaId: 'missing' }], []), /missing/);
});

test('separates public landmark positions without changing rounded eBird records or their associations', () => {
    const observations = [
        { id: 'algaida', latitude: 36.5, longitude: -6.2, checklists: 2, species: [{ scientificName: 'Pica pica' }] },
        { id: 'bay', latitude: 36.5, longitude: -6.2, checklists: 1, species: [] }
    ];
    const labels = {
        algaida: { name: 'Algaida', latitude: 36.5, longitude: -6.2, mapPosition: { latitude: 36.535, longitude: -6.21 } },
        bay: { name: 'Bay', latitude: 36.5, longitude: -6.2 },
        esperanza: { name: 'Esperanza', latitude: 36.5, longitude: -6.2, mapPosition: { latitude: 36.512, longitude: -6.153 } }
    };
    const result = buildAreas(observations, labels,
        [{ id: 'visit', areaId: 'algaida' }, { id: 'historical', areaId: 'esperanza' }],
        [{ collection: 'visit', species: 'Pica pica' }]);
    assert.deepEqual(result.map(area => [area.latitude, area.longitude]),
        [[36.535, -6.21], [36.5, -6.2], [36.512, -6.153]]);
    assert.equal(result[0].photos.length, 1);
    assert.deepEqual(result[0].species, [{ scientificName: 'Pica pica' }]);
    assert.equal(result[1].photos.length, 0);
    assert.equal(result[2].checklists, 0);
    assert.deepEqual(observations.map(area => [area.latitude, area.longitude]), [[36.5, -6.2], [36.5, -6.2]]);
});

test('rejects invalid public map positions and still detects mismatched source coordinates', () => {
    const label = { name: 'Landmark', latitude: 36.5, longitude: -6.2 };
    assert.throws(() => buildAreas([], { place: { ...label, mapPosition: { latitude: 91, longitude: 0 } } },
        [{ id: 'visit', areaId: 'place' }], []), /map position/i);
    assert.throws(() => buildAreas([{ id: 'place', latitude: 40, longitude: -6.2, checklists: 1, species: [] }],
        { place: { ...label, mapPosition: { latitude: 36.535, longitude: -6.21 } } }, [], []), /mismatched/i);
});

test('projects overview extents within the world tile and splits wrapped views at the dateline', () => {
    assert.deepEqual(getOverviewRects({ x: 115, y: 88 }, { x: 125, y: 95 }),
        [{ x: 115, y: 88, width: 10, height: 7 }]);
    assert.deepEqual(getOverviewRects({ x: -6, y: 85 }, { x: 9, y: 100 }),
        [{ x: 250, y: 85, width: 6, height: 15 }, { x: 0, y: 85, width: 9, height: 15 }]);
    assert.deepEqual(getOverviewRects({ x: 506, y: 85 }, { x: 521, y: 100 }),
        [{ x: 250, y: 85, width: 6, height: 15 }, { x: 0, y: 85, width: 9, height: 15 }]);
    assert.deepEqual(getOverviewRects({ x: -20, y: -3 }, { x: 300, y: 260 }),
        [{ x: 0, y: 0, width: 256, height: 256 }]);
});

test('all diary image paths resolve to existing files', () => {
    const root = path.join(__dirname, '..');
    const diaryPhotos = JSON.parse(fs.readFileSync(path.join(root, 'data', 'wildlife-photos.json'), 'utf8'));
    const diaryTrips = JSON.parse(fs.readFileSync(path.join(root, 'data', 'wildlife-trips.json'), 'utf8'));
    const images = [...diaryPhotos.map(photo => photo.src), ...diaryTrips.filter(trip => trip.landscape).map(trip => trip.landscape.src)];
    assert.deepEqual(images.filter(src => !fs.existsSync(path.join(root, src))), []);
    assert.deepEqual(images.filter(src => src.split('/').some(part => /^[_#.]/.test(part))),
        [], 'GitHub Pages/Jekyll excludes paths beginning with an underscore, dot, or hash');
});

test('the diary favicon path matches the exact casing of the asset', () => {
    const root = path.join(__dirname, '..');
    const html = fs.readFileSync(path.join(root, 'wildlife.html'), 'utf8');
    const match = html.match(/<link\s+rel="icon"\s+href="([^"]+)"/);
    assert.ok(match, 'Missing favicon');
    let directory = root;
    for (const part of match[1].split('/')) {
        assert.ok(fs.readdirSync(directory).includes(part), `Path component has incorrect casing or is missing: ${part}`);
        directory = path.join(directory, part);
    }
});
