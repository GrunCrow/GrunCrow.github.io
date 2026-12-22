const WildlifeModel = (() => {
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);

    function formatDiaryText(text) {
        return escapeHtml(text).replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/)
            .filter(Boolean).map(paragraph => `<p>${paragraph.replace(
                /\*\*\*([^*\n]+)\*\*\*|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g,
                (_, both, bold, italic) => both ? `<strong><em>${both}</em></strong>` :
                    bold ? `<strong>${bold}</strong>` : `<em>${italic}</em>`
            )}</p>`).join('');
    }

    function buildCollections(photos, trips, category) {
        const collections = trips.map(trip => ({ ...trip, photos: [] }));
        const byId = new Map(collections.map(collection => [collection.id, collection]));
        if (byId.size !== collections.length) throw new Error('Duplicate collection ID');
        const unassigned = { place: 'Other photographs', photos: [] };
        for (const photo of photos) {
            const collection = photo.collection ? byId.get(photo.collection) : unassigned;
            if (!collection) throw new Error(`Unknown collection: ${photo.collection}`);
            if (category === 'all' || photo.category === category) collection.photos.push(photo);
        }
        if (unassigned.photos.length) collections.push(unassigned);
        return category === 'all' ? collections : collections.filter(collection => collection.photos.length);
    }

    function buildAreas(observations, labels, trips, photos) {
        const areas = new Map();
        function getArea(id, observation) {
            const label = labels[id];
            if (!label && !observation) throw new Error(`Unknown map area: ${id}`);
            if (!areas.has(id)) {
                areas.set(id, {
                    id, name: label ? label.name : 'Unnamed location',
                    latitude: observation ? observation.latitude : label.latitude,
                    longitude: observation ? observation.longitude : label.longitude,
                    checklists: 0, species: [], trips: [], photos: []
                });
            }
            const area = areas.get(id);
            if (label && (label.latitude !== area.latitude || label.longitude !== area.longitude)) {
                throw new Error(`Mismatched coordinates for map area: ${id}`);
            }
            return area;
        }
        for (const observation of observations) {
            if (areas.has(observation.id)) throw new Error(`Duplicate map area: ${observation.id}`);
            const area = getArea(observation.id, observation);
            area.checklists = observation.checklists;
            area.species = observation.species;
        }
        const tripsById = new Map();
        for (const trip of trips) {
            if (tripsById.has(trip.id)) throw new Error(`Duplicate collection ID: ${trip.id}`);
            tripsById.set(trip.id, trip);
            if (trip.areaId) getArea(trip.areaId).trips.push(trip);
        }
        for (const photo of photos) {
            const trip = photo.collection ? tripsById.get(photo.collection) : null;
            if (photo.collection && !trip) throw new Error(`Unknown collection: ${photo.collection}`);
            const areaId = photo.areaId || (trip && trip.areaId);
            if (areaId) getArea(areaId).photos.push(photo);
        }
        return [...areas.values()];
    }

    return { escapeHtml, formatDiaryText, buildCollections, buildAreas };
})();

if (typeof module !== 'undefined') module.exports = WildlifeModel;
