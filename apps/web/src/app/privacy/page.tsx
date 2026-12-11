import type { Metadata } from 'next'
import Link from 'next/link'
import { Shield, Lock, Eye, Trash2, ArrowLeft, Download, Sparkles, Server } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Privacy Policy | Private Voices',
  description:
    'Comprehensive Privacy Policy explaining data collection, verified encryption practices, anonymous Whisper protections, data export, and account deletion.',
}

export default function PrivacyPolicyPage() {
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
                <Shield size={18} />
              </div>
              <span className="font-bold text-lg text-slate-900 dark:text-white">Private Voices</span>
            </div>
          </div>
          <Link href="/terms" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            Terms of Service &rarr;
          </Link>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-10 shadow-sm border border-slate-200 dark:border-slate-800 space-y-8">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Privacy Policy
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
              Last updated: December 10, 2026 &bull; Effective Date: December 10, 2026
            </p>
          </div>

          <div className="prose dark:prose-invert max-w-none space-y-7 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Lock size={16} className="text-indigo-500" />
                <span>1. Overview &amp; Verified Encryption Practices</span>
              </h2>
              <p>
                Private Voices (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) is built to give you clear control over your voice, identity, and personal data. We describe our security architecture accurately without overstating guarantees:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Transport &amp; Storage Encryption:</strong> All traffic between our apps and backend services is encrypted in transit using HTTPS/TLS (and WSS for real-time signaling), and database/media storage is encrypted at rest via Supabase infrastructure.
                </li>
                <li>
                  <strong>Direct Messages (E2EE):</strong> Across both Web and Mobile, direct messages between users who both have registered E2EE public keys use client-side Web Cryptography (<code>ECDH P-256</code> with per-message ephemeral sender keys and <code>AES-GCM 256-bit</code>), with private keys stored locally in browser IndexedDB (Web) or Expo SecureStore (Mobile). If a participant has not registered an E2EE key, messages fall back to TLS transport and server-side storage encryption.
                </li>
                <li>
                  <strong>Voice &amp; Video Calls:</strong> Live WebRTC audio/video streams use peer-to-peer DTLS-SRTP media encryption in transit, with call signaling over TLS/WSS.
                </li>
                <li>
                  <strong>Non-E2EE Surfaces:</strong> Public posts (&quot;Voices&quot;), comments, anonymous Whispers, and Fytro AI / translation requests are protected in transit and at rest, <em>not</em> client-side end-to-end encrypted, so automated moderation, translation, and AI features can function.
                </li>
              </ul>
            </section>

            <section id="whispers" className="space-y-3 bg-indigo-50/70 dark:bg-indigo-950/20 p-5 rounded-2xl border border-indigo-100 dark:border-indigo-900/40">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Sparkles size={16} className="text-indigo-500" />
                <span>2. Three Identity Modes &amp; Anonymous Whisper Protections</span>
              </h2>
              <p>
                Private Voices lets you choose how you show up without forcing a permanent choice between public and private expression: <strong>Public</strong> (using your profile), <strong>Masked</strong> (consistent scoped persona without displaying your public identity), and <strong>Anonymous</strong> (sending one-way Whispers or joining designated anonymous Spaces).
              </p>
              <p>
                <strong>Anonymity to other users does not mean unaccountability to the platform.</strong> We protect your identity from recipients and other members while maintaining restricted internal abuse-prevention records:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Hidden from Recipients &amp; Peers:</strong> Masked posts/comments omit your public profile from feeds and public views (<code>posts_public</code> / <code>comments_public</code>), and Whisper notifications never attach your sender identity.
                </li>
                <li>
                  <strong>Internal Abuse-Prevention Accountability:</strong> Restricted internal records (salted hashes, <code>moderation_cases</code>, <code>user_safety_scores</code>, and <code>content_reports</code>) are accessible only to authorized platform Trust &amp; Safety systems to detect repeat offenders, enforce silent blocks, and escalate credible threats, impersonation, or harassment.
                </li>
                <li>
                  <strong>Recipient Controls:</strong> In <strong>Settings &rarr; Privacy</strong> or directly inside your <strong>Inbox</strong>, you can restrict who can send you Whispers (<strong>Anyone</strong>, <strong>Followers only</strong>, or <strong>Pause / Off</strong>) and report or silently block abusive senders.
                </li>
                <li>
                  <strong>Infrastructure Scope:</strong> Whispers and Masked posts are encrypted in transit and at rest, not client-side E2EE, so automated safety screening and human moderation escalation can operate.
                </li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Eye size={16} className="text-indigo-500" />
                <span>3. Information We Collect</span>
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><strong>Account &amp; Profile Data:</strong> Email address, username, display name, bio, avatar image, and optional verification details.</li>
                <li><strong>User Content:</strong> Public and masked Voices (text, audio, video, images), comments, reactions, community/space messages, direct messages, and received Whispers.</li>
                <li><strong>Privacy &amp; Safety Preferences:</strong> Whisper visibility, DM permissions, blocked/muted user lists, and notification preferences.</li>
                <li><strong>AI &amp; Translation Requests:</strong> Prompts, text, or audio sent to Fytro AI or the Translate action are processed solely to generate responses or translations.</li>
                <li><strong>Device &amp; Diagnostics Data:</strong> Push notification tokens (APNs/FCM via Expo) to deliver alerts, and crash/error telemetry (Sentry) to maintain app stability.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Server size={16} className="text-indigo-500" />
                <span>4. How We Use &amp; Share Data</span>
              </h2>
              <p>
                We do <strong>not</strong> sell, rent, or trade your personal data to advertisers or data brokers. Under the <strong>Nigeria Data Protection Act 2023 (NDPA 2023)</strong> and applicable global privacy laws, we process personal data only under lawful bases:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><strong>Lawful Bases:</strong> Contractual necessity (operating your account, feed, DMs, and Whispers), explicit consent (optional Fytro Memory Vault, push notifications, and age confirmation), legitimate interest (safety screening, anti-fraud, and platform security), and legal obligation.</li>
                <li><strong>Fytro AI Memory Isolation:</strong> Fytro&apos;s Memory Vault (<code>fytro_memories</code>) is strictly separated from Private Voices&apos; social data. Your private DMs, Anonymous Whispers, and social posts are <strong>never</strong> automatically turned into Fytro AI memories. You can inspect, edit, or burn your Fytro Memory Vault at any time, or use Temporary/Incognito Chat.</li>
                <li><strong>Cross-Border Data Transfers:</strong> Our cloud infrastructure and processors — <strong>Supabase</strong> (auth, database, realtime, storage), <strong>Groq</strong> (Fytro AI inference), <strong>Twilio</strong> (optional verification), <strong>Expo/APNs/FCM</strong> (push delivery), and <strong>Sentry</strong> (error diagnostics) — may process data outside Nigeria (including the US and EU) under contractual data-protection safeguards and encryption in transit and at rest.</li>
                <li><strong>Data Privacy Impact Assessments (DPIA):</strong> In line with <strong>NDPA 2023 Section 28</strong>, we maintain Data Privacy Impact Assessments for high-risk processing (Anonymous Whispers, Masked participation, AI interactions, and live audio/video calling).</li>
              </ul>
            </section>

            <section id="data-protection" className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Download size={16} className="text-indigo-500" />
                <span>5. Data Controls, Retention &amp; Export</span>
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Download Your Data:</strong> You can export a machine-readable JSON archive of your profile, privacy settings, posts, comments, received Whispers, sent messages, saved posts, and block/mute lists anytime via <strong>Settings &rarr; Data &amp; Privacy &rarr; Download My Data</strong>.
                </li>
                <li>
                  <strong>Audience &amp; Safety Controls:</strong> Manage Whisper visibility, DM permissions, blocked/muted accounts, masked posting, and active device sessions in Settings.
                </li>
                <li>
                  <strong>Retention &amp; Deletion Periods:</strong> Account data is retained while your account remains active. When you delete your account, active profile, content, tokens, and authentication records are purged immediately from production tables; automated infrastructure backups roll off within <strong>30 days</strong>. Temporary/Incognito Fytro chats are not stored, and operational security/abuse-prevention logs are retained for up to <strong>90 days</strong>.
                </li>
              </ul>
            </section>

            <section className="space-y-3 bg-red-50 dark:bg-red-950/20 p-5 rounded-2xl border border-red-100 dark:border-red-900/40">
              <h2 className="text-base font-bold text-red-900 dark:text-red-300 flex items-center space-x-2">
                <Trash2 size={16} className="text-red-500" />
                <span>6. Account Deletion &amp; Privacy Rights (GDPR / CCPA / App Stores)</span>
              </h2>
              <p className="text-xs text-red-800 dark:text-red-300">
                In compliance with Apple App Store Review Guidelines (Section 5.1.1), Google Play User Data policies, GDPR, and CCPA:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-xs text-red-800 dark:text-red-300">
                <li>Delete your account immediately in-app via <strong>Settings &rarr; Delete Account</strong> (Web, iOS, Android).</li>
                <li>Or review our public <Link href="/delete-account" className="underline font-bold">Account Deletion Page</Link> or email <span className="font-mono">privacy@privatevoices.app</span>.</li>
                <li>Depending on your jurisdiction, you have the right to access, correct, export, restrict, or delete your personal information without discrimination.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">7. Children&apos;s Privacy &amp; Age Screening (NDPA Section 31)</h2>
              <p>
                Private Voices is not intended for children under 13 (or under the applicable age of digital consent in your jurisdiction; in Nigeria, verifiable parental or guardian consent is required for minors under <strong>NDPA 2023 Section 31</strong>). We enforce an explicit age confirmation gate during registration and do not knowingly collect personal data from underage children without required consent.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">8. Contact Information</h2>
              <p>
                For privacy requests or questions, contact our Data Protection team at{' '}
                <span className="font-semibold text-slate-900 dark:text-white">privacy@privatevoices.app</span>.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
