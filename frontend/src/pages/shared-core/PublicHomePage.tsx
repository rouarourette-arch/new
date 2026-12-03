import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Home,
  Menu,
  MessageCircle,
  Users,
  X,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PUBLIC_HOME_PATH, PUBLIC_LOGIN_PATH, PUBLIC_ONBOARDING_PATH } from '../../app/publicNavigation';

const sectionLinks = [
  { label: 'Living', href: '#living' },
  { label: 'Buildings', href: '#buildings' },
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
];

const featureCards = [
  {
    icon: CircleDollarSign,
    title: 'Shared costs, clearly organized',
    text: 'Keep expenses, bills, and contributions easy to follow across the spaces you share.',
  },
  {
    icon: ClipboardCheck,
    title: 'Everyday tasks in one place',
    text: 'Coordinate responsibilities and maintenance without losing track of what needs attention.',
  },
  {
    icon: MessageCircle,
    title: 'A more connected community',
    text: 'Bring people, updates, and practical decisions together around your shared space.',
  },
];

const steps = [
  { number: '01', title: 'Choose your space', text: 'Start with a shared home or a building community.' },
  { number: '02', title: 'Bring people together', text: 'Connect the residents and people who share it.' },
  { number: '03', title: 'Make the day-to-day easier', text: 'Keep plans, responsibilities, and updates organized.' },
];

const linkClass = 'rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#234B3A] focus-visible:ring-offset-2';
const primaryLinkClass = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#234B3A] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1b3a2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] focus-visible:ring-offset-2';

const Brand: React.FC<{ inverse?: boolean }> = ({ inverse = false }) => (
  <Link to={PUBLIC_HOME_PATH} aria-label="Nestora home" className={`inline-flex items-center gap-2.5 ${linkClass}`}>
    <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-xl font-black shadow-sm ${inverse ? 'bg-white text-[#234B3A]' : 'bg-[#234B3A] text-white'}`}>N</span>
    <span className={`text-xl font-extrabold tracking-[-.04em] ${inverse ? 'text-white' : 'text-[#202B25]'}`}>NESTORA</span>
  </Link>
);

export const PublicHomePage: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <main className="min-h-screen overflow-hidden bg-[#F3F5F2] text-[#202B25]">
      <header className="sticky top-0 z-30 border-b border-[#E3EAE4] bg-white/95 backdrop-blur">
        <nav aria-label="Main navigation" className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
          <Brand />
          <div className="hidden items-center gap-8 md:flex">
            {sectionLinks.map(({ label, href }) => (
              <a key={href} href={href} className={`${linkClass} text-sm font-semibold text-[#657168] hover:text-[#234B3A]`}>{label}</a>
            ))}
          </div>
          <div className="hidden items-center gap-2 md:flex">
            <Link to={PUBLIC_LOGIN_PATH} className={`${linkClass} px-3 py-2 text-sm font-bold text-[#234B3A] hover:bg-[#E7EFE8]`}>Log in</Link>
            <Link to={PUBLIC_ONBOARDING_PATH} className={primaryLinkClass}>Get started <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
          </div>
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#234B3A] outline-none hover:bg-[#E7EFE8] focus-visible:ring-2 focus-visible:ring-[#234B3A] md:hidden"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </nav>
        {mobileMenuOpen && (
          <div id="mobile-navigation" className="border-t border-[#E3EAE4] bg-white px-5 py-4 md:hidden">
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
              {sectionLinks.map(({ label, href }) => (
                <a key={href} href={href} onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold text-[#526158] hover:bg-[#F3F5F2]">{label}</a>
              ))}
              <div className="mt-2 flex gap-3 border-t border-[#E3EAE4] pt-4">
                <Link to={PUBLIC_LOGIN_PATH} className="flex-1 rounded-xl border border-[#E3EAE4] px-4 py-3 text-center text-sm font-bold text-[#234B3A]">Log in</Link>
                <Link to={PUBLIC_ONBOARDING_PATH} className={`${primaryLinkClass} flex-1`}>Get started <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <section aria-labelledby="hero-title" className="relative bg-[#234B3A] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-36 h-[34rem] w-[34rem] rounded-full border border-white/[.09]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-[26rem] w-[26rem] rounded-full border border-white/[.09]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 sm:py-24 md:grid-cols-[1.08fr_.92fr] md:py-28 lg:gap-20 lg:px-10 lg:py-32">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[.08] px-4 py-2 text-xs font-bold uppercase tracking-[.14em] text-[#DCE8DE]">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#D9A66F]" />
              A home for shared spaces
            </p>
            <h1 id="hero-title" className="mt-7 text-[2.65rem] font-extrabold leading-[1.08] tracking-[-.045em] sm:text-6xl lg:text-[4.5rem]">
              One platform.<br />Better shared <span className="text-[#A9C5AF]">living.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">
              Nestora brings the people and practical details of shared homes and buildings together, so everyday coordination feels clearer.
            </p>
            <div className="mt-9 flex flex-col gap-3 min-[420px]:flex-row">
              <Link to={PUBLIC_ONBOARDING_PATH} className="inline-flex">
                <Button size="lg" variant="accent" icon={<ArrowRight className="h-4 w-4" />} iconPosition="right">Get started with Nestora</Button>
              </Link>
              <a href="#how-it-works" className="inline-flex">
                <Button size="lg" variant="outline" className="w-full border-white/30 text-white hover:bg-white/10 focus:ring-white">See how it works</Button>
              </a>
            </div>
            <a href="#living" className="mt-12 inline-flex items-center gap-2 text-xs font-semibold text-white/65 hover:text-white">
              Explore the Nestora spaces <ArrowDown aria-hidden="true" className="h-3.5 w-3.5" />
            </a>
          </div>

          <div aria-label="Nestora brings shared homes and buildings together" className="relative mx-auto w-full max-w-[34rem] py-4">
            <div aria-hidden="true" className="absolute inset-x-10 inset-y-5 rounded-[2.5rem] bg-[#8FAF9A]/20 blur-2xl" />
            <div className="relative rounded-[2rem] border border-white/20 bg-white/[.08] p-4 shadow-2xl backdrop-blur-sm sm:p-6">
              <div className="rounded-[1.5rem] border border-[#E3EAE4] bg-[#F3F5F2] p-5 text-[#202B25] sm:p-7">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[.15em] text-[#78847C]">One connected platform</p>
                    <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Made for spaces<br className="hidden sm:block" /> we share.</h2>
                  </div>
                  <span className="rounded-2xl bg-[#E7EFE8] p-3 text-[#234B3A]"><Users aria-hidden="true" className="h-6 w-6" /></span>
                </div>
                <div className="my-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-4">
                  <div className="rounded-2xl border border-[#E3EAE4] bg-white p-4 sm:p-5">
                    <span className="inline-flex rounded-xl bg-[#E7EFE8] p-2.5 text-[#234B3A]"><Home aria-hidden="true" className="h-5 w-5" /></span>
                    <h3 className="mt-4 font-bold">Living</h3>
                    <p className="mt-1 text-xs leading-5 text-[#78847C]">Shared homes, everyday life</p>
                  </div>
                  <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#234B3A] text-white"><ChevronRight className="h-4 w-4" /></span>
                  <div className="rounded-2xl border border-[#D7E4D9] bg-[#E7EFE8] p-4 sm:p-5">
                    <span className="inline-flex rounded-xl bg-white p-2.5 text-[#234B3A]"><Building2 aria-hidden="true" className="h-5 w-5" /></span>
                    <h3 className="mt-4 font-bold">Buildings</h3>
                    <p className="mt-1 text-xs leading-5 text-[#78847C]">Residences, community life</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-white px-4 py-3 text-sm text-[#526158]">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E7EFE8] text-[#234B3A]"><Check aria-hidden="true" className="h-4 w-4" /></span>
                  <span>People and practical details, together</span>
                </div>
              </div>
              <p className="px-2 pt-4 text-center text-xs font-medium tracking-wide text-white/65">A clearer way to care for shared spaces</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-10" aria-label="Nestora products">
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#78847C]">Two ways to share better</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">One platform for the places we call home.</h2>
        </div>
        <div className="grid gap-5 md:grid-cols-2 md:gap-6">
          <article id="living" className="group rounded-[1.75rem] border border-[#E3EAE4] bg-white p-7 shadow-sm shadow-[#234B3A]/5 transition hover:-translate-y-1 hover:shadow-lg sm:p-9">
            <div className="flex items-start justify-between gap-4">
              <span className="inline-flex rounded-2xl bg-[#E7EFE8] p-3.5 text-[#234B3A]"><Home aria-hidden="true" className="h-6 w-6" /></span>
              <span className="rounded-full border border-[#E3EAE4] px-3 py-1 text-xs font-semibold text-[#78847C]">Shared homes</span>
            </div>
            <p className="mt-8 text-xs font-bold uppercase tracking-[.15em] text-[#78847C]">For the way you live</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">Nestora Living</h2>
            <p className="mt-4 max-w-lg text-sm leading-7 text-[#657168] sm:text-base">Make it easier for roommates and households to coordinate shared expenses, tasks, bills, and plans.</p>
            <ul className="mt-6 grid gap-2 text-sm text-[#526158] sm:grid-cols-2">
              {['Expenses and bills', 'Tasks and routines', 'Household coordination', 'Shared plans'].map((item) => <li key={item} className="flex items-center gap-2"><Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#6F987D]" />{item}</li>)}
            </ul>
            <Link to={PUBLIC_ONBOARDING_PATH} className={`mt-8 inline-flex items-center gap-2 text-sm font-bold text-[#234B3A] group-hover:gap-3 ${linkClass}`}>Explore shared living <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
          </article>
          <article id="buildings" className="group rounded-[1.75rem] border border-[#D7E4D9] bg-[#E7EFE8] p-7 shadow-sm shadow-[#234B3A]/5 transition hover:-translate-y-1 hover:shadow-lg sm:p-9">
            <div className="flex items-start justify-between gap-4">
              <span className="inline-flex rounded-2xl bg-white p-3.5 text-[#234B3A]"><Building2 aria-hidden="true" className="h-6 w-6" /></span>
              <span className="rounded-full border border-[#C8D9CB] bg-white/60 px-3 py-1 text-xs font-semibold text-[#526158]">Building communities</span>
            </div>
            <p className="mt-8 text-xs font-bold uppercase tracking-[.15em] text-[#78847C]">For the places we share</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">Nestora Buildings</h2>
            <p className="mt-4 max-w-lg text-sm leading-7 text-[#657168] sm:text-base">Give residents and building teams a clearer way to coordinate units, contributions, maintenance, and community updates.</p>
            <ul className="mt-6 grid gap-2 text-sm text-[#526158] sm:grid-cols-2">
              {['Residents and units', 'Contributions', 'Maintenance requests', 'Building updates'].map((item) => <li key={item} className="flex items-center gap-2"><Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#6F987D]" />{item}</li>)}
            </ul>
            <Link to={PUBLIC_ONBOARDING_PATH} className={`mt-8 inline-flex items-center gap-2 text-sm font-bold text-[#234B3A] group-hover:gap-3 ${linkClass}`}>Explore building management <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
          </article>
        </div>
      </section>

      <section id="features" className="scroll-mt-24 border-y border-[#E3EAE4] bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#78847C]">Shared space, thoughtfully organized</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">The everyday details work better together.</h2>
            <p className="mt-4 leading-7 text-[#657168]">A more considered place for the plans, responsibilities, and conversations that make a community.</p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3 md:gap-5">
            {featureCards.map(({ icon: Icon, title, text }, index) => (
              <article key={title} className="rounded-2xl border border-[#E3EAE4] bg-[#F8FAF8] p-6 sm:p-7">
                <div className="flex items-center justify-between">
                  <span className="inline-flex rounded-xl bg-[#E7EFE8] p-3 text-[#234B3A]"><Icon aria-hidden="true" className="h-5 w-5" /></span>
                  <span className="text-xs font-bold tracking-[.12em] text-[#A4B4A8]">0{index + 1}</span>
                </div>
                <h3 className="mt-6 text-lg font-bold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#78847C]">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-24 mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-10">
        <div className="grid gap-12 md:grid-cols-[.85fr_1.15fr] md:items-center lg:gap-20">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#78847C]">How Nestora works</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">A shared space, made simpler.</h2>
            <p className="mt-5 max-w-lg leading-7 text-[#657168]">Start with the place you share. Bring the right people together and keep everyday details close at hand.</p>
            <Link to={PUBLIC_ONBOARDING_PATH} className={`${primaryLinkClass} mt-7`}>Find your Nestora path <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
          </div>
          <ol className="relative space-y-3 before:absolute before:bottom-10 before:left-[1.35rem] before:top-10 before:w-px before:bg-[#D7E4D9]">
            {steps.map(({ number, title, text }) => (
              <li key={number} className="relative flex gap-5 rounded-2xl border border-[#E3EAE4] bg-white p-5 sm:gap-6 sm:p-6">
                <span className="z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D7E4D9] bg-[#E7EFE8] text-xs font-extrabold text-[#234B3A]">{number}</span>
                <div><h3 className="font-bold">{title}</h3><p className="mt-1 text-sm leading-6 text-[#78847C]">{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="px-5 pb-20 sm:px-8 sm:pb-24 lg:px-10">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#234B3A] px-6 py-12 text-center text-white sm:px-12 sm:py-16">
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-32 h-72 w-72 rounded-full border border-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-1 -top-20 h-48 w-48 rounded-full border border-white/10" />
          <div className="relative mx-auto max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-[#DCE8DE]">One platform. Better shared living.</p>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Make room for better shared spaces.</h2>
            <p className="mx-auto mt-4 max-w-xl leading-7 text-white/75">Whether it’s a home or a building, start bringing the everyday details together.</p>
            <Link to={PUBLIC_ONBOARDING_PATH} className="mt-8 inline-flex"><Button variant="accent" size="lg" icon={<ArrowRight className="h-4 w-4" />} iconPosition="right">Get started</Button></Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#E3EAE4] bg-white">
        <div className="mx-auto max-w-7xl px-5 py-9 sm:px-8 lg:px-10">
          <div className="grid gap-8 sm:grid-cols-2 sm:items-start lg:grid-cols-[1.2fr_.8fr_.8fr]">
            <div>
              <Brand />
              <p className="mt-3 max-w-xs text-sm leading-6 text-[#78847C]">One platform. Better shared living.</p>
            </div>
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-[.13em] text-[#78847C]">Explore</h2>
              <div className="mt-3 flex flex-col items-start gap-2.5 text-sm font-semibold text-[#526158]">
                {sectionLinks.slice(0, 3).map(({ label, href }) => <a key={href} href={href} className={`${linkClass} hover:text-[#234B3A]`}>{label}</a>)}
              </div>
            </div>
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-[.13em] text-[#78847C]">Your account</h2>
              <div className="mt-3 flex flex-col items-start gap-2.5 text-sm font-semibold text-[#526158]">
                <Link to={PUBLIC_LOGIN_PATH} className={`${linkClass} hover:text-[#234B3A]`}>Log in</Link>
                <Link to={PUBLIC_ONBOARDING_PATH} className={`${linkClass} hover:text-[#234B3A]`}>Get started</Link>
              </div>
            </div>
          </div>
          <div className="mt-8 flex flex-col gap-2 border-t border-[#E3EAE4] pt-5 text-xs text-[#78847C] sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} Nestora</p>
            <p>One platform. Better shared living.</p>
          </div>
        </div>
      </footer>
    </main>
  );
};
