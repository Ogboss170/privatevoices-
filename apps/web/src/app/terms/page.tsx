import type { Metadata } from 'next'
import Link from 'next/link'
import { FileText, ArrowLeft, CheckCircle2, ShieldAlert } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Terms of Service | Private Voices',
  description: 'Review the Terms of Service and Community Guidelines governing Private Voices across Web, iOS, and Android.',
}

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Link
              href="/"
              className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full transition-colors"
            >
              <ArrowLeft size={20} />
            </Link>
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
                <FileText size={18} />
              </div>
              <span className="font-bold text-lg text-slate-900 dark:text-white">Private Voices</span>
            </div>
          </div>
          <Link href="/privacy" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            Privacy Policy &rarr;
          </Link>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-10 shadow-sm border border-slate-200 dark:border-slate-800 space-y-8">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Terms of Service
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
              Last updated: December 10, 2026 &bull; Effective Date: December 10, 2026
            </p>
          </div>

          <div className="prose dark:prose-invert max-w-none space-y-7 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <CheckCircle2 size={16} className="text-emerald-500" />
                <span>1. Acceptance &amp; Eligibility</span>
              </h2>
              <p>
                By creating an account or using Private Voices on Web, iOS, or Android, you agree to these Terms of Service and our{' '}
                <Link href="/privacy" className="text-indigo-600 dark:text-indigo-400 underline">Privacy Policy</Link>. You must be at least 13 years old (or the minimum legal age of digital consent in your jurisdiction) to use Private Voices.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Account Responsibility</h2>
              <p>
                You are responsible for safeguarding your login credentials, passkeys, and any Web E2EE local browser keys, as well as all activity occurring under your account.
              </p>
            </section>

            <section id="community-guidelines" className="space-y-3 bg-slate-50 dark:bg-slate-800/50 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <ShieldAlert size={16} className="text-amber-500" />
                <span>3. Community Guidelines &amp; Anonymous Whisper Rules</span>
              </h2>
              <p>
                Private Voices is designed for authentic expression and safe anonymous feedback. You agree <strong>not</strong> to:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Harass, bully, stalk, threaten, dox, impersonate, or encourage self-harm toward any person.</li>
                <li>Post or transmit illegal content, child sexual abuse material (CSAM), non-consensual intimate imagery, hate speech, or copyright-infringing material.</li>
                <li>Abuse Anonymous Whispers to send threats, targeted harassment, or spam, or attempt to bypass moderation filters or rate limits.</li>
                <li>Scrape, reverse-engineer, probe, or disrupt platform services or other users&apos; accounts.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">4. Content Ownership &amp; License</h2>
              <p>
                You retain full ownership of the Voices, audio, video, images, and text you publish. By posting content on Private Voices, you grant us a limited, worldwide, non-exclusive, royalty-free license solely to host, transcode, display, stream, and moderate that content to operate the service.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">5. Fytro AI &amp; Automated Tools</h2>
              <p>
                Fytro AI outputs, summaries, and translations are provided for informational and creative assistance only and may contain inaccuracies. Do not rely on AI outputs for medical, legal, or emergency decisions.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">6. Account Deletion &amp; Termination</h2>
              <p>
                You may export your data and permanently delete your account at any time via <strong>Settings &rarr; Delete Account</strong> or <Link href="/delete-account" className="text-indigo-600 dark:text-indigo-400 underline">/delete-account</Link>. We may suspend or terminate accounts that violate these Terms or endanger community safety.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">7. Disclaimers &amp; Limitation of Liability</h2>
              <p>
                Private Voices is provided &quot;as is&quot; without warranties of uninterrupted availability. To the maximum extent permitted by law, Private Voices is not liable for indirect, incidental, or consequential damages arising from your use of the service or user-generated content.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">8. Contact Information</h2>
              <p>
                For legal notices, DMCA/copyright requests, or Terms questions, contact:{' '}
                <span className="font-semibold text-slate-900 dark:text-white">legal@privatevoices.app</span>.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
