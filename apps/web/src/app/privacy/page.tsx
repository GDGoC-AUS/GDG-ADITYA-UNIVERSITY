export const metadata = {
  title: 'Privacy — GDG on Campus Aditya University',
  description: 'Privacy information for the GDG on Campus Aditya University platform.'
};

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <p className="eyebrow">
        <span className="signal-dot" /> Legal information
      </p>
      <h1>
        Privacy
        <br />
        <em>policy.</em>
      </h1>
      <p className="legal-lede">
        This page explains the information the chapter platform may handle when you sign in,
        register for an event, join a team, or use an organizer workflow.
      </p>
      <div className="legal-notice">
        This document is a product-level draft and should receive final university and legal review
        before public launch.
      </div>
      <section>
        <h2>Information used by the platform</h2>
        <p>
          Account and event workflows may use information you submit directly, such as your name,
          email address, registration answers, team membership, payment state, ticket state, and
          check-in state. Organizer workflows also record the operation needed to manage events.
        </p>
      </section>
      <section>
        <h2>How it is used</h2>
        <p>
          The information is used to authenticate users, operate event registration, coordinate
          teams, issue or verify tickets, communicate operational updates, and provide the organizer
          tools required to run a chapter event.
        </p>
      </section>
      <section>
        <h2>Questions and requests</h2>
        <p>
          For a data access or deletion request, use the chapter’s approved contact channel. A
          public contact form will be added only when its backend endpoint is available.
        </p>
      </section>
    </main>
  );
}
