import { credentials, education, experience, letterboxd, papers, profile, projects, skills } from '../data/content'
import { isPublicProject, pub, pubList, realEmail, realLink, shortUrl, telHref } from '../data/publish'
import { Sparkle } from '../Poster'
import {
  BarcodeSticker,
  BaybayinSticker,
  CdSticker,
  CheckTapeSticker,
  CrestSticker,
  CyberOrbitSticker,
  FilmTicketSticker,
  FloppySticker,
  GlobeSticker,
  MiniDiscSticker,
  OvalSticker,
  StarburstSticker,
  WindowSticker,
} from '../Stickers'

const RESUME_URL = `${import.meta.env.BASE_URL}${profile.resume}`

/**
 * The simple version: everything on one plain, fast page, written like a résumé so it reads well
 * for people skimming and for AI screeners. Plain semantic HTML (sections, headings, lists) with the
 * addresses written out as text. It is also pre-rendered into index.html at build time
 * (scripts/prerender.mjs), so it can be read without running any JavaScript.
 */
export default function Plain({
  onEnterRoom,
  onBackToLanding,
  webgl,
  roomReady = true,
}: {
  onEnterRoom: () => void
  onBackToLanding?: () => void
  webgl: boolean
  roomReady?: boolean
}) {
  const email = realEmail(profile.email)
  const links = profile.links.filter(realLink)
  const lookingFor = pub(profile.lookingFor)
  const work = projects.filter(isPublicProject).map((p) => ({ ...p, summary: pubList(p.summary), highlights: pubList(p.highlights), stack: pubList(p.stack) }))
  const otherCreds = credentials.filter((c) => pub(c.title) && !papers.some((p) => p.title === c.title) && !/^(BS |Dean's List)/.test(c.title))
  // With WebGL the landing page's "Kwarto ni Jaztin" is the page's h1 and this is a section of it;
  // on its own (no WebGL, or the pre-rendered HTML crawlers read) the name is the h1.
  const Name = webgl ? 'h2' : 'h1'

  return (
    <main className="sv" aria-label={`${profile.name}: profile`}>
      <header className="sv-head">
        <BaybayinSticker className="sv-st sv-st--l sv-st--baybayin" />
        <StarburstSticker className="sv-st sv-st--r sv-st--starburst" top="100%" bottom="MNL" />
        <div className="sv-top">
          {webgl && roomReady && onBackToLanding ? (
            <button type="button" className="sv-back" onClick={onBackToLanding}>
              <span className="sv-back__arrow" aria-hidden>↑</span>
              <i lang="tl">Kwarto ni Jaztin</i>
              <span className="sv-top__sub"> · Back to landing</span>
            </button>
          ) : (
            <span>
              <i lang="tl">Kwarto ni Jaztin</i>
              <span className="sv-top__sub"> · CV</span>
            </span>
          )}
          {webgl &&
            (roomReady ? (
              <button className="sv-room" onClick={onEnterRoom}>
                Enter the room <span aria-hidden>→</span>
              </button>
            ) : (
              <span className="sv-loading" role="status" aria-live="polite">
                <Sparkle base="sv-loading__star" className="sv-loading__star--spin" />
                Setting up the room…
              </span>
            ))}
        </div>
        <Name className="sv-name">{profile.name}</Name>
        <p className="sv-role">{profile.headline}</p>
        <ul className="sv-contact" aria-label="Contact">
          {email && (
            <li>
              <span className="sv-k">Email</span>
              <a href={`mailto:${email}`}>{email}</a>
            </li>
          )}
          {profile.phone && (
            <li>
              <span className="sv-k">Phone</span>
              <a href={telHref(profile.phone)}>{profile.phone}</a>
            </li>
          )}
          {links.map((l) => (
            <li key={l.url}>
              <span className="sv-k">{l.label}</span>
              <a href={l.url} target="_blank" rel="noreferrer">
                {shortUrl(l.url)}
              </a>
            </li>
          ))}
          {__HAS_RESUME__ && (
            <li>
              <span className="sv-k">Resume</span>
              <a href={RESUME_URL} target="_blank" rel="noreferrer">
                PDF ↗
              </a>
            </li>
          )}
        </ul>
      </header>

      <section className="sv-sec" aria-labelledby="sv-summary">
        <BarcodeSticker className="sv-st sv-st--l sv-st--barcode" code="CV-2027-PH" tag="PRESS KIT" />
        <CyberOrbitSticker className="sv-st sv-st--r sv-st--orbit" />
        <h2 id="sv-summary">
          Summary
        </h2>
        <p className="sv-summary">{profile.summary}</p>
        <dl className="sv-glance">
          <dt>Focus</dt>
          <dd>Backend development · Database design · Cloud (AWS) · Filipino NLP research</dd>
          {lookingFor && (
            <>
              <dt>Looking for</dt>
              <dd>{lookingFor}</dd>
            </>
          )}
          <dt>Education</dt>
          <dd>
            {pub(education[0].degree)}, {education[0].school}
          </dd>
          <dt>Based in</dt>
          <dd>{profile.location}</dd>
          <dt>Languages</dt>
          <dd>{profile.spokenLanguages.join(', ')}</dd>
        </dl>
      </section>

      <section className="sv-sec" aria-labelledby="sv-experience">
        <WindowSticker className="sv-st sv-st--r sv-st--window" title="WEB.DEV" line1="> DEPLOY AWS" line2="  STATUS: 200" />
        <GlobeSticker className="sv-st sv-st--l sv-st--globe" label="DLSU · MNL" />
        <CheckTapeSticker className="sv-st sv-st--r sv-st--tape-exp" label="SCRUM ★ AWS ★ CMS" />
        <h2 id="sv-experience">
          Experience &amp; leadership
        </h2>
        {experience.map((r) => (
          <article key={r.org + r.role} className="sv-proj">
            <h3>{r.role}</h3>
            <p className="sv-meta">{[r.org, r.dates, r.place].join(' · ')}</p>
            {r.orgNote && <p className="sv-tagline">{r.orgNote}</p>}
            <ul className="sv-points">
              {r.points.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            {r.link && (
              <ul className="sv-links">
                <li>
                  <a href={r.link.url} target="_blank" rel="noreferrer">
                    {r.link.label}
                  </a>{' '}
                  <span className="sv-url">{shortUrl(r.link.url)}</span>
                </li>
              </ul>
            )}
          </article>
        ))}
      </section>

      <section className="sv-sec" aria-labelledby="sv-projects">
        <OvalSticker className="sv-st sv-st--l sv-st--oval" text="TAGLISH NLP" sub="TENCON 2026 ★" />
        <CdSticker className="sv-st sv-st--r sv-st--cd" title="CORPUS.ISO" sub="11.3H · AVSR" />
        <FloppySticker className="sv-st sv-st--l sv-st--floppy" label="SQL.DB" sub="POSTGRES" />
        <CyberOrbitSticker className="sv-st sv-st--r sv-st--orbit-proj" />
        <BarcodeSticker className="sv-st sv-st--l sv-st--barcode-proj" code="HAKBANG-PH" tag="VENTURE" />
        <WindowSticker className="sv-st sv-st--r sv-st--window-proj" title="KWARTO.3D" line1="> THREE + R2" line2="  EDGE: LIVE" />
        <h2 id="sv-projects">
          Projects
        </h2>
        {work.map((p) => (
          <article key={p.id} className="sv-proj">
            <h3>{p.title}</h3>
            <p className="sv-meta">{[pub(p.year), pub(p.role)].filter(Boolean).join(' · ')}</p>
            {pub(p.tagline) && <p className="sv-tagline">{pub(p.tagline)}</p>}
            {pub(p.status) && <p className="sv-status">{pub(p.status)}</p>}
            {p.summary.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
            {p.highlights.length > 0 && (
              <ul className="sv-points">
                {p.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            )}
            {p.stack.length > 0 && (
              <p className="sv-stack">
                <span className="sv-k">Built with</span>
                {p.stack.join(', ')}
              </p>
            )}
            {p.links.length > 0 && (
              <ul className="sv-links">
                {p.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noreferrer">
                      {l.label}
                    </a>{' '}
                    <span className="sv-url">{shortUrl(l.url)}</span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </section>

      <section className="sv-sec" aria-labelledby="sv-research">
        <StarburstSticker className="sv-st sv-st--r sv-st--research" top="IEEE" bottom="TENCON" />
        <h2 id="sv-research">
          Research &amp; publications
        </h2>
        <ol className="sv-cites">
          {papers
            .filter((p) => pub(p.title))
            .map((p) => (
              <li key={p.title}>
                {pub(p.authors) && <>{pub(p.authors).replace(/\.$/, '')}. </>}
                <cite>&ldquo;{pub(p.title)}.&rdquo;</cite> {pub(p.venue)}
                {pub(p.status) && <span className="sv-tag">{pub(p.status)}</span>}
                {p.links.length > 0 && (
                  <span className="sv-citelinks">
                    {p.links.map((l) => (
                      <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
                        {l.label}
                      </a>
                    ))}
                  </span>
                )}
              </li>
            ))}
        </ol>
      </section>

      <section className="sv-sec" aria-labelledby="sv-skills">
        <CheckTapeSticker className="sv-st sv-st--l sv-st--tape" label="CODE ★ DATA ★ CLOUD" />
        <h2 id="sv-skills">
          Skills
        </h2>
        <dl className="sv-glance sv-skills">
          {skills.map((g) => (
            <div key={g.group} className="sv-row">
              <dt>{g.group}</dt>
              <dd>{pubList(g.items).join(' · ')}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="sv-sec" aria-labelledby="sv-education">
        <CrestSticker className="sv-st sv-st--r sv-st--crest" top="DLSU · CS" year="'27" />
        <h2 id="sv-education">
          Education{otherCreds.length > 0 && <> &amp; credentials</>}
        </h2>
        {education.map((e) => (
          <div key={e.school} className="sv-edu">
            <h3>{pub(e.degree)}</h3>
            <p className="sv-meta">{[e.school, pub(e.dates)].filter(Boolean).join(' · ')}</p>
            {pubList(e.notes).length > 0 && (
              <ul className="sv-points">
                {pubList(e.notes).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {otherCreds.length > 0 && (
          <ul className="sv-points">
            {otherCreds.map((c) => (
              <li key={c.title}>
                {c.url ? (
                  <a href={c.url} target="_blank" rel="noreferrer">
                    {pub(c.title)}
                  </a>
                ) : (
                  pub(c.title)
                )}
                , {[pub(c.issuer), pub(c.date)].filter(Boolean).join(', ')}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="sv-sec" aria-labelledby="sv-about">
        <FilmTicketSticker className="sv-st sv-st--l sv-st--ticket" />
        <MiniDiscSticker className="sv-st sv-st--r sv-st--md" label="AVSR" sub="FILM + MUSIC" />
        <h2 id="sv-about">
          About me
        </h2>
        {pubList(profile.about).map((s, i) => (
          <p key={i}>{s}</p>
        ))}
        <p>
          My favourite films are{' '}
          {letterboxd.favorites.map((f, i) => (
            <span key={f.url}>
              {i > 0 && (i === letterboxd.favorites.length - 1 ? ', and ' : ', ')}
              <cite>{f.title}</cite> ({f.year})
            </span>
          ))}
          .
        </p>
        {email && (
          <p className="sv-cta">
            <a className="sv-room" href={`mailto:${email}`}>
              Email me <span aria-hidden>→</span>
            </a>
          </p>
        )}
      </section>

      {webgl && roomReady && onBackToLanding && (
        <aside className="sv-invite" aria-label="Visit the 3D room">
          <div className="sv-invite__copy">
            <p className="sv-invite__title">
              <Sparkle base="sv-invite__star" className="sv-invite__star--icon" />
              <span>
                Go check out my <i lang="tl">kwarto</i>!
              </span>
            </p>
            <p className="sv-invite__lede">
              Head back up to the landing page to see my room, or step straight inside to poke around the desk.
            </p>
          </div>
          <div className="sv-invite__actions">
            <button type="button" className="sv-room" onClick={onBackToLanding}>
              Back to landing <span aria-hidden>↑</span>
            </button>
            <button type="button" className="sv-invite__btn" onClick={onEnterRoom}>
              Enter the room <span aria-hidden>→</span>
            </button>
          </div>
        </aside>
      )}

      <footer className="sv-foot">
        <p>
          Plain-text versions of this page, for screen readers and AI tools: <a href={`${import.meta.env.BASE_URL}profile.md`}>profile.md</a> ·{' '}
          <a href={`${import.meta.env.BASE_URL}llms.txt`}>llms.txt</a>
        </p>
        <p>
          {profile.name} · {shortUrl(profile.siteUrl)} · Served on Cloudflare R2 + Workers + D1
        </p>
      </footer>
    </main>
  )
}
