(async function () {
    const gallery = document.getElementById('photo-gallery');
    const areaList = document.getElementById('area-list');
    const areaDetails = document.getElementById('area-details');
    const mapStatus = document.getElementById('map-status');
    let photos;
    let trips;
    let speciesCatalogue;
    let projects;
    let areaLabels = {};
    let refreshGallery;
    const { escapeHtml, formatDiaryText, formatDate } = WildlifeModel;
    const speciesNames = (scientificName, fallback) =>
        WildlifeModel.getSpeciesNames(scientificName, speciesCatalogue, fallback);
    const bilingualName = names => `${escapeHtml(names.en)} <span class="species-spanish" lang="es">${escapeHtml(names.es)}</span>`;
    async function readData(url) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
        return response.json();
    }

    try {
        [photos, trips, speciesCatalogue, projects] = await Promise.all([
            readData('data/wildlife-photos.json'),
            readData('data/wildlife-trips.json'),
            readData('data/wildlife-species.json'),
            readData('data/projects.json')
        ]);
        const species = new Set(photos.map(photo => photo.species && photo.species.trim().toLowerCase()).filter(Boolean));
        document.getElementById('species-photographed').textContent = species.size;

        function photoCards(collection) {
            return collection.photos.map(photo => {
                const names = speciesNames(photo.species, photo.commonName);
                return `<figure class="photo">
                    <button type="button" class="photo-image" data-photo="${photos.indexOf(photo)}" aria-label="View photograph: ${escapeHtml(names.en)} / ${escapeHtml(names.es)}">
                        <img src="${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async">
                    </button>
                    <figcaption><strong>${escapeHtml(names.en)}</strong><span class="species-spanish" lang="es">${escapeHtml(names.es)}</span>${photo.species ? `<i>${escapeHtml(photo.species)}</i>` : ''}</figcaption>
                </figure>`;
            }).join('');
        }

        const search = document.getElementById('gallery-search');
        const searchStatus = document.getElementById('gallery-search-status');
        let currentView = 'all';
        function renderGallery() {
            const view = currentView;
            const isCollections = view === 'collections';
            const groups = WildlifeModel.filterGallery(
                WildlifeModel.buildCollections(photos, trips, isCollections ? 'all' : view),
                search.value, speciesCatalogue, areaLabels
            );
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
            if (!visibleGroups.length) gallery.innerHTML = search.value.trim() ?
                '<p>No matches found. Try a different search or category.</p>' : '<p>No photographs in this category yet.</p>';
            const photoCount = visibleGroups.reduce((total, group) => total + group.photos.length, 0);
            searchStatus.textContent = search.value.trim() ?
                `${photoCount} matching ${photoCount === 1 ? 'photograph' : 'photographs'}${isCollections ? ` in ${visibleGroups.length} ${visibleGroups.length === 1 ? 'collection' : 'collections'}` : ''}.` : '';
        }

        refreshGallery = renderGallery;
        renderGallery();
        search.addEventListener('input', renderGallery);
        document.querySelector('.gallery-filters').addEventListener('click', event => {
            const button = event.target.closest('button[data-category]');
            if (!button) return;
            currentView = button.dataset.category;
            renderGallery();
            document.querySelectorAll('.gallery-filters button').forEach(item => {
                item.setAttribute('aria-pressed', String(item === button));
            });
        });

        const dialog = document.getElementById('photo-dialog');
        const navigation = document.getElementById('photo-navigation');
        const previous = document.getElementById('previous-photo');
        const next = document.getElementById('next-photo');
        let sequence = [];
        let currentPhoto = 0;
        function showPhoto(index) {
            if (index < 0 || index >= sequence.length) return;
            currentPhoto = index;
            const photo = photos[sequence[index]];
            const names = speciesNames(photo.species, photo.commonName);
            document.getElementById('dialog-image').src = photo.src;
            document.getElementById('dialog-image').alt = photo.alt;
            document.getElementById('dialog-title').textContent = names.en;
            document.getElementById('dialog-common-spanish').textContent = names.es;
            document.getElementById('dialog-species').textContent = photo.species || '';
            document.getElementById('dialog-details').textContent =
                [photo.place, photo.date ? formatDate(photo.date) : ''].filter(Boolean).join(' · ');
            document.getElementById('dialog-note').innerHTML = formatDiaryText(photo.note || '');
            document.getElementById('photo-position').textContent = `${index + 1} / ${sequence.length}`;
            document.getElementById('photo-announcement').textContent = `Photograph ${index + 1} of ${sequence.length}: ${names.en}`;
            previous.setAttribute('aria-disabled', String(index === 0));
            next.setAttribute('aria-disabled', String(index === sequence.length - 1));
        }
        previous.addEventListener('click', () => showPhoto(currentPhoto - 1));
        next.addEventListener('click', () => showPhoto(currentPhoto + 1));
        dialog.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                dialog.close();
            } else if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
                (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
                event.preventDefault();
                showPhoto(currentPhoto + (event.key === 'ArrowLeft' ? -1 : 1));
            }
        });
        document.addEventListener('click', event => {
            const button = event.target.closest('button[data-photo]');
            if (!button) return;
            const container = button.closest('#photo-gallery, #area-details');
            if (!container) throw new Error('Photo button is outside the gallery and area details');
            const visibleButtons = [...container.querySelectorAll('button[data-photo]')]
                .filter(item => !item.closest('details:not([open])') && item.getClientRects().length);
            sequence = visibleButtons.map(item => Number(item.dataset.photo));
            const index = visibleButtons.indexOf(button);
            if (index === -1) throw new Error('Selected photo is not visible');
            navigation.hidden = sequence.length < 2;
            showPhoto(index);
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
        if (!photos || !trips || !speciesCatalogue || !projects) throw new Error('Photo and field-trip data are unavailable');
        document.getElementById('species-total').textContent = WildlifeModel.countWildSpecies(data.species, photos, trips);
        areaLabels = labels;
        if (document.getElementById('gallery-search').value.trim()) refreshGallery();
        const projectsById = new Map(projects.map(project => [project.id, project]));
        for (const trip of trips) {
            for (const id of trip.projects || []) {
                if (!projectsById.has(id)) throw new Error(`Unknown field-trip project: ${id}`);
            }
        }
        const areas = WildlifeModel.buildAreas(data.areas, labels, trips, photos)
            .filter(area => area.checklists || area.photos.length || area.trips.length);
        let map;
        const countLabel = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`;
        const areaTypes = area => [
            area.checklists ? 'O' : '',
            area.photos.length ? 'P' : '',
            area.trips.length ? 'F' : ''
        ].filter(Boolean);
        const descriptions = area => [
            area.checklists ? countLabel(area.checklists, 'checklist', 'checklists') : '',
            area.photos.length ? countLabel(area.photos.length, 'photo', 'photos') : '',
            area.trips.length ? countLabel(area.trips.length, 'field-trip entry', 'field-trip entries') : ''
        ].filter(Boolean).join(' · ');
        function recordedSpecies(items) {
            return items.map(item => `<li>${bilingualName(speciesNames(item.scientificName, item.commonName))}
                <i>${escapeHtml(item.scientificName)}</i></li>`).join('');
        }
        function fieldTripNotes(trip) {
            const projectLinks = (trip.projects || []).map(id => {
                const project = projectsById.get(id);
                return `<a href="projects.html#${encodeURIComponent(id)}-project">${escapeHtml(project.title)}</a>`;
            }).join('');
            const wildlife = (trip.species || []).filter(item => !item.domestic);
            const domestic = (trip.species || []).filter(item => item.domestic);
            return `<article class="field-trip">
                <div class="field-trip-heading">
                    <div><h5>${escapeHtml(trip.title || trip.place)}</h5>
                        <p>${trip.date ? escapeHtml(formatDate(trip.date)) : 'Dates not recorded'}</p></div>
                    ${projectLinks ? `<div class="field-trip-projects" aria-label="Related projects">${projectLinks}</div>` : ''}
                </div>
                ${trip.description ? `<div class="${trip.description.includes('\n\n') ? 'collection-description' : 'field-trip-description'}">${formatDiaryText(trip.description)}</div>` : ''}
                ${wildlife.length ? `<h6>Wildlife recorded (${wildlife.length} species)</h6><ul class="field-species">${recordedSpecies(wildlife)}</ul>` : ''}
                ${domestic.length ? `<h6>Domestic animals also seen</h6><ul class="field-species">${recordedSpecies(domestic)}</ul>` : ''}
            </article>`;
        }
        function selectArea(index, focusDetails = false) {
            const area = areas[index];
            const photographed = new Map();
            for (const photo of area.photos) {
                const key = photo.species ? photo.species.trim().toLowerCase() : '';
                if (!photographed.has(key)) photographed.set(key, []);
                photographed.get(key).push(photo);
            }
            const observed = recordedSpecies(area.species);
            const photoGroups = [...photographed.values()].map(group => {
                const first = group[0];
                const names = speciesNames(first.species, first.commonName);
                return `<li><strong>${escapeHtml(names.en)}</strong><span class="species-spanish" lang="es">${escapeHtml(names.es)}</span>
                    ${first.species ? `<i>${escapeHtml(first.species)}</i>` : ''}
                    <div class="area-photos">${group.map((photo, photoIndex) => `<button type="button" class="area-photo" data-photo="${photos.indexOf(photo)}" aria-label="View ${escapeHtml(names.en)} / ${escapeHtml(names.es)} photograph ${photoIndex + 1}">
                        <img src="${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async">
                    </button>`).join('')}</div>
                </li>`;
            }).join('');
            areaDetails.innerHTML = `<h3 tabindex="-1">${escapeHtml(area.name)}</h3>
                <p>${escapeHtml(descriptions(area))}</p>
                ${area.checklists || area.photos.length ? `<div class="area-detail-columns">
                    ${area.checklists ? `<section><details class="area-observations">
                        <summary><h4>Observed on eBird (${area.species.length} species)</h4></summary>
                        ${observed ? `<ul class="area-species">${observed}</ul>` : '<p>No identified eBird species recorded here.</p>'}
                    </details>
                    </section>` : ''}
                    ${area.photos.length ? `<section><h4>Photographed wildlife (${photographed.size - Number(photographed.has(''))} identified species)</h4>
                        ${photoGroups ? `<ul class="area-photographed">${photoGroups}</ul>` : '<p>No photographs linked to this area yet.</p>'}
                    </section>` : ''}
                </div>` : ''}
                ${area.trips.length ? `<section class="area-field-trips"><h4>Field trips</h4>
                    ${area.trips.map(fieldTripNotes).join('')}</section>` : ''}`;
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
                scrollWheelZoom: true,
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

            const overview = L.control({ position: 'bottomleft' });
            overview.onAdd = () => {
                const container = L.DomUtil.create('div', 'map-overview');
                container.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="World overview">
                    <image href="https://tile.openstreetmap.org/0/0/0.png" width="256" height="256" />
                    <rect class="overview-extent" />
                    <rect class="overview-extent" />
                </svg><span class="map-overview-caption">World view</span>`;
                L.DomEvent.disableClickPropagation(container);
                L.DomEvent.disableScrollPropagation(container);
                return container;
            };
            overview.addTo(map);
            const overviewSvg = overview.getContainer().querySelector('svg');
            const overviewRectangles = [...overviewSvg.querySelectorAll('rect')];
            overviewSvg.querySelector('image').addEventListener('error', () => {
                console.warn('The world overview tile could not be loaded.');
                overviewSvg.style.display = 'none';
                overview.getContainer().querySelector('.map-overview-caption').textContent = 'World view unavailable';
            }, { once: true });
            function updateOverview() {
                const view = map.getBounds();
                const rectangles = WildlifeModel.getOverviewRects(
                    map.project(view.getNorthWest(), 0), map.project(view.getSouthEast(), 0)
                );
                overviewRectangles.forEach((element, index) => {
                    const rectangle = rectangles[index];
                    element.style.display = rectangle ? '' : 'none';
                    if (rectangle) {
                        Object.entries(rectangle).forEach(([name, value]) => element.setAttribute(name, value));
                    }
                });
                const center = map.getCenter().wrap();
                overviewSvg.setAttribute('aria-label',
                    `World overview: map centered at latitude ${center.lat.toFixed(1)}, longitude ${center.lng.toFixed(1)}; zoom ${map.getZoom()}.`);
            }
            map.on('move zoom resize', updateOverview);
            updateOverview();

            const markerGroup = L.markerClusterGroup ? L.markerClusterGroup({
                maxClusterRadius: 55,
                iconCreateFunction: cluster => {
                    const count = cluster.getAllChildMarkers()
                        .reduce((total, marker) => total + marker.options.areaCount, 0);
                    cluster.options.title = `${count} nearby areas. Activate to explore.`;
                    return L.divIcon({
                        className: 'map-cluster marker-cluster',
                        html: `<span aria-hidden="true">${count}</span><span class="visually-hidden">${count} nearby areas. Activate to explore.</span>`,
                        iconSize: [48, 48]
                    });
                }
            }) : L.layerGroup();
            if (!L.markerClusterGroup) {
                console.error('Map marker clustering could not be loaded.');
                mapStatus.textContent = 'Nearby areas could not be grouped; use the area list to explore them.';
            }
            const points = new Map();
            areas.forEach((area, index) => {
                const key = `${area.latitude},${area.longitude}`;
                if (!points.has(key)) points.set(key, []);
                points.get(key).push(index);
            });
            for (const indexes of points.values()) {
                const pointAreas = indexes.map(index => areas[index]);
                const types = ['O', 'P', 'F'].filter(type => pointAreas.some(area => areaTypes(area).includes(type)));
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
                    icon, title: names, alt: `Map areas: ${names}`, areaCount: indexes.length
                }).bindPopup(popup);
                marker.on('add', () => marker.getElement().setAttribute('aria-label', `Map areas: ${names}`));
                markerGroup.addLayer(marker);
            }
            markerGroup.addTo(map);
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
