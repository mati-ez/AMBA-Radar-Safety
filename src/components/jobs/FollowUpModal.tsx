import React, {useEffect, useMemo, useState} from 'react';
import {Check, Copy, Mail, MessageCircle, X} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {sanitizePhoneForWhatsApp} from '../../lib/calculations';
import {generateFollowUpMessage, type MessageChannel, type MessageTone} from '../../lib/messageTemplates';
import type {JobApplication} from '../../types';

interface FollowUpModalProps {
  job: JobApplication | null;
  onClose: () => void;
  onCopied: (text: string) => void;
}

export const FollowUpModal: React.FC<FollowUpModalProps> = ({job, onClose, onCopied}) => {
  const {senderName, setSenderName} = useApp();
  const [channel, setChannel] = useState<MessageChannel>('whatsapp');
  const [tone, setTone] = useState<MessageTone>('cordial');
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);

  const generated = useMemo(() => {
    if (!job) return {subject: '', body: ''};
    return generateFollowUpMessage(job, channel, tone, senderName);
  }, [job, channel, tone, senderName]);

  useEffect(() => {
    setDraft(generated.body);
  }, [generated.body]);

  useEffect(() => {
    if (!job) return;
    if (!job.contactPhone && job.contactEmail) setChannel('email');
    else setChannel('whatsapp');
  }, [job]);

  if (!job) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(channel === 'email' ? `Asunto: ${generated.subject}\n\n${draft}` : draft);
      setCopied(true);
      onCopied('Mensaje copiado al portapapeles');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onCopied('Seleccioná el texto y copialo manualmente');
    }
  };

  const targetWaPhone = job.contactPhone ? sanitizePhoneForWhatsApp(job.contactPhone) : '';
  const whatsappHref = targetWaPhone
    ? `https://wa.me/${targetWaPhone}?text=${encodeURIComponent(draft)}`
    : `https://wa.me/?text=${encodeURIComponent(draft)}`;
  const mailtoHref = `mailto:${encodeURIComponent(job.contactEmail ?? '')}?subject=${encodeURIComponent(generated.subject)}&body=${encodeURIComponent(draft)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="followup-title"
      onClick={onClose}
    >
      <div
        className="surface-card animate-sheet-in flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mt-2.5 h-1.5 w-10 rounded-full sm:hidden"
          style={{backgroundColor: 'var(--border-subtle)'}}
          aria-hidden="true"
        />

        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <div>
            <h2 id="followup-title" className="text-base font-bold" style={{color: 'var(--text-primary)'}}>
              Mensaje de seguimiento
            </h2>
            <p className="mt-0.5 text-xs" style={{color: 'var(--text-secondary)'}}>
              {job.company} · {job.role}
              {job.contactName ? ` · Contacto: ${job.contactName}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="tap-feedback flex h-10 w-10 items-center justify-center rounded-xl"
            style={{backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)'}}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                Canal
              </label>
              <div className="flex rounded-xl p-1" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <button
                  type="button"
                  onClick={() => setChannel('whatsapp')}
                  className="tap-feedback flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold"
                  style={
                    channel === 'whatsapp'
                      ? {backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)', boxShadow: 'var(--shadow-soft)'}
                      : {color: 'var(--text-secondary)'}
                  }
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChannel('email')}
                  className="tap-feedback flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold"
                  style={
                    channel === 'email'
                      ? {backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)', boxShadow: 'var(--shadow-soft)'}
                      : {color: 'var(--text-secondary)'}
                  }
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Email</span>
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                Tono
              </label>
              <div className="flex rounded-xl p-1" style={{backgroundColor: 'var(--bg-surface-muted)'}}>
                <button
                  type="button"
                  onClick={() => setTone('cordial')}
                  className="tap-feedback min-h-[36px] flex-1 rounded-lg text-xs font-semibold"
                  style={
                    tone === 'cordial'
                      ? {backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)', boxShadow: 'var(--shadow-soft)'}
                      : {color: 'var(--text-secondary)'}
                  }
                >
                  Cordial
                </button>
                <button
                  type="button"
                  onClick={() => setTone('directo')}
                  className="tap-feedback min-h-[36px] flex-1 rounded-lg text-xs font-semibold"
                  style={
                    tone === 'directo'
                      ? {backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)', boxShadow: 'var(--shadow-soft)'}
                      : {color: 'var(--text-secondary)'}
                  }
                >
                  Directo
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="followup-sender"
              className="mb-1.5 block text-xs font-semibold"
              style={{color: 'var(--text-secondary)'}}
            >
              Tu nombre (se guarda automáticamente para la próxima)
            </label>
            <input
              id="followup-sender"
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Ej: Lucas Fernández"
              className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {channel === 'whatsapp' && targetWaPhone && (
            <p className="text-xs" style={{color: 'var(--accent-primary)'}}>
              Destinatario directo: <strong className="font-mono-num">{job.contactPhone}</strong>
            </p>
          )}
          {channel === 'email' && (
            <div
              className="space-y-1 rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {job.contactEmail && (
                <p>
                  Para: <strong style={{color: 'var(--text-primary)'}}>{job.contactEmail}</strong>
                </p>
              )}
              <p>
                Asunto: <strong style={{color: 'var(--text-primary)'}}>{generated.subject}</strong>
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="followup-body"
              className="mb-1.5 block text-xs font-semibold"
              style={{color: 'var(--text-secondary)'}}
            >
              Mensaje (podés editarlo antes de enviar)
            </label>
            <textarea
              id="followup-body"
              rows={6}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full rounded-xl border p-3.5 text-sm leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2 border-t px-5 py-4 pb-safe"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="tap-feedback flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {copied ? <Check className="h-4 w-4" style={{color: 'var(--accent-primary)'}} /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
          <a
            href={channel === 'whatsapp' ? whatsappHref : mailtoHref}
            target={channel === 'whatsapp' ? '_blank' : undefined}
            rel={channel === 'whatsapp' ? 'noopener noreferrer' : undefined}
            className="tap-feedback flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-fg)',
            }}
          >
            {channel === 'whatsapp' ? <MessageCircle className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
            <span>{channel === 'whatsapp' ? 'Abrir WhatsApp' : 'Abrir correo'}</span>
          </a>
        </div>
      </div>
    </div>
  );
};
