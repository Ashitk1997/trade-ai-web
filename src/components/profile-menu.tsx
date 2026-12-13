'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { LogOut, UserRound } from 'lucide-react';
import { UserAvatar, useLiveProfile } from './user-avatar';
import { AppLanguageSwitch } from './app-language';

/** Top-right avatar: opens a small menu with Profile and Sign out. */
export function ProfileMenu({ email, name, avatarVersion, role, onSignOut }: { email: string; name?: string; avatarVersion?: string; role: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const live = useLiveProfile({ name, avatarVersion });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="profile-menu" ref={ref}>
      <button type="button" className="profile-menu-trigger" aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" onClick={() => setOpen((v) => !v)}>
        <UserAvatar email={email} name={live.name} avatarVersion={live.avatarVersion} className="top-avatar" />
      </button>
      {open && (
        <div className="profile-menu-pop" role="menu">
          <div className="profile-menu-head">
            <UserAvatar email={email} name={live.name} avatarVersion={live.avatarVersion} size={40} />
            <div>
              <strong>{live.name || email.split('@')[0]}</strong>
              <span>{email}</span>
              {role !== 'user' ? <em>{role.replace('_', ' ')}</em> : null}
            </div>
          </div>
          <Link href="/profile" role="menuitem" className="profile-menu-item" onClick={() => setOpen(false)}>
            <UserRound size={15} /> Profile
          </Link>
          <AppLanguageSwitch />
          <button type="button" role="menuitem" className="profile-menu-item is-danger" onClick={() => { setOpen(false); onSignOut(); }}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
