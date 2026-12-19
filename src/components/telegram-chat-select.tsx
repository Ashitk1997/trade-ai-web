'use client';

import { useState } from 'react';

export type TelegramChat = { chatId: string; title: string };

const OTHER = '__other__';

/**
 * A Telegram chat: one of the user's groups (synced under Telegram group signals), `emptyLabel` for none, or a typed
 * chat ID. A saved ID that is not in the list stays selectable.
 */
export function TelegramChatSelect({ value, onChange, groups, emptyLabel, name, label }: {
  value: string; onChange: (value: string) => void; groups: TelegramChat[]; emptyLabel: string; name?: string; label: string;
}) {
  const known = !value || groups.some((g) => g.chatId === value);
  const [typing, setTyping] = useState(false);
  return (
    <span className="ins-chat-select">
      <select
        aria-label={label}
        value={typing ? OTHER : value}
        onChange={(event) => {
          const next = event.target.value;
          setTyping(next === OTHER);
          if (next !== OTHER) onChange(next);
        }}
      >
        <option value="">{emptyLabel}</option>
        {groups.map((g) => <option key={g.chatId} value={g.chatId}>{g.title}</option>)}
        {known ? null : <option value={value}>Chat {value}</option>}
        <option value={OTHER}>Enter a chat ID…</option>
      </select>
      {typing ? (
        <input
          aria-label={`${label}: chat ID`} value={value} onChange={(event) => onChange(event.target.value)}
          placeholder="-1001234567890 or @channel" autoFocus
        />
      ) : null}
      {name ? <input type="hidden" name={name} value={value} /> : null}
    </span>
  );
}
