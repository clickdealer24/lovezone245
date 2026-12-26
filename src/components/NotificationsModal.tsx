import type { NotificationItem } from '../types';
import { fdate } from '../lib/utils';
import { Modal } from './Modal';

interface NotificationsModalProps {
  notes: NotificationItem[];
  onClose: () => void;
}

export function NotificationsModal({ notes, onClose }: NotificationsModalProps) {
  return (
    <Modal title="নোটিফিকেশন" onClose={onClose}>
      {notes.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#6b7280]">কোনো নোটিফিকেশন নেই</p>
      ) : (
        <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
          {notes.slice(0, 30).map((n) => (
            <div
              key={n.id}
              className="rounded-xl border border-[#eceef2] bg-[#f9fafb] px-3.5 py-2.5 text-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <b className="font-bold text-[#111827]">{n.title}</b>
                <span className="shrink-0 text-xs text-[#6b7280] tabular-nums">
                  {fdate(n.at)}
                </span>
              </div>
              <p className="mt-0.5 text-[#4b5563]">{n.body}</p>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
