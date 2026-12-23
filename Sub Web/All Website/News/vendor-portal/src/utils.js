export const STATUS_LABEL = {
  draft: 'Draft', submitted: 'Submitted', under_review: 'Under Review', revision_required: 'Revision Required',
  approved: 'Approved', scheduled: 'Scheduled', published: 'Published', rejected: 'Rejected', archived: 'Archived',
};
export const STATUS_BADGE = {
  draft: 'badge-draft', submitted: 'badge-submitted', under_review: 'badge-review', revision_required: 'badge-revision',
  approved: 'badge-approved', scheduled: 'badge-scheduled', published: 'badge-published', rejected: 'badge-rejected', archived: 'badge-archived',
};
export const badge = (s) => STATUS_BADGE[s] || 'badge-draft';
export const label = (s) => STATUS_LABEL[s] || s;

export const fmtDate = (d, withTime = false) => {
  if (!d) return '—';
  const x = new Date(d);
  return x.toLocaleString('en-GB', withTime ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' });
};
export const timeAgo = (d) => {
  if (!d) return '';
  const s = Math.max(1, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 2592000) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(d);
};
export const bytes = (n) => { n = Number(n) || 0; if (n < 1024) return `${n} B`; if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`; return `${(n / 1048576).toFixed(1)} MB`; };
