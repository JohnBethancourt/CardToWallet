import Link from 'next/link';
import { ArrowRight, ScanLine, SlidersHorizontal, Wallet, Plus, ShieldCheck, Check } from 'lucide-react';
import { plans } from '@/lib/model';
import { Phone, WalletIcon } from './phone';
const steps = [[ScanLine, 'Scan your card', 'Take a photo, upload an image, or type in your membership details.'], [SlidersHorizontal, 'Make it yours', 'Check your barcode, pick a color, and add your favorite logo.'], [Wallet, 'Add to Wallet', 'Download your pass on iPhone and tap Add. It’s ready for your next visit.']] as const;
const faq = [['How do I add my gym card to Apple Wallet?', 'Scan your gym card or enter its barcode number, check the format, then create your pass. Open it on your iPhone and tap Add. Check that your gym accepts phone screens.'], ['Which cards work?', 'Use static Code 128, QR, PDF417 or Aztec codes for gyms, libraries, stores and clubs. NFC, magnetic stripes, rotating codes and payment cards aren’t supported.'], ['Is there a subscription?', 'No. Each plan is a one-time payment. Credits live in this browser linked to a cookie for up to one year. Clearing cookies loses access.'], ['What happens to my photo?', 'If you use automatic scanning, the photo is sent to OpenAI for transcription. We don’t save the photo. Manual entry skips this step. An encrypted pass is cached for checkout recovery. Your draft stays in this tab until you clear it or close the tab.']];
export const metadata = {
  alternates: {
    canonical: process.env.APP_URL || 'http://localhost:3000'
  }
};
export default function Home() {
  return <main>
    <script type="application/ld+json" dangerouslySetInnerHTML={{
      __html: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map(([name, text]) => ({
          '@type': 'Question',
          name,
          acceptedAnswer: {
            '@type': 'Answer',
            text
          }
        }))
      })
    }} />
    <section className="sky"><div className="wrap hero"><div className="intro">
          <div className="badge"><WalletIcon /> Made for Apple Wallet</div>
          <h1>Add Your<br /> Membership Card<br /> to Apple Wallet<br /> <em>in Seconds</em></h1>
          <p>Turn your gym, loyalty, and club cards into beautiful Apple Wallet passes. No app to install.</p>
          <Link href="/app" className="btn">Create my pass <ArrowRight size={22} /></Link>
          <div className="note"><ShieldCheck size={17} /> No account required <span>·</span> From $1.99</div>
        </div><div className="scene"><div className="rings" /><Phone hero /></div></div></section>
    <section className="section wrap" id="how"><h2>How it works</h2><div className="grid md:grid-cols-3 gap-5">{steps.map(([Icon, title, copy], i) => <article key={title}><div className="flex justify-between items-center"><Icon /><strong>0{i + 1}</strong></div><h3>{title}</h3><p>{copy}</p></article>)}</div></section>
    <section id="pricing" className="pale"><div className="section wrap"><h2>One-time pricing</h2><div className="grid md:grid-cols-3 gap-5">{Object.entries(plans).map(([id, p]) => <article key={id}><h3>{p.title}</h3><b className="price">${(p.price / 100).toFixed(2)}</b><p><Check size={18} /> {p.count === 999999 ? 'Unlimited passes' : p.count === 5 ? '$1.20 per pass' : 'One custom pass'}</p><Link className="btn small" href={'/app?plan=' + id}>Get started <ArrowRight size={17} /></Link></article>)}</div></div></section>
    <section id="faq" className="section wrap"><h2>Frequently asked questions</h2>{faq.map(([q, a]) => <details key={q}><summary>{q}<Plus /></summary><p>{a}</p></details>)}<Link className="btn" href="/app">Create my pass <ArrowRight /></Link></section></main>;
}
