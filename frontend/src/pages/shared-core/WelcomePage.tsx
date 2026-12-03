import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Home,
  KeyRound,
  Users,
  Wrench,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { WELCOME_CHOICES, WELCOME_MEMBER_CHOICES } from '../../app/welcomeNavigation';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] focus-visible:ring-offset-2';
const choiceLink = `inline-flex items-center justify-center gap-2 rounded-xl border border-[#D7E4D9] bg-white px-4 py-3 text-sm font-bold text-[#234B3A] transition hover:border-[#8FAF9A] hover:bg-[#F8FAF8] ${focusRing}`;

const welcomeDetails = {
  owner: {
    description: 'Create a shared home or building workspace and get your community started.',
    context: 'For the person setting up and owning a Nestora workspace.',
    icon: Home,
  },
  join: {
    description: 'Choose the kind of community you want to join: a shared home or a building.',
    context: 'Continue to the member journey that fits your space.',
    icon: Users,
  },
  provider: {
    description: 'Create a provider account to offer services to eligible Nestora workspaces.',
    context: 'For service providers who work with shared spaces.',
    icon: Wrench,
  },
  login: {
    description: 'Sign in to your existing Nestora account, whatever your account type.',
    context: 'One unified login for every account type.',
    icon: KeyRound,
  },
} as const;

export const WelcomePage: React.FC = () => {
  const [showJoinChoices, setShowJoinChoices] = useState(false);

  return (
    <main className="min-h-screen bg-[#F3F5F2] px-4 py-8 text-[#202B25] sm:px-6 sm:py-12 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-9 flex flex-col items-center text-center sm:mb-12">
          <Link to="/" aria-label="Nestora home" className={`inline-flex items-center gap-2.5 rounded-xl ${focusRing}`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#234B3A] text-xl font-black text-white shadow-sm">N</span>
            <span className="text-xl font-extrabold tracking-[-.04em]">NESTORA</span>
          </Link>
          <p className="mt-8 text-xs font-extrabold uppercase tracking-[.16em] text-[#78847C]">One platform. Better shared living.</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">Welcome to Nestora</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#78847C] sm:text-base sm:leading-7">Choose the path that fits how you want to use Nestora. Your choice guides navigation only; workspace access and permissions are determined separately.</p>
        </header>

        <section aria-labelledby="journey-heading">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 id="journey-heading" className="text-lg font-bold tracking-tight sm:text-xl">How would you like to get started?</h2>
              <p className="mt-1 text-sm text-[#78847C]">Select one of the options below.</p>
            </div>
            <span className="hidden rounded-full border border-[#E3EAE4] bg-white px-3 py-1.5 text-xs font-semibold text-[#78847C] sm:inline-flex">Choose a journey</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
            {WELCOME_CHOICES.map((choice) => {
              const detail = welcomeDetails[choice.id];
              const Icon = detail.icon;
              return (
                <Card key={choice.id} padding="lg" className="flex h-full flex-col rounded-2xl bg-white shadow-sm shadow-[#234B3A]/5 transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-start justify-between gap-4">
                    <span className="inline-flex rounded-xl bg-[#E7EFE8] p-3 text-[#234B3A]"><Icon aria-hidden="true" className="h-5 w-5" /></span>
                    <span className="rounded-full border border-[#E3EAE4] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#78847C]">{choice.id === 'login' ? 'Returning' : choice.id === 'join' ? 'Member' : 'Get started'}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-extrabold tracking-tight sm:text-xl">{choice.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#657168]">{detail.description}</p>
                  <p className="mt-3 text-xs leading-5 text-[#78847C]">{detail.context}</p>
                  <div className="mt-6">
                    {choice.id === 'join' ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-between border-[#D7E4D9] text-[#234B3A]"
                        icon={<ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${showJoinChoices ? 'rotate-180' : ''}`} />}
                        iconPosition="right"
                        aria-expanded={showJoinChoices}
                        aria-controls="member-journey-options"
                        onClick={() => setShowJoinChoices((open) => !open)}
                      >
                        Choose Living or Buildings
                      </Button>
                    ) : (
                      <Link to={choice.destination!} className={`${choiceLink} w-full`}>
                        {choice.id === 'login' ? 'Go to login' : 'Continue'}
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {showJoinChoices && (
            <section id="member-journey-options" aria-labelledby="member-journey-heading" className="mt-5 rounded-2xl border border-[#D7E4D9] bg-[#E7EFE8] p-5 sm:p-6">
              <div className="mb-4">
                <h2 id="member-journey-heading" className="font-extrabold">Choose a workspace type</h2>
                <p className="mt-1 text-sm leading-6 text-[#657168]">Select the member journey for the space you want to join.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {WELCOME_MEMBER_CHOICES.map((memberChoice) => {
                  const Icon = memberChoice.id === 'living' ? Home : Building2;
                  const supportingText = memberChoice.id === 'living' ? 'Join a shared home community.' : 'Join a residence or building community.';
                  return (
                    <Link key={memberChoice.id} to={memberChoice.destination} className={`${choiceLink} justify-start gap-3 p-4 text-left`}>
                      <span className="inline-flex rounded-lg bg-[#E7EFE8] p-2 text-[#234B3A]"><Icon aria-hidden="true" className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">
                        <strong className="block text-sm">{memberChoice.title}</strong>
                        <span className="mt-0.5 block text-xs font-medium leading-5 text-[#78847C]">{supportingText}</span>
                      </span>
                      <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#6F987D]" />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </section>

        <footer className="mt-8 border-t border-[#E3EAE4] pt-5 text-center sm:mt-10">
          <p className="text-xs text-[#78847C]">Have an invitation? Continue using the invitation link you received.</p>
        </footer>
      </div>
    </main>
  );
};
