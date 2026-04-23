import { AlertTriangle, Trash2, Info } from 'lucide-react';
import { useEffect } from 'react';

/**
 * Enterprise Confirmation Dialog — themed replacement for window.confirm()
 */
export default function ConfirmDialog({
  message,
  onConfirm,
  onCancel,
  confirmLabel = 'Delete',
  danger = true,
  title = null,
}) {
  // Close on Escape
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onCancel]);

  const icon = danger
    ? <Trash2 size={26} color="var(--danger)" />
    : <Info size={26} color="var(--info)" />;

  const iconBg = danger ? 'rgba(239,68,68,.1)' : 'rgba(59,130,246,.1)';

  return (
    <div
      className="modal-overlay"
      onClick={onCancel}
      role="alertdialog"
      aria-modal="true"
    >
      <div
        className="modal-box confirm-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 390 }}
      >
        {/* Icon */}
        <div className="confirm-icon">
          <div style={{
            width: 58, height: 58, borderRadius: '50%',
            background: iconBg,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto',
          }}>
            {icon}
          </div>
        </div>

        {/* Title */}
        {title && (
          <div style={{
            fontSize: 17, fontWeight: 750, color: 'var(--text-primary)',
            marginBottom: 8, fontFamily: "'Plus Jakarta Sans', sans-serif",
          }}>{title}</div>
        )}

        {/* Message */}
        <p className="confirm-message">{message}</p>

        {/* Actions */}
        <div className="confirm-actions">
          <button className="btn btn-ghost" onClick={onCancel} style={{ minWidth: 96 }}>
            Cancel
          </button>
          <button
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            autoFocus
            style={{ minWidth: 96 }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
