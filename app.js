import { makeClass, joinClass, levels } from './classes.js';
import { searchSchools } from './directory.js';
import { findMatches } from './matching.js';

const schools = [
  { id: 'a', name: 'École des Tilleuls', type: 'Primaire', color: 'var(--graph-primary-school)' },
  { id: 'b', name: 'Collège des Lilas', type: 'Collège', color: 'var(--graph-middle-school)' },
  { id: 'c', name: 'Lycée des Horizons', type: 'Lycée', color: 'var(--graph-high-school)' },
];
const people = [
  { name: 'Camille', place: 'a', start: 2003, end: 2006, classe: 'CM2' },
  { name: 'Alex', place: 'b', start: 2006, end: 2010, classe: '3e' },
  { name: 'Lou', place: 'c', start: 2010, end: 2013, classe: 'Terminale' },
  { name: 'Sacha', place: 'a', start: 2001, end: 2005, classe: 'CM1' },
  { name: 'Noa', place: 'b', start: 2007, end: 2010, classe: '3e' },
  { name: 'Charlie', place: 'c', start: 2011, end: 2013, classe: 'Terminale' },
];
const events = [
  { place: 'a', start: 2001, end: 2006 },
  { place: 'b', start: 2006, end: 2010 },
  { place: 'c', start: 2010, end: 2013 },
];
const classes = [
  makeClass('a', 2005, 'CM2', 'A'), makeClass('a', 2005, 'CM2', 'B'),
  makeClass('b', 2009, '3e', '2'), makeClass('c', 2012, 'Terminale', 'A'),
];
const joined = new Set();
const classPeople = new Map([
  [classes[0].id, [people[0]]], [classes[1].id, [people[3]]],
  [classes[2].id, [people[1], people[4]]], [classes[3].id, [people[2], people[5]]],
]);

const $ = selector => document.querySelector(selector);
const svg = $('#graph');
const details = $('#detail');
const yearSelect = $('#year');
const schoolSelect = $('#add select');
const compact = window.matchMedia('(max-width: 660px)');
const currentYear = new Date().getFullYear();
const ns = 'http://www.w3.org/2000/svg';
const origin = { x: 400, y: 310 };
svg.setAttribute('tabindex', '-1');

let selected = null;
let activeClass = null;
let openClassForm = false;
let directoryRequest;

function element(tag, attributes, parent = svg) {
  const part = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes)) part.setAttribute(key, value);
  parent.append(part);
  return part;
}

function paragraph(parent, tag, value, className) {
  const part = document.createElement(tag);
  part.textContent = value;
  if (className) part.className = className;
  parent.append(part);
  return part;
}

function button(parent, label, action) {
  const part = paragraph(parent, 'button', label);
  part.type = 'button';
  part.onclick = action;
  return part;
}

function radial(x, y, radius, angle) {
  return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
}

function edge(x1, y1, x2, y2, active = false) {
  element('line', { x1, y1, x2, y2, class: active ? 'edge active' : 'edge' });
}

function node(x, y, radius, color, label, action, shape = 'circle') {
  const group = element('g', { class: 'node' });
  if (shape === 'diamond') {
    element('rect', {
      x: x - radius, y: y - radius, width: radius * 2, height: radius * 2,
      transform: 'rotate(45 ' + x + ' ' + y + ')', fill: color, class: 'node-core',
    }, group);
  } else {
    element('circle', { cx: x, cy: y, r: radius + 7, stroke: color, class: 'node-ring' }, group);
    element('circle', { cx: x, cy: y, r: radius, fill: color, class: 'node-core' }, group);
  }
  element('text', { x, y: y + radius + 21, 'text-anchor': 'middle' }, group).textContent = label;
  if (action) {
    group.setAttribute('tabindex', '0');
    group.setAttribute('role', 'button');
    group.setAttribute('aria-label', label);
    group.addEventListener('click', action);
    group.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        action();
      }
    });
  }
}

function fitMap() {
  const bounds = svg.getBBox();
  const width = Math.max(435, bounds.width + 90);
  const height = Math.max(350, bounds.height + 80);
  svg.setAttribute('viewBox', [
    bounds.x + (bounds.width - width) / 2,
    bounds.y + (bounds.height - height) / 2,
    width, height,
  ].join(' '));
}

function resetView() {
  selected = null;
  activeClass = null;
  yearSelect.value = '';
  render();
}

function selectSchool(school, fromExplorer = false) {
  selected = school.id;
  activeClass = null;
  openClassForm = false;
  schoolSelect.value = school.id;
  render();
  if (fromExplorer && compact.matches) $('#constellation').scrollIntoView({ block: 'start' });
}

function render() {
  const previous = svg.contains(document.activeElement)
    ? document.activeElement.getAttribute('aria-label')
    : null;
  svg.replaceChildren();
  if (activeClass && activeClass.school === selected) {
    renderClass();
  } else {
    renderSchools();
    showDetails();
  }
  for (const control of $('#schools').querySelectorAll('button')) {
    control.setAttribute('aria-pressed', String(control.dataset.school === selected));
  }
  fitMap();
  if (previous) {
    const target = Array.from(svg.querySelectorAll('[role=button]'))
      .find(control => control.getAttribute('aria-label') === previous);
    (target || svg).focus({ preventScroll: true });
  }
}

function renderSchools() {
  const year = Number(yearSelect.value) || null;
  const displayed = schools.filter(school =>
    selected ? school.id === selected : events.some(event => event.place === school.id));
  displayed.forEach((school, index) => {
    const angle = -Math.PI / 2 + index * 2 * Math.PI / displayed.length;
    const [x, y] = selected ? [origin.x, origin.y] : radial(origin.x, origin.y, 177, angle);
    if (!selected) edge(origin.x, origin.y, x, y, true);

    const alumni = people.filter(person =>
      person.place === school.id && (!year || (person.start <= year && person.end >= year)));
    alumni.forEach((person, i) => {
      const spoke = selected ? i * 2 * Math.PI / alumni.length : angle + (i - 0.5) * 1.1;
      const [px, py] = radial(x, y, 101, spoke);
      edge(x, y, px, py);
      node(px, py, 9, 'var(--graph-person)', person.name, () => showPerson(person));
    });
    if (selected) {
      const schoolClasses = classes.filter(entry => entry.school === selected && (!year || entry.year === year));
      schoolClasses.forEach((entry, i) => {
        const [cx, cy] = radial(x, y, 157, -Math.PI / 2 + i * 2 * Math.PI / schoolClasses.length);
        edge(x, y, cx, cy);
        node(cx, cy, 15, 'var(--graph-class)', entry.label, () => { activeClass = entry; render(); });
      });
      const years = [...new Set(alumni.flatMap(person => [person.start, person.end]))].sort((a, b) => a - b);
      years.forEach((value, i) => {
        const [yx, yy] = radial(x, y, 204, Math.PI / 4 + i * 2 * Math.PI / years.length);
        edge(x, y, yx, yy);
        node(yx, yy, 8, 'var(--graph-year)', String(value), () => {
          yearSelect.value = String(value);
          render();
        }, 'diamond');
      });
    }
    node(x, y, selected ? 34 : 24, school.color, school.name, () => selectSchool(school));
  });
  if (!selected) node(origin.x, origin.y, 22, 'var(--atlas-text)', 'Moi', resetView);
}

function showPerson(person) {
  details.replaceChildren();
  paragraph(details, 'small', 'Ancien élève fictif');
  paragraph(details, 'h2', person.name);
  paragraph(details, 'p', schools.find(school => school.id === person.place).name);
  paragraph(details, 'p', person.start + '–' + person.end + ' · ' + person.classe);
  button(details, 'Revenir aux correspondances', render);
  if (compact.matches) details.scrollIntoView({ block: 'start' });
}

function showDetails() {
  details.replaceChildren();
  const school = schools.find(candidate => candidate.id === selected);
  const year = Number(yearSelect.value);
  const matches = findMatches(events, people).filter(person =>
    (!school || person.place === school.id) && (!year || (person.start <= year && person.end >= year)));

  paragraph(details, 'small', school ? 'Établissement' : 'Mon parcours de démo');
  paragraph(details, 'h2', school ? school.name : 'Des vies qui se croisent');
  const description = school?.source === 'official'
    ? [school.type, school.city, school.closed && 'fermée depuis ' + school.closed].filter(Boolean).join(' · ')
    : school?.type || 'Choisis un établissement sur la carte pour explorer ses classes et ses années.';
  paragraph(details, 'p', description);
  if (school) classPanel(school, year);
  if (matches.length) paragraph(details, 'small', 'SIGNAL DETECTED_', 'signal');
  paragraph(details, 'h3', matches.length + (matches.length === 1 ? ' correspondance' : ' correspondances'));
  if (!matches.length) paragraph(details, 'p', 'Aucun parcours fictif ne croise cette sélection.');
  for (const person of matches) {
    const row = paragraph(details, 'div', '', 'person');
    const control = button(row, person.name, () => showPerson(person));
    control.className = 'person-link';
    paragraph(row, 'span', person.years + (person.years === 1 ? ' année en commun' : ' années en commun'), 'pill');
  }
}

function schoolList() {
  const list = $('#schools');
  const query = $('#search').value.trim().toLocaleLowerCase('fr');
  list.replaceChildren();
  const filtered = schools.filter(school => school.name.toLocaleLowerCase('fr').includes(query));
  for (const school of filtered) {
    const control = button(list, school.name, () => selectSchool(school, true));
    control.className = 'school-option';
    control.dataset.school = school.id;
    control.style.setProperty('--school-color', school.color);
    control.setAttribute('aria-pressed', String(school.id === selected));
  }
  if (!filtered.length) paragraph(list, 'p', 'Aucun lieu de la démo.', 'list-empty');
}

function classPanel(school, year) {
  paragraph(details, 'h3', 'Reconstituer les classes');
  const list = paragraph(details, 'div', '', 'class-list');
  for (const entry of classes.filter(value => value.school === school.id && (!year || value.year === year))) {
    button(list, entry.label + ' · ' + entry.academicYear + (joined.has(entry.id) ? ' ✓' : ''), () => {
      activeClass = entry;
      render();
    });
  }
  const editor = document.createElement('details');
  editor.className = 'class-editor explorer-tool';
  editor.open = openClassForm;
  editor.ontoggle = () => { openClassForm = editor.open; };
  paragraph(editor, 'summary', 'Créer ou rejoindre une classe');
  const form = document.createElement('form');
  form.innerHTML = `
    <label>Année de rentrée <input name="year" type="number" min="1900" required></label>
    <label>Niveau <select name="level"></select></label>
    <label>Section (facultative) <input name="section" maxlength="30" placeholder="A, B, 2…"></label>
    <button>Créer ou rejoindre cette classe</button>
    <p class="form-status" role="status"></p>`;
  form.elements.year.max = currentYear;
  form.elements.year.value = year || 2005;
  for (const level of levels) form.elements.level.add(new Option(level, level));
  form.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(form);
    try {
      const entry = makeClass(school.id, data.get('year'), data.get('level'), data.get('section'));
      joinClass(classes, joined, entry);
      activeClass = entry;
      render();
    } catch (error) {
      form.querySelector('[role=status]').textContent = error.message;
    }
  };
  editor.append(form);
  details.append(editor);
}

function renderClass() {
  const entry = activeClass;
  const school = schools.find(candidate => candidate.id === entry.school);
  const alumni = classPeople.get(entry.id) || [];
  const members = [...alumni.map(person => ({ name: person.name, person })), ...(joined.has(entry.id) ? [{ name: 'Moi' }] : [])];
  node(origin.x, origin.y, 33, 'var(--graph-class)', entry.label);
  members.forEach((member, index) => {
    const [x, y] = radial(origin.x, origin.y, 140, -Math.PI / 2 + index * 2 * Math.PI / members.length);
    edge(origin.x, origin.y, x, y);
    node(x, y, 13, 'var(--graph-person)', member.name, member.person ? () => showPerson(member.person) : undefined);
  });
  details.replaceChildren();
  paragraph(details, 'small', 'Classe');
  paragraph(details, 'h2', entry.label);
  paragraph(details, 'p', school.name + ' · ' + entry.academicYear);
  paragraph(details, 'p', members.length + (members.length === 1 ? ' membre dans la démo' : ' membres dans la démo'));
  button(details, joined.has(entry.id) ? 'Quitter la classe' : 'Rejoindre cette classe', () => {
    if (joined.has(entry.id)) joined.delete(entry.id);
    else joined.add(entry.id);
    render();
  });
  button(details, 'Retour à l’établissement', () => { activeClass = null; render(); });
}

const directoryQuery = $('#directory-query');
const directoryStatus = $('#directory-status');
const directoryResults = $('#directory-results');
const officialSearch = $('#official-search');

directoryQuery.oninput = () => {
  directoryRequest?.abort();
  directoryStatus.textContent = '';
  directoryResults.replaceChildren();
};
directoryQuery.onkeydown = event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    officialSearch.click();
  }
};
officialSearch.onclick = async () => {
  directoryRequest?.abort();
  const controller = new AbortController();
  directoryRequest = controller;
  const signal = controller.signal;
  const query = directoryQuery.value.trim();
  directoryResults.replaceChildren();
  if (query.length < 3) {
    directoryStatus.textContent = 'Saisis au moins trois caractères.';
    directoryQuery.focus();
    return;
  }
  directoryStatus.textContent = 'Recherche en cours…';
  try {
    const { items, failed } = await searchSchools(query, signal, $('#directory-category').value);
    if (signal.aborted) return;
    directoryStatus.textContent = (items.length ? items.length + (items.length === 1 ? ' résultat.' : ' résultats.')
      : 'Aucun résultat.') + (failed.length ? ' Certaines sources sont indisponibles.' : '');
    for (const school of items) {
      button(directoryResults, [school.name, school.city, school.type].filter(Boolean).join(' · '), () => {
        const existing = schools.find(candidate => candidate.id === school.id);
        if (!existing) {
          schools.push(school);
          schoolSelect.add(new Option([school.name, school.city].filter(Boolean).join(' · '), school.id));
        }
        $('#search').value = '';
        schoolList();
        selectSchool(existing || school, true);
      });
    }
  } catch {
    if (!signal.aborted) directoryStatus.textContent = 'Annuaire indisponible. Réessaie plus tard.';
  }
};

for (const school of schools) schoolSelect.add(new Option(school.name, school.id));
for (let year = currentYear; year >= 1900; year--) yearSelect.add(new Option(String(year), String(year)));
$('#search').oninput = schoolList;
yearSelect.onchange = () => { activeClass = null; render(); };
$('#reset').onclick = resetView;
const add = $('#add');
add.elements.start.max = currentYear;
add.elements.end.max = currentYear;
for (const control of [add.elements.start, add.elements.end]) {
  control.oninput = () => add.elements.end.setCustomValidity('');
}
add.onsubmit = event => {
  event.preventDefault();
  const start = add.elements.start.valueAsNumber;
  const end = add.elements.end.valueAsNumber;
  if (start > end) {
    add.elements.end.setCustomValidity('La dernière année doit suivre la première.');
    add.elements.end.reportValidity();
    return;
  }
  events.push({ place: schoolSelect.value, start, end });
  resetView();
  if (compact.matches) $('#constellation').scrollIntoView({ block: 'start' });
};
compact.addEventListener('change', fitMap);
schoolList();
render();
