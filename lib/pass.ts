import forge from 'node-forge';
import { PKPass } from 'passkit-generator';
import sharp from 'sharp';
import { X509Certificate, createPrivateKey } from 'node:crypto';
import type { Draft } from './model';
const env = process.env;
export const configured = () => ['CERT_BASE64', 'WWDR_BASE64', 'TEAM_ID', 'PASS_TYPE_ID'].every(k => env['PASSKIT_' + k]);
function credentials() {
  const {
    pki,
    asn1,
    pkcs12
  } = forge;
  const archive = pkcs12.pkcs12FromAsn1(asn1.fromDer(Buffer.from(env.PASSKIT_CERT_BASE64!, 'base64').toString('binary')), false, env.PASSKIT_CERT_PASSWORD || '');
  const bags = (bagType: string) => archive.getBags({
    bagType
  })[bagType] || [];
  const key = [...bags(pki.oids.pkcs8ShroudedKeyBag), ...bags(pki.oids.keyBag)][0]?.key;
  if (!key) throw Error('Missing private key');
  const signerKey = pki.privateKeyToPem(key);
  const wwdr = new X509Certificate(Buffer.from(env.PASSKIT_WWDR_BASE64!, 'base64'));
  for (const {
    cert
  } of bags(pki.oids.certBag)) {
    if (!cert) continue;
    const signerCert = pki.certificateToPem(cert);
    const leaf = new X509Certificate(signerCert);
    if (!leaf.checkPrivateKey(createPrivateKey(signerKey))) continue;
    if (!leaf.verify(wwdr.publicKey) || ![leaf, wwdr].every(c => Date.parse(c.validFrom) <= Date.now() && Date.parse(c.validTo) > Date.now()) || !leaf.subject.split('\n').includes('UID=' + env.PASSKIT_PASS_TYPE_ID) || !leaf.subject.split('\n').includes('OU=' + env.PASSKIT_TEAM_ID)) throw Error('Invalid pass identity');
    return {
      signerKey,
      signerCert,
      wwdr: wwdr.toString()
    };
  }
  throw Error('No matching identity');
}
const rgb = (hex: string) => 'rgb(' + hex.slice(1).match(/../g)!.map(x => parseInt(x, 16)).join(', ') + ')';
export async function sign({
  card: c,
  design: d
}: Draft, serialNumber: string) {
  const logo = d.logo ? sharp(Buffer.from(d.logo.split(',')[1], 'base64'), {
    limitInputPixels: 4000000
  }) : null;
  if (logo && !['png', 'jpeg'].includes((await logo.metadata()).format)) throw Error('Invalid logo');
  const assets: Record<string, Buffer> = {};
  for (const scale of [1, 2, 3]) {
    const suffix = scale === 1 ? '.png' : '@' + scale + 'x.png';
    assets['icon' + suffix] = await sharp(Buffer.from('<svg width="90" height="90" xmlns="http://www.w3.org/2000/svg"><rect width="90" height="90" fill="#007AFF"/><rect x="12" y="22" width="66" height="46" rx="9" fill="white"/><path stroke="#007AFF" stroke-width="8" d="M12 38H78"/></svg>')).resize(29 * scale).png().toBuffer();
    if (logo) assets['logo' + suffix] = await logo.clone().resize(50 * scale, 50 * scale, {
      fit: 'inside'
    }).png().toBuffer();
  }
  const pass = new PKPass(assets, credentials(), {
    passTypeIdentifier: env.PASSKIT_PASS_TYPE_ID!,
    teamIdentifier: env.PASSKIT_TEAM_ID!,
    serialNumber,
    organizationName: c.orgName,
    description: c.orgName + ' membership',
    logoText: c.orgName,
    backgroundColor: rgb(d.background),
    foregroundColor: rgb(d.text),
    labelColor: rgb(d.text)
  });
  pass.type = d.style;
  for (const key of ['memberName', 'memberId', 'expiry'] as const) {
    if (c[key]) (key === 'memberName' ? pass.primaryFields : pass.secondaryFields).push({
      key,
      label: d.labels[key],
      value: c[key]
    });
  }
  pass.setBarcodes({
    format: 'PKBarcodeFormat' + c.barcodeType as 'PKBarcodeFormatQR' | 'PKBarcodeFormatCode128' | 'PKBarcodeFormatPDF417' | 'PKBarcodeFormatAztec',
    message: c.barcodeData,
    messageEncoding: 'iso-8859-1',
    altText: c.barcodeData
  });
  return pass.getAsBuffer();
}
