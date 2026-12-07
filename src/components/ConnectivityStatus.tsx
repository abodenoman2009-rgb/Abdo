import React from 'react';
import { CheckCircle2, CloudOff, RefreshCw, Wifi } from 'lucide-react';

interface ConnectivityStatusProps {
  isOnline: boolean;
  pendingCount: number;
  justSynced: boolean;
  onSyncNow?: () => void;
}

export const ConnectivityStatus: React.FC<ConnectivityStatusProps> = ({
  isOnline,
  pendingCount,
  justSynced,
  onSyncNow,
}) => {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 text-xs"
      role="status"
      aria-live="polite"
      data-testid="connectivity-status"
    >
      <div className="flex items-center gap-2">
        {isOnline ? (
          <>
            <Wifi className="h-3.5 w-3.5 text-[var(--acc)]" aria-hidden="true" />
            <span className="font-medium text-[var(--mut)]">
              متصل
              {justSynced ? ' · تمت مزامنة التغييرات' : ''}
            </span>
          </>
        ) : (
          <>
            <CloudOff className="h-3.5 w-3.5 text-[var(--acc2)]" aria-hidden="true" />
            <span className="font-bold text-[var(--acc2)]">
              غير متصل بالإنترنت — العمل محفوظ محلياً
              {pendingCount > 0 ? ` (${pendingCount} بانتظار المزامنة)` : ''}
            </span>
          </>
        )}
      </div>

      {isOnline && pendingCount > 0 && onSyncNow ? (
        <button
          type="button"
          onClick={onSyncNow}
          className="inline-flex items-center gap-1 font-bold text-[var(--acc)] hover:underline"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          <span>مزامنة ({pendingCount})</span>
        </button>
      ) : justSynced ? (
        <span className="inline-flex items-center gap-1 font-medium text-[var(--acc)]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>محدّث</span>
        </span>
      ) : null}
    </div>
  );
};
