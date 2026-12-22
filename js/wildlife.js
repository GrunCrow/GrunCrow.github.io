(async function () {
    const gallery = document.getElementById('photo-gallery');
    const areaList = document.getElementById('area-list');
    const areaDetails = document.getElementById('area-details');
    const mapStatus = document.getElementById('map-status');
    let photos;
    let trips;
    const { escapeHtml, formatDiaryText } = WildlifeModel;
    const formatDate = date => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
    });

    async function readData(url) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
        return response.json();
    }

    try {
        [photos, trips] = await Promise.all([
            readData('data/wildlife-photos.json'),
            readData('data/wildlife-trips.json')
        ]);
        const species = new Set(photos.map(photo => photo.species && photo.species.trim().toLowerCase()).filter(Boolean));
        document.getElementById('species-photographed').textContent = species.size;

        function photoCards(collection) {
            return collection.photos.map(photo => `<figure class="photo">
                    <button type="button" class="photo-image" data-photo="${photos.indexOf(photo)}" aria-label="View photograph: ${escapeHtml(photo.commonName)}">
                        <img src="${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async">
                    </button>
                    <figcaption><strong>${escapeHtml(photo.commonName)}</strong>${photo.species ? `<i>${escapeHtml(photo.species)}</i>` : ''}</figcaption>
                </figure>`).join('');
        }

        function renderGallery(view) {
            const isCollections = view === 'collections';
            const groups = WildlifeModel.buildCollections(photos, trips, isCollections ? 'all' : view);
            const visibleGroups = isCollections ? groups : groups.filter(group => group.photos.length);
            gallery.innerHTML = visibleGroups.map(collection => {
                const date = collection.date ? formatDate(collection.date) : '';
                const cards = photoCards(collection);
                if (!isCollections) {
                    return `<section class="photo-group" aria-label="${escapeHtml(collection.place)}">
                        <div class="photo-group-heading">
                            <h3>${escapeHtml(collection.place)}</h3>
                            ${date ? `<p>${escapeHtml(date)}</p>` : ''}
                        </div>
                        <div class="gallery">${cards}</div>
                    </section>`;
                }
                const preview = collection.photos.slice(0, 4).map(photo =>
                    `<img src="${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async">`
                ).join('');
                return `<details class="collection">
                    <summary class="collection-summary">
                        <span class="collection-preview" aria-hidden="true">${preview}</span>
                        <span class="collection-heading"><strong>${escapeHtml(collection.place)}</strong>
                            ${date ? `<span>${escapeHtml(date)}</span>` : ''}
                            <span>${collection.photos.length} ${collection.photos.length === 1 ? 'photograph' : 'photographs'}</span>
                        </span>
                        <span class="collection-action">Explore collection <span aria-hidden="true">↓</span></span>
                    </summary>
                    <div class="collection-content">
                        ${collection.description || collection.landscape ? `<div class="collection-story${collection.landscape ? ' collection-story-landscape' : ''}">
                            ${collection.title ? `<h3>${escapeHtml(collection.title)}</h3>` : ''}
                            ${collection.description ? `<div class="collection-description">${formatDiaryText(collection.description)}</div>` : ''}
                            ${collection.landscape ? `<figure class="collection-landscape"><img src="${escapeHtml(collection.landscape.src)}" alt="${escapeHtml(collection.landscape.alt)}" loading="lazy" decoding="async"></figure>` : ''}
                        </div>` : ''}
                        ${cards ? `<div class="gallery">${cards}</div>` : '<p>No photographs in this collection yet.</p>'}
                    </div>
                </details>`;
            }).join('');
            if (!visibleGroups.length) gallery.innerHTML = '<p>No photographs in this category yet.</p>';
        }

        renderGallery('all');
        document.querySelector('.gallery-filters').addEventListener('click', event => {
            const button = event.target.closest('button[data-category]');
            if (!button) return;
            renderGallery(button.dataset.category);
            document.querySelectorAll('.gallery-filters button').forEach(item => {
                item.setAttribute('aria-pressed', String(item === button));
            });
        });

        const dialog = document.getElementById('photo-dialog');
        dialog.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                dialog.close();
            }
        });
        document.addEventListener('click', event => {
            const button = event.target.closest('button[data-photo]');
            if (!button) return;
            const photo = photos[Number(button.dataset.photo)];
            document.getElementById('dialog-image').src = photo.src;
            document.getElementById('dialog-image').alt = photo.alt;
            document.getElementById('dialog-title').textContent = photo.commonName;
            document.getElementById('dialog-species').textContent = photo.species || '';
            document.getElementById('dialog-details').textContent =
                [photo.place, photo.date ? formatDate(photo.date) : ''].filter(Boolean).join(' · ');
            document.getElementById('dialog-note').innerHTML = formatDiaryText(photo.note || '');
            dialog.showModal();
        });
    } catch (error) {
        console.error('Wildlife collections could not be loaded:', error);
        gallery.textContent = 'Photographs and diary entries could not be loaded. Please try again later.';
    }

    try {
        const [data, labels] = await Promise.all([
            readData('data/wildlife-ebird.json'),
            readData('data/wildlife-areas.json')
        ]);
        document.getElementById('species-seen').textContent = data.speciesSeen;
        document.getElementById('checklists').textContent = data.checklists;
        if (!photos || !trips) throw new Error('Photo and field-trip data are unavailable');
        const areas = WildlifeModel.buildAreas(data.areas, labels, trips, photos)
            .filter(area => area.checklists || area.photos.length);
        let map;
        const countLabel = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`;
        const areaTypes = area => [
            area.checklists ? 'O' : '',
            area.photos.length ? 'P' : ''
        ].filter(Boolean);
        const descriptions = area => [
            area.checklists ? countLabel(area.checklists, 'checklist', 'checklists') : '',
            area.photos.length ? countLabel(area.photos.length, 'photo', 'photos') : ''
        ].filter(Boolean).join(' · ');
        function selectArea(index, focusDetails = false) {
            const area = areas[index];
            const photographed = new Map();
            for (const photo of area.photos) {
                const key = photo.species ? photo.species.trim().toLowerCase() : '';
                if (!photographed.has(key)) photographed.set(key, []);
                photographed.get(key).push(photo);
            }
            const observed = area.species.map(item => `<li>
                ${item.commonName ? `${escapeHtml(item.commonName)} · ` : ''}<i>${escapeHtml(item.scientificName)}</i>
            </li>`).join('');
            const photoGroups = [...photographed.values()].map(group => {
                const first = group[0];
                return `<li><strong>${escapeHtml(first.commonName)}</strong>
                    ${first.species ? `<i>${escapeHtml(first.species)}</i>` : ''}
                    <div class="area-photos">${group.map((photo, photoIndex) => `<button type="button" class="area-photo" data-photo="${photos.indexOf(photo)}" aria-label="View ${escapeHtml(photo.commonName)} photograph ${photoIndex + 1}">
                        <img src="${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async">
                    </button>`).join('')}</div>
                </li>`;
            }).join('');
            areaDetails.innerHTML = `<h3 tabindex="-1">${escapeHtml(area.name)}</h3>
                <p>${escapeHtml(descriptions(area))}</p>
                <div class="area-detail-columns">
                    <section><h4>Observed on eBird (${area.species.length})</h4>
                        ${observed ? `<ul class="area-species">${observed}</ul>` : '<p>No identified eBird species recorded here.</p>'}
                    </section>
                    <section><h4>Photographed wildlife (${photographed.size - Number(photographed.has(''))} identified species)</h4>
                        ${photoGroups ? `<ul class="area-photographed">${photoGroups}</ul>` : '<p>No photographs linked to this area yet.</p>'}
                    </section>
                </div>`;
            areaList.querySelectorAll('button[data-area]').forEach(button => {
                button.setAttribute('aria-pressed', String(Number(button.dataset.area) === index));
            });
            if (focusDetails) areaDetails.querySelector('h3').focus();
        }
        areaList.innerHTML = areas.map((area, index) => `<button type="button" class="area-button" data-area="${index}" aria-pressed="false">
            <strong>${escapeHtml(area.name)}</strong><span>${escapeHtml(descriptions(area))}</span>
        </button>`).join('');
        areaList.addEventListener('click', event => {
            const button = event.target.closest('button[data-area]');
            if (!button) return;
            const index = Number(button.dataset.area);
            selectArea(index);
            if (map) map.setView([areas[index].latitude, areas[index].longitude], 8, {
                animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches
            });
        });
        if (window.L && areas.length) {
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            map = L.map('map', {
                scrollWheelZoom: false,
                zoomAnimation: !reduceMotion,
                fadeAnimation: !reduceMotion,
                markerZoomAnimation: !reduceMotion
            });
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 12,
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
            }).addTo(map);
            const bounds = L.latLngBounds(areas.map(area => [area.latitude, area.longitude]));
            map.fitBounds(bounds, { padding: [35, 35], maxZoom: 7 });
            const points = new Map();
            areas.forEach((area, index) => {
                const key = `${area.latitude},${area.longitude}`;
                if (!points.has(key)) points.set(key, []);
                points.get(key).push(index);
            });
            for (const indexes of points.values()) {
                const pointAreas = indexes.map(index => areas[index]);
                const types = ['O', 'P'].filter(type => pointAreas.some(area => areaTypes(area).includes(type)));
                const icon = L.divIcon({
                    className: 'map-marker',
                    html: `<span aria-hidden="true">${types.map(type => `<span class="marker-type marker-${type.toLowerCase()}">${type}</span>`).join('')}</span>`,
                    iconSize: [90, 36], iconAnchor: [45, 18]
                });
                const names = pointAreas.map(area => area.name).join(', ');
                const popup = `<div class="map-popup"><strong>${indexes.length > 1 ? 'Choose an area' : 'Explore this area'}</strong>${indexes.map(index =>
                    `<button type="button" data-map-area="${index}">${escapeHtml(areas[index].name)}<span>${escapeHtml(descriptions(areas[index]))}</span></button>`
                ).join('')}</div>`;
                const marker = L.marker([pointAreas[0].latitude, pointAreas[0].longitude], {
                    icon, title: names, alt: `Map areas: ${names}`
                }).addTo(map).bindPopup(popup);
                marker.getElement().setAttribute('aria-label', `Map areas: ${names}`);
            }
            map.getContainer().addEventListener('click', event => {
                const button = event.target.closest('button[data-map-area]');
                if (!button) return;
                selectArea(Number(button.dataset.mapArea), true);
                map.closePopup();
            });
        } else {
            document.getElementById('map').hidden = true;
            mapStatus.textContent = areas.length ? 'The map is unavailable; select an area from the list above.' : 'No mapped areas yet.';
        }
    } catch (error) {
        console.error('Wildlife observations could not be loaded:', error);
        document.getElementById('map').hidden = true;
        areaList.textContent = 'Recorded areas could not be loaded. Please try again later.';
    }
})();
