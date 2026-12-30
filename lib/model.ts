import { z } from 'zod';
export const plans = {
  single: {
    title: '1 card',
    price: 199,
    count: 1
  },
  five_pack: {
    title: '5-pack',
    price: 599,
    count: 5
  },
  unlimited: {
    title: 'Unlimited',
    price: 1499,
    count: 999999
  }
};
export const planSchema = z.enum(['single', 'five_pack', 'unlimited']);
export type Plan = z.infer<typeof planSchema>;
export const formats = ['Code128', 'QR', 'PDF417', 'Aztec'] as const;
const field = z.string().trim().max(64);
const color = z.string().regex(/^#[a-f0-9]{6}$/i);
export const schema = z.object({
  card: z.object({
    orgName: field.min(1),
    memberName: field,
    memberId: field,
    expiry: field,
    barcodeType: z.enum(formats),
    barcodeData: z.string().min(1).max(256).regex(/^[\x20-\x7e]+$/)
  }),
  design: z.object({
    background: color,
    text: color,
    style: z.enum(['generic', 'storeCard']),
    logo: z.string().max(550000).regex(/^(?:data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*)?$/),
    labels: z.object({
      memberName: field.min(1).max(22),
      memberId: field.min(1).max(22),
      expiry: field.min(1).max(22)
    })
  })
}).refine(x => x.card.barcodeType !== 'Code128' || x.card.barcodeData.length <= 32);
export type Draft = z.infer<typeof schema>;
export const blank: Draft = {
  card: {
    orgName: '',
    memberName: '',
    memberId: '',
    expiry: '',
    barcodeType: 'Code128',
    barcodeData: ''
  },
  design: {
    background: '#0856d8',
    text: '#ffffff',
    style: 'generic',
    logo: '',
    labels: {
      memberName: 'Member',
      memberId: 'Member ID',
      expiry: 'Valid thru'
    }
  }
};
export const sample: Draft = {
  ...blank,
  card: {
    orgName: 'Summit Fitness',
    memberName: 'Alex Morgan',
    memberId: '0482 6193',
    expiry: 'Dec 2028',
    barcodeType: 'Code128',
    barcodeData: '04826193'
  }
};
