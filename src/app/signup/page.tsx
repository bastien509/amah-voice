import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

const DESC = "Create a free Amah Live account and add live chat to your website in five minutes. No credit card needed.";
export const metadata = {
  title: "Create your free account",
  description: DESC,
  alternates: { canonical: "/signup" },
  openGraph: { title: "Start free with Amah Live", description: DESC, url: "/signup", siteName: "Amah Live", type: "website" },
};

export default function SignupPage() {
  return (
    <Suspense>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
