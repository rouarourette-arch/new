import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, CheckCircle2, RefreshCw } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { providerService, PROVIDER_SERVICE_CATEGORIES, type ProviderProfile, type ProviderProfileInput, type ProviderServiceCategory } from '../../services/providerService';
import { validateProviderProfile, type ProviderProfileErrors } from '../../services/providerValidation';

const emptyForm: ProviderProfileInput = { displayName: '', companyName: '', contactName: '', phone: '', serviceCategories: [], description: '' };

export const ProviderSetupPage: React.FC = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [form, setForm] = useState<ProviderProfileInput>(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errors, setErrors] = useState<ProviderProfileErrors>({});
  const [saved, setSaved] = useState(false);

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const loaded = await providerService.getProfile();
      setProfile(loaded);
      setForm(loaded ? {
        displayName: loaded.displayName,
        companyName: loaded.companyName ?? '',
        contactName: loaded.contactName,
        phone: loaded.phone,
        serviceCategories: loaded.serviceCategories,
        description: loaded.description ?? '',
      } : emptyForm);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Provider profile could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void loadProfile(); }, [loadProfile]);

  const setField = <K extends keyof ProviderProfileInput>(key: K, value: ProviderProfileInput[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const toggleCategory = (category: ProviderServiceCategory) => {
    const next = form.serviceCategories.includes(category)
      ? form.serviceCategories.filter((item) => item !== category)
      : [...form.serviceCategories, category];
    setField('serviceCategories', next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = validateProviderProfile(form);
    setErrors(nextErrors);
    setSubmitError(null);
    setSaved(false);
    if (Object.keys(nextErrors).length) return;
    setIsSaving(true);
    const payload: ProviderProfileInput = {
      displayName: form.displayName.trim(),
      ...(form.companyName?.trim() ? { companyName: form.companyName.trim() } : {}),
      contactName: form.contactName.trim(),
      phone: form.phone.trim(),
      serviceCategories: form.serviceCategories,
      ...(form.description?.trim() ? { description: form.description.trim() } : {}),
    };
    try {
      const updated = profile
        ? await providerService.updateProfile(payload)
        : await providerService.createProfile(payload);
      setProfile(updated);
      setSaved(true);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Provider profile could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link to="/app/provider" className="inline-flex items-center gap-2 text-sm font-semibold text-[#234B3A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:text-[#8FAF9A]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Provider workspace
      </Link>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E7EFE8] text-[#234B3A] dark:bg-[#354A3D] dark:text-[#B1C9B6]"><BriefcaseBusiness className="h-5 w-5" aria-hidden="true" /></span><Badge variant="accent">Provider profile</Badge></div>
        <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0] sm:text-3xl">{profile ? 'Manage your provider profile' : 'Set up your provider profile'}</h1>
        <p className="max-w-2xl text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">Share your business contact details and the service categories you offer. This profile does not create workspace membership or grant access.</p>
      </header>

      {isLoading ? <Card><p role="status" className="py-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading provider profile…</p></Card> : loadError ? <Card className="space-y-3"><p role="alert" className="text-sm text-red-700 dark:text-red-300">{loadError}</p><Button variant="outline" onClick={() => void loadProfile()} icon={<RefreshCw className="h-4 w-4" />}>Retry</Button></Card> : (
        <Card padding="lg">
          <form onSubmit={(event) => void submit(event)} noValidate className="space-y-6">
            {submitError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">{submitError}</p>}
            {saved && <p role="status" className="flex items-center gap-2 rounded-xl border border-[#CFE0D1] bg-[#E7EFE8] p-3 text-sm text-[#234B3A] dark:border-[#466452] dark:bg-[#26372E] dark:text-[#B1C9B6]"><CheckCircle2 className="h-4 w-4" />Provider profile saved.</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Display name" value={form.displayName} maxLength={100} required error={errors.displayName} onChange={(event) => setField('displayName', event.target.value)} />
              <Input label="Company name (optional)" value={form.companyName ?? ''} maxLength={100} error={errors.companyName} onChange={(event) => setField('companyName', event.target.value)} />
              <Input label="Contact name" value={form.contactName} maxLength={100} required error={errors.contactName} onChange={(event) => setField('contactName', event.target.value)} />
              <Input label="Phone" type="tel" value={form.phone} maxLength={40} required error={errors.phone} onChange={(event) => setField('phone', event.target.value)} />
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Service categories</legend>
              <p className="mb-3 text-xs text-[#78847C] dark:text-[#B1BDB4]">Choose at least one category you provide.</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {PROVIDER_SERVICE_CATEGORIES.map((category) => <label key={category} className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E3EAE4] p-3 text-sm text-[#202B25] transition-colors hover:bg-[#F3F5F2] focus-within:ring-2 focus-within:ring-[#234B3A] dark:border-[#354A3D] dark:text-[#F1F4F0] dark:hover:bg-[#1D2A23]">
                  <input type="checkbox" checked={form.serviceCategories.includes(category)} onChange={() => toggleCategory(category)} className="h-4 w-4 accent-[#234B3A]" />
                  {category.replace(/_/g, ' ').toLowerCase().replace(/^./, (char) => char.toUpperCase())}
                </label>)}
              </div>
              {errors.serviceCategories && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{errors.serviceCategories}</p>}
            </fieldset>
            <div>
              <label htmlFor="provider-description" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Description (optional)</label>
              <textarea id="provider-description" value={form.description ?? ''} maxLength={1000} rows={4} onChange={(event) => setField('description', event.target.value)} className="w-full rounded-xl border border-[#E3EAE4] bg-white px-3.5 py-2.5 text-sm text-[#202B25] outline-none transition focus:border-[#234B3A] focus:ring-2 focus:ring-[#234B3A]/15 dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]" aria-describedby={errors.description ? 'provider-description-error' : undefined} />
              {errors.description && <p id="provider-description-error" role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{errors.description}</p>}
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-[#E3EAE4] pt-5 dark:border-[#354A3D] sm:flex-row sm:justify-between">
              <Button type="button" variant="outline" onClick={() => navigate('/app/provider')}>Provider workspace</Button>
              <Button type="submit" disabled={isSaving} isLoading={isSaving}>{profile ? 'Save profile' : 'Create provider profile'}</Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
};
