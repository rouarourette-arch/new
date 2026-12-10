import type { WorkspaceMember } from '../types';

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDefaultMemberAvatar(memberKey: string): string {
  const hue = stableHash(memberKey) % 360;
  const palette = {
    background: `hsl(${hue} 40% 92%)`,
    foreground: `hsl(${hue} 38% 31%)`,
    detail: `hsl(${(hue + 38) % 360} 44% 69%)`,
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="22" fill="${palette.background}"/><circle cx="75" cy="22" r="10" fill="${palette.detail}" opacity=".65"/><path d="M18 84c2-17 14-27 30-27s28 10 30 27" fill="${palette.foreground}"/><path d="M31 38c0-12 7-20 17-20s17 8 17 20v5c0 12-7 20-17 20s-17-8-17-20z" fill="${palette.detail}"/><path d="M30 39c0-15 7-24 18-24 9 0 17 7 18 19-5-2-9-5-12-9-4 6-12 10-24 11z" fill="${palette.foreground}"/><path d="M24 82h48" stroke="${palette.detail}" stroke-width="4" stroke-linecap="round" opacity=".8"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function getMemberAvatarSource(member: Pick<WorkspaceMember, 'id' | 'userId' | 'email' | 'avatarUrl'>): string {
  const uploadedPhoto = member.avatarUrl?.trim();
  if (uploadedPhoto) return uploadedPhoto;
  return getDefaultMemberAvatar(member.userId || member.id || member.email);
}
