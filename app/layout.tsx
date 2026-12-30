import '@fontsource-variable/inter/index.css';
import './globals.css';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
export const metadata = {
  title: 'CardToWallet | Add Your Membership Card to Apple Wallet in Seconds',
  description: 'Turn gym cards, loyalty barcodes and membership cards into personalized Apple Wallet passes. Scan a card, customize it and save it on your iPhone.'
};
function Brand() {
  return <Link href="/" className="brand"><Image src="/icon.svg" alt="" width={37} height={37} />CardToWallet</Link>;
}
export default function Root({
  children
}: {
  children: React.ReactNode;
}) {
  return <html lang="en"><body><header><nav className="wrap flex items-center justify-between"><Brand /><div className="hidden md:flex gap-10"><Link href="/#how">How it works</Link><Link href="/#pricing">Pricing</Link><Link href="/#faq">FAQ</Link></div><Link className="btn small" href="/app">Get started <ArrowRight size={17} /></Link></nav></header>{children}<footer><div className="wrap flex flex-wrap gap-5 items-center justify-between"><Brand /><Link href="/business">Are you a business? Issue passes to all your members →</Link></div></footer></body></html>;
}
