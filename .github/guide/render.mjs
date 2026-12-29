// The static 1.7.0 document is the template. Never feed a prior render back in.
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value).replace(/[&<>"']/g, char => entities[char]);

function topicCard({ id, title, items }, i) {
  const color = ['green', 'rose', 'gold', 'blue'][i % 4];
  return `<details id="${id}" class="${color}" data-terms="" open>
    <summary><span class="tile"><svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3z"/></svg></span>
    <h3>${title}</h3><svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></summary>
    <ul>${items.map(text => `<li><span>${esc(text)}</span></li>`).join('\n')}</ul>
  </details>`;
}

function releaseBlock(release, active) {
  const {build, status} = release;
  const version = esc(release.version);
  const id = 'release-' + build;
  const live = release === active;
  const pending = status === 'submitted';
  const badge = pending ? 'הוגשה לבדיקה' : live ? 'פורסמה במסלול הבדיקה' : 'גרסה קודמת';
  const meta = pending ? 'הגרסה נשלחה לגוגל לבדיקה. זמינותה לבודקים עדיין לא אושרה.'
    : live ? 'הבדיקה הסגורה מיועדת לבודקים שנבחרו בישראל. זמינות העדכון במכשיר תלויה בהפצה של גוגל פליי.' : '';
  const topics = release.topics.map(({title, items}, i) =>
    ({id: 'topic-' + build + '-' + (i + 1), title: esc(title), items}));
  const terms = `${version} בנייה ${build} חדש חידושים ${pending ? 'הוגשה לבדיקה' : live ? 'אלפא alpha' : ''}`;
  return {
    options: `<optgroup label="גרסה ${version} · ${badge}">${topics.map(t =>
      `<option value="${t.id}">${t.title}</option>`).join('\n')}</optgroup>`,
    section: `<section class="release" id="${id}" aria-labelledby="${id}-title" data-build="${build}" data-version="${version}" data-status="${status}" data-terms="${terms}">
      <div class="section-title">
        <h2 tabindex="-1" id="${id}-title">מה חדש בגרסה <bdi>${version}</bdi>?</h2>
        <span class="status${live ? ' available' : ''}">בנייה ${build} · ${badge}</span>
      </div>
      ${meta ? `<p class="meta">${meta}</p>` : ''}
      <div class="cards">${topics.map(topicCard).join('\n')}</div>
    </section>`
  };
}

export function renderGuide(base, releases) {
  if (!releases.length) return base;
  let previous = 14;
  for (const {build, status} of releases) {
    if (!Number.isSafeInteger(build) || build <= previous || !['submitted','available'].includes(status))
      throw Error('Expected unique ascending builds after 14 with a known status');
    previous = build;
  }
  const newest = releases.at(-1);
  const active = releases.findLast(r => r.status === 'available');
  const parts = [...releases].reverse().map(r => releaseBlock(r, active));
  const version = active ? esc(active.version) : '1.7.0';
  const current = active ? 'release-' + active.build : 'current';
  const pending = newest !== active;
  const earlier = releases.findLast(r => r.build < active?.build);
  const archive = earlier ? 'release-' + earlier.build : active ? 'current' : 'previous';
  const nav = [
    pending ? `<a href="#release-${newest.build}">הוגשה לבדיקה <bdi>${esc(newest.version)}</bdi></a>` : '',
    `<a href="#${current}">זמין ב־<bdi>${version}</bdi></a>`,
    `<a href="#${archive}">גרסאות קודמות</a>`,
    '<a href="#catalog">כלים</a>'
  ].join('\n');

  // Keep the original content searchable. Adapt navigation and print to a variable
  // number of sections and pages. Insert public strings last, never into the script.
  let html = base;
  function edit(anchor, replacement) {
    const found = typeof anchor === 'string' ? html.includes(anchor) : anchor.test(html);
    if (!found) throw Error('Guide template mismatch');
    html = html.replace(anchor, () => replacement);
  }
  if (active) {
    edit('<span class="status available">בנייה 14 · זמינה לבודקים בישראל בלבד</span>',
      '<span class="status">בנייה 14 · גרסה קודמת</span>');
    edit(/<p class="meta">מי שנבחרו לבדיקה הסגורה[^\n]+<\/p>/, '');
    edit('1.7.0 בנייה 14 חדש חידושים אלפא alpha', '1.7.0 בנייה 14 חדש חידושים');
  }
  html = html.replaceAll(':is(#development,#previous,#current)', ':is(#development,#previous,#current,.release)')
    .replace(/<time datetime="2026-12-29">.*?<\/time>　 ·　\d+ מתוך 10/g, 'מדריך התכונות');
  edit('</style>', `@page { @bottom-center { content: counter(page) " / " counter(pages) } }
  @media print {
    .release .section-title{display:flex;break-after:avoid}
    .release .cards{display:block;columns:2;column-gap:5mm}
    .release details{margin-bottom:4mm}
  }
  .release h3{min-width:0;overflow-wrap:anywhere}
  @media(max-width:680px){nav{display:grid;grid-template-columns:repeat(2,1fr)}nav a{padding:10px 0}}
  </style>`);
  edit("const groups = [", "const groups = [...document.querySelectorAll('section.release'), ");
  edit("const latest = $('current').querySelectorAll('li');", "const latest = groups[0].querySelectorAll('li');");
  edit("latest.length+' סעיפים בגרסה 1.7.0 · '",
    "latest.length+' סעיפים בגרסה '+groups[0].dataset.version+' · '");
  edit("(card.closest('#current') ?", "(card.closest('.release') ? card.closest('.release').dataset.terms : card.closest('#current') ?");
  edit(/עודכן ב־<time datetime="2026-12-29">.*?<\/time>/, 'גרסה שפורסמה ' + version);
  edit(/<time datetime="2026-12-29">.*?<\/time>/, 'גרסה שפורסמה ' + version);
  edit('לגרסה 1.7.0 בבדיקה סגורה', 'לגרסה ' + version + ' בבדיקה סגורה');
  edit(/<nav aria-label="חלקי המדריך">[\s\S]*?<\/nav>/, '<nav aria-label="חלקי המדריך">' + nav + '</nav>');
  const firstOption = '<optgroup label="גרסה 1.7.0">';
  edit(firstOption, parts.map(p => p.options).join('\n') + '\n' + firstOption);
  const firstSection = '<section id="current"';
  edit(firstSection, parts.map(p => p.section).join('\n') + '\n' + firstSection);
  return html;
}
