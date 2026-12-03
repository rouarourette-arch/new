import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Building2, Home, Layers, MapPin } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { useAuth } from '../../contexts/AuthContext';
import { WorkspaceType } from '../../types';
import { getWorkspaceDashboardPath } from '../../services/workspaceCreationFlow';
import { runWorkspaceCreationOnce, validateWorkspaceCreation } from '../../services/workspaceCreationValidation';

export const CreateWorkspacePage: React.FC = () => {
  const { createWorkspace, workspaces } = useData();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const submissionPending = useRef(false);
  const [type, setType] = useState<WorkspaceType>('LIVING');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [floors, setFloors] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const canCreateWorkspace = currentUser?.isPlatformAdmin === true || currentUser?.onboardingJourney === 'OWNER' || workspaces.some((workspace) => String(workspace.role) === 'OWNER' || workspace.role === 'WORKSPACE_OWNER' || workspace.permissions?.includes('workspace:create') === true);

  if (!canCreateWorkspace) return <div className="mx-auto max-w-xl rounded-2xl border border-[#E3EAE4] bg-white p-6 text-center shadow-sm dark:border-[#354A3D] dark:bg-[#26372E]"><h1 className="text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">Workspace creation is unavailable</h1><p className="mt-2 text-sm text-[#78847C] dark:text-[#B1BDB4]">This account does not have workspace creation access.</p><Button className="mt-4" onClick={() => navigate(currentUser?.onboardingJourney === 'LIVING_MEMBER' ? '/app/living/discovery' : currentUser?.onboardingJourney === 'BUILDINGS_MEMBER' ? '/app/buildings/discovery' : '/app')}>Continue</Button></div>;

  const handleTypeChange = (next: WorkspaceType) => {
    setType(next);
    setError('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const floorCount = Number(floors);
    const validationError = validateWorkspaceCreation({ type, name, description, address, city, floors });
    if (validationError) {
      setError(validationError);
      return;
    }

    await runWorkspaceCreationOnce(submissionPending, async () => {
      setIsSubmitting(true);
      try {
        const workspace = await createWorkspace({
          name: name.trim(),
          type,
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(type === 'BUILDING' ? { address: address.trim(), city: city.trim(), numberOfFloors: floorCount } : {}),
        });
        navigate(getWorkspaceDashboardPath(workspace), { replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Workspace creation failed. Please try again.');
      } finally {
        setIsSubmitting(false);
      }
    });
  };

  return <div className="mx-auto w-full max-w-2xl space-y-6">
    <header><p className="text-xs font-bold uppercase tracking-[.15em] text-[#78847C] dark:text-[#B1BDB4]">Workspace setup</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Create a workspace</h1><p className="mt-2 text-sm text-[#78847C] dark:text-[#B1BDB4]">Choose the kind of shared space you manage, then add its details.</p></header>
    <Card className="space-y-6 border border-[#E3EAE4] p-5 shadow-sm dark:border-[#354A3D] sm:p-8">
      <div><label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Workspace type</label><div className="grid grid-cols-2 gap-3">
        {([{ id: 'LIVING', title: 'Nestora Living', sub: 'Shared home', Icon: Home }, { id: 'BUILDING', title: 'Nestora Buildings', sub: 'Building community', Icon: Building2 }] as const).map(({id,title,sub,Icon}) => <button key={id} type="button" onClick={() => handleTypeChange(id)} aria-pressed={type === id} className={`rounded-2xl border p-4 text-left transition focus:outline-none focus:ring-2 focus:ring-[#234B3A]/30 ${type === id ? 'border-[#234B3A] bg-[#E7EFE8] dark:border-[#8FAF9A] dark:bg-[#354A3D]' : 'border-[#E3EAE4] bg-white hover:border-[#8FAF9A] dark:border-[#354A3D] dark:bg-[#26372E]'}`}><Icon className="h-5 w-5 text-[#234B3A] dark:text-[#8FAF9A]"/><span className="mt-3 block text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{title}</span><span className="mt-1 block text-xs text-[#78847C] dark:text-[#B1BDB4]">{sub}</span></button>)}
      </div></div>
      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0"/>{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label={type === 'LIVING' ? 'Household Name' : 'Building Name'} value={name} onChange={e => setName(e.target.value)} placeholder={type === 'LIVING' ? 'e.g. Maple House' : 'e.g. Résidence Les Palmiers'} minLength={2} maxLength={100} required/>
        {type === 'BUILDING' && <>
          <Input label="Street Address" value={address} onChange={e => setAddress(e.target.value)} placeholder="Street and number" leftIcon={<MapPin className="h-4 w-4"/>} maxLength={255} required/>
          <div className="grid gap-4 sm:grid-cols-2"><Input label="City" value={city} onChange={e => setCity(e.target.value)} placeholder="City" maxLength={100} required/><Input label="Number of Floors" type="number" min={1} step={1} value={floors} onChange={e => setFloors(e.target.value)} placeholder="e.g. 6" leftIcon={<Layers className="h-4 w-4"/>} required/></div>
        </>}
        <div><label htmlFor="workspace-description" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Description <span className="normal-case tracking-normal">(optional)</span></label><textarea id="workspace-description" value={description} onChange={e => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="A short description of this shared space" className="w-full resize-y rounded-xl border border-[#E3EAE4] bg-white px-3.5 py-2.5 text-sm text-[#202B25] outline-none focus:border-[#234B3A] focus:ring-2 focus:ring-[#234B3A]/15 dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]"/></div>
        <Button type="submit" className="w-full" isLoading={isSubmitting}>{isSubmitting ? 'Creating workspace…' : 'Create workspace'}</Button>
      </form>
    </Card>
  </div>;
};
