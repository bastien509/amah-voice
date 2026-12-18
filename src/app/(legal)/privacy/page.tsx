export const metadata = { title: "Privacy policy", description: "How Amah Live collects, uses and protects data for businesses and their website visitors.", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <>
      <h1>Privacy</h1>
      <p className="text-sm text-muted-foreground">Draft — to be reviewed before launch.</p>
      <h2>What we collect</h2>
      <p>
        For our customers: name, email, business details and billing status. For visitors of our customers&apos; websites: an anonymous browser identifier, pages viewed, approximate location from the
        browser time zone, browser and device type, and any message or contact details the visitor chooses to send.
      </p>
      <h2>Why</h2>
      <p>To deliver live chat, visitor tracking, notifications and AI replies to the business you are talking to. We do not sell personal data.</p>
      <h2>AI processing</h2>
      <p>When a business turns on the AI agent, conversation text and that business&apos;s knowledge are sent to Anthropic&apos;s Claude API to generate replies.</p>
      <h2>Payments</h2>
      <p>Payments are processed by PayPal. We never see or store card numbers.</p>
      <h2>Contact</h2>
      <p>Questions about your data: contact the Amah team through amah.ai.</p>
    </>
  );
}
