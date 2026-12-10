/** Map the public site's allowlisted service key to the existing request workflow. */
export function pastoralService(key) {
  if (key === 'baptism') return { category:'baptism', label:null };
  if (key === 'counseling') return { category:'counseling', label:null };
  const label = key === 'dedication' ? 'Child dedication' : key === 'wedding' ? 'Wedding' : key === 'other' ? 'Other' : null;
  return { category:'appointment', label };
}

/** Longest "Something else" answer we accept. */
export const OTHER_DETAIL_MAX = 80;

/**
 * Message sent to the Pastor's Office. "Something else" (label 'Other') must say
 * what it is (Dec 10, 2026): it shows as "[Service: Something else — House blessing]".
 */
export function pastoralMessage(label, category, message, otherDetail) {
  if (!label || category !== 'appointment') return message;
  const detail = String(otherDetail || '').replace(/\s+/g, ' ').trim().slice(0, OTHER_DETAIL_MAX);
  const service = label === 'Other' ? `Something else${detail ? ` — ${detail}` : ''}` : label;
  return `[Service: ${service}]${message ? `\n${message}` : ''}`;
}

/** True when the request is "Something else" but doesn't say what. */
export function missingOtherDetail(label, category, otherDetail) {
  return label === 'Other' && category === 'appointment' && String(otherDetail || '').trim().length < 2;
}
