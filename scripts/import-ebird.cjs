const fs = require('node:fs');
const path = require('node:path');

function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    let closed = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (quoted) {
            if (char === '"' && text[i + 1] === '"') {
                field += '"';
                i++;
            } else if (char === '"') {
                quoted = false;
                closed = true;
            } else {
                field += char;
            }
        } else if (char === '"' && field === '' && !closed) {
            quoted = true;
        } else if (char === ',' || char === '\n' || char === '\r') {
            row.push(field);
            field = '';
            closed = false;
            if (char !== ',') {
                if (char === '\r' && text[i + 1] === '\n') i++;
                if (row.some(value => value !== '')) rows.push(row);
                row = [];
            }
        } else if (char === '"' || closed) {
            throw new Error('Invalid CSV quoting');
        } else {
            field += char;
        }
    }
    if (quoted) throw new Error('Unclosed quoted CSV field');
    if (field !== '' || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}

function importExport(text, rules = []) {
    const [headers, ...rows] = parseCsv(text);
    if (!headers) throw new Error('The eBird export is empty');
    const columns = ['Envío ID', 'Nombre científico', 'Latitud', 'Longitud'];
    const indexes = columns.map(name => headers.findIndex(header => header.trim() === name));
    if (indexes.some(index => index < 0)) {
        throw new Error('Expected the Spanish eBird export columns: ' + columns.join(', '));
    }
    const commonIndex = headers.findIndex(header => header.trim() === 'Nombre común');
    const dateIndex = headers.findIndex(header => header.trim() === 'Fecha');
    const locationIndex = headers.findIndex(header => header.trim() === 'Ubicación de la ID');
    if (!Array.isArray(rules)) throw new Error('Area rules must be an array');
    if (rules.length && (dateIndex < 0 || locationIndex < 0)) {
        throw new Error('Area rules require Fecha and Ubicación de la ID columns');
    }
    const species = new Set();
    const checklists = new Set();
    const areas = new Map();
    const entries = rows.map((row, index) => {
        if (row.length <= Math.max(...indexes) || row.length > headers.length) {
            throw new Error(`Invalid CSV row ${index + 2}`);
        }
        const [id, name, latitude, longitude] = indexes.map(column => row[column].trim());
        if (!id) throw new Error(`Missing checklist ID in row ${index + 2}`);
        checklists.add(id);
        if (/^[A-Z][a-z]+ [a-z]+$/.test(name)) species.add(name.toLowerCase());
        if (!latitude && !longitude) return { id, name, commonName: row[commonIndex]?.trim() || '' };
        const lat = Number(latitude);
        const lon = Number(longitude);
        if (!latitude || !longitude || !Number.isFinite(lat) || !Number.isFinite(lon) ||
            Math.abs(lat) > 90 || Math.abs(lon) > 180) {
            throw new Error(`Invalid coordinates in row ${index + 2}`);
        }
        const roundedLat = Math.round(lat * 10) / 10;
        const roundedLon = Math.round(lon * 10) / 10;
        return {
            id, name, latitude: roundedLat, longitude: roundedLon,
            commonName: row[commonIndex]?.trim() || '',
            date: row[dateIndex]?.trim() || '', locationId: row[locationIndex]?.trim() || ''
        };
    });
    const resolvedRules = new Map();
    const ruleIds = new Set();
    for (const rule of rules) {
        if (!rule || typeof rule.id !== 'string' || !rule.id.trim() || rule.id.includes(',') ||
            ruleIds.has(rule.id) || !Number.isFinite(rule.latitude) || !Number.isFinite(rule.longitude) ||
            Math.abs(rule.latitude) > 90 || Math.abs(rule.longitude) > 180 ||
            Math.round(rule.latitude * 10) / 10 !== rule.latitude ||
            Math.round(rule.longitude * 10) / 10 !== rule.longitude ||
            !/^\d{4}-\d{2}-\d{2}$/.test(rule.date)) {
            throw new Error('Invalid or duplicate area rule');
        }
        ruleIds.add(rule.id);
        const matches = new Set(entries.filter(entry => entry.latitude === rule.latitude &&
            entry.longitude === rule.longitude && entry.date === rule.date).map(entry => entry.locationId));
        if (matches.size !== 1 || matches.has('')) throw new Error(`Area rule ${rule.id} does not identify one location`);
        const key = `${rule.latitude},${rule.longitude}\0${[...matches][0]}`;
        if (resolvedRules.has(key)) throw new Error('Area rules match the same location');
        resolvedRules.set(key, rule.id);
    }
    for (const entry of entries) {
        if (entry.latitude === undefined) continue;
        const point = `${entry.latitude},${entry.longitude}`;
        const areaId = resolvedRules.get(`${point}\0${entry.locationId}`) || point;
        if (!areas.has(areaId)) areas.set(areaId, {
            id: areaId, latitude: entry.latitude, longitude: entry.longitude, ids: new Set(), species: new Map()
        });
        const area = areas.get(areaId);
        area.ids.add(entry.id);
        if (/^[A-Z][a-z]+ [a-z]+$/.test(entry.name)) {
            const key = entry.name.toLowerCase();
            if (!area.species.has(key)) area.species.set(key, { scientificName: entry.name, commonName: entry.commonName });
        }
    }
    return {
        speciesSeen: species.size,
        species: [...species].sort(),
        checklists: checklists.size,
        areas: [...areas.values()]
            .sort((a, b) => a.latitude - b.latitude || a.longitude - b.longitude)
            .map(area => ({
                id: area.id, latitude: area.latitude, longitude: area.longitude, checklists: area.ids.size,
                species: [...area.species.values()].sort((a, b) => a.scientificName.localeCompare(b.scientificName))
            }))
    };
}

try {
    const [, , input, output, rulesFile] = process.argv;
    if (!input || !output || path.resolve(input) === path.resolve(output)) {
        throw new Error('Usage: node scripts/import-ebird.cjs <private-export.csv> <public-summary.json> [area-rules.json]');
    }
    const rules = rulesFile ? JSON.parse(fs.readFileSync(rulesFile, 'utf8')) : [];
    const summary = importExport(fs.readFileSync(input, 'utf8'), rules);
    fs.writeFileSync(output, JSON.stringify(summary, null, 2) + '\n');
    console.log(`Imported ${summary.speciesSeen} species from ${summary.checklists} checklists.`);
} catch (error) {
    console.error(`eBird import failed: ${error.message}`);
    process.exitCode = 1;
}
