const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildCollections, buildAreas, formatDiaryText } = require('../js/wildlife-model.js');

const trips = [{ id: 'marsh', place: 'The marsh', date: '2026-12-13', description: 'A visit.' }];
const photos = [
    { collection: 'marsh', category: 'birds', commonName: 'Stork' },
    { collection: 'marsh', category: 'other', commonName: 'Fox' },
    { category: 'birds', commonName: 'Unidentified bird' }
];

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

test('all diary image paths resolve to existing files', () => {
    const root = path.join(__dirname, '..');
    const diaryPhotos = JSON.parse(fs.readFileSync(path.join(root, 'data', 'wildlife-photos.json'), 'utf8'));
    const diaryTrips = JSON.parse(fs.readFileSync(path.join(root, 'data', 'wildlife-trips.json'), 'utf8'));
    const images = [...diaryPhotos.map(photo => photo.src), ...diaryTrips.filter(trip => trip.landscape).map(trip => trip.landscape.src)];
    assert.deepEqual(images.filter(src => !fs.existsSync(path.join(root, src))), []);
});
