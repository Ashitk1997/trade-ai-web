'use client';

import { useEffect, useState } from 'react';

export const PROFILE_UPDATED_EVENT = 'tradeai:profile-updated';
export type ProfileUpdatedDetail = { name?: string; avatarVersion?: string };

/** Tell every avatar and menu on the page that the profile changed (after a save or photo upload). */
export function announceProfileUpdate(detail: ProfileUpdatedDetail) {
  window.dispatchEvent(new CustomEvent<ProfileUpdatedDetail>(PROFILE_UPDATED_EVENT, { detail }));
}

/** Name and photo version, kept in step with saves made on the profile page. */
export function useLiveProfile(initial: ProfileUpdatedDetail) {
  const [state, setState] = useState(initial);
  useEffect(() => {
    const onUpdate = (e: Event) => setState((s) => ({ ...s, ...(e as CustomEvent<ProfileUpdatedDetail>).detail }));
    window.addEventListener(PROFILE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(PROFILE_UPDATED_EVENT, onUpdate);
  }, []);
  return state;
}

/** The user's photo, or the first letter of their name or email when there is none. */
export function UserAvatar({ email, name, avatarVersion, className, size }: { email: string; name?: string; avatarVersion?: string; className?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [avatarVersion]);
  const letter = (name?.trim() || email).slice(0, 1).toUpperCase();
  const style = size ? { width: size, height: size, fontSize: Math.round(size * 0.4) } : undefined;
  if (avatarVersion && !failed) {
    return (
      <span className={`user-avatar has-photo ${className ?? ''}`} style={style}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/profile/avatar?v=${encodeURIComponent(avatarVersion)}`} alt="" onError={() => setFailed(true)} />
      </span>
    );
  }
  return <span className={`user-avatar ${className ?? ''}`} style={style} aria-hidden>{letter}</span>;
}
