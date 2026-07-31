"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { useSignIn } from "@clerk/nextjs";
import { EggbertLogo } from "@/components/ui/eggbert-logo";
import { cn } from "@/lib/utils";

type Role = "student" | "admin";

const FEATURES = [
  "Answers grounded in official course docs",
  "Every response cites its source",
  "Available 24/7 before your next lab",
  "Remembers your conversation history",
];

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInContent />
    </Suspense>
  );
}

function SignInContent() {
  const { signIn, isLoaded } = useSignIn();
  const searchParams = useSearchParams();

  const [role, setRole] = useState<Role>("student");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get("error") === "email_domain") {
      setError(
        "Eggbert is restricted to NYU community members. Please sign in with your @nyu.edu Google account."
      );
    }
  }, [searchParams]);

  const redirectUrl = role === "admin" ? "/admin/dashboard" : "/";

  async function handleSso() {
    if (!isLoaded || !signIn) return;
    setError(null);
    try {
      await signIn.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: "/sso-callback",
        redirectUrlComplete: redirectUrl,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "SSO sign-in is not available"
      );
    }
  }

  return (
    <div className="flex min-h-screen bg-secondary">
      {/* Left brand panel */}
      <aside className="relative hidden w-[420px] shrink-0 flex-col overflow-hidden bg-nyu-violet p-12 md:flex">
        <div className="pointer-events-none absolute -right-[100px] -top-[100px] h-[380px] w-[380px] rounded-full border border-white/[0.08]" />
        <div className="pointer-events-none absolute -left-[60px] bottom-20 h-[260px] w-[260px] rounded-full border border-white/[0.06]" />
        <div className="pointer-events-none absolute -bottom-[30px] right-[50px] h-[160px] w-[160px] rounded-full bg-white/[0.04]" />

        <div className="mb-auto">
          <Image
            src="/eg-logo.png"
            alt="NYU Tandon General Engineering"
            width={170}
            height={42}
            priority
            className="mb-9 block h-auto w-[170px]"
          />

          <div className="mb-6 flex items-center gap-3.5">
            <EggbertLogo size={52} bg="rgba(255,255,255,0.15)" />
            <div>
              <div className="text-[22px] font-bold tracking-tight text-white">
                Meet Eggbert
              </div>
              <div className="mt-0.5 text-[13px] text-white/60">
                Your EG 1004 course assistant
              </div>
            </div>
          </div>
          <div className="mb-5 h-0.5 w-9 rounded-sm bg-white/25" />
          <p className="m-0 mb-7 text-sm leading-[1.7] text-white/65">
            Ask Eggbert anything about EG 1004 — labs, grading, lectures,
            project deadlines — and get cited answers from official course
            materials.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          {FEATURES.map((f) => (
            <div key={f} className="flex items-center gap-2.5">
              <div className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-white/15">
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                  <path
                    d="M2 5l2 2 4-4"
                    stroke="white"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <span className="text-[13px] text-white/70">{f}</span>
            </div>
          ))}
        </div>
        <div className="mt-8 text-[11px] tracking-[0.04em] text-white/30">
          NYU TANDON SCHOOL OF ENGINEERING · EG 1004
        </div>
      </aside>

      {/* Right form */}
      <main className="flex flex-1 items-center justify-center p-10">
        <div className="w-full max-w-[400px]">
          <h1 className="mb-1.5 text-[26px] font-bold tracking-tight text-foreground">
            Sign in to Eggbert
          </h1>
          <p className="mb-7 text-sm text-muted-foreground">
            Use your NYU Google account to continue
          </p>

          {/* Role toggle */}
          <div className="mb-6 flex gap-1 rounded-lg bg-muted p-1">
            {(
              [
                ["student", "I'm a Student"],
                ["admin", "Faculty / Staff"],
              ] as Array<[Role, string]>
            ).map(([val, label]) => {
              const active = role === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setRole(val)}
                  className={cn(
                    "flex-1 rounded-lg py-2 text-[13px] font-semibold transition-all",
                    active
                      ? "bg-card text-primary shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Google SSO — sole sign-in path */}
          <button
            type="button"
            onClick={handleSso}
            disabled={!isLoaded}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground transition-all hover:border-primary hover:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ring)_12%,transparent)] hover:bg-accent/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path
                d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
                fill="#4285F4"
              />
              <path
                d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"
                fill="#34A853"
              />
              <path
                d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z"
                fill="#FBBC05"
              />
              <path
                d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z"
                fill="#EA4335"
              />
            </svg>
            Continue with Google
          </button>

          <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
            Sign-in is restricted to <span className="font-semibold">@nyu.edu</span>{" "}
            accounts.
          </p>

          {role === "admin" && (
            <div className="mt-4 rounded-lg border border-primary/20 bg-accent/60 px-3.5 py-3 text-xs leading-relaxed text-accent-foreground">
              Admin access is restricted to authorized EG 1004 course staff.
              Contact your department coordinator to request access.
            </div>
          )}

          <p className="mt-[18px] text-center text-xs text-muted-foreground">
            By signing in you agree to NYU&apos;s{" "}
            <a
              href="https://www.nyu.edu/about/policies-guidelines-compliance/policies-and-guidelines/responsible-use-of-nyu-computers-and-data.html"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary"
            >
              Acceptable Use Policy
            </a>
          </p>

          {/* CAPTCHA mount target — Clerk reads this implicitly */}
          <div id="clerk-captcha" />
        </div>
      </main>
    </div>
  );
}
