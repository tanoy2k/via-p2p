// Informational only: authorization is still enforced by assertLive().
export function credentialStatus(grant, now = Date.now()) {
  const expiresAt = grant.expiresAt || null;
  const expiresInSeconds = expiresAt === null ? null : Math.max(0, Math.floor((expiresAt - now) / 1000));
  const status = grant.revokedAt ? 'revoked' : expiresAt !== null && expiresAt <= now ? 'expired' : 'active';
  let label = 'Sin vencimiento · Hasta revocar';
  if (status === 'revoked') label = 'Autorización revocada';
  else if (status === 'expired') label = 'Autorización vencida';
  else if (expiresInSeconds !== null) {
    const minutes = Math.ceil(expiresInSeconds / 60), hours = Math.floor(minutes / 60), remainder = minutes % 60;
    label = expiresInSeconds < 60 ? 'Vence en menos de 1 min' : hours ? `Vence en ${hours} h${remainder ? ` ${remainder} min` : ''}` : `Vence en ${minutes} min`;
  }
  return { status, label, expiresAt, expiresAtISO: expiresAt === null ? null : new Date(expiresAt).toISOString(), expiresInSeconds,
    expiresSoon: status === 'active' && expiresInSeconds !== null && expiresInSeconds <= 3600 };
}
