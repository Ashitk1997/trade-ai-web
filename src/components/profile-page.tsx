'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, CalendarDays, KeyRound, Loader2, Mail, Phone, Save, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { announceProfileUpdate, UserAvatar } from './user-avatar';

type Profile = {
  id: string;
  email: string;
  role: string;
  createdAt?: string;
  avatarUpdatedAt: string | null;
  avatarDataUrl: string | null;
  fullName: string;
  phone: string;
  country: string;
  city: string;
  timezone: string;
  dateOfBirth: string;
  telegramUsername: string;
};

type Form = Pick<Profile, 'fullName' | 'phone' | 'country' | 'city' | 'timezone' | 'dateOfBirth' | 'telegramUsername'>;
const EMPTY: Form = { fullName: '', phone: '', country: '', city: '', timezone: '', dateOfBirth: '', telegramUsername: '' };
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const AVATAR_PX = 256;

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const m = (body as { message?: string | string[] }).message;
    throw new Error(Array.isArray(m) ? m.join(' · ') : m ?? `Request failed (${response.status}).`);
  }
  return body;
}

/** Centre-crop to a square and shrink to 256×256 in the browser, so any photo size works. */
async function resizePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('This file could not be read as an image.'));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_PX;
    canvas.height = AVATAR_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Your browser cannot resize images.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, AVATAR_PX, AVATAR_PX);
    const webp = canvas.toDataURL('image/webp', 0.86);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMessage, setPhotoMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [em, setEm] = useState({ email: '', password: '' });
  const [emBusy, setEmBusy] = useState(false);
  const [emMessage, setEmMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const zones = useMemo(() => {
    try {
      return (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
    } catch {
      return [];
    }
  }, []);

  function apply(p: Profile) {
    setProfile(p);
    setForm({ fullName: p.fullName, phone: p.phone, country: p.country, city: p.city, timezone: p.timezone, dateOfBirth: p.dateOfBirth, telegramUsername: p.telegramUsername });
  }

  useEffect(() => {
    fetch('/api/profile', { cache: 'no-store' })
      .then(readJson)
      .then((p: Profile) => apply(p))
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Could not load your profile.'));
  }, []);

  const dirty = profile !== null && (Object.keys(EMPTY) as (keyof Form)[]).some((k) => form[k] !== profile[k]);
  const version = profile?.avatarDataUrl && profile.avatarUpdatedAt ? String(new Date(profile.avatarUpdatedAt).getTime()) : undefined;

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const p = (await readJson(await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      }))) as Profile;
      apply(p);
      announceProfileUpdate({ name: p.fullName || undefined });
      setMessage({ tone: 'ok', text: 'Profile saved.' });
    } catch (e) {
      setMessage({ tone: 'bad', text: e instanceof Error ? e.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(file: File) {
    setPhotoMessage(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setPhotoMessage({ tone: 'bad', text: 'Choose a JPG, PNG or WEBP image.' });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setPhotoMessage({ tone: 'bad', text: 'The image is larger than 5 MB.' });
      return;
    }
    setPhotoBusy(true);
    try {
      const dataUrl = await resizePhoto(file);
      const p = (await readJson(await fetch('/api/profile/avatar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      }))) as Profile;
      apply(p);
      announceProfileUpdate({ avatarVersion: p.avatarUpdatedAt ? String(new Date(p.avatarUpdatedAt).getTime()) : undefined });
      setPhotoMessage({ tone: 'ok', text: 'Photo updated.' });
    } catch (e) {
      setPhotoMessage({ tone: 'bad', text: e instanceof Error ? e.message : 'Upload failed.' });
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removePhoto() {
    if (!window.confirm('Remove your profile photo?')) return;
    setPhotoBusy(true);
    setPhotoMessage(null);
    try {
      const p = (await readJson(await fetch('/api/profile/avatar', { method: 'DELETE' }))) as Profile;
      apply(p);
      announceProfileUpdate({ avatarVersion: undefined });
      setPhotoMessage({ tone: 'ok', text: 'Photo removed.' });
    } catch (e) {
      setPhotoMessage({ tone: 'bad', text: e instanceof Error ? e.message : 'Could not remove the photo.' });
    } finally {
      setPhotoBusy(false);
    }
  }

  async function changePassword() {
    setPwMessage(null);
    if (pw.next !== pw.confirm) {
      setPwMessage({ tone: 'bad', text: 'The new passwords do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      await readJson(await fetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }),
      }));
      setPw({ current: '', next: '', confirm: '' });
      setPwMessage({ tone: 'ok', text: 'Password changed. Use the new password next time you sign in.' });
    } catch (e) {
      setPwMessage({ tone: 'bad', text: e instanceof Error ? e.message : 'Could not change the password.' });
    } finally {
      setPwBusy(false);
    }
  }

  /** Add, change or (empty, with a mobile number on the account) remove the sign-in email. */
  async function changeEmail() {
    setEmMessage(null);
    setEmBusy(true);
    try {
      const result = (await readJson(await fetch('/api/profile/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: em.email.trim(), currentPassword: em.password }),
      }))) as { profile: Profile };
      apply(result.profile);
      setEm({ email: '', password: '' });
      setEmMessage({
        tone: 'ok',
        text: result.profile.email
          ? `Email saved. You can now sign in with ${result.profile.email}.`
          : 'Email removed. Sign in with your mobile number.',
      });
      router.refresh();
    } catch (e) {
      setEmMessage({ tone: 'bad', text: e instanceof Error ? e.message : 'Could not change the email.' });
    } finally {
      setEmBusy(false);
    }
  }

  if (loadError) return <p className="ocd-alert ocd-alert-bad">{loadError}</p>;
  if (!profile) return <p className="zone-copy"><Loader2 className="spin" size={14} /> Loading profile…</p>;

  const field = (key: keyof Form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="ocd-field">
      <span>{label}</span>
      <input value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
    </label>
  );

  return (
    <section className="section-panel ocd profile-page">
      <header className="profile-hero">
        <div className="profile-photo">
          <UserAvatar email={profile.email || profile.phone} name={profile.fullName} avatarVersion={version} size={96} />
          <button type="button" className="profile-photo-edit" onClick={() => fileRef.current?.click()} disabled={photoBusy} aria-label="Change photo" title="Change photo">
            {photoBusy ? <Loader2 className="spin" size={15} /> : <Camera size={15} />}
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadPhoto(f); }} />
        </div>
        <div className="profile-hero-text">
          <span className="eyebrow">YOUR PROFILE</span>
          <h2>{profile.fullName || (profile.email ? profile.email.split('@')[0] : profile.phone)}</h2>
          <div className="ocd-badges">
            {profile.email ? <span className="ocd-joined"><Mail size={12} /> {profile.email}</span> : null}
            {profile.phone ? <span className="ocd-joined"><Phone size={12} /> {profile.phone}</span> : null}
            {profile.createdAt ? <span className="ocd-joined"><CalendarDays size={12} /> Joined {new Date(profile.createdAt).toLocaleDateString()}</span> : null}
            {profile.role !== 'user' ? <span className="ocd-chip ocd-chip-warn">{profile.role.replace('_', ' ')}</span> : null}
          </div>
          <div className="profile-photo-actions">
            <button type="button" className="ocd-btn" onClick={() => fileRef.current?.click()} disabled={photoBusy}><Camera size={14} /> {version ? 'Change photo' : 'Upload photo'}</button>
            {version ? <button type="button" className="ocd-btn ocd-btn-ghost-bad" onClick={() => void removePhoto()} disabled={photoBusy}><Trash2 size={13} /> Remove</button> : null}
            <small className="ocd-hint">JPG, PNG or WEBP up to 5 MB. It is cropped to a square.</small>
          </div>
          {photoMessage ? <p className={`ocd-alert ocd-alert-${photoMessage.tone}`}>{photoMessage.text}</p> : null}
        </div>
      </header>

      <div className="ocd-grid profile-grid">
        <div className="ocd-card">
          <div className="ocd-card-head"><h3><UserRound size={15} />Personal details</h3></div>
          <div className="profile-fields">
            {field('fullName', 'Full name', { placeholder: 'Your name', maxLength: 80, autoComplete: 'name' })}
            {field('phone', 'Mobile number (also used to sign in)', { placeholder: '+91 98765 43210', maxLength: 24, inputMode: 'tel', autoComplete: 'tel' })}
            {field('dateOfBirth', 'Date of birth', { type: 'date', max: new Date().toISOString().slice(0, 10), min: '1900-01-01' })}
            {field('telegramUsername', 'Telegram username', { placeholder: '@username', maxLength: 33 })}
            {field('country', 'Country', { placeholder: 'India', maxLength: 60, autoComplete: 'country-name' })}
            {field('city', 'City', { placeholder: 'Pune', maxLength: 60, autoComplete: 'address-level2' })}
            <label className="ocd-field profile-field-wide">
              <span>Time zone</span>
              <input list="profile-zones" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} placeholder="Asia/Kolkata" maxLength={64} />
              <datalist id="profile-zones">{zones.map((z) => <option key={z} value={z} />)}</datalist>
            </label>
          </div>
          {message ? <p className={`ocd-alert ocd-alert-${message.tone}`}>{message.text}</p> : null}
          <div className="profile-actions">
            {dirty ? <button type="button" className="ocd-btn" onClick={() => apply(profile)} disabled={saving}>Reset</button> : null}
            <button type="button" className="ocd-btn ocd-btn-primary" onClick={() => void save()} disabled={!dirty || saving}>
              {saving ? <Loader2 className="spin" size={14} /> : <Save size={14} />} Save changes
            </button>
          </div>
        </div>

        <div className="ocd-col">
          <div className="ocd-card">
            <div className="ocd-card-head"><h3><Mail size={15} />{profile.email ? 'Change email' : 'Add email'}</h3></div>
            <p className="ocd-hint">
              {profile.email
                ? <>Current email: <b>{profile.email}</b>. You sign in with your email or mobile number.</>
                : 'Your account has no email yet. Add one to sign in with it and to get invoices by email.'}
            </p>
            <label className="ocd-field">
              <span>{profile.email ? 'New email' : 'Email'}</span>
              <input type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} value={em.email} onChange={(e) => setEm({ ...em, email: e.target.value })} />
            </label>
            <label className="ocd-field">
              <span>Current password</span>
              <input type="password" autoComplete="current-password" value={em.password} onChange={(e) => setEm({ ...em, password: e.target.value })} />
            </label>
            {emMessage ? <p className={`ocd-alert ocd-alert-${emMessage.tone}`}>{emMessage.text}</p> : null}
            <div className="profile-actions">
              {profile.email && profile.phone ? (
                <button
                  type="button"
                  className="ocd-btn ocd-btn-ghost-bad"
                  onClick={() => void changeEmail()}
                  disabled={emBusy || !em.password || Boolean(em.email.trim())}
                  title="Enter your password, leave the email empty"
                >
                  Remove email
                </button>
              ) : null}
              <button type="button" className="ocd-btn ocd-btn-primary" onClick={() => void changeEmail()} disabled={emBusy || !em.email.trim() || !em.password}>
                {emBusy ? <Loader2 className="spin" size={14} /> : <Mail size={14} />} {profile.email ? 'Change email' : 'Add email'}
              </button>
            </div>
          </div>

          <div className="ocd-card">
            <div className="ocd-card-head"><h3><KeyRound size={15} />Change password</h3></div>
            <label className="ocd-field"><span>Current password</span><input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label>
            <label className="ocd-field"><span>New password</span><input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></label>
            <label className="ocd-field"><span>Confirm new password</span><input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></label>
            <small className="ocd-hint">At least 6 characters with upper and lower case letters, a number and a symbol.</small>
            {pwMessage ? <p className={`ocd-alert ocd-alert-${pwMessage.tone}`}>{pwMessage.text}</p> : null}
            <div className="profile-actions">
              <button type="button" className="ocd-btn ocd-btn-primary" onClick={() => void changePassword()} disabled={pwBusy || !pw.current || !pw.next || !pw.confirm}>
                {pwBusy ? <Loader2 className="spin" size={14} /> : <KeyRound size={14} />} Change password
              </button>
            </div>
          </div>

          <div className="ocd-card">
            <div className="ocd-card-head"><h3><ShieldCheck size={15} />Account</h3></div>
            <dl className="ocd-rows">
              <div className="ocd-row"><dt>Account ID</dt><dd className="ocd-mono">{profile.id}</dd></div>
              <div className="ocd-row"><dt>Role</dt><dd style={{ textTransform: 'capitalize' }}>{profile.role.replace('_', ' ')}</dd></div>
              <div className="ocd-row"><dt>Joined</dt><dd>{profile.createdAt ? new Date(profile.createdAt).toLocaleString() : '—'}</dd></div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
