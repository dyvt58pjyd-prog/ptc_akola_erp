/**
 * The vendor's Ed25519 public key. Licence keys are signed with the matching
 * private key (`erp/keys/license-private.pem`, git-ignored and never shipped), so
 * a customer cannot issue or extend a licence without the vendor.
 *
 * This file is generated once by `node scripts/license.js keygen`. Keep it in
 * step with the public key on the vendor's machine.
 */
export const LICENSE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAifzTdNHCDvHdweZvxlTA3XOAlnSnxi2tAARyuXmbm4M=
-----END PUBLIC KEY-----`;
