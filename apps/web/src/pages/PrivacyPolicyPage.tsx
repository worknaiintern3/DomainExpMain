import React from 'react';
import { Link } from 'react-router-dom';

export const PrivacyPolicyPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#0b132b] text-slate-100 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl rounded-3xl border border-slate-800 bg-[#131a33] p-6 sm:p-10 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <span className="inline-flex items-center rounded-full bg-blue-500/15 border border-blue-500/30 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-300">
              DomainExpert Legal
            </span>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white">
              Privacy Policy
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Effective Date: December 2026 · Website: https://domainexprt.com
            </p>
          </div>
          <Link
            to="/login"
            className="rounded-full border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
          >
            Back to Sign In
          </Link>
        </div>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section>
            <h2 className="text-lg font-bold text-white">1. Information We Collect</h2>
            <p className="mt-2">
              When you register or sign in to DomainExpert (including via Google OAuth), we collect
              only the account information necessary to provide our domain and infrastructure
              monitoring services:
            </p>
            <ul className="mt-2 list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong>Account &amp; Google Sign-In Information:</strong> Your name, email address,
                email verification status, and Google account identifier (`sub`) used strictly for
                authentication and account linking.
              </li>
              <li>
                <strong>Infrastructure &amp; Domain Inventory Data:</strong> Domain names, server
                hostnames/IPs, application metadata, and optional provider connection credentials
                that you explicitly add to your workspace.
              </li>
              <li>
                <strong>Billing &amp; Subscription Metadata:</strong> Selected plan details and
                payment confirmation identifiers processed securely through Razorpay. We do not
                store raw card numbers or banking credentials.
              </li>
              <li>
                <strong>Device &amp; Diagnostic Data:</strong> Push notification tokens (when
                enabled on mobile) and basic session logs used to deliver expiry/uptime alerts and
                keep your account secure.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white">2. How We Use Your Information</h2>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li>Authenticate your session via email/password or Google Sign-In.</li>
              <li>
                Monitor domain expiration, WHOIS/RDAP records, DNS, SSL certificates, and server
                availability on your behalf.
              </li>
              <li>Send renewal reminders, security alerts, and service notifications.</li>
              <li>Manage your free trial, subscription entitlements, and support requests.</li>
            </ul>
            <p className="mt-2">
              We do <strong>not</strong> sell, rent, or trade your personal information or Google
              user data to third parties, and we do not use Google OAuth data for advertising.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white">3. Data Security &amp; Retention</h2>
            <p className="mt-2">
              All traffic is encrypted in transit via HTTPS/TLS. Sensitive provider credentials and
              tokens are encrypted at rest before storage. We retain your data only for as long as
              your account remains active or as needed to provide the service.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white">4. Your Rights &amp; Data Deletion</h2>
            <p className="mt-2">
              You may disconnect Google Sign-In, update your profile, or permanently delete your
              account and associated workspace data at any time from your Security &amp; Account
              settings in the web or mobile app.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white">5. Contact Us</h2>
            <p className="mt-2">
              If you have questions about this Privacy Policy or data handling, please contact us at{' '}
              <a
                href="mailto:support@domainexprt.com"
                className="font-semibold text-blue-400 hover:underline"
              >
                support@domainexprt.com
              </a>
              .
            </p>
          </section>
        </div>
        <footer className="mt-8 border-t border-slate-800 pt-4 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} WorknAi Technologies India Pvt. Ltd. All rights reserved.
        </footer>
      </div>
    </div>
  );
};

export default PrivacyPolicyPage;

