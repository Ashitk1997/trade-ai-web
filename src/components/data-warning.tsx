import { AlertTriangle } from 'lucide-react';

export function DataWarning({ text }: { text?: string }) {
  return text ? <p className="bt-warning" role="status"><AlertTriangle size={14} aria-hidden /> {text}</p> : null;
}
