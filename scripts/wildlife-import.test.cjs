const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const script = join(__dirname, 'import-ebird.cjs');

function runImport(csv, rules) {
    const dir = mkdtempSync(join(tmpdir(), 'wildlife-import-'));
    try {
        const input = join(dir, 'input.csv');
        const output = join(dir, 'output.json');
        writeFileSync(input, csv);
        const args = [script, input, output];
        if (rules) {
            const rulesFile = join(dir, 'rules.json');
            writeFileSync(rulesFile, JSON.stringify(rules));
            args.push(rulesFile);
        }
        const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
        return { result, data: result.status === 0 ? JSON.parse(readFileSync(output, 'utf8')) : null };
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

test('imports distinct species and approximate areas without private fields', () => {
    const csv = [
        'Envío ID,Nombre científico,Nombre común,Ubicación, Latitud,Longitud,Comentarios de la lista',
        'S1,Ciconia ciconia,Cigüeña blanca,"Private, location",37.123456,-6.123456,"private note"',
        'S1,Ciconia ciconia,Cigüeña blanca,"Private, location",37.123456,-6.123456,',
        'S2,Platalea leucorodia,Espátula común,Other,37.14,-6.14',
        'S3,Anas sp.,Pato,Other,37.14,-6.14,',
        'S4,Ciconia ciconia,Cigüeña blanca,Another,38.04,-5.96,'
    ].join('\n');
    const { result, data } = runImport(csv);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(data.speciesSeen, 2);
    assert.equal(data.checklists, 4);
    assert.deepEqual(data.areas, [
        { id: '37.1,-6.1', latitude: 37.1, longitude: -6.1, checklists: 3, species: [
            { scientificName: 'Ciconia ciconia', commonName: 'Cigüeña blanca' },
            { scientificName: 'Platalea leucorodia', commonName: 'Espátula común' }
        ] },
        { id: '38,-6', latitude: 38, longitude: -6, checklists: 1, species: [
            { scientificName: 'Ciconia ciconia', commonName: 'Cigüeña blanca' }
        ] }
    ]);
    assert.doesNotMatch(JSON.stringify(data), /Private|private note|37\.123456|S1/);
});

test('preserves species without coordinates for the overall wildlife count', () => {
    const csv = [
        'Envío ID,Nombre científico,Latitud,Longitud',
        'S1,Ciconia ciconia,37,-6',
        'S2,Platalea leucorodia,,',
        'S3,Anas sp.,,'
    ].join('\n');
    const { result, data } = runImport(csv);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(data.species, ['ciconia ciconia', 'platalea leucorodia']);
    assert.equal(data.areas.length, 1);
});

test('separates curated locations sharing one rounded point without exporting raw IDs or dates', () => {
    const csv = [
        'Envío ID,Nombre científico,Nombre común,Ubicación de la ID,Fecha,Latitud,Longitud',
        'S1,Ciconia ciconia,Cigüeña,privateA,2026-12-02,36.51,-6.21',
        'S2,Platalea leucorodia,Espátula,privateB,2026-08-23,36.53,-6.23',
        'S3,Ciconia ciconia,Cigüeña,privateA,2027-01-03,36.51,-6.21'
    ].join('\n');
    const rules = [{ id: 'algaida', latitude: 36.5, longitude: -6.2, date: '2026-12-02' }];
    const { result, data } = runImport(csv, rules);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(data.areas.length, 2);
    assert.deepEqual(data.areas.find(area => area.id === 'algaida').species.map(item => item.scientificName), ['Ciconia ciconia']);
    assert.equal(data.areas.find(area => area.id === 'algaida').checklists, 2);
    assert.deepEqual(data.areas.find(area => area.id === '36.5,-6.2').species.map(item => item.scientificName), ['Platalea leucorodia']);
    assert.doesNotMatch(JSON.stringify(data), /privateA|privateB|2026-12-02|2027-01-03|36\.51/);
});

test('rejects ambiguous curated locations rather than mixing their species', () => {
    const csv = [
        'Envío ID,Nombre científico,Ubicación de la ID,Fecha,Latitud,Longitud',
        'S1,Ciconia ciconia,privateA,2026-12-02,36.51,-6.21',
        'S2,Platalea leucorodia,privateB,2026-12-02,36.53,-6.23'
    ].join('\n');
    const { result } = runImport(csv, [{ id: 'algaida', latitude: 36.5, longitude: -6.2, date: '2026-12-02' }]);
    assert.notEqual(result.status, 0);
});

test('rejects a curated location rule that does not match the export', () => {
    const csv = [
        'Envío ID,Nombre científico,Ubicación de la ID,Fecha,Latitud,Longitud',
        'S1,Ciconia ciconia,privateA,2026-12-01,36.51,-6.21'
    ].join('\n');
    const { result } = runImport(csv, [{ id: 'algaida', latitude: 36.5, longitude: -6.2, date: '2026-12-02' }]);
    assert.notEqual(result.status, 0);
});

test('rejects malformed or incomplete exports instead of publishing misleading data', () => {
    const malformed = runImport('Envío ID,Nombre científico,Latitud,Longitud\nS1,"Ciconia ciconia,37,-6');
    assert.notEqual(malformed.result.status, 0);
    const missing = runImport('Envío ID,Nombre científico\nS1,Ciconia ciconia');
    assert.notEqual(missing.result.status, 0);
    const invalid = runImport('Envío ID,Nombre científico,Latitud,Longitud\nS1,Ciconia ciconia,invalid,-6');
    assert.notEqual(invalid.result.status, 0);
});
