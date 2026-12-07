
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || "";

  // CARTO Basemaps API key
  const CARTO_API_KEY =
    window.CARTO_BASEMAPS_API_KEY || "cb1_5m8j_1_29e7d6a9a4899dafa82f7eeb";

  const categoryLabels = {
    building: "College / building",
    lecture: "Lecture hall",
    laboratory: "Laboratory",
    library: "Library"
  };

  const categorySymbols = {
    building: "▦",
    lecture: "▤",
    laboratory: "⌬",
    library: "▥"
  };

  const esc = s =>
    String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  let places = [];
  let markers = new Map();
  let map;
  let streetLayer;
  let satelliteLayer;
  let activeLayer;
  let selected = null;
  let userMarker = null;
  let accuracyCircle = null;
  let routeLayer = null;
  let destinationMarker = null;
  let currentPosition = null;
  let incomingMarkers = new Map();
  let watchId = null;
  let shareHeartbeat = null;
  let sharingActive = false;
  let category = "all";
  let nearFirst = false;

  async function loadPlaces() {
    const res = await fetch("/static/campus-map-locations.json", {
      cache: "force-cache"
    });

    if (!res.ok) {
      throw new Error("Campus place directory could not be loaded.");
    }

    places = await res.json();
    $("placeCount").textContent = `${places.length} mapped locations`;
    populateDestination();
    renderPlaces();
  }

  function iconFor(place, active = false) {
    const type = place.category || "building";

    return L.divIcon({
      className: "",
      html: `<div class="cm-pin ${esc(type)} ${active ? "selected" : ""}"><span>${categorySymbols[type] || "⌖"}</span></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 27],
      popupAnchor: [0, -25]
    });
  }

  function initMap() {
    map = L.map("liveMap", {
      zoomControl: false,
      preferCanvas: true,
      scrollWheelZoom: true
    }).setView([7.2295, 3.4380], 16);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    // CARTO authenticated Voyager raster tiles.
    const cartoTileUrl =
      `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_API_KEY)}`;

    streetLayer = L.tileLayer(cartoTileUrl, {
      maxZoom: 20,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
    });

    satelliteLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri"
      }
    );

    activeLayer = streetLayer.addTo(map);
    map.whenReady(() => setTimeout(() => map.invalidateSize(), 100));
  }

  function addMarkers() {
    places.forEach(place => {
      const marker = L.marker(
        [place.lat, place.lng],
        { icon: iconFor(place) }
      ).addTo(map);

      marker.bindPopup(
        `<b>${esc(place.name)}</b><br>${esc(place.description)}<br><small>${esc(categoryLabels[place.category])}</small>`
      );

      marker.on("click", () => selectPlace(place, false));
      markers.set(place.id, marker);
    });

    const bounds = L.latLngBounds(
      places.map(place => [place.lat, place.lng])
    );

    map.fitBounds(bounds.pad(0.13), { maxZoom: 16 });
  }

  function populateDestination() {
    $("routeDestination").innerHTML =
      '<option value="">Choose a campus place</option>' +
      places.map(place =>
        `<option value="${esc(place.id)}">${esc(place.name)} — ${esc(categoryLabels[place.category])}</option>`
      ).join("");
  }

  function distanceKm(a, b) {
    const rad = x => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);

    const value =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(dLng / 2) ** 2;

    return 6371 * 2 * Math.atan2(
      Math.sqrt(value),
      Math.sqrt(1 - value)
    );
  }

  function renderPlaces() {
    const query = $("placeSearch").value.trim().toLowerCase();

    let list = places.filter(place =>
      (category === "all" || place.category === category) &&
      [
        place.name,
        place.description,
        ...(place.aliases || [])
      ].join(" ").toLowerCase().includes(query)
    );

    if (nearFirst && currentPosition) {
      list.sort((a, b) =>
        distanceKm(currentPosition, { lat: a.lat, lng: a.lng }) -
        distanceKm(currentPosition, { lat: b.lat, lng: b.lng })
      );
    }

    $("placeCount").textContent =
      `${list.length} of ${places.length} mapped places`;

    $("placeList").innerHTML = list.map(place => {
      const distance = currentPosition
        ? ` · ${distanceKm(currentPosition, {
            lat: place.lat,
            lng: place.lng
          }).toFixed(1)} km away`
        : "";

      return `
        <button type="button"
          class="cm-place ${selected?.id === place.id ? "selected" : ""}"
          data-id="${esc(place.id)}">
          <span class="cm-place-pin">${categorySymbols[place.category] || "⌖"}</span>
          <span class="cm-place-copy">
            <b>${esc(place.name)}</b>
            <small>${esc(categoryLabels[place.category])}${distance}</small>
          </span>
          <span class="cm-place-arrow">›</span>
        </button>`;
    }).join("") ||
      '<div class="cm-empty">No matching places. Try another name or category.</div>';

    $("placeList").querySelectorAll("[data-id]").forEach(button => {
      button.addEventListener("click", () => {
        selectPlace(
          places.find(place => place.id === button.dataset.id),
          true
        );
      });
    });
  }

  function selectPlace(place, pan = true) {
    if (!place) return;

    selected = place;
    $("routeDestination").value = place.id;
    $("selectedPlace").hidden = false;

    $("selectedPlace").innerHTML = `
      <div class="cm-selected-top">
        <b>${esc(place.name)}</b>
        <button class="cm-selected-close" id="closeSelected"
          type="button" aria-label="Close">×</button>
      </div>
      <p>${esc(place.description)}<br>${esc(categoryLabels[place.category])} · Coordinates available</p>
      <button id="routeSelected" type="button">Directions to this place →</button>
    `;

    $("closeSelected").addEventListener("click", () => {
      $("selectedPlace").hidden = true;
      selected = null;
      renderPlaces();
    });

    $("routeSelected").addEventListener("click", buildRoute);

    $("mapStatus").innerHTML =
      `<span class="cm-live-dot"></span> Selected · ${esc(place.name)}`;

    markers.forEach((marker, id) => {
      marker.setIcon(
        iconFor(places.find(item => item.id === id), id === place.id)
      );
    });

    if (pan) {
      setView("street");
      map.setView([place.lat, place.lng], 18, { animate: true });
      markers.get(place.id)?.openPopup();
    }

    renderPlaces();
  }

  function setView(view) {
    const illustrated = view === "illustrated";

    $("illustratedView").hidden = !illustrated;
    $("liveMap").style.visibility = illustrated ? "hidden" : "visible";

    document.querySelectorAll("[data-view]").forEach(button => {
      button.classList.toggle("active", button.dataset.view === view);
    });

    if (!illustrated && map) {
      const nextLayer =
        view === "satellite" ? satelliteLayer : streetLayer;

      if (activeLayer && map.hasLayer(activeLayer)) {
        map.removeLayer(activeLayer);
      }

      activeLayer = nextLayer.addTo(map);
      setTimeout(() => map.invalidateSize(), 100);
    }
  }

  function getPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        return reject(
          new Error("This browser does not support GPS.")
        );
      }

      navigator.geolocation.getCurrentPosition(
        resolve,
        reject,
        {
          enableHighAccuracy: true,
          timeout: 16000,
          maximumAge: 10000
        }
      );
    });
  }

  function showPosition(position) {
    const {
      latitude,
      longitude,
      accuracy
    } = position.coords;

    currentPosition = {
      lat: latitude,
      lng: longitude,
      accuracy: accuracy || 0
    };

    const latLng = [latitude, longitude];

    if (!userMarker) {
      userMarker = L.marker(latLng, {
        icon: L.divIcon({
          className: "",
          html: '<span class="cm-user-pin"></span>',
          iconSize: [18, 18],
          iconAnchor: [9, 9]
        })
      }).addTo(map).bindPopup(
        "<b>You are here</b><br>Your location is private on this device."
      );
    } else {
      userMarker.setLatLng(latLng);
    }

    if (!accuracyCircle) {
      accuracyCircle = L.circle(latLng, {
        radius: Math.min(accuracy || 25, 250),
        color: "#258eea",
        weight: 1,
        fillOpacity: 0.07
      }).addTo(map);
    } else {
      accuracyCircle
        .setLatLng(latLng)
        .setRadius(Math.min(accuracy || 25, 250));
    }

    $("mapStatus").innerHTML =
      `<span class="cm-live-dot"></span> GPS active · ±${Math.round(accuracy || 0)} m`;

    renderPlaces();
  }

  async function locateMe() {
    $("routeStatus").className = "cm-route-result";
    $("routeStatus").textContent = "Requesting GPS permission…";

    try {
      const position = await getPosition();
      showPosition(position);
      setView("street");

      map.setView(
        [position.coords.latitude, position.coords.longitude],
        18
      );

      $("routeStatus").textContent =
        `Your location is on this device only (accuracy about ${Math.round(position.coords.accuracy || 0)} m).`;
    } catch (error) {
      $("routeStatus").className = "cm-route-result error";
      $("routeStatus").textContent =
        error.code === 1
          ? "Location permission was denied. Enable GPS permission in your browser settings."
          : error.message || "Could not access your location.";
    }
  }

  function decodePolyline(encoded, precision = 6) {
    let index = 0;
    let lat = 0;
    let lng = 0;
    const output = [];

    while (index < encoded.length) {
      let byte;
      let shift = 0;
      let result = 0;

      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 31) << shift;
        shift += 5;
      } while (byte >= 32);

      lat += (result & 1) ? ~(result >> 1) : (result >> 1);

      shift = 0;
      result = 0;

      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 31) << shift;
        shift += 5;
      } while (byte >= 32);

      lng += (result & 1) ? ~(result >> 1) : (result >> 1);

      output.push([
        lat / 10 ** precision,
        lng / 10 ** precision
      ]);
    }

    return output;
  }

  async function buildRoute() {
    const place =
      places.find(item => item.id === $("routeDestination").value) ||
      selected;

    if (!place) {
      $("routeStatus").className = "cm-route-result error";
      $("routeStatus").textContent = "Choose a destination first.";
      return;
    }

    $("routeStatus").className = "cm-route-result";
    $("routeStatus").textContent =
      "Getting your location and finding a route…";

    try {
      if (!currentPosition) {
        const position = await getPosition();
        showPosition(position);
      }

      const costing = $("travelMode").value;

      const payload = {
        locations: [
          {
            lat: currentPosition.lat,
            lon: currentPosition.lng
          },
          {
            lat: place.lat,
            lon: place.lng
          }
        ],
        costing,
        units: "kilometers"
      };

      const response = await fetch(
        "https://valhalla1.openstreetmap.de/route",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }
      );

      if (!response.ok) {
        throw new Error(
          "The route service is busy. Try again shortly."
        );
      }

      const data = await response.json();
      const leg = data.trip?.legs?.[0];
      const shape = leg?.shape;

      if (!shape) {
        throw new Error("No route was returned for this journey.");
      }

      if (routeLayer) map.removeLayer(routeLayer);
      if (destinationMarker) map.removeLayer(destinationMarker);

      routeLayer = L.polyline(decodePolyline(shape), {
        color: "#0aa873",
        weight: 6,
        opacity: 0.92,
        lineCap: "round",
        lineJoin: "round"
      }).addTo(map);

      destinationMarker = L.marker(
        [place.lat, place.lng],
        { icon: iconFor(place, true) }
      ).addTo(map);

      setView("street");
      map.fitBounds(routeLayer.getBounds().pad(0.2));

      const summary = data.trip.summary || {};
      const modeLabel =
        costing === "pedestrian"
          ? "Walking"
          : costing === "bicycle"
            ? "Cycling"
            : "Driving";

      $("routeStatus").className = "cm-route-result success";
      $("routeStatus").textContent =
        `${place.name} · ${modeLabel} · ${(summary.length || 0).toFixed(2)} km · about ${Math.max(1, Math.round((summary.time || 0) / 60))} min. Route estimates depend on available map data.`;
    } catch (error) {
      $("routeStatus").className = "cm-route-result error";
      $("routeStatus").textContent =
        error.code === 1
          ? "Allow location permission to calculate directions."
          : error.message || "Could not calculate the route.";
    }
  }

  async function post(url, body) {
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrf,
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify(body || {})
    });

    const data = await response.json();

    if (!response.ok || data.ok === false) {
      throw new Error(data.error || "Request failed.");
    }

    return data;
  }

  async function startSharing() {
    const username =
      $("shareUsername").value.trim().replace(/^@/, "");

    if (!username) {
      $("shareStatus").textContent =
        "Enter a student's username.";
      return;
    }

    $("shareStatus").textContent =
      "Requesting GPS permission…";

    try {
      const position = await getPosition();
      const started = await post(
        "/api/campus-map/share/start",
        { username }
      );

      showPosition(position);

      await post("/api/campus-map/share/update", {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy
      });

      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }

      watchId = navigator.geolocation.watchPosition(
        async nextPosition => {
          showPosition(nextPosition);

          try {
            await post("/api/campus-map/share/update", {
              latitude: nextPosition.coords.latitude,
              longitude: nextPosition.coords.longitude,
              accuracy: nextPosition.coords.accuracy
            });
          } catch (error) {
            $("shareStatus").textContent = error.message;
          }
        },
        async error => {
          sharingActive = false;

          if (shareHeartbeat) {
            clearInterval(shareHeartbeat);
          }

          shareHeartbeat = null;

          try {
            await post("/api/campus-map/share/stop", {});
          } catch (_) {}

          $("shareStatus").textContent =
            `${error.message || "GPS updates stopped."} Sharing has been stopped for privacy.`;
        },
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 20000
        }
      );

      sharingActive = true;

      if (shareHeartbeat) clearInterval(shareHeartbeat);

      shareHeartbeat = setInterval(async () => {
        if (
          !sharingActive ||
          !currentPosition ||
          document.hidden ||
          !navigator.onLine
        ) {
          return;
        }

        try {
          await post("/api/campus-map/share/update", {
            latitude: currentPosition.lat,
            longitude: currentPosition.lng,
            accuracy: currentPosition.accuracy
          });
        } catch (error) {
          $("shareStatus").textContent = error.message;
        }
      }, 15000);

      $("shareStatus").textContent =
        `${started.message} Sharing expires after 30 minutes.`;

      refreshShares();
    } catch (error) {
      $("shareStatus").textContent =
        error.message || "Could not start sharing.";
    }
  }

  async function stopSharing() {
    try {
      await post("/api/campus-map/share/stop", {});

      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }

      watchId = null;
      sharingActive = false;

      if (shareHeartbeat) clearInterval(shareHeartbeat);
      shareHeartbeat = null;

      $("shareStatus").textContent =
        "Sharing stopped. Your shared coordinates have been cleared.";

      refreshShares();
    } catch (error) {
      $("shareStatus").textContent = error.message;
    }
  }

  async function refreshShares() {
    try {
      const response = await fetch("/api/campus-map/shares", {
        credentials: "same-origin",
        cache: "no-store"
      });

      if (!response.ok) return;

      const data = await response.json();

      $("incomingShares").innerHTML = data.incoming.length
        ? data.incoming.map(share =>
            `<span class="cm-share-person">● ${esc(share.name)} (@${esc(share.username)})</span>`
          ).join("")
        : '<span class="cm-empty">No active shares.</span>';

      $("outgoingShares").innerHTML = data.outgoing.length
        ? data.outgoing.map(share =>
            `<span class="cm-share-person">Sharing with @${esc(share.username)}${share.has_location ? " · live" : " · waiting for GPS"}</span>`
          ).join("")
        : "<span class='cm-empty'>You aren't sharing with anyone.</span>";

      data.incoming.forEach(share => {
        const latLng = [share.latitude, share.longitude];

        const popup =
          `<b>${esc(share.name)}</b><br>@${esc(share.username)} is sharing their location with you.`;

        let marker = incomingMarkers.get(share.username);

        if (!marker) {
          marker = L.marker(latLng, {
            icon: L.divIcon({
              className: "",
              html: '<span class="cm-friend-pin"></span>',
              iconSize: [18, 18],
              iconAnchor: [9, 9]
            })
          }).addTo(map).bindPopup(popup);

          incomingMarkers.set(share.username, marker);
        } else {
          marker
            .setLatLng(latLng)
            .setPopupContent(popup);
        }
      });

      for (const [username, marker] of incomingMarkers) {
        if (!data.incoming.some(
          share => share.username === username
        )) {
          map.removeLayer(marker);
          incomingMarkers.delete(username);
        }
      }
    } catch (_) {
      // Sharing status is supplementary; keep the map usable if polling fails.
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    initMap();

    try {
      await loadPlaces();
      addMarkers();
    } catch (error) {
      $("placeList").innerHTML =
        `<div class="cm-empty">${esc(error.message)}</div>`;
    }

    $("placeSearch").addEventListener("input", renderPlaces);

    $("clearSearch").addEventListener("click", () => {
      $("placeSearch").value = "";
      renderPlaces();
      $("placeSearch").focus();
    });

    $("categories")
      .querySelectorAll("[data-category]")
      .forEach(button => {
        button.addEventListener("click", () => {
          category = button.dataset.category;

          $("categories")
            .querySelectorAll("button")
            .forEach(item => {
              item.classList.toggle("active", item === button);
            });

          renderPlaces();
        });
      });

    document.querySelectorAll("[data-view]").forEach(button => {
      button.addEventListener("click", () => {
        setView(button.dataset.view);
      });
    });

    $("locateMe").addEventListener("click", locateMe);

    $("fitCampus").addEventListener("click", () => {
      if (!places.length) return;

      map.fitBounds(
        L.latLngBounds(
          places.map(place => [place.lat, place.lng])
        ).pad(0.13)
      );
    });

    $("nearbySort").addEventListener("click", async () => {
      if (!currentPosition) {
        await locateMe();
      }

      if (currentPosition) {
        nearFirst = !nearFirst;
        $("nearbySort").textContent =
          nearFirst ? "◎ Nearby first" : "◎ Nearby";
        renderPlaces();
      }
    });

    $("routeDestination").addEventListener("change", () => {
      const place = places.find(
        item => item.id === $("routeDestination").value
      );

      if (place) selectPlace(place, true);
    });

    $("buildRoute").addEventListener("click", buildRoute);
    $("startSharing").addEventListener("click", startSharing);
    $("stopSharing").addEventListener("click", stopSharing);

    refreshShares();

    setInterval(() => {
      if (!document.hidden && navigator.onLine) {
        refreshShares();
      }
    }, 10000);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshShares();
    });

    window.addEventListener("beforeunload", () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }

      if (shareHeartbeat) clearInterval(shareHeartbeat);
    });

    document.addEventListener("keydown", event => {
      if (
        event.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          document.activeElement.tagName
        )
      ) {
        event.preventDefault();
        $("placeSearch").focus();
      }
    });
  });
})();
