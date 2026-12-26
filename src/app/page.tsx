import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardList,
  Hammer,
  House,
  PaintRoller,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
  Wrench,
  Zap,
  Droplets,
  Menu,
} from "lucide-react";

const services = [
  {
    name: "Home Cleaning",
    icon: Sparkles,
    description: "Cleaning and home care",
  },
  {
    name: "Plumbing",
    icon: Droplets,
    description: "Plumbing and water repairs",
  },
  {
    name: "Electrical",
    icon: Zap,
    description: "Electrical work and repairs",
  },
  {
    name: "Carpentry",
    icon: Hammer,
    description: "Woodwork and furniture",
  },
  {
    name: "Painting",
    icon: PaintRoller,
    description: "Interior and exterior painting",
  },
  {
    name: "Home Repairs",
    icon: Wrench,
    description: "Everyday maintenance",
  },
];

const steps = [
  {
    title: "Post your job",
    description:
      "Describe the work you need, your location and your estimated budget.",
    icon: ClipboardList,
  },
  {
    title: "Receive applications",
    description:
      "Professionals can apply with their proposed price and message.",
    icon: UsersRound,
  },
  {
    title: "Choose your professional",
    description:
      "Review applications and accept the one that suits your needs.",
    icon: CheckCircle2,
  },
];

const navLinks = [
  { label: "Home", href: "#home" },
  { label: "Services", href: "#services" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "For Professionals", href: "#professionals" },
];

function Logo() {
  return (
    <Link href="/" className="brand-logo" aria-label="KaamHub home">
      <Image
        src="/kaamhub-logo.webp"
        alt="KaamHub"
        width={289}
        height={135}
        priority
      />
    </Link>
  );
}

export default function Home() {
  return (
    <main id="home">
      {/* NAVBAR */}
      <header className="navbar">
        <div className="nav-inner">
          <Logo />

          <nav className="desktop-nav" aria-label="Main navigation">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>

          <div className="nav-actions">
            <Link href="/login" className="login-link">
              <UserRound size={19} />
              Log in
            </Link>

            <Link href="/register" className="btn btn-dark">
              Get Started <ArrowRight size={17} />
            </Link>
          </div>

          {/* Mobile menu */}
          <details className="mobile-menu">
            <summary aria-label="Open navigation menu">
              <Menu size={25} />
            </summary>

            <nav className="mobile-nav-links">
              {navLinks.map((link) => (
                <a key={link.href} href={link.href}>
                  {link.label}
                </a>
              ))}
              <Link href="/login">Log in</Link>
              <Link href="/register" className="btn btn-dark">
                Get Started <ArrowRight size={16} />
              </Link>
            </nav>
          </details>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="hero">
        <div className="hero-content">
          <div className="hero-copy">
            <span className="eyebrow-pill">
              <Sparkles size={16} />
              Local services, made simple
            </span>

            <h1>
             Reliable Home.
              <br />
             Services at
              <br />
              <span>your Doorstep.</span>
            </h1>

            <p className="hero-description">
              From everyday fixes to home improvements, connect
              with skilled local professionals through KaamHub.
            </p>

            <div className="hero-actions">
              <Link href="/register" className="btn btn-dark">
                Post a Job <ArrowRight size={18} />
              </Link>

              <a href="#services" className="btn btn-outline">
                Explore Services
              </a>
            </div>

            <div className="hero-trust">
              <span>
                <ShieldCheck size={19} />
                Skill verification
              </span>
              <span>
                <CheckCircle2 size={19} />
                Compare applications
              </span>
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-photo" />

          <div className="floating-card">
            <div className="floating-icon">
              <ShieldCheck size={27} />
            </div>
            <div>
              <strong>Skilled Professionals</strong>
              <small>Find the right help</small>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURE STRIP */}
      <section className="feature-strip">
        <div className="container feature-grid">
          <div className="feature">
            <UsersRound />
            <div>
              <strong>Local Professionals</strong>
              <small>Connect with skilled workers</small>
            </div>
          </div>

          <div className="feature">
            <BriefcaseBusiness />
            <div>
              <strong>Job Posting</strong>
              <small>Describe the work you need</small>
            </div>
          </div>

          <div className="feature">
            <ShieldCheck />
            <div>
              <strong>Skill Verification</strong>
              <small>Professional skill requests</small>
            </div>
          </div>

          <div className="feature">
            <House />
            <div>
              <strong>Home Services</strong>
              <small>Everyday help in one place</small>
            </div>
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section id="services" className="section services-section">
        <div className="container">
          <div className="section-heading">
            <span className="overline">WHAT DO YOU NEED?</span>
            <h2>Explore our services.</h2>
            <p>
              Discover the kinds of local work you can find
              professionals for on KaamHub.
            </p>
          </div>

          <div className="services-grid">
            {services.map((service) => {
              const Icon = service.icon;

              return (
                <article className="service-card" key={service.name}>
                  <div className="service-icon">
                    <Icon size={31} strokeWidth={1.8} />
                  </div>

                  <h3>{service.name}</h3>
                  <p>{service.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="section steps-section">
        <div className="container">
          <div className="section-heading centered">
            <span className="overline">SIMPLE PROCESS</span>
            <h2>How KaamHub works.</h2>
            <p>From posting a job to choosing a professional.</p>
          </div>

          <div className="steps-grid">
            {steps.map((step, index) => {
              const Icon = step.icon;

              return (
                <article className="step-card" key={step.title}>
                  <div className="step-top">
                    <div className="step-icon">
                      <Icon size={27} />
                    </div>
                    <span className="step-number">
                      0{index + 1}
                    </span>
                  </div>

                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* HIRER & WORKER CTA */}
      <section id="professionals" className="section">
        <div className="container cta-grid">
          <article className="cta-card cta-light">
            <div className="cta-icon">
              <ClipboardList size={28} />
            </div>

            <span className="overline">FOR HIRERS</span>
            <h2>Have a job in mind?</h2>
            <p>
              Create an account, post your job and receive
              applications from professionals.
            </p>

            <Link href="/register" className="btn btn-dark">
              Get Started <ArrowRight size={17} />
            </Link>
          </article>

          <article className="cta-card cta-dark">
            <div className="cta-icon">
              <BriefcaseBusiness size={28} />
            </div>

            <span className="overline">FOR PROFESSIONALS</span>
            <h2>Put your skills to work.</h2>
            <p>
              Join KaamHub as a professional, request skill
              verification and apply for suitable jobs.
            </p>

            <Link href="/register" className="btn btn-cream">
              Join as a Professional <ArrowRight size={17} />
            </Link>
          </article>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="footer">
        <div className="container footer-grid">
          <div className="footer-about">
            <Logo />
            <p>
              Connecting neighbourhoods with local professionals
              for everyday services.
            </p>
          </div>

          <div>
            <h3>Explore</h3>
            <a href="#home">Home</a>
            <a href="#services">Services</a>
            <a href="#how-it-works">How It Works</a>
          </div>

          <div>
            <h3>For Professionals</h3>
            <a href="#professionals">Join KaamHub</a>
            <Link href="/register">Create Account</Link>
            <Link href="/login">Log in</Link>
          </div>

          <div>
            <h3>Get Started</h3>
            <Link href="/register">Post a Job</Link>
            <Link href="/login">Account Login</Link>
          </div>
        </div>

        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} KaamHub.</span>
          <span>Made for local communities.</span>
        </div>
      </footer>
    </main>
  );
}