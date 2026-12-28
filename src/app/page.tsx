import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronRight, Clock3, Droplets, Hammer, House, Paintbrush, ShieldCheck, Sparkles, Star, Zap } from "lucide-react";

const services = [
  { name: "Home cleaning", note: "A fresh start, room by room", icon: Sparkles, photo: "photo-1581578731548-c64695cc6952" },
  { name: "Plumbing", note: "Small fixes to full installs", icon: Droplets, photo: "photo-1607472586893-edb57bdc0e39" },
  { name: "Electrical", note: "Powering the things that matter", icon: Zap, photo: "photo-1621905251189-08b45d6a269e" },
  { name: "Painting", note: "A little color goes a long way", icon: Paintbrush, photo: "photo-1562259949-e8e7689d7828" },
  { name: "Home repairs", note: "Make your space feel like home", icon: Hammer, photo: "photo-1581783898377-1c85bf937427" },
  { name: "Moving help", note: "A smoother move starts here", icon: House, photo: "photo-1600518464441-9154a4dea21b" },
];
const steps = [
  ["01", "Tell us what you need", "Share a few details about your project, timing, and budget."],
  ["02", "Meet your match", "Explore local help for your job and choose who feels like the right fit."],
  ["03", "Get it done", "Agree on the details together and enjoy crossing one more thing off your list."],
];
const benefits: [typeof House, string, string][] = [
  [House, "Good help, close to home", "Find people who know your neighborhood and the details that matter."],
  [ShieldCheck, "Your choice, your pace", "Compare your options and choose the professional that feels right."],
  [Clock3, "A simpler way to start", "Describe the job, set your timing, and get the conversation going."],
];
function Photo({ id, alt, className = "" }: { id: string; alt: string; className?: string }) {
  return <div role="img" aria-label={alt} className={`photo ${className}`} style={{ backgroundImage: `url(https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=82)` }} />;
}
function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return <div className={`eyebrow${light ? " eyebrow-light" : ""}`}><span className="eyebrow-line" />{children}</div>;
}
function Brand() { return <><span className="brand-mark"><House size={20} strokeWidth={2.4} /></span><span>kaam<span className="brand-light">hub</span><i>.</i></span></>; }

export default function Home() {
  return <main>
    <header className="site-header"><div className="nav-wrap">
      <Link href="#home" className="brand" aria-label="KaamHub home"><Brand /></Link>
      <nav className="desktop-nav" aria-label="Main navigation"><a className="nav-active" href="#home">Home</a><a href="#services">Services</a><a href="#how-it-works">How it works</a><a href="#about">About us</a></nav>
      <div className="nav-actions"><Link href="/login" className="login-link">Log in</Link><Link href="/register" className="button button-small">Sign up <ArrowUpRight size={15} /></Link></div>
      <details className="mobile-menu"><summary aria-label="Open navigation"><span /><span /><span /></summary><nav aria-label="Mobile navigation"><a href="#home">Home</a><a href="#services">Services</a><a href="#how-it-works">How it works</a><a href="#about">About us</a><Link href="/login">Log in</Link><Link href="/register">Sign up <ArrowUpRight size={15} /></Link></nav></details>
    </div></header>

    <section className="hero section-shell" id="home"><div className="hero-copy">
      <Eyebrow>A better way to get things done</Eyebrow><h1>Good help makes<br />a house feel <em>like home.</em></h1>
      <p className="hero-text">From everyday fixes to the big to-do list, find the right local professional to make home feel a little more like yours.</p>
      <div className="hero-actions"><a href="#services" className="button">Find a professional <ArrowRight size={17} /></a><Link href="/register" className="button button-outline">Become an expert <ArrowUpRight size={16} /></Link></div>
      <div className="hero-note"><span className="note-icon"><Check size={14} /></span>Your home. Your plans. The right help.</div>
    </div><div className="hero-visual"><Photo id="photo-1600607687939-ce8a6c25118c" alt="Warm, sunlit modern home interior" className="hero-photo" /><div className="hero-photo-tint" /><div className="hero-caption"><span className="caption-spark"><Sparkles size={16} /></span><span><b>Make room for living.</b><small>We’ll help with the rest.</small></span></div><div className="hero-side-note">CARE FOR YOUR HOME, MADE SIMPLE</div><div className="hero-index"><b>01</b> / 03</div></div><a href="#services" className="scroll-cue" aria-label="Scroll to services"><ArrowDown size={16} /></a></section>

    <section className="services-section section-shell" id="services"><div className="section-heading"><div><Eyebrow>A little help goes a long way</Eyebrow><h2>What can we help<br className="desktop-break" /> you <em>take care of?</em></h2></div><p>Whatever your home needs today, start with the kind of help you’re looking for.</p></div>
      <div className="service-grid">{services.map((service, i) => { const Icon = service.icon; return <a className="service-card" href="#join" key={service.name}><Photo id={service.photo} alt={`${service.name} service`} className="service-photo" /><div className="service-overlay" /><span className="service-number">0{i + 1}</span><span className="service-icon"><Icon size={19} strokeWidth={1.8} /></span><div className="service-info"><span>{service.note}</span><h3>{service.name}</h3></div><span className="service-arrow"><ArrowUpRight size={17} /></span></a>; })}</div><a href="#join" className="text-link">Explore all services <ArrowRight size={16} /></a>
    </section>

    <section className="process-section" id="how-it-works"><div className="process-inner section-shell"><div className="process-intro"><Eyebrow light>It starts with one small step</Eyebrow><h2>Getting help<br />should feel <em>easy.</em></h2><p>Good things happen when the right people find each other. Here’s how KaamHub gets you there.</p><a href="#services" className="button button-cream">Get started <ArrowRight size={17} /></a><span className="process-decoration">K.</span></div><div className="step-list">{steps.map(([number, title, text]) => <article className="step" key={number}><span className="step-number">{number}</span><div><h3>{title}</h3><p>{text}</p></div><ChevronRight className="step-chevron" size={18} /></article>)}</div></div></section>

    <section className="about-section section-shell" id="about"><div className="about-visual"><Photo id="photo-1600210492486-724fe5c67fb0" alt="Comfortable living room ready to be enjoyed" className="about-photo" /><div className="about-stamp"><span>HOME,</span><span>TAKEN</span><span>CARE OF <i>✳</i></span></div><div className="about-photo-label">THE GOOD FEELING OF GETTING IT DONE</div></div><div className="about-copy"><Eyebrow>A little more peace of mind</Eyebrow><h2>More time for<br />the <em>good stuff.</em></h2><p className="about-lead">Home takes care. Finding the right person to help shouldn’t take all day.</p><p className="about-body">KaamHub brings people and home professionals together in one straightforward place. Describe what you need, find a fit, and get back to the things that make your place feel like yours.</p><div className="benefit-list">{benefits.map(([Icon, title, text]) => <div className="benefit" key={title as string}><span className="benefit-icon"><Icon size={18} /></span><div><h3>{title as string}</h3><p>{text as string}</p></div></div>)}</div></div></section>

    <section className="people-section section-shell"><div className="people-top"><div><Eyebrow>The people behind the work</Eyebrow><h2>Good work starts<br />with <em>good people.</em></h2></div><p>We’re building a place where great local professionals and the people who need them can find each other.</p></div><div className="people-empty"><span className="empty-mark"><Star size={22} /></span><div><h3>Our community is just getting started.</h3><p>There aren’t any featured professionals to show just yet. Check back as KaamHub grows in your area.</p></div><span className="empty-status"><i />Growing locally</span></div></section>

    <section className="join-section section-shell" id="join"><div className="join-card"><div className="join-art"><Photo id="photo-1600566753086-00f18fb6b3ea" alt="Warm details in a thoughtfully cared-for home" className="join-photo" /><div className="join-art-wash" /><span>MAKE YOUR<br />NEXT MOVE<br /><em>FEEL EASY.</em></span></div><div className="join-content"><Eyebrow>A good place to begin</Eyebrow><h2>Let’s make home<br />feel <em>more like home.</em></h2><p>Whether you have a job to get done or a skill to share, there’s a place for you here.</p><div className="join-buttons"><a href="#services" className="button">Find a professional <ArrowRight size={17} /></a><Link href="/register" className="join-text-link">I’m a home professional <ArrowUpRight size={16} /></Link></div><div className="account-note" id="account-access"><span className="note-icon"><Check size={14} /></span>Ready to start? <Link href="/register">Create an account</Link> or <Link href="/login">log in</Link>.</div></div></div></section>

    <footer className="footer section-shell"><div className="footer-main"><div className="footer-brand"><Link href="#home" className="brand brand-footer"><Brand /></Link><p>Good help for the place<br />you call home.</p></div><div className="footer-col"><h3>Explore</h3><a href="#services">Services</a><a href="#how-it-works">How it works</a><a href="#about">About KaamHub</a></div><div className="footer-col"><h3>Join us</h3><Link href="/register">Find a professional</Link><Link href="/register">Become an expert</Link><Link href="/login">Account access</Link></div><div className="footer-aside"><span>MADE FOR EVERYDAY LIFE</span><p>A little less to worry about.<br />A little more time for you.</p><a href="#home">Back to top <ArrowUpRight size={15} /></a></div></div><div className="footer-bottom"><span>© 2026 KaamHub. Made for the everyday.</span><span>Thoughtful help, closer to home.</span></div></footer>
  </main>;
}