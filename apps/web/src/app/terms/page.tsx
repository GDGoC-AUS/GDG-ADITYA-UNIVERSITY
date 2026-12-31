export const metadata = {
  title: 'Terms — GDG on Campus Aditya University',
  description: 'Terms for using the GDG on Campus Aditya University platform.'
};

export default function TermsPage() {
  return (
    <main className="legal-page">
      <p className="eyebrow">
        <span className="signal-dot" /> Legal information
      </p>
      <h1>
        Terms of
        <br />
        <em>service.</em>
      </h1>
      <p className="legal-lede">
        These terms describe the expected use of the GDG on Campus Aditya University platform and
        its event workflows.
      </p>
      <div className="legal-notice">
        This document is a product-level draft and should receive final university and legal review
        before public launch.
      </div>
      <section>
        <h2>Use the platform responsibly</h2>
        <p>
          Provide accurate information when registering, keep account credentials private, and use
          the platform only for legitimate chapter, event, team, and organizer activities.
        </p>
      </section>
      <section>
        <h2>Events and registration</h2>
        <p>
          Registration status, capacity, payment state, ticket state, and check-in state are
          determined by the event system. A registration or ticket should not be treated as
          confirmed until the platform reports the corresponding status.
        </p>
      </section>
      <section>
        <h2>Access and changes</h2>
        <p>
          Organizer access is limited by the permissions associated with an account. The chapter may
          update event information, suspend access, or revise these terms as the platform and
          university requirements change.
        </p>
      </section>
    </main>
  );
}
