import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User as UserIcon,
  Mail,
  Shield,
  Palette,
  CheckCircle2,
  Save,
  Key,
  ShieldCheck,
  Building,
  RotateCcw,
  AlertCircle,
  Camera,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { useData } from '../../contexts/DataContext';

export const UserProfilePage: React.FC = () => {
  const { currentUser, updateCurrentUser, activeWorkspace } = useData();
  const navigate = useNavigate();

  const [name, setName] = useState(currentUser?.name);
  const [email, setEmail] = useState(currentUser?.email);
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatarUrl || '');
  const [emergencyName, setEmergencyName] = useState(currentUser?.emergencyContact?.name || '');
  const [emergencyRelation, setEmergencyRelation] = useState(currentUser?.emergencyContact?.relation || '');
  const [emergencyPhone, setEmergencyPhone] = useState(currentUser?.emergencyContact?.phone || '');

  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Synchronize local form inputs when currentUser updates
  useEffect(() => {
    setName(currentUser?.name);
    setEmail(currentUser?.email);
    setPhone(currentUser?.phone || '');
    setAvatarUrl(currentUser?.avatarUrl || '');
    setEmergencyName(currentUser?.emergencyContact?.name || '');
    setEmergencyRelation(currentUser?.emergencyContact?.relation || '');
    setEmergencyPhone(currentUser?.emergencyContact?.phone || '');
  }, [currentUser]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await updateCurrentUser({
        name,
        email,
        phone,
        avatarUrl,
        emergencyContact: { name: emergencyName, relation: emergencyRelation, phone: emergencyPhone },
      });
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3500);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.message || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhotoUpload = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setErrorMessage('Choose a PNG, JPEG, or WebP image up to 2 MB.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Photo conversion failed.')), 'image/jpeg', 0.82));
      if (blob.size > 60 * 1024) throw new Error('Photo could not be optimized below the profile upload limit.');
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAvatarUrl(reader.result);
          setErrorMessage(null);
        }
      };
      reader.onerror = () => setErrorMessage('The selected photo could not be read.');
      reader.readAsDataURL(blob);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The selected photo could not be processed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            User Profile & Account Settings
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Manage your personal profile and account settings
          </p>
        </div>
        {isSaved && (
          <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-4 h-4" />
            <span>Profile settings saved</span>
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 p-3 text-sm text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Card: Identity Overview */}
        <div className="space-y-6">
          <Card className="text-center space-y-4">
            <div className="relative inline-block">
              <div aria-label="Profile image unavailable" className="absolute inset-0 h-24 w-24 rounded-full border-4 border-[#E7EFE8] bg-[#F3F5F2] dark:border-[#354A3D] dark:bg-[#1D2A23]" />
              {currentUser?.avatarUrl ? (
                <img src={currentUser.avatarUrl} alt={currentUser.name} onError={(event) => { event.currentTarget.style.display = 'none'; }} className="relative w-24 h-24 rounded-full object-cover mx-auto border-4 border-[#E7EFE8] dark:border-[#354A3D] shadow-md" />
              ) : (
                <div aria-label="Profile image unavailable" className="w-24 h-24 rounded-full mx-auto border-4 border-[#E7EFE8] dark:border-[#354A3D] bg-[#F3F5F2] dark:bg-[#1D2A23]" />
              )}
            </div>

            <div>
              <h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">
                {currentUser?.name}
              </h2>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                {currentUser?.email}
              </p>
              <div className="flex justify-center gap-2 mt-2">
                <Badge variant="primary" size="sm">
                  {currentUser?.role?.replace(/_/g, ' ') ?? 'Workspace role unavailable'}
                </Badge>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E3EAE4] dark:border-[#354A3D] text-left space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#78847C] dark:text-[#B1BDB4]">
                <span>Active Workspace:</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {activeWorkspace?.name}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#78847C] dark:text-[#B1BDB4]">
                <span>Community Type:</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {activeWorkspace?.type === 'LIVING' ? 'Living' : activeWorkspace?.type === 'BUILDING' ? 'Building' : 'Unavailable'}
                </span>
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                icon={<Palette className="w-4 h-4 text-[#8FAF9A]" />}
                onClick={() => navigate('/app/settings/appearance')}
              >
                Go to Appearance Settings
              </Button>
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />
              <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Security Credentials
              </h3>
            </div>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              Two-factor authentication is not currently available through the Nestora backend.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              icon={<Key className="w-4 h-4" />}
              onClick={() => navigate('/app/settings/security')}
            >
              Change Password
            </Button>
            <button type="button" className="w-full text-center text-xs font-semibold text-[#78847C] hover:text-[#202B25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:text-[#B1BDB4] dark:hover:text-[#F1F4F0]" onClick={() => navigate('/auth/forgot-password')}>Forgot your current password?</button>
          </Card>

          <Card className="space-y-3 border-[#E3EAE4] dark:border-[#354A3D] bg-[#F5F8F5]/50 dark:bg-[#1E2D23]/30">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#78847C] dark:text-[#B1BDB4]" />
              <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Data Persistence
              </h3>
            </div>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              All data is persisted through the Nestora backend. Changes are saved to the database in real time.
            </p>
          </Card>
        </div>

        {/* Right 2 Columns: Editable Details */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <UserIcon className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />
              <h2 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Personal Information
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full Name"
                value={name}
                onChange={(e) => setName(e?.target?.value)}
                required
              />
              <Input
                label="Email Address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e?.target?.value)}
                required
              />
              <Input
                label="Direct Phone Number"
                value={phone}
                onChange={(e) => setPhone(e?.target?.value)}
                placeholder="+1 (415) 000-0000"
              />
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]" htmlFor="profile-photo">Profile Photo</label>
                <input id="profile-photo" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-xs" onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) void handlePhotoUpload(file);
                  event.currentTarget.value = '';
                }} />
                {avatarUrl && <img src={avatarUrl} alt="Profile photo preview" className="h-16 w-16 rounded-full border object-cover" onError={() => setErrorMessage('The saved profile photo could not be displayed.')} />}
                <Input label="Or enter a photo URL" value={avatarUrl.startsWith('data:image/') ? '' : avatarUrl} onChange={(e) => setAvatarUrl(e?.target?.value)} placeholder="https://…" />
              </div>
              <Input label="Emergency Contact Name" value={emergencyName} onChange={(e) => setEmergencyName(e?.target?.value)} />
              <Input label="Relationship" value={emergencyRelation} onChange={(e) => setEmergencyRelation(e?.target?.value)} />
              <Input label="Emergency Contact Phone" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e?.target?.value)} />
              <Input
                label="Default Residence / Room"
                value=""
                disabled
                helperText="Residence or room assignment is not available from the current profile API."
              />
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">Notifications</h2>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              Nestora currently supports in-app notifications. Email and push delivery are not implemented.
            </p>
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={isSaving}
              icon={<Save className="w-4 h-4" />}
            >
              {isSaving ? 'Saving Changes...' : 'Save Profile Changes'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};
