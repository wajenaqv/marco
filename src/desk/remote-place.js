// The remote's weather location: find a city (Open-Meteo's free place search,
// the same one the setup uses) or use this phone's location. The Worker keeps
// it to 2 decimals (about 1 km) and the display's weather follows at once.

import { demo, api, both, el, btn, icon } from "./remote-core.js";

const DEMO_PLACE = "desk-demo-place";
const FIND = "https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=";

let place = null; // { name, lat, lon, tz } or null: the setup's place
let nowEl, clearBtn, sayEl, results, input, here;

const say = (text, kind) => {
  sayEl.textContent = text || "";
  sayEl.classList.toggle("is-error", kind === "error");
};
const coords = (p) => Math.abs(p.lat).toFixed(2) + "°" + (p.lat < 0 ? "S" : "N") + " " + Math.abs(p.lon).toFixed(2) + "°" + (p.lon < 0 ? "W" : "E");

function draw() {
  nowEl.innerHTML = icon("pin");
  const t = el("div", "place-text");
  t.appendChild(el("b", "", place ? place.name : "the setup's place"));
  t.appendChild(el("span", "", place ? coords(place) : "set when Marco was installed"));
  nowEl.appendChild(t);
  clearBtn.hidden = !place;
  dispatchEvent(new CustomEvent("marco-place", { detail: place }));
}

function load() {
  if (demo) {
    try {
      place = JSON.parse(localStorage.getItem(DEMO_PLACE) || "null");
    } catch (e) {}
    return draw();
  }
  api("/api/desk/place")
    .then(both)
    .then(([res, d]) => {
      if (!res.ok) return say(d.error || "can't load the place (" + res.status + ")", "error");
      place = d.place;
      draw();
    })
    .catch(() => say("offline: the place will show when it's back", "error"));
}

/** save a place, or forget it (null) to go back to the setup's */
function save(p) {
  const done = (saved) => {
    place = saved;
    draw();
    results.textContent = "";
    input.value = "";
    say(saved ? "Weather is now for " + saved.name + "." : "Back to the setup's place.");
    dispatchEvent(new Event("marco-weather"));
  };
  if (demo) {
    try {
      if (p) localStorage.setItem(DEMO_PLACE, JSON.stringify(p));
      else localStorage.removeItem(DEMO_PLACE);
    } catch (e) {}
    return done(p);
  }
  say("saving…");
  api("/api/desk/place", p ? { method: "POST", json: p } : { method: "DELETE" })
    .then(both)
    .then(([res, d]) => {
      if (!res.ok) return say(d.error === "forbidden" ? "This link can't change the place." : d.error || "not saved (" + res.status + "): try again", "error");
      done(d.place);
    })
    .catch(() => say("Couldn't reach the server: check the connection and try again.", "error"));
}

let asked = 0;
function find(text) {
  const q = text.trim();
  const n = ++asked;
  if (q.length < 2) {
    results.textContent = "";
    return;
  }
  fetch(FIND + encodeURIComponent(q))
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((d) => {
      if (n !== asked) return; // a newer search is on its way
      results.textContent = "";
      const list = (d && d.results) || [];
      if (!list.length) return results.appendChild(el("li", "place-none", "No place called that. Try a bigger town nearby."));
      list.forEach((r) => {
        const li = el("li");
        const where = [r.admin1, r.country].filter(Boolean).join(", ");
        const b = btn("", "place-hit", () => save({ name: r.name, lat: r.latitude, lon: r.longitude, tz: r.timezone || "auto" }));
        b.appendChild(el("b", "", r.name));
        if (where) b.appendChild(el("span", "", where));
        li.appendChild(b);
        results.appendChild(li);
      });
    })
    .catch(() => n === asked && say("The place search didn't answer: try again.", "error"));
}

function useHere() {
  if (!navigator.geolocation) return say("This browser can't share its location: search for the city instead.", "error");
  here.disabled = true;
  say("asking this phone where it is…");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      here.disabled = false;
      const lat = Math.round(pos.coords.latitude * 100) / 100;
      const lon = Math.round(pos.coords.longitude * 100) / 100;
      let tz = "auto";
      try {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "auto";
      } catch (e) {}
      save({ name: "this phone's location", lat, lon, tz });
    },
    (err) => {
      here.disabled = false;
      say(err.code === 1 ? "Location is blocked for this page: allow it in the browser, or search for the city." : "Couldn't get a location: search for the city instead.", "error");
    },
    { timeout: 15000, maximumAge: 10 * 60 * 1000 },
  );
}

/** the Weather card, for the Look tab */
export function placeCard(box) {
  const c = el("article", "card");
  const h = el("div", "card-head");
  h.appendChild(el("h2", "", "Weather location"));
  c.appendChild(h);
  c.appendChild(el("p", "hint", "Where the display's weather is for. Only the town is kept, to about a kilometre."));

  nowEl = el("div", "place-now");
  c.appendChild(nowEl);

  const form = el("form", "place-find");
  form.setAttribute("role", "search");
  const label = el("label", "field");
  label.appendChild(el("span", "", "find a city"));
  input = el("input");
  input.type = "search";
  input.placeholder = "Lisbon";
  input.autocomplete = "off";
  input.enterKeyHint = "search";
  label.appendChild(input);
  form.appendChild(label);
  let wait = 0;
  input.addEventListener("input", () => {
    clearTimeout(wait);
    wait = setTimeout(() => find(input.value), 300);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    clearTimeout(wait);
    find(input.value);
  });
  c.appendChild(form);

  results = el("ul", "place-results");
  results.setAttribute("aria-live", "polite");
  c.appendChild(results);

  const acts = el("div", "actions");
  here = btn(icon("locate") + "<span>use this phone's location</span>", "", useHere);
  clearBtn = btn("use the setup's place", "btn-quiet", () => save(null));
  acts.appendChild(here);
  acts.appendChild(clearBtn);
  c.appendChild(acts);

  sayEl = el("p", "say");
  sayEl.setAttribute("role", "status");
  c.appendChild(sayEl);

  box.appendChild(c);
  draw();
  load();
}
