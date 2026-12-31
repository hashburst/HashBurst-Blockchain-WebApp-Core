/** Adapter for the existing Installer Foundation /enroll result, not an issuer or a trust policy. */
export function foundationResponse(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Foundation response');
  const v = value as Record<string,unknown>;
  if (Object.keys(v).length !== 2 || !Object.prototype.hasOwnProperty.call(v,'certificate') ||
      !Object.prototype.hasOwnProperty.call(v,'signature') || typeof v.signature !== 'string' ||
      !/^[a-f0-9]{128}$/.test(v.signature)) throw new Error('Invalid Foundation response');
  return {payload:v.certificate, signature:v.signature};
}

/** Exactly one wire format; downstream signature/pin/subject checks remain mandatory. */
export function migrationProofBundle(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid proof bundle');
  const v=value as Record<string,unknown>;
  if (Object.keys(v).length!==2 || !Object.prototype.hasOwnProperty.call(v,'binding')) throw new Error('Invalid proof bundle');
  if (Object.prototype.hasOwnProperty.call(v,'foundationResponse')) return {certificate:foundationResponse(v.foundationResponse),binding:v.binding};
  if (Object.prototype.hasOwnProperty.call(v,'certificate')) return {certificate:v.certificate,binding:v.binding};
  throw new Error('Invalid proof bundle');
}
