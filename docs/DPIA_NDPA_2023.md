# Data Privacy Impact Assessment (DPIA) — Private Voices
**Regulatory Reference:** Nigeria Data Protection Act 2023 (NDPA 2023), Section 28 & NDPC General Application and Implementation Directive (GAID) 2025  
**Last Reviewed:** December 11, 2026

## 1. Purpose & Scope
Private Voices processes personal conversations, private direct messages, user profiles, anonymous Whispers, Masked posts/comments, and Fytro AI interactions. Under NDPA 2023 Section 28, this DPIA evaluates high-risk processing surfaces and documents technical and organizational safeguards.

## 2. Lawful Bases & Data Minimization
- **Contractual Necessity:** Account creation, social feed, communities, DMs, and Whisper delivery.
- **Explicit Consent:** Optional Fytro Memory Vault, push notifications, and age/parental consent confirmation (NDPA Section 31).
- **Legitimate Interest:** Automated safety screening (`ModerationService`), rate limiting, and anti-fraud referral checks.

## 3. High-Risk Processing Surfaces & Mitigations

| Surface | Privacy / Security Risk | Implemented Technical & Product Safeguards |
| :--- | :--- | :--- |
| **Masked Participation** | Re-identification via profile history, thread double-dipping, EXIF/GPS, or voice biometrics | Masked posts excluded from public profiles; `posts_public` / `comments_public` views return `NULL` for `author_id` on masked rows; DB trigger `enforce_thread_identity_lock` prevents Social/Mask switching in one thread; HTML5 Canvas re-encoding strips EXIF/GPS; location tags withheld when Masked; client-side voice modulation on Web masked audio. |
| **Anonymous Whispers** | Sender exposure or recipient harassment/spam | `sender_id` omitted from Whisper rows and `whisper_received` notifications; `whispers_safe` view strips metadata; recipient filters (`anyone` / `followers` / `nobody`) enforced in RLS; pre-delivery moderation screening and silent sender blocking. |
| **Direct Messages & Calls** | Interception or server-side snooping | Client-side WebCrypto `ECDH (P-256)` + `AES-GCM (256-bit)` E2EE on both Web (IndexedDB) and Mobile (`expo-secure-store`) when both participants have registered keys; DTLS-SRTP media encryption on WebRTC calls; TLS/WSS in transit. |
| **Fytro AI & Memory Vault** | Turning private social DMs/Whispers into AI training or memory leaks | Strict isolation: `fytro/chat` and `fytro/memories` never query `messages`, `whispers`, `posts`, or `comments`. Temporary/Incognito Chat disables persistence; users can delete or burn their Memory Vault anytime. |
| **Children's Data (Section 31)** | Underage registration without required consent | Explicit age confirmation gate (13+ / NDPA Section 31 parental consent disclosure) on Web and Mobile registration. |
| **Account Deletion & Export** | Orphaned records or inability to exercise erasure/portability | Self-service `GET /api/account/export` (JSON) and `POST /api/account/delete` (purges tables + `auth.users` via `service_role` or `delete_my_account()` RPC). |

## 4. Cross-Border Data Transfers
Infrastructure processors (**Supabase**, **Groq**, **Twilio**, **Expo/APNs/FCM**, **Sentry**) may process data outside Nigeria (US/EU) under contractual data-protection terms and encryption in transit and at rest.

## 5. Retention Schedule
- **Active accounts:** Retained while active.
- **Deleted accounts:** Immediate production purge; automated backups roll off within 30 days.
- **Temporary Fytro chats:** Not persisted.
- **Security / abuse logs:** Retained up to 90 days.
