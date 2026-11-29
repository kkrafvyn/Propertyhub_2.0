import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  FileText,
  Layers3,
  Menu,
  Play,
  ShieldCheck,
  X,
} from "lucide-react";
import { PageMeta } from "../../components/baytmiftah/PageMeta";
import { LogoMark } from "../../components/baytmiftah/Logo";
import {
  SPLASH_TAGLINE,
  SPLASH_WORDMARK,
} from "../../components/baytmiftah/splash/constants";
import { appPath } from "../../../lib/marketing-urls";
import { trackMarketingEvent } from "../../components/marketing/editorial/marketing-editorial-analytics";
import "./cinematic-marketing.css";

const scenes = [
  {
    id: "architecture",
    label: "A new perspective",
    alt: "Modern residence opening onto a sunlit swimming pool",
  },
];
const chapters = [
  {
    id: "leasing",
    label: "Leasing",
    title: "From first enquiry to a new beginning.",
    copy: "Keep enquiries, viewings, documents and lease preparation in one connected workflow.",
    rows: ["Enquiry & viewing", "Documents & review", "Lease preparation"],
    icon: FileText,
  },
  {
    id: "operations",
    label: "Operations",
    title: "The everyday, thoughtfully connected.",
    copy: "Bring maintenance, team tasks and property records together, with the context to take the next step.",
    rows: ["Maintenance requests", "Team assignments", "Property records"],
    icon: Layers3,
  },
  {
    id: "oversight",
    label: "Oversight",
    title: "Step back. See what matters.",
    copy: "Follow portfolio activity, review approvals and keep owners informed from a shared workspace.",
    rows: ["Portfolio activity", "Approval queue", "Owner reporting"],
    icon: ShieldCheck,
  },
];

export function CinematicMarketing() {
  const root = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDialogElement>(null);
  const [reduced, setReduced] = useState(false);
  const [menu, setMenu] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [filmOpen, setFilmOpen] = useState(false);
  const [filmError, setFilmError] = useState(false);
  const active = chapters[chapter];
  const Icon = active.icon;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!root.current || reduced || !("IntersectionObserver" in window)) return;
    const nodes = root.current.querySelectorAll<HTMLElement>(
      "[data-cinema-reveal]",
    );
    root.current.classList.add("cinema-ready");
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.08 },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [reduced]);
  useEffect(() => {
    const dialog = film.current;
    if (!dialog) return;
    if (!filmOpen) {
      if (dialog.open) dialog.close();
      return;
    }
    dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [filmOpen]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const track = (placement: string) =>
    trackMarketingEvent("marketing_cta_click", {
      surface: "cinematic",
      placement,
    });
  return (
    <div ref={root} className="bm-cinema" data-motion="off">
      <PageMeta
        title="A new perspective on property"
        description="BaytMiftah brings property, people and everyday operations into one connected workspace. Discover a more considered way to manage your portfolio."
        canonicalPath="/cinematic"
        ogImage="/marketing/hero/architecture-2200.webp"
      />
      <a className="cinema-skip" href="#main-content">
        Skip to content
      </a>
      <header className="cinema-nav">
        <a className="cinema-brand" href="/" aria-label="BaytMiftah home">
          <LogoMark
            inverted
            variant="default"
            viewBox="0 8 48 27"
            className="cinema-brand__mark"
          />
          <span>
            {SPLASH_WORDMARK}
            <span className="cinema-brand__note">{SPLASH_TAGLINE}</span>
          </span>
        </a>
        <nav aria-label="Main navigation" className="cinema-nav__links">
          <a href="#perspective">The perspective</a>
          <a href="#workspace">The workspace</a>
          <a href="#people">The people</a>
        </nav>
        <a
          className="cinema-nav__cta"
          href={appPath("/signup?type=landlord")}
          onClick={() => track("navigation")}
        >
          Begin your story <ArrowUpRight size={15} />
        </a>
        <button
          className="cinema-menu-button"
          type="button"
          aria-label={menu ? "Close navigation" : "Open navigation"}
          aria-expanded={menu}
          aria-controls="cinema-mobile-navigation"
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        {menu ? (
          <nav
            id="cinema-mobile-navigation"
            className="cinema-mobile-nav"
            aria-label="Mobile navigation"
          >
            {[
              ["#perspective", "The perspective"],
              ["#workspace", "The workspace"],
              ["#people", "The people"],
            ].map(([href, label]) => (
              <a key={href} href={href} onClick={() => setMenu(false)}>
                {label}
                <ArrowUpRight size={18} />
              </a>
            ))}
            <a href={appPath("/signup?type=landlord")}>
              Begin your story
              <ArrowUpRight size={18} />
            </a>
          </nav>
        ) : null}
      </header>

      <main id="main-content">
        <section className="cinema-hero" aria-labelledby="cinema-title">
          <div className="cinema-hero__scenes" aria-hidden="true">
            {scenes.map((image, index) => (
              <picture key={image.id} className="cinema-scene is-active">
                <source
                  media="(max-width: 640px)"
                  srcSet={`/marketing/hero/${image.id}-mobile.webp`}
                />
                <img
                  src={`/marketing/hero/${image.id}-2200.webp`}
                  srcSet={`/marketing/hero/${image.id}-1280.webp 1280w, /marketing/hero/${image.id}-2200.webp 2200w`}
                  sizes="100vw"
                  alt={image.alt}
                  loading={index === 0 ? "eager" : "lazy"}
                  fetchPriority={index === 0 ? "high" : "low"}
                  decoding="async"
                />
              </picture>
            ))}
          </div>
          <div className="cinema-hero__shade" />
          <div className="cinema-hero__copy cinema-container">
            <p className="cinema-eyebrow">
              <span /> PROPERTY. PEOPLE. POSSIBILITY.
            </p>
            <h1 id="cinema-title">
              Every property.
              <br />A world of <em>possibility.</em>
            </h1>
            <p className="cinema-hero__lead">
              Beautiful places deserve a better way to run.
              <br className="cinema-desktop-break" /> Bring your properties,
              people and everyday work together.
            </p>
            <div className="cinema-actions">
              <a
                className="cinema-button cinema-button--cream"
                href={appPath("/signup?type=landlord")}
                onClick={() => track("hero_workspace")}
              >
                Discover your workspace <ArrowUpRight size={18} />
              </a>
              <button
                className="cinema-film-link"
                onClick={() => {
                  setFilmError(false);
                  setFilmOpen(true);
                  track("hero_film");
                }}
              >
                <span className="cinema-play">
                  <Play size={13} fill="currentColor" />
                </span>
                Watch the workspace film
              </button>
            </div>
          </div>
          <span className="cinema-hero__vertical">
            A MORE CONSIDERED WAY TO MANAGE PROPERTY
          </span>
        </section>

        <section
          id="perspective"
          className="cinema-perspective cinema-container"
        >
          <div data-cinema-reveal>
            <p className="cinema-eyebrow cinema-eyebrow--gold">
              01 — THE BIGGER PICTURE
            </p>
            <h2>
              More than an address.
              <br />
              <em>An entire ecosystem.</em>
            </h2>
          </div>
          <div className="cinema-perspective__copy" data-cinema-reveal>
            <p>
              A property is never just a building. It is the team behind it. The
              people within it. And every small decision that makes it work.
            </p>
            <p>
              BaytMiftah brings those moving parts into one shared workspace, so
              your attention can go where it matters.
            </p>
            <a href="#workspace" className="cinema-text-link">
              See how it comes together <ArrowRight size={17} />
            </a>
          </div>
          <div className="cinema-principles" data-cinema-reveal>
            <div>
              <span>01 /</span>
              <h3>Clarity in the details.</h3>
              <p>
                Properties, documents and activity, with their context intact.
              </p>
            </div>
            <div>
              <span>02 /</span>
              <h3>Connection across teams.</h3>
              <p>Shared tasks and workflows that keep the next step visible.</p>
            </div>
            <div>
              <span>03 /</span>
              <h3>Space for what’s next.</h3>
              <p>A workspace that follows your portfolio as it evolves.</p>
            </div>
          </div>
        </section>

        <section id="workspace" className="cinema-workspace">
          <div className="cinema-container cinema-workspace__grid">
            <div className="cinema-workspace__copy" data-cinema-reveal>
              <p className="cinema-eyebrow cinema-eyebrow--gold">
                02 — THE CONNECTED WORKSPACE
              </p>
              <h2>
                One perspective.
                <br />
                <em>Every moving part.</em>
              </h2>
              <div
                className="cinema-tabs"
                role="tablist"
                aria-label="Workspace areas"
              >
                {chapters.map((item, index) => (
                  <button
                    type="button"
                    id={`cinema-tab-${item.id}`}
                    key={item.id}
                    role="tab"
                    aria-selected={chapter === index}
                    aria-controls="cinema-workspace-panel"
                    tabIndex={chapter === index ? 0 : -1}
                    onClick={() => setChapter(index)}
                    onKeyDown={(event) => {
                      if (
                        event.key === "ArrowRight" ||
                        event.key === "ArrowLeft"
                      ) {
                        event.preventDefault();
                        const next =
                          (chapter +
                            (event.key === "ArrowRight" ? 1 : -1) +
                            chapters.length) %
                          chapters.length;
                        setChapter(next);
                        document
                          .getElementById(`cinema-tab-${chapters[next].id}`)
                          ?.focus();
                      }
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div
                id="cinema-workspace-panel"
                role="tabpanel"
                aria-labelledby={`cinema-tab-${active.id}`}
                tabIndex={0}
              >
                <h3>{active.title}</h3>
                <p>{active.copy}</p>
              </div>
              <a
                className="cinema-text-link"
                href={appPath("/workspace?kind=company")}
                onClick={() => track("workspace_explore")}
              >
                Explore BaytMiftah <ArrowUpRight size={17} />
              </a>
            </div>
            <div className="cinema-product" data-cinema-reveal>
              <div className="cinema-product__top">
                <span className="cinema-product__dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span>BAYTMIFTAH / WORKSPACE</span>
                <Layers3 size={14} />
              </div>
              <div className="cinema-product__body">
                <div className="cinema-product__rail">
                  <LogoMark
                    inverted
                    variant="default"
                    viewBox="0 8 48 27"
                    className="cinema-product__brand-mark"
                  />
                  <Layers3 size={17} />
                  <FileText size={17} />
                  <ShieldCheck size={17} />
                </div>
                <div className="cinema-product__content">
                  <div className="cinema-product__heading">
                    <div>
                      <span>YOUR PORTFOLIO, CONNECTED</span>
                      <h3>{active.label} workspace</h3>
                    </div>
                    <span className="cinema-product__icon">
                      <Icon size={22} />
                    </span>
                  </div>
                  <div key={active.id} className="cinema-product__rows">
                    {active.rows.map((row, index) => (
                      <div className="cinema-product__row" key={row}>
                        <span className="cinema-product__number">
                          0{index + 1}
                        </span>
                        <div>
                          <strong>{row}</strong>
                          <span>
                            {index === 0
                              ? "See the context"
                              : index === 1
                                ? "Bring the team together"
                                : "Move the work forward"}
                          </span>
                        </div>
                        <span className="cinema-product__check">
                          <Check size={14} />
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="cinema-product__footer">
                    <span className="cinema-status-dot" />
                    Everything has its place.
                    <ArrowUpRight size={14} />
                  </div>
                </div>
              </div>
              <p className="cinema-product__caption">
                WORKSPACE CONCEPT · ILLUSTRATIVE WORKFLOW
              </p>
            </div>
          </div>
        </section>

        <section
          id="people"
          className="cinema-people"
          aria-labelledby="cinema-people-title"
        >
          <picture>
            <source
              media="(max-width:640px)"
              srcSet="/marketing/hero/community-mobile.webp"
            />
            <img
              src="/marketing/hero/community-2200.webp"
              loading="lazy"
              alt="Apartment building with warm light in its windows"
              width="2200"
              height="1375"
            />
          </picture>
          <div className="cinema-people__shade" />
          <div
            className="cinema-container cinema-people__copy"
            data-cinema-reveal
          >
            <p className="cinema-eyebrow">03 — BUILT AROUND PEOPLE</p>
            <h2 id="cinema-people-title">
              Behind every door,
              <br />
              <em>a life in motion.</em>
            </h2>
            <p>
              For the people who manage places.
              <br />
              And the people who make them home.
            </p>
            <a
              className="cinema-text-link"
              href={appPath("/app")}
              onClick={() => track("people_portal")}
            >
              Discover your personal portal <ArrowUpRight size={17} />
            </a>
          </div>
          <span className="cinema-photo-note">
            A PLACE TO LIVE. A BETTER WAY TO CONNECT.
          </span>
        </section>

        <section
          className="cinema-invitation cinema-container"
          data-cinema-reveal
        >
          <p className="cinema-eyebrow cinema-eyebrow--gold">
            YOUR NEXT CHAPTER
          </p>
          <h2>
            Make room for
            <br />
            <em>a better way.</em>
          </h2>
          <p>
            Start with your next property. Build a more connected operation.
          </p>
          <div className="cinema-actions">
            <a
              className="cinema-button cinema-button--cream"
              href={appPath("/signup?type=landlord")}
              onClick={() => track("final_workspace")}
            >
              Begin with BaytMiftah <ArrowUpRight size={18} />
            </a>
            <a className="cinema-text-link" href="/contact">
              Talk to our team <ArrowRight size={17} />
            </a>
          </div>
        </section>
      </main>
      <footer className="cinema-footer cinema-container">
        <a href="/" className="cinema-brand" aria-label="BaytMiftah home">
          <LogoMark
            inverted
            variant="default"
            viewBox="0 8 48 27"
            className="cinema-brand__mark"
          />
          <span>{SPLASH_WORDMARK}</span>
        </a>
        <p>Property. People. Possibility.</p>
        <nav aria-label="Footer navigation">
          <a href="/legal/privacy">Privacy</a>
          <a href="/legal/terms">Terms</a>
          <a href="/contact">Contact</a>
        </nav>
        <span>© {new Date().getFullYear()} BaytMiftah</span>
      </footer>

      <dialog
        ref={film}
        className="cinema-film-dialog"
        aria-labelledby="cinema-film-title"
        onClose={() => setFilmOpen(false)}
        onCancel={() => setFilmOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setFilmOpen(false);
        }}
      >
        <div className="cinema-film-dialog__heading">
          <h2 id="cinema-film-title">A closer look at the workspace</h2>
          <button
            type="button"
            onClick={() => setFilmOpen(false)}
            aria-label="Close workspace film"
          >
            <X size={22} />
          </button>
        </div>
        {filmOpen ? (
          <video
            controls
            autoPlay
            playsInline
            preload="metadata"
            poster="/marketing/previews/workspace-poster.jpg"
            onError={() => setFilmError(true)}
          >
            <source
              src="/marketing/previews/workspace-app-preview.mp4"
              type="video/mp4"
            />
            Your browser does not support this video.
          </video>
        ) : null}
        {filmError ? (
          <p role="alert">
            The film could not be loaded.{" "}
            <a href={appPath("/workspace")}>Explore the workspace instead.</a>
          </p>
        ) : null}
      </dialog>
    </div>
  );
}
