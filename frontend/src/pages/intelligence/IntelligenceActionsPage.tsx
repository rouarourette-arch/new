import React from 'react';
import { AlertCircle, Sparkles } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { useData } from '../../contexts/DataContext';

export const IntelligenceActionsPage: React.FC = () => {
  const { activeWorkspace } = useData();
  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2 text-[#234B3A] dark:text-[#8FAF9A]"><Sparkles className="h-5 w-5"/><span className="text-xs font-bold uppercase tracking-wider">Nestora Intelligence</span></div>
        <h1 className="mt-2 text-2xl font-bold text-[#202B25] dark:text-[#F1F4F0]">Action review</h1>
        <p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">{activeWorkspace?.name}</p>
      </header>
      <Card className="flex items-start gap-3 border border-[#E3EAE4] p-5 dark:border-[#354A3D]">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#9B6937]"/>
        <div><h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">Action proposals unavailable</h2><p className="mt-1 text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">The backend does not currently provide an API to load, approve, reject, or persist intelligence action proposals. No simulated actions are shown here.</p></div>
      </Card>
    </div>
  );
};
